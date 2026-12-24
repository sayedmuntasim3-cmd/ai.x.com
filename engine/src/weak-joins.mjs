/**
 * A picture that does not show its line, or one the film has already shown, gives its seconds to the shot before,
 * which keeps running (and moving). Fewer, longer shots of the right picture instead of more, weaker ones.
 *
 * Measured on five real films (23 Dec 2026, docs/missions/round5/PICTURE-CEILING.md): 80 % of the judged pictures
 * under the relevance floor had no better one left (every good candidate already on screen twice or more), so
 * picking again cannot help; showing the weak one for no time can.
 *
 * Only a plain picture is taken over and only by a plain picture: a shot with its own words, date, map, drawing or
 * chapter title stays. The cold open (30 s) keeps its cuts. A joined still keeps `split-shots.mjs`'s 6 s limit unless its camera moves (then 7 s), and one picture never runs past the critic's 9 s.
 * `keep` names shots a repair round re-picked: they are never taken over, or the new picture would not be in the plan the
 * repair reads (`render/segment-reuse.mjs` pinPlan) and the old one would stay, silently. A cut piece follows its shot.
 */
import { SPLIT_OVER, quotedComment } from "./split-shots.mjs";

export const WEAK_JOIN = Object.freeze({ floor: 0.25, after: 30, clipSeconds: 7, movingStillSeconds: 7, runSeconds: 9 });

/** A still whose camera really moves (a push, pan or tilt) holds as long as footage does; a held frame does not. */
const longest = (/** @type {any} */ p) => (!p.still ? WEAK_JOIN.clipSeconds : p.move && p.move.kind !== "hold" && p.move.amount > 0 ? WEAK_JOIN.movingStillSeconds : SPLIT_OVER);
const picture = (/** @type {any} */ v) => v?.type === "clip" && Boolean(v.url);
const under = (/** @type {any} */ v) => Number.isFinite(v?.relevance) && v.relevance < WEAK_JOIN.floor;
const ownWork = (/** @type {any} */ v) => Boolean(v.chapterTitle || v.title || v.text || v.graphic || v.map || v.chart || v.split || v.counter || v.dateStamp || v.coldOpen);

/**
 * A second round shares a shot that would not fit in the one before between BOTH neighbours, so a 3.7 s film becomes a 4.5 s one
 * without any still passing 6 s (`shareOut` below). `captions`, when given, put the new cut on a spoken word.
 *
 * @param {any[]} video the finished picture list (not changed) @param {{ fps?: number, keep?: string[], captions?: any[] }} [o]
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
      if (length <= longest(p) + 0.001 && v.end - from <= WEAK_JOIN.runSeconds) {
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
  shareOut(out, joined, { fps, keep, words: wordsOf(o.captions ?? []) });
  return { video: out, joined };
}

import { wordsOf } from "./card-text.mjs";

/** `shareOut`'s own numbers: `early` is where the first three minutes' 6 s law ends, `average` where it stops. */
export const SHARE_OUT = Object.freeze({ still: SPLIT_OVER, early: 180, average: 4.8, returnSeconds: 600 });

/**
 * A weak or repeated shot between two good ones gives its first seconds to the picture before (which keeps moving) and the rest to
 * the picture after (which comes in earlier). Worst first: a picture coming back within ten minutes, then a weak one, then any
 * repeat; it stops once the film averages `average` seconds a shot, so good cuts are not spent for nothing. A cut that carries a
 * sound (a transition's whoosh, the click on the first photograph of a run: timeline.mjs autoSounds) is neither removed nor
 * moved, so no sound is left hanging in the middle of a shot.
 * @param {any[]} out changed in place @param {{ id: string, into: string, why: "weak" | "repeat" }[]} joined
 * @param {{ fps: number, keep: Set<string>, words: { start: number }[] }} o
 */
function shareOut(out, joined, o) {
  const { fps, keep } = o;
  if (!out.length) return;
  const base = (/** @type {any} */ id) => String(id).replace(/\..*$/, "");
  const total = out[out.length - 1].end - out[0].start;
  const good = (/** @type {any} */ v) => picture(v) && !under(v) && !ownWork(v) && !v.dateStamp && !v.moment && !quotedComment(v);
  /** @type {Map<any, number>} */
  const last = new Map();
  /** @type {{ v: any, rank: number, why: "weak" | "repeat" }[]} */
  const spare = [];
  for (const v of out) {
    if (!picture(v)) continue;
    const seen = last.get(v.url);
    last.set(v.url, v.start);
    const why = seen !== undefined ? "repeat" : under(v) ? "weak" : null;
    if (why) spare.push({ v, why, rank: seen !== undefined && v.start - seen < SHARE_OUT.returnSeconds ? 0 : under(v) ? 1 : 2 });
  }
  spare.sort((a, b) => a.rank - b.rank || (a.v.end - a.v.start) - (b.v.end - b.v.start));
  const cap = (/** @type {any} */ x) => (x.start < SHARE_OUT.early || x.still ? SHARE_OUT.still : WEAK_JOIN.clipSeconds);
  const shift = (/** @type {any} */ x, /** @type {number} */ by) => { for (const key of ["punchIns", "shakes"]) if (x[key]?.length) x[key] = x[key].map((/** @type {number} */ s) => Math.round((s + by) * 1000) / 1000); };
  for (const { v, why } of spare) {
    if (out.length * SHARE_OUT.average <= total) break;
    const i = out.indexOf(v);
    const p = out[i - 1], n = out[i + 1];
    if (!p || v.start < WEAK_JOIN.after || keep.has(base(v.id)) || ownWork(v) || v.moment || quotedComment(v) || v.transition || (v.still && !p.still) || !good(p) || p.coldOpen || Math.abs(v.start - p.end) > 0.05) continue;
    const next = n && good(n) && Math.abs(n.start - v.end) < 0.05 && n.url !== p.url && !n.transition && !(n.still && !v.still) ? n : null;
    // The new cut: the picture before may run to `most`, the picture after may start no earlier than `least`.
    let from = p.start;
    for (let j = i - 2; j >= 0 && out[j].url === p.url; j -= 1) from = out[j].start;
    const most = Math.min(v.end, p.start + cap(p), from + WEAK_JOIN.runSeconds);
    const least = next ? Math.max(v.start, next.end - cap(next), next.still || !next.url ? v.start : v.end - (Number(next.sourceIn) || 0)) : v.end;
    if (least > most + 0.001) continue;
    // Even lengths for the two that stay, on a spoken word when one is near.
    const ideal = Math.min(most, Math.max(least, next ? (p.start + next.end) / 2 : v.end));
    const word = o.words.map((w) => w.start).filter((t) => t >= least && t <= most && Math.abs(t - ideal) <= 1).sort((a, b) => Math.abs(a - ideal) - Math.abs(b - ideal))[0];
    let cut = word ?? ideal;
    if (cut - v.start < 0.5 && least <= v.start) cut = v.start;
    if (v.end - cut < 0.5 && most >= v.end) cut = v.end;
    const frames = Math.round((cut - v.start) * fps);
    const all = v.frames ?? Math.round((v.end - v.start) * fps);
    if (frames > 0) { p.frames += frames; p.end = cut; }
    if (next && all - frames > 0) {
      const lead = v.end - cut;
      shift(next, lead);
      if (!next.still && Number(next.sourceIn) > 0) next.sourceIn = Math.round(Math.max(0, next.sourceIn - lead) * 100) / 100;
      next.frames += all - frames; next.start = cut;
    } else if (all - frames > 0) continue;
    if (v.fadeOut) p.fadeOut = v.fadeOut;
    out.splice(i, 1);
    joined.push({ id: String(v.id), into: String(p.id), why });
  }
}
