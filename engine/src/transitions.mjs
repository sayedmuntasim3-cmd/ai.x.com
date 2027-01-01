/**
 * Transitions that carry meaning (BIG-11 Part 3), and the count kept against the film's own target.
 *
 * The top documentaries cut hard almost all the time. A move between two shots is there because the film has
 * something to say with it: the same shape in two pictures (a match cut), a journey between two places (a map
 * zoom), a jump back or forward in time (a wipe with the date on it), the end of a chapter (a dip to black), or an
 * accent (a whip or a flash) that lands on an impact. Everything else is a hard cut.
 *
 * This module only ever decides a cut that nothing else decided: the script's TRANS field, the Edit Director and
 * `timeline.mjs` come first, and a transition they wrote is kept. It rations the accents it plans (too many is as
 * bad as too few, and a flash sequence is a photosensitivity risk), and it reports the film's count against the
 * target so the score card sees it.
 *
 * Pure (browser + Node): no disk, no network, no brain.
 */
import { yearOfShot } from "./era.mjs";

/** @typedef {"cut" | "whip" | "slide" | "zoom" | "flash" | "glitch" | "leak" | "iris" | "wipe" | "blur"} Cut */

/**
 * The transition numbers. `maxPerMinute` is a ceiling on named transitions (a film that moves at every cut has no
 * cut left to be a cut), `minPerMinute` a floor (a two-hour film of hard cuts reads like a slideshow). The gap is
 * the closest two accents may sit, and a flash is never closer than 10 s to another flash (photosensitivity).
 */
export const TRANSITION_CRAFT = Object.freeze({
  minPerMinute: 0.4,
  maxPerMinute: 3,
  accentGapSeconds: 8,
  flashGapSeconds: 10,
  /** Sounds that make a cut an accent: an impact lands here. */
  accents: Object.freeze(["flash", "whip", "glitch", "leak"]),
  /** Transitions that carry a move, not an accent: they are rationed more gently. */
  moves: Object.freeze(["slide", "zoom", "wipe", "iris", "blur"]),
});

/** The words that name a shape two pictures can share. @type {readonly (readonly [RegExp, string])[]} */
const SHAPES = Object.freeze([
  [/\b(tower|chimney|column|tower|mast|stack|needle|shaft|silo|obelisk|skyscraper|vertical)\b/i, "vertical"],
  [/\b(bridge|span|arch|beam|pipe|truss|horizon|viaduct|girder|runway|road|rail)\b/i, "horizontal"],
  [/\b(ring|wheel|circle|tunnel|dome|barrel|tank|hoop|round)\b/i, "round"],
  [/\b(cross|seam|grid|window|frame|door|gate)\b/i, "cross"],
]);

/**
 * The shape a shot's own words name, or "". A match cut joins two shots that share one.
 * @param {{ subject?: string, brief?: string, text?: string, title?: string }} v
 */
export function shapeOf(v) {
  const text = `${v?.subject ?? ""} ${v?.brief ?? ""} ${v?.title ?? ""} ${v?.text ?? ""}`;
  for (const [re, shape] of SHAPES) if (re.test(text)) return shape;
  return "";
}

/** @param {any} v */
const designed = (v) => Boolean(v && (v.type === "card" || v.graphic || v.chart || v.map || v.kinetic || v.counter));

/**
 * The cut into one shot, when the film itself asks for something other than a hard cut. Null means "leave the
 * cut as it is" (a hard cut, or a transition that already carried meaning).
 * @param {{
 *   from: any, to: any,
 *   at: number, seconds: number,
 *   lastAccent: number, lastFlash: number,
 *   impact?: boolean, chapterEnd?: boolean,
 * }} o
 * @returns {{ kind: Cut, why: string, date?: number } | null}
 */
export function chooseTransition(o) {
  const { from, to } = o;
  if (!from || !to || to.type === "black") return null;
  if (to.transition) return null; // the script or the Edit Director decided this cut; it is kept
  if (designed(to) && !designed(from)) return null; // a card arrives on its own animation, not a move
  const gap = o.at - o.lastAccent;
  // An accent needs an impact, a wide enough gap and a film that is not calm.
  if (o.impact && gap >= TRANSITION_CRAFT.accentGapSeconds && o.at - o.lastFlash >= TRANSITION_CRAFT.flashGapSeconds) {
    return { kind: "flash", why: "an impact lands on this cut: one flash, rationed so no two sit close" };
  }
  // A journey between two places: the map flies, the cut does not.
  const mapFrom = from.map || /\b(map|globe|satellite|aerial)\b/i.test(String(from.graphic?.template ?? ""));
  const mapTo = to.map || /\b(map|globe|satellite)\b/i.test(String(to.graphic?.template ?? ""));
  if (mapTo || (mapFrom && mapTo)) return { kind: "zoom", why: "a move to another place: the map carries the travel, not a cut" };
  // A jump in time: a wipe with the date on the incoming shot.
  const yFrom = yearOfShot(from);
  const yTo = yearOfShot(to);
  if (yFrom !== null && yTo !== null && Math.abs(yTo - yFrom) >= 20) {
    return { kind: "wipe", why: `a jump from ${yFrom} to ${yTo}: a wipe with the date on it`, date: yTo };
  }
  // A match cut is a hard cut (the pictures do the work), so nothing to apply: the report counts it.
  if (shapeOf(from) && shapeOf(from) === shapeOf(to)) return null;
  return null;
}

/**
 * The transitions the Edit Director asked for, put back on the cut into their scene when a later pass took that cut's
 * first shot away (a drawing laid in its place, a weak shot joined into the one before): Deepwater 726 lost 25 of 53
 * this way. Never on the film's first shot, a dip, a cut that already carries one, or a shot the motion rules refused
 * one on (`governed`); a flash or glitch only with no other within 30 s (one flash, never a sequence). In place.
 * @param {any[]} video @param {{ scenes?: { scene?: string, transition?: string }[] }[]} edits
 * @returns {{ restored: { shot: string, kind: string }[] }}
 */
export function restoreAskedTransitions(video, edits = []) {
  const asked = new Map();
  for (const plan of edits ?? []) for (const s of plan?.scenes ?? []) if (s?.scene && s.transition && s.transition !== "cut") asked.set(String(s.scene), String(s.transition));
  const ordered = [...(video ?? [])].filter((v) => v && Number.isFinite(Number(v.start))).sort((a, b) => Number(a.start) - Number(b.start));
  const seen = new Set();
  const flashes = ordered.filter((v) => v.transition === "flash" || v.transition === "glitch").map((v) => Number(v.start));
  /** @type {{ shot: string, kind: string }[]} */
  const restored = [];
  ordered.forEach((v, i) => {
    const scene = String(v.scene ?? "");
    if (!scene || seen.has(scene)) return;
    seen.add(scene);
    const want = asked.get(scene);
    if (!want || i === 0 || v.transition || v.governed || v.fadeIn || v.type === "black") return;
    if ((want === "flash" || want === "glitch") && flashes.some((t) => Math.abs(t - Number(v.start)) < 30)) { v.governed = want; return; }
    v.transition = want;
    v.restored = true;
    if (want === "flash" || want === "glitch") flashes.push(Number(v.start));
    restored.push({ shot: String(v.id ?? `#${i}`), kind: want });
  });
  return { restored };
}

/**
 * The transition plan of a film, applied to its timeline in place: only cuts that no one else decided, only where
 * the film asks for one, and the accents rationed against each other and against the film's own length.
 * @param {{ id?: string, start?: number, end?: number, transition?: string, dateStamp?: number }[]} video
 * @param {{ sfx?: { token: string, start: number }[], chapterEnds?: number[] }} [o]
 */
export function planTransitions(video, o = {}) {
  const impacts = (o.sfx ?? []).filter((s) => /\b(BOOM|CRASH|IMPACT|COLLAPSE|EXPLO|SMASH|BLAST)\b/i.test(String(s?.token ?? ""))).map((s) => Number(s.start));
  const chapterEnds = new Set((o.chapterEnds ?? []).map((n) => Math.round(n * 10) / 10));
  const changes = [];
  let lastAccent = -Infinity;
  let lastFlash = -Infinity;
  for (let i = 1; i < (video ?? []).length; i += 1) {
    const from = video[i - 1];
    const to = video[i];
    const at = Number(to?.start ?? 0);
    const pick = chooseTransition({
      from, to, at,
      seconds: Number(to?.end ?? 0) - at,
      lastAccent, lastFlash,
      impact: impacts.some((t) => Math.abs(t - at) <= 0.25),
      chapterEnd: chapterEnds.has(Math.round(at * 10) / 10),
    });
    if (!pick) continue;
    to.transition = /** @type {any} */ (pick.kind);
    if (pick.date !== undefined) to.dateStamp = pick.date;
    changes.push({ shot: String(to.id ?? `#${i}`), at: Math.round(at * 10) / 10, kind: pick.kind, why: pick.why });
    if (TRANSITION_CRAFT.accents.includes(pick.kind)) {
      lastAccent = at;
      if (pick.kind === "flash") lastFlash = at;
    } else lastAccent = at;
  }
  return { changes, ...transitionReport(video) };
}

/** Which named transition goes first when a film has too many: the accents before the moves that carry a journey or a date. */
const DROP_FIRST = Object.freeze(["whip", "glitch", "slide", "blur", "leak", "iris", "zoom", "flash", "wipe"]);

/**
 * The limit, kept. Every step that adds a transition has its own ration, and together they passed it (Surfside run
 * 52985660615: 13 named in 235 s, the limit 11). Run last: the extra cuts become hard cuts, the least telling first, and of
 * one kind the one crowded closest by another. In place.
 * @param {any[]} video @param {number} seconds
 * @returns {{ shot: string, kind: string }[]}
 */
export function capTransitions(video, seconds) {
  const duration = Number(seconds) > 0 ? Number(seconds) : Number(video?.at(-1)?.end ?? 0);
  // A rate per minute says nothing about a clip shorter than one: a single move there already reads as "too many".
  if (!(duration >= 60)) return [];
  const most = Math.floor((TRANSITION_CRAFT.maxPerMinute * duration) / 60);
  const rank = (/** @type {any} */ v) => { const k = DROP_FIRST.indexOf(v.transition); return k < 0 ? DROP_FIRST.length : k; };
  const off = [];
  for (;;) {
    const named = (video ?? []).filter((v) => v?.transition && v.transition !== "cut");
    if (named.length <= most) return off;
    const near = (/** @type {any} */ v) => Math.min(...named.filter((x) => x !== v).map((x) => Math.abs(Number(x.start) - Number(v.start))), Infinity);
    const v = [...named].sort((a, b) => rank(a) - rank(b) || near(a) - near(b))[0];
    off.push({ shot: String(v.id ?? ""), kind: String(v.transition) });
    v.governed = v.transition;
    delete v.transition;
    delete v.dateStamp;
  }
}

/**
 * The film's transitions counted: one per named transition, the hard cuts, the rate per minute, and whether it sits
 * inside the target. `max` and `min` come from TRANSITION_CRAFT and are never lowered by a caller.
 * @param {{ transition?: string, end?: number }[]} video @param {number} [seconds]
 */
export function transitionReport(video, seconds) {
  const list = video ?? [];
  const duration = Number(seconds) > 0 ? Number(seconds) : Math.max(1, Number(list[list.length - 1]?.end ?? 0));
  /** @type {Record<string, number>} */
  const counts = {};
  for (const v of list) {
    const t = String(v?.transition ?? "cut");
    counts[t] = (counts[t] ?? 0) + 1;
  }
  const cuts = counts.cut ?? 0;
  const named = list.length - cuts;
  const perMinute = named / (duration / 60);
  const target = { min: TRANSITION_CRAFT.minPerMinute, max: TRANSITION_CRAFT.maxPerMinute };
  const tooMany = perMinute > target.max;
  const tooFew = list.length >= 20 && perMinute < target.min;
  return {
    shots: list.length,
    cuts,
    named,
    counts,
    perMinute: Math.round(perMinute * 100) / 100,
    target,
    tooMany,
    tooFew,
    ok: !tooMany && !tooFew,
  };
}
