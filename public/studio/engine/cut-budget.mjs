/**
 * Cut budget: no minute of the film may carry more cuts than the critic's frenetic limit (16 a minute,
 * render/critic.mjs STANDARD.freneticCuts). `paceVideo` (pacing.mjs) splits long shots into beats of 3 to 4.6 s,
 * which on a dense script lands near 20 cuts a minute (Hyatt test voice: 131 shots in 395 s = 19.9/min).
 *
 * This runs right after the pacing and joins the weakest cuts of an over-full minute until it fits:
 *   1. the two beats of the same picture first (nothing is lost: it was one shot cut in two),
 *   2. cuts that fall in the middle of a spoken phrase before cuts on a phrase boundary (a cut lands on the
 *      breath of the narration, never inside a clause),
 *   3. the shortest join first, and never past 8 s for one picture (a joined hold over 6 s gets a punch-in at the old cut, so the eye still gets a new angle).
 * A designed moment (counter, map, chart, kinetic type, chapter title, kit graphic, flash) is never joined.
 *
 * Pure: segments in, segments out; the input is not changed. The count is the critic's own (a cut is the start
 * of every shot after the first, black excluded), so what is fixed here is what the gate measures.
 */

export const CUT_BUDGET = Object.freeze({
  /** Cuts in any whole minute; one under the critic's warning line (16) so a rounding never tips it. */
  perMinute: 15,
  /** The longest a joined picture may become (seconds). */
  maxJoined: 8,
  /** A joined picture longer than this gets a punch-in where the old cut was (the pacing rule: a new angle at least every 6 s). */
  newAngleAfter: 6,
  /** A cut this close to the end of a caption is on a phrase boundary (seconds). */
  boundaryWindow: 0.3,
});

/** A designed moment keeps its own timing. @param {any} v */
function locked(v) {
  return Boolean(v.type !== "clip" || v.counter || v.map || v.chart || v.graphic || v.kinetic || v.split || v.moment || v.highlight || v.kit || v.chapterTitle || v.title || v.transition === "flash");
}

/** The id without a beat suffix: "SC0004-2.3" -> "SC0004-2". @param {any} v */
const parentId = (v) => String(v.id ?? "").replace(/\.\d+$/, "");

/**
 * Cuts per whole minute, counted as the critic counts them.
 * @param {any[]} video
 * @returns {number[]}
 */
export function cutCounts(video) {
  const shots = video.filter((v) => v.type !== "black" && Number.isFinite(Number(v.start)));
  if (!shots.length) return [];
  const end = Math.max(...shots.map((v) => Number(v.end)));
  const out = Array.from({ length: Math.max(1, Math.ceil(end / 60)) }, () => 0);
  for (const at of shots.map((v) => Number(v.start)).sort((a, b) => a - b).slice(1)) out[Math.min(out.length - 1, Math.floor(at / 60))] += 1;
  return out;
}

/**
 * @param {any[]} video the timeline's segments, in time order (as paceVideo returns them)
 * @param {{ captions?: { start: number, end: number }[], fps?: number, perMinute?: number }} [o]
 * @returns {{ video: any[], report: { joined: number, before: number[], after: number[], onPhrase: number } }}
 */
export function budgetCuts(video, o = {}) {
  const fps = o.fps ?? 30;
  const cap = o.perMinute ?? CUT_BUDGET.perMinute;
  const ends = (o.captions ?? []).map((c) => Number(c.end)).filter(Number.isFinite);
  const onPhrase = (/** @type {number} */ t) => ends.some((e) => Math.abs(e - t) <= CUT_BUDGET.boundaryWindow);
  /** @type {any[]} */
  const list = video.map((v) => ({ ...v }));
  const before = cutCounts(list);
  let joined = 0;
  for (let guard = 0; guard < 10000; guard += 1) {
    const minute = cutCounts(list).findIndex((n) => n > cap);
    if (minute < 0) break;
    /** @type {{ i: number, score: number }[]} */
    const options = [];
    for (let i = 0; i < list.length - 1; i += 1) {
      const a = list[i];
      const b = list[i + 1];
      if (a.type === "black" || b.type === "black") continue;
      if (Math.floor(Number(b.start) / 60) !== minute) continue;
      if (locked(a) || locked(b)) continue;
      if (Math.abs(Number(a.end) - Number(b.start)) > 0.05) continue;
      const length = Number(b.end) - Number(a.start);
      if (length > CUT_BUDGET.maxJoined) continue;
      const sibling = parentId(a) === parentId(b);
      // Lower is joined first: siblings, then cuts inside a phrase, then the shortest result.
      options.push({ i, score: (sibling ? 0 : 100) + (onPhrase(Number(b.start)) ? 10 : 0) + length });
    }
    if (!options.length) break;
    options.sort((x, y) => x.score - y.score);
    const { i } = options[0];
    const a = list[i];
    const b = list[i + 1];
    const into = Number(a.frames) / fps;
    /** @type {any} */
    const merged = { ...a, end: b.end, frames: Number(a.frames) + Number(b.frames) };
    if (b.fadeOut) merged.fadeOut = b.fadeOut; else delete merged.fadeOut;
    if (a.beats && parentId(a) === parentId(b)) merged.beats = Math.max(1, Number(a.beats) - 1);
    const shift = (/** @type {number[] | undefined} */ ts) => (ts ?? []).map((t) => Math.round((t + into) * 1000) / 1000);
    const angle = Number(b.end) - Number(a.start) > CUT_BUDGET.newAngleAfter && !a.still && !b.still ? [Math.round(into * 1000) / 1000] : [];
    const punch = [...(a.punchIns ?? []), ...angle, ...shift(b.punchIns)];
    if (punch.length) merged.punchIns = punch;
    const shakes = [...(a.shakes ?? []), ...shift(b.shakes)];
    if (shakes.length) merged.shakes = shakes;
    list.splice(i, 2, merged);
    joined += 1;
  }
  return { video: list, report: { joined, before, after: cutCounts(list), onPhrase: list.filter((v, k) => k > 0 && onPhrase(Number(v.start))).length } };
}
