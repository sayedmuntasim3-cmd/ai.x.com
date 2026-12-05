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
