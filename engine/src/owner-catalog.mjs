/**
 * The catalog of the owner's Drive library (scripts/library-catalog.mjs): what each file shows in plain words, its grade and whether a
 * film may use it. Pure (browser + Node). A film reads it so that a blurry picture, one with writing over it, or a copy of another is
 * never offered, and so the description our eyes wrote once stands in for asking them again at film time.
 */
import { categorize } from "./owner-category.mjs";

/** Below this grade (1-10) a file is not offered: measured sharpness, light, writing and look together. */
export const GRADE_FLOOR = 4.5;
/** How much a grade point is worth against nearness to the line (cosine): a 9 over a 5 is worth a step of 0.02. */
export const GRADE_WEIGHT = 0.005;

/** @param {any} catalog @returns {Map<string, any>} */
export function catalogById(catalog) {
  return new Map((catalog?.items ?? []).map((/** @type {any} */ f) => [f.id, f]));
}

/**
 * The index rows a film may use, each with the catalog's caption and grade. A file the catalog never saw stays as it was (the index
 * route still checks it with the eyes); one it saw and refused is dropped.
 * @param {any[]} rows @param {Map<string, any>} byId @returns {{ rows: any[], refused: number, known: number }}
 */
export function withCatalog(rows, byId) {
  let refused = 0, known = 0;
  const out = [];
  for (const r of rows) {
    const f = byId.get(r.id);
    if (!f) { out.push(r); continue; }
    known += 1;
    if (!f.usable || f.duplicateOf || (f.grade ?? 0) < GRADE_FLOOR || f.mark) { refused += 1; continue; }
    // Its place in the category tree (engine/src/owner-category.mjs): the line's own category is checked against it.
    const c = categorize({ ...f, video: r.video });
    out.push({ ...r, caption: f.caption ?? "", grade: f.grade ?? null, seconds: f.seconds ?? null, motion: f.motion ?? null, category: c.category, domain: c.domain, state: c.state, era: c.era });
  }
  return { rows: out, refused, known };
}

/** @param {{ sim: number, video?: boolean, row?: { grade?: number | null } }} h @param {number} clipBonus */
export const rankScore = (h, clipBonus) => h.sim + (h.video ? clipBonus : 0) + (h.row?.grade != null ? (h.row.grade - 6) * GRADE_WEIGHT : 0);
