/**
 * A picture that does not show its line, or one the film has already shown, gives its seconds to the shot before,
 * which keeps running (and moving). Fewer, longer shots of the right picture instead of more, weaker ones.
 *
 * Measured on five real films (23 Dec 2026, docs/missions/round5/PICTURE-CEILING.md): 80 % of the judged pictures
 * under the relevance floor had no better one left (every good candidate already on screen twice or more), so
 * picking again cannot help; showing the weak one for no time can.
 *
 * Only a plain picture is taken over and only by a plain picture: a shot with its own words, date, map, drawing or
 * chapter title stays. The cold open (30 s) keeps its cuts. A joined still keeps `split-shots.mjs`'s 6 s limit, moving or not (until 24 Dec a moving one ran to 7 s, which the
 * proof's own 6 s limit capped at 6/10 motion on three Deepwater films in a row), and one picture never runs past the critic's 9 s.
 * `keep` names shots a repair round re-picked: they are never taken over, or the new picture would not be in the plan the
 * repair reads (`render/segment-reuse.mjs` pinPlan) and the old one would stay, silently. A cut piece follows its shot.
 */
import { SPLIT_OVER, isVideoUrl, quotedComment } from "./split-shots.mjs";
import { MOTION_TARGETS } from "./film-motion.mjs";

/** `clipSeconds`: a joined film clip keeps the motion law's longest shot too (it ran to 7 s; the gate's limit is 6: Challenger 52811123447 held SC0157-2 6.7 s). */
export const WEAK_JOIN = Object.freeze({ floor: 0.25, after: 30, clipSeconds: MOTION_TARGETS.maxShotSeconds, runSeconds: 9 });

/** Footage holds longer than a still: the proof counts any still over SPLIT_OVER (engine/src/proof-numbers.mjs longestStillSeconds).
 * A photograph is known by its file too: one without the `still` mark ran to 6.23 s (Deepwater 51698831831, SC0095-1). */
const longest = (/** @type {any} */ p, /** @type {Map<string, number | null> | undefined} */ lengths) => {
  if (p.still || !isVideoUrl(p.url)) return SPLIT_OVER;
  // A clip stretched past its own file loses its place to a photograph when it is drawn (Deepwater 51779704511: 5.0 s of film, a 6.8 s shot).
  const own = lengths?.get(p.url);
  return own && own > 0 ? Math.min(WEAK_JOIN.clipSeconds, own) : WEAK_JOIN.clipSeconds;
};
const picture = (/** @type {any} */ v) => v?.type === "clip" && Boolean(v.url);
const under = (/** @type {any} */ v) => Number.isFinite(v?.relevance) && v.relevance < WEAK_JOIN.floor;
const ownWork = (/** @type {any} */ v) => Boolean(v.chapterTitle || v.title || v.text || v.graphic || v.map || v.chart || v.split || v.counter || v.dateStamp || v.coldOpen);

/**
 * @param {any[]} video the finished picture list (not changed) @param {{ fps?: number, keep?: string[], lengths?: Map<string, number | null> }} [o] `lengths`: seconds of each clip's file, by url
 * @returns {{ video: any[], joined: { id: string, into: string, why: "weak" | "repeat" }[] }}
 */
export function joinWeakShots(video, o = {}) {
  const fps = o.fps ?? 30;
  /** @type {any[]} */
  const out = [];
  /** @type {{ id: string, into: string, why: "weak" | "repeat" }[]} */
  const joined = [];
  const seen = new Set();
  const base = (/** @type {any} */ id) => String(id).replace(/\..*$/, "");
  const keep = new Set((o.keep ?? []).map(base));
  for (const v of video ?? []) {
    const p = out[out.length - 1];
    const why = !picture(v) ? null : under(v) ? "weak" : seen.has(v.url) ? "repeat" : null;
    if (picture(v)) seen.add(v.url);
    if (why && !keep.has(base(v.id)) && p && picture(p) && !under(p) && v.start >= WEAK_JOIN.after && !ownWork(v) && !p.dateStamp && !quotedComment(p) && !p.coldOpen && !p.counter && Math.abs(v.start - p.end) < 0.05) {
      const length = v.end - p.start;
      // The same picture may already run across the shots before this one.
      let from = p.start;
      for (let i = out.length - 2; i >= 0 && out[i].url === p.url; i -= 1) from = out[i].start;
      if (length <= longest(p, o.lengths) + 0.001 && v.end - from <= WEAK_JOIN.runSeconds) {
        const offset = p.end - p.start;
        // Punch-ins and shakes are seconds from their own shot's start.
        for (const key of ["punchIns", "shakes"]) if (v[key]?.length) p[key] = [...(p[key] ?? []), ...v[key].map((/** @type {number} */ s) => Math.round((s + offset) * 1000) / 1000)];
        if (v.fadeOut) p.fadeOut = v.fadeOut;
        p.end = v.end;
        p.frames = Math.round(p.frames + (v.frames ?? (v.end - v.start) * fps));
        joined.push({ id: String(v.id), into: String(p.id), why });
        continue;
      }
    }
    out.push({ ...v });
  }
  return { video: out, joined };
}
