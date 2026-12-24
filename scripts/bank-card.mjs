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
