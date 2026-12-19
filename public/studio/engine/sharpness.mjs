/**
 * Sharpness measurement (BIG-7 Part 3): Laplacian variance of a grayscale image.
 * Higher = sharper. Pure: runs in browser (after canvas getImageData) and Node.
 *
 * @typedef {{ width: number, height: number, gray: Float32Array | Uint8Array | number[] }} GrayImage
 */

/**
 * Convert RGBA pixels to a grayscale array (luminance).
 * @param {Uint8ClampedArray | number[]} rgba @param {number} width @param {number} height
 * @returns {Float32Array}
 */
export function toGrayscale(rgba, width, height) {
  const out = new Float32Array(width * height);
  for (let i = 0; i < width * height; i += 1) {
    const r = rgba[i * 4], g = rgba[i * 4 + 1], b = rgba[i * 4 + 2];
    out[i] = 0.299 * r + 0.587 * g + 0.114 * b;
  }
  return out;
}

/**
 * Laplacian variance of a grayscale image. A standard sharpness metric: the
 * variance of the Laplacian response. Higher means more edges, i.e. sharper.
 * @param {GrayImage} img
 * @returns {number}
 */
export function laplacianVariance(img) {
  const { width: w, height: h, gray } = img;
  if (w < 3 || h < 3) return 0;
  let sum = 0, sumSq = 0, n = 0;
  for (let y = 1; y < h - 1; y += 1) {
    for (let x = 1; x < w - 1; x += 1) {
      const i = y * w + x;
      const lap = 4 * gray[i] - gray[i - 1] - gray[i + 1] - gray[i - w] - gray[i + w];
      sum += lap;
      sumSq += lap * lap;
      n += 1;
    }
  }
  if (!n) return 0;
  const mean = sum / n;
  return (sumSq / n) - (mean * mean);
}

/**
 * Measure sharpness before/after an upscale or enhancement.
 * @param {GrayImage} before @param {GrayImage} after
 * @returns {{ before: number, after: number, ratio: number, improved: boolean }}
 */
export function sharpnessDelta(before, after) {
  const b = laplacianVariance(before);
  const a = laplacianVariance(after);
  return { before: Math.round(b * 100) / 100, after: Math.round(a * 100) / 100, ratio: b > 0 ? Math.round((a / b) * 100) / 100 : 0, improved: a > b };
}

/**
 * Box 12 (BIG-7 Part 1): the sharpness of a picture's 256 px thumbnail (Laplacian variance, measured in
 * render/asset-rank/rank.py) on a 0-1 scale: variance 10 and below is 0 (a smear), 1000 and above is 1.
 * Calibrated on the repo's own fixtures: the oil-rig fire photo is 289 (0.73), the same photo blurred by 2 px is 19 (0.15).
 * @param {number | null | undefined} variance @returns {number | null} null when the picture was not measured
 */
export function sharpScore(variance) {
  const v = Number(variance);
  if (variance === null || variance === undefined || !Number.isFinite(v) || v < 0) return null;
  return Math.round(Math.min(1, Math.max(0, (Math.log10(v + 1) - 1) / 2)) * 1000) / 1000;
}

/** How much total a picture loses per 1.0 of sharpness it is behind a sharper picture of the same subject (CLIP relevance 0.05 = 0.5). */
export const SOFT_PENALTY = 1.5;
/** Two pictures are "the same subject" when their CLIP relevance to the shot is this close. */
export const SAME_SUBJECT = 0.04;

/**
 * A soft picture loses to a sharp one of the same subject: each candidate is set back by SOFT_PENALTY times how far its
 * sharpness is behind the sharpest candidate of about the same relevance. An unmeasured picture is never penalised and
 * never rewarded. Pure.
 * @param {{ id: string, relevance: number | null, sharp: number | null, kind?: string | null }[]} cands
 * @returns {Map<string, number>} id -> points to subtract (only entries above 0)
 */
export function softPenalties(cands) {
  /** @type {Map<string, number>} */
  const out = new Map();
  for (const c of cands) {
    if (c.sharp === null || c.relevance === null) continue;
    // A video is measured on its poster frame and a still on the picture itself: the two are not the same measure (test film
    // 28: drone videos were "soft" next to photographs of other lighthouses), so a candidate is compared only with its own kind.
    // rerank.mjs passes three kinds: video, archive (an old scan or print is soft by nature) and other stills (test film 29).
    const best = cands.filter((d) => d.sharp !== null && d.relevance !== null && (d.kind ?? null) === (c.kind ?? null) && Math.abs(/** @type {number} */ (d.relevance) - /** @type {number} */ (c.relevance)) <= SAME_SUBJECT).reduce((m, d) => Math.max(m, /** @type {number} */ (d.sharp)), 0);
    const behind = best - c.sharp;
    if (behind > 0.05) out.set(c.id, Math.round(SOFT_PENALTY * behind * 1000) / 1000);
  }
  return out;
}
