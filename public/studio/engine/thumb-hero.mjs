/**
 * The hero thumbnail (BIG-7 PART 2, 5 Dec 2026): ONE true, sharp, dramatic picture fills the frame, its subject
 * box >= 40 % of it (50 % until 18 Dec); 2-4 huge words sit on the subject's EMPTY side on the navy plate, never over the subject;
 * one orange ring on the failure the picture itself shows. No edge-detect drawing, ever.
 *
 * What the top thumbnails of the niche share (docs/research/THUMBNAIL-STYLE.md section 7, 30 outliers looked at):
 * one subject, big and sharp, pushed to one side or the bottom; the words in the clean space it leaves.
 *
 * Pure: boxes and numbers only, so it runs in Node and in the browser. render/thumb-compose.mjs `composeHero`
 * draws what this decides; engine/src/thumbnail-style.mjs `checkThumbnailPlan` fails what breaks the rules.
 */

/** @typedef {{ x0: number, y0: number, x1: number, y1: number }} Box */

/** @param {Box} b */
export const boxArea = (b) => Math.max(0, b.x1 - b.x0) * Math.max(0, b.y1 - b.y0);

/** @param {Box} a @param {Box} b @returns {Box} */
export const boxCut = (a, b) => ({ x0: Math.max(a.x0, b.x0), y0: Math.max(a.y0, b.y0), x1: Math.min(a.x1, b.x1), y1: Math.min(a.y1, b.y1) });

/** @param {Box} a @param {Box} b */
export const boxOverlap = (a, b) => { const c = boxCut(a, b); return c.x1 > c.x0 && c.y1 > c.y0 ? boxArea(c) : 0; };

/**
 * Where the subject is in a picture when nobody has marked it: frequency-tuned saliency (each cell's colour
 * distance from the picture's mean, Achanta 2009) plus edge energy, on a small RGB grid. The box holds the
 * strongest cells (the wreck, the fire), trimmed of the weakest 8 % of salient mass on every side; the peak is
 * the strongest window inside it. Pure.
 * @param {Uint8Array | number[]} rgb w*h*3 bytes @param {number} w @param {number} h
 * @param {Box} [use] only this part counts (a scan's paper border is not the subject)
 * @param {number} [trimShare] salient mass trimmed from each side (0.08; a larger share gives the subject's core)
 * @returns {{ box: Box, peak: { x: number, y: number }, strength: number }} fractions of the picture
 */
export function saliencyBox(rgb, w, h, use, trimShare = 0.08) {
  const n = w * h;
  const inUse = (/** @type {number} */ x, /** @type {number} */ y) => !use || ((x + 0.5) / w >= use.x0 && (x + 0.5) / w <= use.x1 && (y + 0.5) / h >= use.y0 && (y + 0.5) / h <= use.y1);
  let nIn = 0;
  const L = new Float64Array(n), A = new Float64Array(n), B = new Float64Array(n);
  let mL = 0, mA = 0, mB = 0;
  for (let i = 0; i < n; i += 1) {
    const r = rgb[3 * i], g = rgb[3 * i + 1], b = rgb[3 * i + 2];
    // A cheap opponent space (lightness, red-green, yellow-blue): fire and rust stand out of sea and sky.
    L[i] = 0.299 * r + 0.587 * g + 0.114 * b; A[i] = r - g; B[i] = (r + g) / 2 - b;
    if (inUse(i % w, Math.floor(i / w))) { mL += L[i]; mA += A[i]; mB += B[i]; nIn += 1; }
  }
  nIn = Math.max(1, nIn);
  mL /= nIn; mA /= nIn; mB /= nIn;
  const s = new Float64Array(n);
  for (let y = 0; y < h; y += 1) for (let x = 0; x < w; x += 1) {
    const i = y * w + x;
    const dc = Math.hypot(L[i] - mL, (A[i] - mA) * 0.8, (B[i] - mB) * 0.8);
    const gx = x > 0 && x < w - 1 ? L[i + 1] - L[i - 1] : 0;
    const gy = y > 0 && y < h - 1 ? L[i + w] - L[i - w] : 0;
    s[i] = inUse(x, y) ? dc + 0.9 * Math.hypot(gx, gy) : 0;
  }
  // Smooth over a 5x5 window, then keep the cells above mean + 0.35 sd.
  const sm = new Float64Array(n);
  for (let y = 0; y < h; y += 1) for (let x = 0; x < w; x += 1) {
    let t = 0, c = 0;
    for (let dy = -2; dy <= 2; dy += 1) for (let dx = -2; dx <= 2; dx += 1) { const xx = x + dx, yy = y + dy; if (xx >= 0 && yy >= 0 && xx < w && yy < h) { t += s[yy * w + xx]; c += 1; } }
    sm[y * w + x] = t / c;
  }
  let mean = 0; for (const v of sm) mean += v; mean /= n;
  let sd = 0; for (const v of sm) sd += (v - mean) ** 2; sd = Math.sqrt(sd / n);
  const cut = mean + 0.35 * sd;
  const col = new Float64Array(w), row = new Float64Array(h);
  let total = 0;
  for (let y = 0; y < h; y += 1) for (let x = 0; x < w; x += 1) { const v = Math.max(0, sm[y * w + x] - cut); col[x] += v; row[y] += v; total += v; }
  const trim = (/** @type {Float64Array} */ a) => {
    let lo = 0, hi = a.length - 1, acc = 0;
    while (lo < hi && acc + a[lo] < total * trimShare) { acc += a[lo]; lo += 1; }
    acc = 0;
    while (hi > lo && acc + a[hi] < total * trimShare) { acc += a[hi]; hi -= 1; }
    return [lo, hi + 1];
  };
  const [x0, x1] = total > 0 ? trim(col) : [0, w];
  const [y0, y1] = total > 0 ? trim(row) : [0, h];
  let best = -1, px = (x0 + x1) / 2, py = (y0 + y1) / 2;
  for (let y = y0; y < y1; y += 1) for (let x = x0; x < x1; x += 1) if (sm[y * w + x] > best) { best = sm[y * w + x]; px = x + 0.5; py = y + 0.5; }
  return { box: { x0: x0 / w, y0: y0 / h, x1: x1 / w, y1: y1 / h }, peak: { x: px / w, y: py / h }, strength: sd > 0 ? Math.round(((best - mean) / sd) * 100) / 100 : 0 };
}

/**
 * The empty rectangles a frame leaves around its subject box, largest first: the strip left, right, above, below.
 * @param {Box} subject frame px @param {number} W @param {number} H @param {number} [pad]
 * @returns {(Box & { side: string })[]}
 */
export function emptySides(subject, W, H, pad = 24) {
  /** @type {(Box & { side: string })[]} */
  const out = [
    { side: "left", x0: 0, y0: 0, x1: Math.max(0, subject.x0 - pad), y1: H },
    { side: "right", x0: Math.min(W, subject.x1 + pad), y0: 0, x1: W, y1: H },
    { side: "top", x0: 0, y0: 0, x1: W, y1: Math.max(0, subject.y0 - pad) },
    { side: "bottom", x0: 0, y0: Math.min(H, subject.y1 + pad), x1: W, y1: H },
  ];
  return out.filter((b) => boxArea(b) > 0).sort((a, b) => boxArea(b) - boxArea(a));
}

/**
 * The 16:9 crop of a picture that makes its subject the hero: the subject box fills 41-80 % of the frame (about half preferred), at least
 * 80 % of the subject stays in, and the subject is pushed to one side so a strip for the words is left. Searched
 * over sizes and positions; the crop never leaves the picture (nothing is padded or invented). Pure.
 * @param {{ pw: number, ph: number, subject: Box, use?: Box, W?: number, H?: number, minWords?: { w: number, h: number }, minShare?: number }} o
 *   minShare: the least subject share (default 0.52); 0 only to measure how near a refused picture came
 *   subject and use in picture fractions; use is the usable part (a scan's border and label cut away)
 * @returns {{ crop: { x: number, y: number, w: number, h: number }, subject: Box, share: number, kept: number, sourcePx: number, side: (Box & { side: string }) | null } | null}
 */
export function heroCrop(o) {
  const W = o.W ?? 1280, H = o.H ?? 720;
  const use = o.use ?? { x0: 0, y0: 0, x1: 1, y1: 1 };
  const ux0 = use.x0 * o.pw, uy0 = use.y0 * o.ph, ux1 = use.x1 * o.pw, uy1 = use.y1 * o.ph;
  const sb = { x0: o.subject.x0 * o.pw, y0: o.subject.y0 * o.ph, x1: o.subject.x1 * o.pw, y1: o.subject.y1 * o.ph };
  const sArea = boxArea(sb);
  const maxW = Math.min(ux1 - ux0, ((uy1 - uy0) * W) / H);
  const need = o.minWords ?? { w: 330, h: 230 };
  /** @type {ReturnType<typeof heroCrop>} */
  let best = null, bestScore = -Infinity;
  for (let k = 0; k <= 40; k += 1) {
    const cw = maxW * (1 - k * 0.02);
    const ch = (cw * H) / W;
    if (cw < 200) break;
    for (let i = 0; i <= 20; i += 1) for (let j = 0; j <= 20; j += 1) {
      const cx = ux0 + ((ux1 - ux0 - cw) * i) / 20, cy = uy0 + ((uy1 - uy0 - ch) * j) / 20;
      const c = { x0: cx, y0: cy, x1: cx + cw, y1: cy + ch };
      const inBox = boxCut(sb, c);
      if (!(inBox.x1 > inBox.x0 && inBox.y1 > inBox.y0)) continue;
      const kept = boxArea(inBox) / sArea;
      const share = boxArea(inBox) / (cw * ch);
      if (kept < 0.8 || share < (o.minShare ?? 0.52) || share > 0.8) continue;
      const k2 = W / cw;
      const f = { x0: (inBox.x0 - cx) * k2, y0: (inBox.y0 - cy) * k2, x1: (inBox.x1 - cx) * k2, y1: (inBox.y1 - cy) * k2 };
      const side = emptySides(f, W, H).find((b) => b.x1 - b.x0 >= need.w && b.y1 - b.y0 >= need.h) ?? null;
      if (!side) continue;
      // Prefer: real pixels (>= 1280 across, no enlargement), the most subject kept, a share just over half, a wide
      // strip for the words.
      const score = (cw >= W ? 4 : 0) + kept * 3 - Math.abs(share - 0.5) * 2 + (2 * boxArea(side)) / (W * H);
      if (score > bestScore) { bestScore = score; best = { crop: { x: Math.round(cx), y: Math.round(cy), w: Math.round(cw), h: Math.round(ch) }, subject: { x0: Math.round(f.x0), y0: Math.round(f.y0), x1: Math.round(f.x1), y1: Math.round(f.y1) }, share: Math.round(share * 1000) / 10, kept: Math.round(kept * 100) / 100, sourcePx: Math.round(cw), side }; }
    }
  }
  return best;
}

/**
 * Lines and size for the words inside a rectangle: 1-3 lines, as large as fits, never under `minSize`.
 * `widthOf(line)` is the measured ink width of a line at size 1 (the caller renders it). Pure.
 * @param {string} words @param {{ w: number, h: number }} room @param {(line: string) => number} widthOf
 * @param {{ minSize: number, maxSize: number, lineGap?: number, capRatio?: number }} o
 * @returns {{ lines: string[], size: number, w: number, h: number } | null}
 */
export function heroWordsFit(words, room, widthOf, o) {
  const list = String(words ?? "").toUpperCase().split(/\s+/).filter(Boolean);
  if (!list.length) return null;
  const gap = o.lineGap ?? 0.98;
  /** @type {string[][]} */
  const options = [[list.join(" ")]];
  for (let a = 1; a < list.length; a += 1) {
    options.push([list.slice(0, a).join(" "), list.slice(a).join(" ")]);
    for (let b = a + 1; b < list.length; b += 1) options.push([list.slice(0, a).join(" "), list.slice(a, b).join(" "), list.slice(b).join(" ")]);
  }
  /** @type {{ lines: string[], size: number, w: number, h: number } | null} */
  let best = null;
  for (const lines of options) {
    const widest = Math.max(...lines.map((l) => widthOf(l)));
    const byW = room.w / widest;
    // The block's ink height: one cap height, plus a line step for every further line.
    const cap = o.capRatio ?? 0.73;
    const byH = room.h / (cap + (lines.length - 1) * gap);
    const size = Math.floor(Math.min(o.maxSize, byW, byH));
    if (size < o.minSize) continue;
    // Bigger wins; a tie keeps fewer lines.
    if (!best || size > best.size + (lines.length > best.lines.length ? 6 : 0)) best = { lines, size, w: Math.ceil(widest * size), h: Math.ceil((cap + (lines.length - 1) * gap) * size) };
  }
  return best;
}

/**
 * The curated hero pictures of a topic (engine/data/thumb-heroes.json): a person looked at each one and marked
 * the subject box, the usable area and the failure the picture shows. Matched by the bank's topic id or aliases.
 * @param {{ topics: Record<string, { aliases?: string[], heroes: any[] }> }} heroes @param {string} topic
 * @returns {{ id: string, heroes: any[] } | null}
 */
export function heroesFor(heroes, topic) {
  const t = String(topic ?? "").toLowerCase();
  for (const [id, v] of Object.entries(heroes?.topics ?? {})) {
    if (t.includes(id.replace(/-/g, " ")) || (v.aliases ?? []).some((a) => t.includes(String(a).toLowerCase()))) return { id, heroes: v.heroes ?? [] };
  }
  return null;
}

/**
 * The usable part of a scanned print: the paper margin around a report photograph ("Fig. 5.6" sheets) is cut away,
 * found as the outer rows and columns that are near-white and flat. Fractions of the picture. Pure.
 * @param {Uint8Array | number[]} rgb @param {number} w @param {number} h
 * @returns {Box}
 */
export function paperBorder(rgb, w, h) {
  const lum = (/** @type {number} */ i) => 0.299 * rgb[3 * i] + 0.587 * rgb[3 * i + 1] + 0.114 * rgb[3 * i + 2];
  const flatWhite = (/** @type {number[]} */ v) => { const m = v.reduce((s, x) => s + x, 0) / v.length; const sd = Math.sqrt(v.reduce((s, x) => s + (x - m) ** 2, 0) / v.length); return m > 215 && sd < 28; };
  const rowV = (/** @type {number} */ y) => Array.from({ length: w }, (_, x) => lum(y * w + x));
  const colV = (/** @type {number} */ x) => Array.from({ length: h }, (_, y) => lum(y * w + x));
  let y0 = 0, y1 = h, x0 = 0, x1 = w;
  while (y0 < h / 3 && flatWhite(rowV(y0))) y0 += 1;
  while (y1 > (2 * h) / 3 && flatWhite(rowV(y1 - 1))) y1 -= 1;
  while (x0 < w / 3 && flatWhite(colV(x0))) x0 += 1;
  while (x1 > (2 * w) / 3 && flatWhite(colV(x1 - 1))) x1 -= 1;
  // One cell more on each cut side: the scan's soft edge.
  return { x0: (x0 ? x0 + 1 : 0) / w, y0: (y0 ? y0 + 1 : 0) / h, x1: (x1 < w ? x1 - 1 : w) / w, y1: (y1 < h ? y1 - 1 : h) / h };
}
