/**
 * The photograph on a scanned report page. An archive report's figure is a whole page: paper, one or two photographs, their captions and a
 * page number. Shown as it is, the film moved over the paper: blank white frames and half a caption in the Hyatt film (run 53015388370,
 * SC0033-3, SC0029-2). The asset is named after the page's first figure (engine/src/archive-report.mjs djvuFigurePages), so the first
 * photograph from the top is the one meant. A page of lines (a plan, a detail drawing) has no photograph and is left whole. Pure.
 */

/** A scanned page of a report, by its own page address. @param {any} v */
export const isReportPage = (v) => /^https?:\/\/(?:www\.)?archive\.org\/details\/[^/]+\/page\/n\d+/i.test(String(v?.sourcePageUrl ?? ""));

const CELLS = 96;

/**
 * @param {Uint8Array | number[]} gray @param {number} w @param {number} h
 * @returns {{ x: number, y: number, w: number, h: number }[]} the page's photographs from the top, as fractions of the page
 */
export function pagePhotos(gray, w, h) {
  const cols = Math.min(CELLS, w), rows = Math.max(1, Math.round((cols * h) / w));
  // The paper: the brightest common tone of the page.
  const hist = new Array(256).fill(0);
  for (let i = 0; i < w * h; i += 1) hist[Math.round(Number(gray[i]))] += 1;
  let paper = 255, seen = 0;
  while (paper > 0 && seen < 0.12 * w * h) { seen += hist[paper]; paper -= 1; }
  if (paper < 170) return [];
  // A cell of a photograph is mostly ink; a line of type or a drawing's stroke fills a small part of its cell.
  const cell = new Uint8Array(cols * rows);
  for (let r = 0; r < rows; r += 1) for (let c = 0; c < cols; c += 1) {
    const x0 = Math.floor((c * w) / cols), x1 = Math.max(x0 + 1, Math.floor(((c + 1) * w) / cols)), y0 = Math.floor((r * h) / rows), y1 = Math.max(y0 + 1, Math.floor(((r + 1) * h) / rows));
    let dark = 0;
    for (let y = y0; y < y1; y += 1) for (let x = x0; x < x1; x += 1) if (Number(gray[y * w + x]) < paper - 30) dark += 1;
    cell[r * cols + c] = dark / ((x1 - x0) * (y1 - y0)) > 0.6 ? 1 : 0;
  }
  // Cells within two of each other are one picture (a bright sky or a white wall inside it).
  const done = new Uint8Array(cols * rows), out = [];
  for (let s = 0; s < cell.length; s += 1) {
    if (!cell[s] || done[s]) continue;
    let a = cols, b = 0, t = rows, u = 0, n = 0;
    const stack = [s]; done[s] = 1;
    while (stack.length) {
      const i = /** @type {number} */ (stack.pop()), c = i % cols, r = (i - c) / cols;
      n += 1; a = Math.min(a, c); b = Math.max(b, c); t = Math.min(t, r); u = Math.max(u, r);
      for (let dr = -2; dr <= 2; dr += 1) for (let dc = -2; dc <= 2; dc += 1) {
        const c2 = c + dc, r2 = r + dr, j = r2 * cols + c2;
        if (c2 >= 0 && c2 < cols && r2 >= 0 && r2 < rows && cell[j] && !done[j]) { done[j] = 1; stack.push(j); }
      }
    }
    const bw = b - a + 1, bh = u - t + 1;
    if (bw * bh < 0.05 * cols * rows || bh < 0.09 * rows || bw < 0.25 * cols || n < 0.35 * bw * bh) continue;
    out.push({ x: a / cols, y: t / rows, w: bw / cols, h: bh / rows });
  }
  return out.sort((p, q) => p.y - q.y);
}

/** The photograph a report page is shown for, or null: no photograph found, or the picture already fills the page. @param {Uint8Array | number[]} gray @param {number} w @param {number} h */
export function pagePhoto(gray, w, h) {
  const [first] = pagePhotos(gray, w, h);
  if (!first || first.w > 0.9) return null; // no paper at the sides: the picture is the page
  // Half a cell in on every side: the scan's soft edge.
  const m = 0.5 / CELLS;
  return { x: first.x + m, y: first.y + m, w: first.w - 2 * m, h: first.h - 2 * m };
}

/** Whether a framing already sits on the photograph, for the most part. @param {{ x: number, y: number, w: number, h: number }} crop @param {{ x: number, y: number, w: number, h: number }} photo */
export function onPhoto(crop, photo) {
  const over = (/** @type {number} */ a, /** @type {number} */ aw, /** @type {number} */ b, /** @type {number} */ bw) => Math.max(0, Math.min(a + aw, b + bw) - Math.max(a, b));
  return over(crop.x, crop.w, photo.x, photo.w) * over(crop.y, crop.h, photo.y, photo.h) >= 0.85 * crop.w * crop.h;
}
