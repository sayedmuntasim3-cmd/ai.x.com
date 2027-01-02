/**
 * Impact shake: every impact sound (BOOM, IMPACT, CRASH ...) carries a camera shake ON the hit.
 * The shakes the Edit Director plans come from a model and are rare, so the hits the timeline places in code
 * (a counter, a kinetic line, a chapter title, a flash reveal) landed with no shake at all (finish report on the Hyatt
 * film of run 48689862552: 8 of 8 impacts without a shake). Here the shake is put on the shot under the hit, at the
 * hit's own time, unless one is already within the finish window (engine/src/motion.mjs impactSync, 0.1 s).
 *
 * Pure: the input is not changed. Finished kit graphics and black shots are never shaken (the renderer skips them).
 */
import { IMPACT_TOKENS } from "./motion.mjs";
import { isKitCard } from "./pacing.mjs";

const GRAPHIC_HIT = "a finished graphic is not shaken";

export const IMPACT_SHAKE = Object.freeze({
  /** An existing shake this close to the hit already covers it (the finish report's window). */
  window: 0.1,
  /** Two shakes in one shot are at least this far apart (seconds). */
  gap: 1,
  /** A hit this close to the end of its shot is shaken on the next shot's first frame (seconds). */
  tail: 0.15,
});

/**
 * @param {any[]} video the timeline's segments @param {{ token?: string, start?: number }[]} sfx
 * @returns {{ video: any[], report: { hits: number, added: number, covered: number, skipped: { token: string, at: number, why: string }[] } }}
 */
export function shakeOnImpacts(video, sfx) {
  const out = (video ?? []).map((v) => ({ ...v }));
  const hits = (sfx ?? []).filter((s) => IMPACT_TOKENS.test(String(s?.token ?? "")) && Number.isFinite(Number(s?.start)));
  let added = 0;
  let covered = 0;
  /** @type {{ token: string, at: number, why: string }[]} */
  const skipped = [];
  const absolute = () => out.flatMap((v) => (v.shakes ?? []).map((/** @type {number} */ s) => Number(v.start) + Number(s)));
  for (const h of hits) {
    const at = Number(h.start);
    if (absolute().some((a) => Math.abs(a - at) <= IMPACT_SHAKE.window)) { covered += 1; continue; }
    // A hit in the last instant of a shot is shaken on the next shot's first frame (a hit right on the cut).
    let shot = out.find((v) => v.type !== "black" && at >= Number(v.start) && at < Number(v.end));
    let cut = false;
    if (shot && Number(shot.end) - at < IMPACT_SHAKE.tail) { const next = out[out.indexOf(shot) + 1]; if (next && next.type !== "black" && Number(next.start) - at <= IMPACT_SHAKE.window) { shot = next; cut = true; } }
    if (!shot) { skipped.push({ token: String(h.token), at, why: "no picture under the hit" }); continue; }
    if (isKitCard(shot)) { skipped.push({ token: String(h.token), at, why: GRAPHIC_HIT }); continue; }
    const rel = cut ? 0 : Math.round((at - Number(shot.start)) * 1000) / 1000;
    // A shake beside the hit (the edit's own, on a word) that serves no hit of its own is moved onto this one: a second shake
    // within a second is never added, and "near it" is a miss (run 53217443717: a shake 0.68 s after the boom at 246.32 s).
    const idle = (shot.shakes ?? []).findIndex((/** @type {number} */ s) => Math.abs(s - rel) < IMPACT_SHAKE.gap && !hits.some((x) => Math.abs(Number(shot.start) + s - Number(x.start)) <= IMPACT_SHAKE.window));
    if (idle >= 0) { shot.shakes = shot.shakes.map((/** @type {number} */ s, /** @type {number} */ i) => (i === idle ? rel : s)).sort((/** @type {number} */ a, /** @type {number} */ b) => a - b); added += 1; continue; }
    if ((shot.shakes ?? []).some((/** @type {number} */ s) => Math.abs(s - rel) < IMPACT_SHAKE.gap)) { skipped.push({ token: String(h.token), at, why: "a shake already sits within 1 s in the shot" }); continue; }
    shot.shakes = [...(shot.shakes ?? []), rel].sort((a, b) => a - b);
    added += 1;
  }
  return { video: out, report: { hits: hits.length, added, covered, skipped } };
}

/**
 * A finished graphic is never shaken, so a drawing does not land with an impact either: its hit becomes the whoosh a drawing arrives with
 * (Deepwater 51599706635: 6 of 40 impacts fell on drawings). The place, the scene and the level's class stay. Changes `sfx` in place.
 * @param {any[]} sfx @param {any[]} video @returns {number} how many hits were changed
 */
export function softenGraphicHits(sfx, video) {
  const { report } = shakeOnImpacts(video, sfx);
  const on = report.skipped.filter((s) => s.why === GRAPHIC_HIT);
  let n = 0;
  for (const s of sfx ?? []) if (/^AUTO-/.test(String(s?.token)) && on.some((h) => h.token === s.token && h.at === Number(s.start))) { s.token = "AUTO-WHOOSH"; s.end = Math.round((Number(s.start) + 0.55) * 1000) / 1000; n += 1; }
  return n;
}
