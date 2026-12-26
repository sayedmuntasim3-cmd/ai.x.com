// Two kinds of library scans that are not one picture: the back of a card, and a stereograph (the same view
// twice on one card). The first is refused; the second is cut to one of its two views.
import { execFile } from "node:child_process";

const W = 160;
const H = 80;
/** A stereo pair's halves repeat each other (0.39-0.89 on Johnstown's cards); no single picture passed 0.25. */
export const STEREO_MATCH = 0.4;
/** A card back is one flat colour with a stamp on it (measured on Johnstown: backs 2-4, the faintest real view 14). */
export const BLANK_SPREAD = 8;
/** The left view inside a card: the mount's border and printed margins are left out. */
export const LEFT_VIEW = [0.1, 0.09, 0.49, 0.86];

/** The picture as 160x80 grey bytes, or null. @param {Buffer} buf @param {string} [ffmpeg] @returns {Promise<Buffer|null>} */
export function greyGrid(buf, ffmpeg = "ffmpeg") {
  return new Promise((resolve) => {
    const child = execFile(ffmpeg, ["-v", "error", "-i", "pipe:0", "-frames:v", "1", "-vf", `scale=${W}:${H},format=gray`, "-f", "rawvideo", "pipe:1"],
      { encoding: "buffer", maxBuffer: 1 << 20, timeout: 60_000 }, (error, out) => resolve(!error && out.length === W * H ? out : null));
    child.stdin?.on("error", () => {});
    child.stdin?.end(buf);
  });
}

/** Standard deviation of the grey levels inside the middle of the frame. @param {Buffer} g */
export function greySpread(g) {
  let n = 0, sum = 0, squares = 0;
  for (let y = 8; y < H - 8; y += 1) for (let x = 16; x < W - 16; x += 1) { const v = g[y * W + x]; n += 1; sum += v; squares += v * v; }
  return Math.sqrt(Math.max(0, squares / n - (sum / n) ** 2));
}

/**
 * Best correlation of the left view with the right one, over the small shifts a card's two prints have. Upright
 * edges are compared, not grey levels: a landscape's sky and water bands match themselves sideways. @param {Buffer} g
 */
export function halvesMatch(g) {
  let best = 0;
  for (let dx = 64; dx <= 82; dx += 1) for (let dy = -4; dy <= 4; dy += 2) {
    let n = 0, a = 0, b = 0, aa = 0, bb = 0, ab = 0;
    for (let y = 16; y < 64; y += 1) for (let x = 18; x < 70; x += 1) {
      const p = g[y * W + x + 1] - g[y * W + x], q = g[(y + dy) * W + x + dx + 1] - g[(y + dy) * W + x + dx];
      n += 1; a += p; b += q; aa += p * p; bb += q * q; ab += p * q;
    }
    const d = Math.sqrt((aa - (a * a) / n) * (bb - (b * b) / n));
    if (d > 0) best = Math.max(best, (ab - (a * b) / n) / d);
  }
  return best;
}

/** What the scan is: a blank card back, a stereo card, or one picture. @param {Buffer|null} g @param {number} width @param {number} height */
export function cardKind(g, width, height) {
  if (!g) return "picture";
  if (greySpread(g) < BLANK_SPREAD) return "blank";
  const shape = width / height;
  return shape >= 1.4 && shape <= 2.3 && halvesMatch(g) >= STEREO_MATCH ? "stereo" : "picture";
}

const PW = 360;
const PH = 480;
const CELL = 24;

/** The picture as 360x480 grey bytes (finer than greyGrid: lines of print must survive), or null. @param {Buffer} buf @param {string} [ffmpeg] @returns {Promise<Buffer|null>} */
export function pageGrid(buf, ffmpeg = "ffmpeg") {
  return new Promise((resolve) => {
    const child = execFile(ffmpeg, ["-v", "error", "-i", "pipe:0", "-frames:v", "1", "-vf", `scale=${PW}:${PH}:flags=area,format=gray`, "-f", "rawvideo", "pipe:1"],
      { encoding: "buffer", maxBuffer: 1 << 20, timeout: 60_000 }, (error, out) => resolve(!error && out.length === PW * PH ? out : null));
    child.stdin?.on("error", () => {});
    child.stdin?.end(buf);
  });
}

/**
 * What a page of print looks like: how much of it is bare paper, how many separate lines of ink it holds, and how large
 * its biggest solid block is (a photograph or a plate fills its cells, type never does). @param {Buffer} g
 */
export function pageMeasure(g) {
  const sorted = Uint8Array.from(g).sort();
  const paper = sorted[Math.floor(g.length * 0.8)];
  let bare = 0;
  for (const v of g) if (v >= paper - 30) bare += 1;
  // Lines of print: runs of rows with ink, each a few rows high, with paper between them. The outer margin is left out.
  let lines = 0, run = 0;
  for (let y = 24; y <= PH - 24; y += 1) {
    let ink = 0;
    if (y < PH - 24) for (let x = 36; x < PW - 36; x += 1) if (g[y * PW + x] < paper - 50) ink += 1;
    if (ink > (PW - 72) * 0.04) { run += 1; continue; }
    if (run >= 2 && run <= 16) lines += 1;
    run = 0;
  }
  const cols = PW / CELL, rows = PH / CELL;
  const solid = [];
  for (let cy = 0; cy < rows; cy += 1) for (let cx = 0; cx < cols; cx += 1) {
    let dark = 0;
    for (let y = cy * CELL; y < (cy + 1) * CELL; y += 1) for (let x = cx * CELL; x < (cx + 1) * CELL; x += 1) if (g[y * PW + x] < paper - 30) dark += 1;
    solid.push(dark > CELL * CELL * 0.7);
  }
  let block = 0;
  const seen = new Set();
  for (let i = 0; i < solid.length; i += 1) {
    if (!solid[i] || seen.has(i)) continue;
    let size = 0;
    const stack = [i];
    seen.add(i);
    while (stack.length) {
      const c = /** @type {number} */ (stack.pop());
      size += 1;
      for (const n of [c - cols, c + cols, c % cols ? c - 1 : -1, c % cols < cols - 1 ? c + 1 : -1]) {
        if (n >= 0 && n < solid.length && solid[n] && !seen.has(n)) { seen.add(n); stack.push(n); }
      }
    }
    block = Math.max(block, size);
  }
  // The longest joined stroke: a drawing or a map has a frame or an outline that runs across the sheet, type is small marks.
  const inked = new Uint8Array(PW * PH);
  for (let i = 0; i < g.length; i += 1) inked[i] = g[i] < paper - 40 ? 1 : 0;
  let stroke = 0;
  for (let i = 0; i < inked.length; i += 1) {
    if (!inked[i]) continue;
    let x0 = PW, x1 = 0, y0 = PH, y1 = 0;
    const stack = [i];
    inked[i] = 0;
    while (stack.length) {
      const c = /** @type {number} */ (stack.pop()), x = c % PW, y = (c - x) / PW;
      x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y);
      for (let dy = -1; dy <= 1; dy += 1) for (let dx = -1; dx <= 1; dx += 1) {
        const n = c + dy * PW + dx;
        if (x + dx >= 0 && x + dx < PW && n >= 0 && n < inked.length && inked[n]) { inked[n] = 0; stack.push(n); }
      }
    }
    // A scan's black border or gutter shadow hugs the edge and is no stroke of the sheet's.
    if (x1 < 8 || x0 > PW - 9 || y1 < 8 || y0 > PH - 9) continue;
    stroke = Math.max(stroke, (x1 - x0) / PW, (y1 - y0) / PH);
  }
  return { paper, bare: bare / g.length, lines, block: block / solid.length, stroke };
}

/**
 * A page of print (running text, a table of contents, a near-empty title page) kept from a report's scan as if it were a
 * photograph: mostly paper, many lines of small marks, no solid block and no stroke that crosses the sheet as a drawing's
 * frame or a map's outline does. Measured 25 Dec on Teton, Johnstown and St. Francis: text pages 6-52 lines with strokes
 * under 0.8; their drawings and maps 0.82-1.0; photographs on a page have a solid block of 0.18 or more. @param {Buffer|null} g
 */
export function printedPage(g) {
  if (!g) return false;
  const m = pageMeasure(g);
  // Print is on light paper: a night view is mostly "bare" too, but dark (the Mulholland fountain).
  if (m.paper < 140 || m.block >= 0.02 || m.stroke >= 0.8) return false;
  return (m.bare > 0.75 && m.lines >= 12) || (m.bare > 0.97 && m.stroke < 0.5);
}
