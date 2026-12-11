/**
 * Near-blank picture guard (agent exam, the eyes' picks). In the newest Hyatt film 9 of 59 picture shots were a
 * crop of an empty grey page (a corner of an NBS report), which the eyes accepted because the page IS the right
 * document. A viewer sees nothing for 3 to 8 seconds. This measures a frame in code: mean absolute gradient of a
 * greyscale image (edge energy). Cards (designed graphics) are exempt: a big number on a flat colour is meant.
 * Pure: pass a greyscale pixel array; no files, no network.
 */

/** Edge energy below this on a non-card shot means the picture shows (almost) nothing. Measured: blank crops 0.42 to 1.82, real drawings and photos 3.0 and up (Hyatt run 48670780051). */
export const BLANK_EDGE = 2.0;

/**
 * Mean absolute horizontal plus vertical gradient of a greyscale image, on any scale (the Hyatt numbers were measured at 320 px wide).
 * @param {ArrayLike<number>} gray row-major pixels 0-255 @param {number} width @param {number} height
 */
export function edgeEnergy(gray, width, height) {
  if (width < 2 || height < 2 || gray.length < width * height) return 0;
  let gx = 0, gy = 0;
  for (let y = 0; y < height; y++) for (let x = 0; x < width; x++) {
    const v = gray[y * width + x];
    if (x + 1 < width) gx += Math.abs(gray[y * width + x + 1] - v);
    if (y + 1 < height) gy += Math.abs(gray[(y + 1) * width + x] - v);
  }
  return gx / ((width - 1) * height) + gy / (width * (height - 1));
}

/** @param {number} edge @param {string} [type] the shot's type ("card" is exempt) */
export const isNearBlank = (edge, type = "clip") => type !== "card" && Number.isFinite(edge) && edge < BLANK_EDGE;
