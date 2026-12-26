// Two things a bank must not hold: one photograph twice (two archives scan it, so the files differ), and a print shown
// with its mount around it. Both are read from the pixels (ffmpeg decodes, the rest is plain arithmetic).
// Measured on the live banks of 25 Dec 2026 (St. Francis, Johnstown, Teton, Old River): the same photograph from two
// scans scored 0.79 to 1.00, two different photographs 0.76 at most.
import { execFile } from "node:child_process";
import { join } from "node:path";

export const SAME_PICTURE = 0.78;
/** Only pairs this alike at a glance are compared finely. */
const GLANCE = 0.75;
const FINE_PAIRS = 1500;

/** A picture file as { w, h, data } of RGB bytes, its longer side at most `side`; null when it cannot be read. */
export function pixels(source, width, height, side, ffmpeg = "ffmpeg") {
  if (!width || !height) return Promise.resolve(null);
  const k = Math.min(1, side / Math.max(width, height)), w = Math.max(8, Math.round(width * k)), h = Math.max(8, Math.round(height * k));
  const piped = typeof source !== "string";
  return new Promise((resolve) => {
    const child = execFile(ffmpeg, ["-v", "error", "-i", piped ? "pipe:0" : source, "-frames:v", "1", "-vf", `scale=${w}:${h}`, "-pix_fmt", "rgb24", "-f", "rawvideo", "pipe:1"],
      { encoding: "buffer", maxBuffer: 1 << 23, timeout: 60_000 }, (error, out) => resolve(!error && out.length === w * h * 3 ? { w, h, data: out } : null));
    child.stdin?.on("error", () => {});
    if (piped) child.stdin?.end(source);
  });
}

const median = (values) => values.sort((a, b) => a - b)[values.length >> 1] ?? 0;

/**
 * The photograph inside a mount, as [x0, y0, x1, y1] fractions, or null when the picture has no mount. A mount is one
 * flat colour on all four sides of a smaller picture, at least 4% wide everywhere. @param {{w:number,h:number,data:Uint8Array}} p (longer side about 240)
 */
export function mountBox(p) {
  const { w, h, data } = p, short = Math.min(w, h), k = Math.floor(short * 0.07), band = Math.max(3, Math.floor(short * 0.025)), edge = Math.floor(short * 0.035);
  const ring = [];
  for (let y = 0; y < h; y += 1) for (let x = 0; x < w; x += 1) {
    if ((y >= k && y < k + band) || (y >= h - k - band && y < h - k) || (x >= k && x < k + band) || (x >= w - k - band && x < w - k)) ring.push((y * w + x) * 3);
  }
  const mount = [0, 1, 2].map((c) => median(ring.map((i) => data[i + c])));
  const far = (i) => Math.max(Math.abs(data[i] - mount[0]), Math.abs(data[i + 1] - mount[1]), Math.abs(data[i + 2] - mount[2]));
  if (ring.filter((i) => far(i) <= 24).length < ring.length * 0.82) return null;
  // The outermost strip (the scanner's own background) counts as mount.
  const inked = (x, y) => x >= edge && x < w - edge && y >= edge && y < h - edge && far((y * w + x) * 3) > 20;
  const longest = (n, isPicture) => {
    let best = [0, 0], from = -1;
    for (let i = 0; i <= n; i += 1) {
      const on = i < n && isPicture(i);
      if (on && from < 0) from = i;
      if (!on && from >= 0) { if (i - from > best[1] - best[0]) best = [from, i]; from = -1; }
    }
    return best;
  };
  const share = (from, to, test) => { let n = 0; for (let i = from; i < to; i += 1) if (test(i)) n += 1; return n / Math.max(1, to - from); };
  const [x0, x1] = longest(w, (x) => share(Math.floor(h * 0.3), Math.floor(h * 0.7), (y) => inked(x, y)) > 0.5);
  if (x1 - x0 < w * 0.4) return null;
  const [y0, y1] = longest(h, (y) => share(x0, x1, (x) => inked(x, y)) > 0.55);
  if (y1 - y0 < h * 0.4) return null;
  const box = [x0 / w, y0 / h, x1 / w, y1 / h], area = (box[2] - box[0]) * (box[3] - box[1]);
  if (area <= 0.25 || area >= 0.85 || Math.min(box[0], box[1], 1 - box[2], 1 - box[3]) < 0.04) return null;
  let flat = 0, outside = 0;
  for (let y = edge; y < h - edge; y += 1) for (let x = edge; x < w - edge; x += 1) {
    if (x >= x0 && x < x1 && y >= y0 && y < y1) continue;
    outside += 1;
    if (!inked(x, y)) flat += 1;
  }
  return flat >= outside * 0.88 ? box : null;
}

/** Grey levels of a picture with its flat borders cut off, and their running sums (for quick area averages). */
function greyOf(p) {
  const { w, h, data } = p;
  const g = new Float32Array(w * h);
  for (let i = 0; i < w * h; i += 1) g[i] = 0.299 * data[i * 3] + 0.587 * data[i * 3 + 1] + 0.114 * data[i * 3 + 2];
  const busy = (n, m, at) => {
    const out = [];
    for (let i = 0; i < n; i += 1) {
      let sum = 0, squares = 0;
      for (let j = 0; j < m; j += 1) { const v = at(i, j); sum += v; squares += v * v; }
      if (Math.sqrt(Math.max(0, squares / m - (sum / m) ** 2)) > 14) out.push(i);
    }
    return out;
  };
  const rows = busy(h, w, (y, x) => g[y * w + x]), cols = busy(w, h, (x, y) => g[y * w + x]);
  const [y0, y1, x0, x1] = rows.length > 8 && cols.length > 8 ? [rows[0], rows.at(-1) + 1, cols[0], cols.at(-1) + 1] : [0, h, 0, w];
  const sums = new Float64Array((w + 1) * (h + 1));
  for (let y = 0; y < h; y += 1) for (let x = 0; x < w; x += 1) sums[(y + 1) * (w + 1) + x + 1] = g[y * w + x] + sums[y * (w + 1) + x + 1] + sums[(y + 1) * (w + 1) + x] - sums[y * (w + 1) + x];
  return { w, sums, x0, y0, width: x1 - x0, height: y1 - y0 };
}

/** The window [a, b, c, d] (fractions of the trimmed picture) as n x n area averages. */
function sample(g, box, n) {
  const out = new Float32Array(n * n);
  const read = (x, y) => {
    const ix = Math.min(Math.floor(x), g.w - 1), iy = Math.floor(y), fx = x - ix, fy = y - iy, W = g.w + 1;
    const at = (i, j) => g.sums[Math.min(j, g.sums.length / W - 1) * W + i];
    return (at(ix, iy) * (1 - fx) + at(ix + 1, iy) * fx) * (1 - fy) + (at(ix, iy + 1) * (1 - fx) + at(ix + 1, iy + 1) * fx) * fy;
  };
  const left = g.x0 + box[0] * g.width, top = g.y0 + box[1] * g.height;
  const dx = ((box[2] - box[0]) * g.width) / n, dy = ((box[3] - box[1]) * g.height) / n;
  for (let y = 0; y < n; y += 1) for (let x = 0; x < n; x += 1) {
    const a = left + x * dx, b = top + y * dy;
    out[y * n + x] = (read(a + dx, b + dy) - read(a, b + dy) - read(a + dx, b) + read(a, b)) / (dx * dy);
  }
  return out;
}

/** Mean taken out, length made 1: the dot product of two such is their correlation. */
function unit(v) {
  let mean = 0;
  for (const x of v) mean += x;
  mean /= v.length;
  let norm = 0;
  for (let i = 0; i < v.length; i += 1) { v[i] -= mean; norm += v[i] * v[i]; }
  norm = Math.sqrt(norm);
  if (norm) for (let i = 0; i < v.length; i += 1) v[i] /= norm;
  return v;
}
const dot = (a, b) => { let s = 0; for (let i = 0; i < a.length; i += 1) s += a[i] * b[i]; return s; };

const FULL = [0, 0, 1, 1];
const GLANCE_WINDOWS = [1, 0.93, 0.86, 0.79].flatMap((sx) => [1, 0.93, 0.86, 0.79].flatMap((sy) => [0, 0.5, 1].flatMap((ox) => [0, 0.5, 1].map((oy) => [(1 - sx) * ox, (1 - sy) * oy, (1 - sx) * ox + sx, (1 - sy) * oy + sy]))));

/** n x n with the slow light and shade taken out (a box an eighth of the side), so that lines and edges are compared, not tones. */
function detail(g, box, n) {
  const r = n >> 4, v = sample(g, box, n), m = 3, W = n + 2 * r + 1, side = 2 * r + 1;
  const sums = new Float64Array(W * W);
  const at = (i) => Math.min(n - 1, Math.max(0, i - r));
  for (let y = 0; y < n + 2 * r; y += 1) for (let x = 0; x < n + 2 * r; x += 1) sums[(y + 1) * W + x + 1] = v[at(y) * n + at(x)] + sums[y * W + x + 1] + sums[(y + 1) * W + x] - sums[y * W + x];
  const out = new Float32Array((n - 2 * m) * (n - 2 * m));
  for (let y = m; y < n - m; y += 1) for (let x = m; x < n - m; x += 1) {
    const mean = (sums[(y + side) * W + x + side] - sums[y * W + x + side] - sums[(y + side) * W + x] + sums[y * W + x]) / (side * side);
    out[(y - m) * (n - 2 * m) + x - m] = v[y * n + x] - mean;
  }
  return unit(out);
}

const MIDDLE = [0.06, 0.06, 0.94, 0.94];
const STARTS = [0.95, 0.88, 0.8, 0.72, 0.62].flatMap((s) => [0.42, 0.46, 0.5, 0.54, 0.58].flatMap((cx) => [0.42, 0.46, 0.5, 0.54, 0.58]
  .filter((cy) => s / 2 <= Math.min(cx, 1 - cx, cy, 1 - cy) + 0.001).map((cy) => [cx - s / 2, cy - s / 2, cx + s / 2, cy + s / 2])));

/** The window moved and sized, side by side, until nothing gains. */
function climb(a, target, n, box, steps) {
  let score = dot(detail(a, box, n), target);
  for (const step of steps) {
    for (let moved = true; moved;) {
      moved = false;
      for (let side = 0; side < 4; side += 1) for (const d of [step, -step]) {
        const next = [...box];
        next[side] = Math.min(1, Math.max(0, next[side] + d));
        if (next[2] - next[0] < 0.3 || next[3] - next[1] < 0.3) continue;
        const v = dot(detail(a, next, n), target);
        if (v > score + 1e-6) { score = v; box = next; moved = true; }
      }
    }
  }
  return [score, box];
}

/** The best correlation of a window of `a` with the middle of `b`: found roughly at 48 pixels, finished at 96. */
function matchFine(a, b) {
  const rough = detail(b, MIDDLE, 48), fine = detail(b, MIDDLE, 96);
  const starts = STARTS.map((box) => [dot(detail(a, box, 48), rough), box]).sort((x, y) => y[0] - x[0]).slice(0, 4);
  let top = 0;
  for (const [, start] of starts) {
    const [near, box] = climb(a, rough, 48, start, [0.04, 0.02]);
    if (near < 0.35) continue;
    top = Math.max(top, climb(a, fine, 96, box, [0.02, 0.01, 0.005])[0]);
    if (top >= SAME_PICTURE) break;
  }
  return top;
}

/** The pairs [i, j] of decoded pictures that are one photograph. @param {({w:number,h:number,data:Uint8Array}|null)[]} pictures */
export function samePairs(pictures) {
  const G = pictures.map((p) => (p ? greyOf(p) : null));
  const whole = G.map((g) => (g ? unit(sample(g, FULL, 32)) : null));
  const windows = G.map((g) => (g ? GLANCE_WINDOWS.map((box) => unit(sample(g, box, 32))) : null));
  const alike = [];
  for (let i = 0; i < G.length; i += 1) for (let j = i + 1; j < G.length; j += 1) {
    if (!G[i] || !G[j]) continue;
    let best = 0;
    for (const v of windows[i]) best = Math.max(best, dot(v, whole[j]));
    for (const v of windows[j]) best = Math.max(best, dot(v, whole[i]));
    if (best > GLANCE) alike.push([best, i, j]);
  }
  return alike.sort((a, b) => b[0] - a[0]).slice(0, FINE_PAIRS)
    .filter(([, i, j]) => matchFine(G[i], G[j]) >= SAME_PICTURE || matchFine(G[j], G[i]) >= SAME_PICTURE)
    .map(([, i, j]) => [i, j]);
}

/**
 * The kept rows with each photograph once: of two scans of one, the larger stays. Footage, the owner's own files and
 * rows whose file is not here are left as they are. @param {any[]} rows @param {string} dir
 */
export async function largestOfEach(rows, dir) {
  const photos = rows.filter((r) => r.file && r.kind !== "footage" && r.library !== "owner");
  const size = (r) => (Number(r.width) || 0) * (Number(r.height) || 0);
  const ordered = [...photos].sort((a, b) => size(b) - size(a));
  const pictures = [];
  for (const r of ordered) pictures.push(await pixels(join(dir, r.file), r.width, r.height, 480));
  // Scans of one photograph join into one group (a scan may match only through another); the first, the largest, stays.
  const group = ordered.map((_, i) => i);
  const of = (i) => (group[i] === i ? i : (group[i] = of(group[i])));
  for (const [i, j] of samePairs(pictures)) group[Math.max(of(i), of(j))] = Math.min(of(i), of(j));
  const gone = new Set(ordered.filter((_, i) => of(i) !== i));
  return rows.filter((r) => !gone.has(r));
}
