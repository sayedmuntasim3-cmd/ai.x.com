/**
 * W13 visual editor: documents and visual variety. Pure (browser + Node): no disk, no network.
 *
 * Hyatt film: ~20 full pages of report text and only ~35-40 distinct pictures. Viewers leave on a wall of text.
 * This pass runs on the finished timeline segments (`video`) and the per-picture facts the caller measured
 * (`facts`, url -> { width, height, textHeavy, figure?, lines? }, see local/doc-probe.mjs):
 *   1. Document treatment: a text-heavy picture is never shown whole. A figure on the page is cropped to;
 *      otherwise the line that matches the narration is cropped to (a band, paper frame, highlighted);
 *      at most DOC_RULE.maxSeconds long, at most one document moment per DOC_RULE.gapSeconds.
 *   2. Variety: no picture twice inside 60 s; a big photo returns in a different framing (wide / medium / close detail)
 *      instead of the same crop; no more than 2 shots in a row of one kind.
 * A segment this pass cannot fix honestly (nothing else to show) is listed in `needSwap`, never hidden.
 * Crops are fractions of the picture: { x, y, w, h } in 0..1 (render/render-film.mjs reads `v.crop`).
 * It does not touch cards (Pack D) or camera motion (W8).
 */

import { REPEAT_RULE } from "./footage-variety.mjs";

export const DOC_RULE = Object.freeze({ maxSeconds: 4, gapSeconds: 45 });
export const VARIETY_RULE = Object.freeze({ repeatSeconds: REPEAT_RULE.windowSeconds, maxRun: 2, minWidthForCrops: 1400, reframeWithinWindow: false });
/** The gate numbers (what a film must measure). */
export const GATE = Object.freeze({ fullTextPages: 0, maxRun: 2, repeatWithin60: 0 });

/** Framings of one big photo: wide is the whole picture, then a medium and two close details. */
export const FRAMINGS = Object.freeze([
  { name: "wide", crop: null },
  { name: "medium", crop: { x: 0.14, y: 0.12, w: 0.72, h: 0.72 } },
  { name: "detail-left", crop: { x: 0.04, y: 0.3, w: 0.46, h: 0.46 } },
  { name: "detail-right", crop: { x: 0.5, y: 0.2, w: 0.46, h: 0.46 } },
]);

/** @param {any} v @param {Record<string, any>} facts @returns {"document" | "photo" | "footage" | "graphic" | "map" | "black"} */
export function kindOf(v, facts) {
  if (v?.type === "black") return "black";
  if (v?.map) return "map";
  if (v?.type === "card" || v?.graphic || v?.chart || v?.kit) return "graphic";
  if (v?.url && facts?.[v.url]?.textHeavy && !v.crop) return "document";
  return v?.still ? "photo" : "footage";
}

const clamp01 = (/** @type {number} */ n) => Math.min(1, Math.max(0, n));
/** @param {{ x: number, y: number, w: number, h: number }} b */
const box = (b) => ({ x: clamp01(b.x), y: clamp01(b.y), w: Math.min(1 - clamp01(b.x), Math.max(0.15, b.w)), h: Math.min(1 - clamp01(b.y), Math.max(0.12, b.h)) });
const words = (/** @type {string} */ s) => String(s ?? "").toLowerCase().match(/[a-z0-9]{3,}/g) ?? [];

/**
 * The OCR line that shares the most words with the narration of the shot. @param {{ text: string, box: any }[]} lines @param {string} narration
 */
export function matchLine(lines, narration) {
  const want = new Set(words(narration));
  let best = null, score = 0;
  for (const l of lines ?? []) { const s = words(l.text).filter((w) => want.has(w)).length; if (s > score) { score = s; best = l; } }
  return best;
}

/**
 * What to show instead of the full page: the figure, else the matching line (a band), else a middle band.
 * @param {any} fact @param {string} narration
 * @returns {{ crop: any, how: "figure" | "line" | "band", highlight?: string }}
 */
export function documentCrop(fact, narration) {
  if (fact?.figure) return { crop: box(fact.figure), how: "figure" };
  const l = matchLine(fact?.lines ?? [], narration);
  if (l?.box) { const b = l.box; return { crop: box({ x: 0.05, y: b.y - 0.08, w: 0.9, h: Math.max(b.h, 0.04) + 0.16 }), how: "line", highlight: l.text }; }
  return { crop: box({ x: 0.06, y: 0.3, w: 0.88, h: 0.28 }), how: "band" };
}

/**
 * @param {any[]} video @param {{ facts?: Record<string, any>, narrationAt?: (start: number, end: number) => string }} [o]
 * @returns {{ video: any[], needSwap: string[], changes: { id: string, what: string }[] }}
 */
export function editVisuals(video, o = {}) {
  const facts = o.facts ?? {};
  const narrationAt = o.narrationAt ?? (() => "");
  const out = (video ?? []).map((v) => ({ ...v }));
  /** @type {string[]} */ const needSwap = [];
  /** @type {{ id: string, what: string }[]} */ const changes = [];
  let lastDoc = -Infinity;
  /** @type {any[][]} */ const splits = [];
  // 1. documents
  for (const v of out) {
    if (v.smallDocument || kindOf(v, facts) !== "document") continue; // a small event figure is already framed on a page behind it
    const f = facts[v.url];
    const c = documentCrop(f, narrationAt(v.start, v.end));
    if (c.how === "band" && c.crop && Number(v.start) - lastDoc < DOC_RULE.gapSeconds) { needSwap.push(String(v.id)); continue; }
    const figure = c.how === "figure";
    if (!figure && Number(v.start) - lastDoc < DOC_RULE.gapSeconds) { needSwap.push(String(v.id)); continue; }
    v.crop = c.crop; v.docMoment = !figure;
    if (!figure) { v.frame = "print"; v.style = "paper"; if (c.highlight) v.highlight = c.highlight; v.motion = "push"; lastDoc = Number(v.start); }
    changes.push({ id: String(v.id), what: `document -> ${c.how}` });
    // The 4 s cap: the page shows for DOC_RULE.maxSeconds; the rest of the shot is a new shot that must get another picture
    // (needSwap). Until it does it keeps the same crop, so no full page is ever shown.
    const dur = Number(v.end) - Number(v.start);
    if (!figure && dur > DOC_RULE.maxSeconds + 0.4 && Number(v.frames) > 1) {
      const keep = Math.max(1, Math.round((Number(v.frames) * DOC_RULE.maxSeconds) / dur));
      const rest = { ...v, id: `${v.id}.r`, start: Number(v.start) + DOC_RULE.maxSeconds, frames: Number(v.frames) - keep, docMoment: false, held: true };
      delete rest.highlight; delete rest.transition; delete rest.fadeIn; delete rest.chapterTitle; delete rest.punchIns; delete rest.shakes;
      v.end = rest.start; v.frames = keep; delete v.fadeOut;
      splits.push([v, rest]);
      needSwap.push(String(rest.id));
    }
  }
  for (const [v, rest] of splits) out.splice(out.indexOf(v) + 1, 0, rest);
  // 2. repeats: a returning picture gets a different framing (big photos), else it must be swapped
  /** @type {Map<string, { at: number, used: Set<string> }>} */ const seen = new Map();
  let before = /** @type {any} */ (null);
  for (const v of out) {
    const lastShot = before; before = v;
    if (!v.url || v.type === "card" || v.smallDocument) continue;
    const key = String(v.url);
    const fact = facts[key] ?? {};
    const mine = v.crop ? "crop:" + JSON.stringify(v.crop) : "wide";
    const prev = seen.get(key);
    // A part of one held picture (render/split: the beats of a long still): it is the same picture on purpose, so it is never swapped;
    // a big photograph takes the next framing nobody used yet, a document keeps the crop of the line spoken in its own seconds.
    if (v.contiguous && lastShot && String(lastShot.url) === key) {
      const big = Number(fact.width) >= VARIETY_RULE.minWidthForCrops && !fact.textHeavy;
      if (big && prev) { const free = FRAMINGS.find((f) => f.crop && !prev.used.has("crop:" + JSON.stringify(f.crop))); if (free?.crop) { v.crop = { ...free.crop }; v.framing = free.name; prev.used.add("crop:" + JSON.stringify(v.crop)); changes.push({ id: String(v.id), what: `beat framing ${free.name}` }); } }
      if (prev) prev.at = Number(v.start);
      continue;
    }
    if (prev && Number(v.start) - prev.at < VARIETY_RULE.repeatSeconds) {
      // Owner (13 Dec 2026): the same picture does not come back inside the window, not even in a new crop; the shot is swapped.
      const big = VARIETY_RULE.reframeWithinWindow && Number(fact.width) >= VARIETY_RULE.minWidthForCrops && !fact.textHeavy;
      const free = big ? FRAMINGS.find((f) => !prev.used.has(f.crop ? "crop:" + JSON.stringify(f.crop) : "wide")) : null;
      if (free?.crop) { v.crop = { ...free.crop }; v.framing = free.name; prev.used.add("crop:" + JSON.stringify(v.crop)); changes.push({ id: String(v.id), what: `reframed ${free.name}` }); }
      else needSwap.push(String(v.id));
      prev.at = Number(v.start);
    } else seen.set(key, { at: Number(v.start), used: new Set([mine]) });
  }
  return { video: out, needSwap: [...new Set(needSwap)], changes };
}

/**
 * Shots that break the 'no more than 2 in a row of one kind' rule: the 3rd, 4th ... of a run. Cards, maps and graphics are never listed
 * (the picture choice only swaps real pictures; the card share is another module's rule).
 * @param {any[]} video @param {Record<string, any>} [facts] @returns {string[]}
 */
export function runExcess(video, facts = {}) {
  /** @type {string[]} */ const ids = [];
  let run = 0, prev = "";
  for (const v of video ?? []) {
    if (!v || v.type === "black") continue;
    // The parts of one held picture are one picture to the viewer: they neither count in a run nor are they swapped.
    if (v.contiguous) continue;
    const k = kindOf(v, facts);
    run = k === prev ? run + 1 : 1; prev = k;
    if (run > GATE.maxRun && (k === "photo" || k === "footage")) ids.push(String(v.id));
  }
  return ids;
}

/**
 * The three numbers (plus repeats), measured on finished segments.
 * @param {any[]} video @param {Record<string, any>} [facts]
 */
export function visualMeasure(video, facts = {}) {
  const segs = (video ?? []).filter((v) => v && v.type !== "black");
  const full = segs.filter((v) => v.url && facts[v.url]?.textHeavy && !v.crop).length;
  const framings = new Set(segs.filter((v) => v.url).map((v) => `${v.url}|${v.crop ? JSON.stringify(v.crop) : "wide"}`));
  const total = segs.length ? Number(segs[segs.length - 1].end) - Number(segs[0].start) : 0;
  let longest = 0, run = 0, prev = "";
  for (const v of segs) { const k = kindOf(v, facts); run = k === prev ? run + 1 : 1; prev = k; longest = Math.max(longest, run); }
  let repeats = 0; const at = new Map();
  for (const v of segs) { if (!v.url || v.type === "card") continue; const k = `${v.url}|${v.crop ? JSON.stringify(v.crop) : "wide"}`; if (at.has(k) && Number(v.start) - at.get(k) < VARIETY_RULE.repeatSeconds) repeats += 1; at.set(k, Number(v.start)); }
  return { fullTextPages: full, framings: framings.size, framingsPerMinute: total > 0 ? Math.round((framings.size / total) * 600) / 10 : 0, longestSameKindRun: longest, repeatWithin60: repeats };
}

/** @param {ReturnType<typeof visualMeasure>} m */
export function visualGate(m) {
  const problems = [];
  if (m.fullTextPages > GATE.fullTextPages) problems.push(`${m.fullTextPages} full text page(s) on screen (must be ${GATE.fullTextPages})`);
  if (m.longestSameKindRun > GATE.maxRun) problems.push(`${m.longestSameKindRun} shots in a row of one kind (max ${GATE.maxRun})`);
  if (m.repeatWithin60 > GATE.repeatWithin60) problems.push(`${m.repeatWithin60} picture(s) repeated inside 60 s`);
  return { ok: problems.length === 0, problems };
}
