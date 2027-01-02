/**
 * B1: the film's motion grammar, as numbers.
 *
 * The outside review's first law, now a check the film must pass: no shot over 6 s; every still carries a slow
 * camera move (Ken Burns), and no two stills in a row move the same way; the picture changes its register at
 * least every 30 s (a card, a designed moment, a still after footage); and the film opens on its strongest
 * dramatic moment, with a sound hit, before the title.
 *
 * Pure: the caller passes the finished timeline (and, when it has them, the captions and the sfx list).
 */
import { inDigits } from "./spoken-digits.mjs";

export const MOTION_TARGETS = Object.freeze({
  /** No shot, footage or still, stays on screen longer than this. */
  maxShotSeconds: 6,
  /** A still is a shot too: this is the same law, named for the still. */
  maxStillSeconds: 6,
  /** Every still is moved: this is the share that must carry a camera move. */
  stillMotionShare: 1,
  /** The picture changes its register at least this often. */
  patternBreakGapSeconds: 30,
  /** The title lands by this second, after the cold open's strongest moment. */
  titleBy: 40,
  /** The strongest dramatic moment is on screen by this second. */
  hookMomentBy: 20,
  /**
   * A drawing that animates its explanation (the visual plan's charts and diagrams) moves the whole time it is on screen,
   * so the 6 s law for holds does not fit it; top explainer channels run such a drawing 8-15 s. It may run to this. A
   * drawing that stops moving is still caught: the master's freeze check stops any 2 s frozen stretch (proof `freezes`).
   */
  maxDrawnSeconds: 10,
});

/**
 * The kit drawings that keep changing until they leave the screen (a mechanism paces its steps over its length, the others push
 * or trace to the end; measured frame by frame). render/visual-plan.mjs stayToSentenceEnd holds them to the end of their sentence
 * (at most 8 s), so they run as drawings, not as held pictures: the 6 s law gave Challenger 52811123447 "longest shot: 7.17 s" for a
 * geomap (SC0191-2) and Key Bridge 52627899324 "8 s" for a mechanism and a document drawing held to their sentence's end.
 */
export const DRAWN_TO_THE_END = Object.freeze(["placeview", "mechanism", "callout", "timeline", "quote", "document", "geomap"]);

/** A drawing the film animates through (the visual plan's chart or diagram, or a kit drawing that moves to its end), not a held picture or a word card. @param {any} v */
export function animatedDrawing(v) {
  if (!v || v.type !== "card") return false;
  if (v.visualPlan && (v.graphic || /^(chart|diagram)$/.test(String(v.shotType ?? "")))) return true;
  return DRAWN_TO_THE_END.includes(String(v.graphic?.template ?? ""));
}

const MOVING = /^(push|pull|pan|tilt|drift|zoom|orbit)$/;
const STRONG = /\b(?:died|dead|death|killed|kill\w*|collaps\w*|crash\w*|disaster|deadliest|largest|worst|first|never|nobody|none|no one|explo\w*|struck|trapped|buried|lost)\b/i;

/** A shot that is a card of some kind (a designed moment, a title, kinetic type). @param {any} v */
export function designed(v) {
  return Boolean(v && (v.graphic || v.chart || v.map || v.counter || v.kinetic || v.split || v.moment || v.highlight));
}

/**
 * The visual register of a shot: a card cuts differently from a picture, and a still cuts differently from footage.
 * @param {any} v @returns {"card" | "still" | "footage"}
 */
export function shotRegister(v) {
  if (!v) return "footage";
  if (v.type === "card" || designed(v) || v.shotType === "title" || v.shotType === "kinetic-type") return "card";
  if (v.still === true || v.shotType === "photo-2.5D" || v.shotType === "archive-photo") return "still";
  return "footage";
}

/**
 * Does this still carry a real camera move? The renderer only moves a still that has a `move` record
 * (render/render-film.mjs), so the older `motion` label alone is a word, not movement. `hold` is not movement.
 * @param {any} v
 */
export function stillHasMotion(v) {
  const m = v?.move;
  return Boolean(m && typeof m.kind === "string" && m.kind !== "hold" && (Number(m.amount) > 0 || MOVING.test(m.kind)));
}

/** The words spoken inside a shot's window. @param {{ start: number, end: number, text: string }[]} captions @param {number} start @param {number} end */
function saidOver(captions, start, end) {
  return (captions ?? [])
    .filter((/** @type {{ start?: number, end?: number }} */ c) => Number(c.start) < end && Number(c.end) > start)
    .map((/** @type {{ text?: string }} */ c) => String(c.text ?? ""))
    .join(" ");
}

/** The strongest dramatic moment: a hard number or a loss word, spoken or printed, inside the window. @param {string} text */
function isDramatic(text) {
  // A spoken number is a hard number too: a transcript writes "fifty-one men" in words.
  return /\d/.test(inDigits(text)) || STRONG.test(text);
}

/**
 * The moment shown and not said: the cold open's own picture of the event, by its record, and not refused by the eyes. The Surfside
 * film opened on the video of the building coming down and was marked "no dramatic moment" (run 52985660615).
 * @param {any} v
 */
function showsIt(v) {
  return v.coldOpen === true && Boolean(v.url) && v.eyes?.fits !== false && /\b(?:collaps|explo|crash|on fire|burning|blaze|breach|sinking|wreck|ruins)/i.test(String(v.sourceTitle ?? ""));
}

/**
 * The film's motion numbers and the misses that stop it.
 * @param {any[]} video the timeline's segments
 * @param {{ captions?: { start: number, end: number, text: string }[], sfx?: { start?: number, kind?: string }[] }} [o]
 * @returns {{
 *   shots: number, durationSeconds: number,
 *   longestShotSeconds: number | null, longestStillSeconds: number | null, longestDrawnSeconds: number | null,
 *   stills: number, stillsWithMotion: number, stillsWithMotionShare: number | null,
 *   patternBreaks: number, patternBreaksPerMinute: number, maxPatternGapSeconds: number,
 *   titleAt: number | null, titleHit: boolean,
 *   coldOpen: { ok: boolean, momentAt: number | null, titleAt: number | null, titleHit: boolean },
 *   ok: boolean, misses: string[],
 * }}
 */
export function filmMotion(video = [], o = {}) {
  const captions = o.captions ?? [];
  const sfx = o.sfx ?? [];
  const timed = [...(video ?? [])]
    .filter((v) => v && Number.isFinite(Number(v.start)))
    .sort((a, b) => Number(a.start) - Number(b.start));
  const lengthOf = (/** @type {any} */ v, /** @type {any} */ next) => {
    const end = Number.isFinite(Number(v.end)) ? Number(v.end) : Number(next?.start);
    const d = end - Number(v.start);
    return Number.isFinite(d) && d > 0 ? Math.round(d * 100) / 100 : 0;
  };
  const lengths = timed.map((v, i) => (animatedDrawing(v) ? 0 : lengthOf(v, timed[i + 1]))).filter((d) => d > 0);
  const drawnLengths = timed.map((v, i) => (animatedDrawing(v) ? lengthOf(v, timed[i + 1]) : 0)).filter((d) => d > 0);
  const longestDrawnSeconds = drawnLengths.length ? Math.max(...drawnLengths) : null;
  const durationSeconds = Math.round((timed.reduce((m, v, i) => Math.max(m, Number(v.start) + lengthOf(v, timed[i + 1])), 0)) * 100) / 100;
  if (!timed.length) {
    return {
      shots: 0, durationSeconds: 0, longestShotSeconds: null, longestStillSeconds: null, longestDrawnSeconds: null,
      stills: 0, stillsWithMotion: 0, stillsWithMotionShare: null,
      patternBreaks: 0, patternBreaksPerMinute: 0, maxPatternGapSeconds: 0,
      titleAt: null, titleHit: false,
      coldOpen: { ok: false, momentAt: null, titleAt: null, titleHit: false },
      ok: true, misses: [],
    };
  }

  // A static the script wrote on purpose is not a flat still: the film keeps it (engine/src/pacing.mjs).
  const stills = timed.filter((v) => v.still === true && !(v.move?.locked === true && v.move?.kind === "hold"));
  const stillsWithMotion = stills.filter(stillHasMotion);
  const stillsWithMotionShare = stills.length ? Math.round((stillsWithMotion.length / stills.length) * 1000) / 1000 : null;
  const stillLengths = stills.map((v) => lengthOf(v, timed[timed.indexOf(v) + 1]));
  const longestStillSeconds = stillLengths.length ? Math.max(...stillLengths) : null;
  const longestShotSeconds = lengths.length ? Math.max(...lengths) : null;

  // A pattern break is a cut that changes the register, lands on a designed moment, or carries a named transition.
  const breaks = [];
  for (let i = 1; i < timed.length; i += 1) {
    const prev = timed[i - 1];
    const v = timed[i];
    const changed = shotRegister(prev) !== shotRegister(v);
    const designedHere = designed(v) || v.type === "card";
    const transition = typeof v.transition === "string" && /^(flash|whip|leak|glitch|zoom)$/i.test(v.transition);
    if (changed || designedHere || transition) breaks.push(Number(v.start));
  }
  const edges = [0, ...breaks, durationSeconds];
  let maxPatternGapSeconds = 0;
  for (let i = 1; i < edges.length; i += 1) maxPatternGapSeconds = Math.max(maxPatternGapSeconds, edges[i] - edges[i - 1]);
  maxPatternGapSeconds = Math.round(maxPatternGapSeconds * 100) / 100;
  const patternBreaksPerMinute = durationSeconds > 0 ? Math.round((breaks.length / (durationSeconds / 60)) * 100) / 100 : 0;

  // The cold open: the strongest moment, a sound hit, then the title.
  const titleShot = timed.find((v) => v.shotType === "title" || v.chapterTitle);
  const titleAt = titleShot ? Math.round(Number(titleShot.start) * 100) / 100 : null;
  const hits = sfx.filter((s) => String(s?.kind ?? "").toLowerCase() === "hit").map((s) => Number(s.start)).filter((n) => Number.isFinite(n));
  const titleHit = titleAt !== null && hits.some((t) => t <= titleAt + 0.5 && t >= titleAt - 2.5);
  const momentShot = timed.find((v, i) => Number(v.start) < MOTION_TARGETS.hookMomentBy && (showsIt(v) || isDramatic(`${v.text ?? ""} ${saidOver(captions, Number(v.start), Number(v.start) + lengthOf(v, timed[i + 1]))}`)));
  const momentAt = momentShot ? Math.round(Number(momentShot.start) * 100) / 100 : null;
  const coldOpenOk = momentAt !== null && titleAt !== null && titleAt <= MOTION_TARGETS.titleBy && (titleHit || hits.length === 0) && titleAt >= momentAt;

  /** @type {string[]} */
  const misses = [];
  const r2 = (/** @type {number} */ n) => Math.round(n * 100) / 100;
  if (longestShotSeconds !== null && longestShotSeconds > MOTION_TARGETS.maxShotSeconds) misses.push(`longest shot: ${r2(longestShotSeconds)} s (must be at most ${MOTION_TARGETS.maxShotSeconds} s)`);
  if (longestDrawnSeconds !== null && longestDrawnSeconds > MOTION_TARGETS.maxDrawnSeconds) misses.push(`longest drawing: ${r2(longestDrawnSeconds)} s (must be at most ${MOTION_TARGETS.maxDrawnSeconds} s)`);
  if (longestStillSeconds !== null && longestStillSeconds > MOTION_TARGETS.maxStillSeconds) misses.push(`longest still: ${r2(longestStillSeconds)} s (must be at most ${MOTION_TARGETS.maxStillSeconds} s)`);
  if (stills.length && stillsWithMotion.length < stills.length) misses.push(`stills without motion: ${stills.length - stillsWithMotion.length} of ${stills.length} (every still gets its own Ken Burns move)`);
  if (maxPatternGapSeconds > MOTION_TARGETS.patternBreakGapSeconds) misses.push(`no pattern break for ${r2(maxPatternGapSeconds)} s (a break at least every ${MOTION_TARGETS.patternBreakGapSeconds} s)`);
  if (momentAt === null) misses.push(`cold open: no dramatic moment (the event shown, a hard number or a loss word) in the first ${MOTION_TARGETS.hookMomentBy} s`);
  if (titleAt === null) misses.push(`cold open: no title at all`);
  else if (titleAt > MOTION_TARGETS.titleBy) misses.push(`cold open: the title lands at ${r2(titleAt)} s (by ${MOTION_TARGETS.titleBy} s)`);
  else if (momentAt !== null && titleAt < momentAt) misses.push(`cold open: the title at ${r2(titleAt)} s comes before the strongest moment at ${r2(momentAt)} s`);
  if (titleAt !== null && hits.length && !titleHit) misses.push(`cold open: no sound hit on the title at ${r2(titleAt)} s`);

  return {
    shots: timed.length,
    durationSeconds,
    longestShotSeconds,
    longestStillSeconds,
    longestDrawnSeconds,
    stills: stills.length,
    stillsWithMotion: stillsWithMotion.length,
    stillsWithMotionShare,
    patternBreaks: breaks.length,
    patternBreaksPerMinute,
    maxPatternGapSeconds,
    titleAt,
    titleHit,
    coldOpen: { ok: coldOpenOk, momentAt, titleAt, titleHit },
    ok: misses.length === 0,
    misses,
  };
}

/** The misses as one English and one Bengali line, for the gate. @param {ReturnType<typeof filmMotion>} m */
export function motionMessage(m) {
  const en = m.ok
    ? `Motion: ${m.shots} shots, longest still ${m.longestStillSeconds ?? "-"} s, ${m.stillsWithMotion}/${m.stills} stills move, a pattern break every ${m.maxPatternGapSeconds} s, title at ${m.titleAt ?? "-"} s.`
    : `Motion: the film is held. ${m.misses.join("; ")}.`;
  const bn = m.ok
    ? `মোশন: ${m.shots} শট, দীর্ঘতম স্থির ${m.longestStillSeconds ?? "-"} সেকেন্ড, ${m.stills}-এর ${m.stillsWithMotion} স্থিরে ক্যামেরা নড়ে, প্রতি ${m.maxPatternGapSeconds} সেকেন্ডে প্যাটার্ন বদল, টাইটেল ${m.titleAt ?? "-"} সেকেন্ডে।`
    : `মোশন: ফিল্মটি আটকে দেওয়া হলো। ${m.misses.map((x) => x.replace(/cold open/g, "কোল্ড ওপেন").replace(/longest shot/g, "দীর্ঘতম শট").replace(/longest still/g, "দীর্ঘতম স্থির")).join("; ")}।`;
  return `${en}\n${bn}`;
}

/**
 * Retention: no stretch of the film may run longer than `maxGap` s without a pattern break (a register change, a
 * designed moment or a named transition), the same breaks motionReport counts. Where one does, the cut nearest the
 * stretch's middle gets a transition: a whip where a whoosh already leads into that cut (sound and picture move
 * together), otherwise a zoom. Never on a black slate, a card or a cut that already has one. Pure: new segments.
 * @param {any[]} video @param {{ maxGap?: number, sfx?: { token?: string, start: number }[], duration?: number }} [o]
 * @returns {{ video: any[], added: { at: number, transition: string }[] }}
 */
export function breakLongPatterns(video, o = {}) {
  const maxGap = o.maxGap ?? 20;
  const out = (video ?? []).map((v) => ({ ...v }));
  const duration = o.duration ?? out.reduce((m, v) => Math.max(m, Number(v.end) || 0), 0);
  const whooshAt = (o.sfx ?? []).filter((s) => s.token === "AUTO-WHOOSH").map((s) => Number(s.start));
  /** @type {{ at: number, transition: string }[]} */
  const added = [];
  const isBreak = (/** @type {number} */ i) => {
    const prev = out[i - 1], v = out[i];
    return shotRegister(prev) !== shotRegister(v) || designed(v) || v.type === "card"
      || (typeof v.transition === "string" && /^(flash|whip|leak|glitch|zoom)$/i.test(v.transition));
  };
  for (let pass = 0; pass < 20; pass += 1) {
    const edges = [0, ...out.map((_, i) => i).filter((i) => i > 0 && isBreak(i)).map((i) => Number(out[i].start)), duration];
    let changed = false;
    for (let k = 1; k < edges.length && !changed; k += 1) {
      const a = edges[k - 1], b = edges[k];
      if (b - a <= maxGap) continue;
      const mid = (a + b) / 2;
      const inside = out.map((v, i) => ({ v, i })).filter(({ v, i }) => i > 0 && Number(v.start) > a + 3 && Number(v.start) < b - 3
        && v.type !== "black" && out[i - 1].type !== "black" && v.type !== "card");
      const nearest = (/** @type {{ v: any, i: number }[]} */ xs) => xs.sort((x, y) => Math.abs(Number(x.v.start) - mid) - Math.abs(Number(y.v.start) - mid))[0];
      // A plain cut first; when every cut in the stretch already carries a soft transition (a dissolve or fade, which is
      // no break), the one nearest the middle becomes the break: Deepwater 798 kept a 33.43 s stretch after this guard ran.
      const pick = nearest(inside.filter(({ v }) => !v.transition)) ?? nearest(inside.slice());
      if (!pick) continue;
      const at = Number(pick.v.start);
      const transition = whooshAt.some((t) => Math.abs(t + 0.25 - at) < 0.5) ? "whip" : "zoom";
      out[pick.i].transition = transition;
      added.push({ at: Math.round(at * 100) / 100, transition });
      changed = true;
    }
    if (!changed) break;
  }
  return { video: out, added };
}
