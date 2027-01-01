/**
 * Cut pacing: how long a picture may stay before the edit turns it over.
 *
 * Documentary editors cut fast where attention is bought (the hook, the first
 * 30 seconds) and where tension builds (strain, countdown, a reveal coming), and
 * hold where a line is to be felt (a death, a name, a loss). Nothing sits longer
 * than the ceiling without a new angle: a long shot is split into beats, and each
 * beat after the first is a punch-in (footage) or the opposite camera move (a
 * still), so the eye gets a new picture without a new file.
 *
 * Pure: the timeline calls `paceVideo` on its segments; nothing here touches disk.
 * The numbers are the editor's grammar, in one place (my opinion of the genre,
 * not a measurement of any channel).
 */

import { filmRecipe, hookShotCeiling } from "./film-recipe.mjs";

export const PACE = Object.freeze({
  /** The hook: the first stretch of the film, where retention is won. */
  openingSeconds: 30,
  /** Longest a picture holds, by the kind of moment (seconds). */
  hook: 3.2,
  tension: 3.0,
  normal: 4.6,
  /** A line that is to be felt may hold longer, but never past the hard limit. */
  emotional: 6,
  /** No picture, still or footage, stays longer than this without a new angle (B1: six seconds). */
  hardLimit: 6,
  /** The first beat of a chapter's opening shot, so its title can be read. */
  chapterBeat: 5,
  /** A still with no camera move at all may not hold longer than this. */
  stillHold: 5,
  /** The shortest beat a split may make. */
  minBeat: 1.5,
  /** A shot this near the end of a tension build (to the next flash/counter/chapter) is a tension beat. */
  tensionLead: 6,
});

const TENSION = /\b(buckl\w*|fatigue|stress(ed)?|strain|crack(s|ed|ing)?|fractur\w*|alarm\w*|warning|pressure|gas|leak\w*|fire|flames?|explo\w*|blast|blowout|collaps\w*|fail(s|ed|ing|ure)?|panic|evacuat\w*|trapped|seconds|minutes|countdown|ignor\w*|overrid\w*|skipp?ed|rushed|cut corners)\b/i;
const EMOTION = /\b(died|dead|death|killed|lives?|lost|never (came|came home|returned)|families|family|widow\w*|children|son|daughter|mother|father|names?|remember\w*|silence|grief|mourn\w*|funeral|buried|survivors?|gone)\b/i;

/**
 * The ceiling for one shot, with the reason.
 * @param {{ at: number, text?: string, tensionAhead?: boolean }} o `at` is the shot's start in the film, `text` what the voice says over it.
 * @param {{ opening: number, hook: number, tension: number, normal: number, emotional: number }} [pace] the ceilings in force (`ceilingsFor`).
 * @returns {{ seconds: number, why: "hook" | "tension" | "emotional" | "normal" }}
 */
export function shotCeiling(o, pace = ceilingsFor(null)) {
  const text = String(o.text ?? "");
  const emotional = EMOTION.test(text);
  if (o.at < pace.opening) return { seconds: pace.hook, why: "hook" };
  // A held line wins over tension only when the words themselves carry loss; strain words win otherwise.
  if (emotional && !TENSION.test(text)) return { seconds: pace.emotional, why: "emotional" };
  if (o.tensionAhead || TENSION.test(text)) return { seconds: pace.tension, why: "tension" };
  return { seconds: pace.normal, why: "normal" };
}

/**
 * The ceilings in force for this film. The craft ledger (`engine/src/craft-targets.mjs`, CRAFT_TARGETS) measures
 * how long the niche's best films hold their opening before the first chapter turn; our hook keeps the house's
 * fast cuts through that measured stretch (never under 30 s, never past 75 s, so one outlier film cannot turn the
 * whole film into a stutter). Without a ledger, or with a measure it does not carry, the house numbers stand.
 * @param {{ coldOpenSeconds?: number | null, films?: number } | null | undefined} targets
 * @param {ReturnType<typeof filmRecipe>} [recipe] the one recipe (film-recipe.mjs)
 * @returns {{ opening: number, hook: number, tension: number, normal: number, emotional: number, source: "house" | "ledger" }}
 */
export function ceilingsFor(targets, recipe = filmRecipe()) {
  // W16: the first 30 s are cut at least as fast as the winners' measured first minute (film-recipe.mjs); the recipe can
  // only tighten the house ceiling, never loosen it.
  const measuredHook = hookShotCeiling(recipe);
  const house = { opening: PACE.openingSeconds, hook: measuredHook === null ? PACE.hook : Math.min(PACE.hook, measuredHook), tension: PACE.tension, normal: PACE.normal, emotional: PACE.emotional, source: /** @type {"house" | "ledger"} */ ("house") };
  const measured = Number(targets?.coldOpenSeconds);
  if (!(Number(targets?.films) > 0) || !(measured > 0)) return house;
  const opening = Math.min(75, Math.max(PACE.openingSeconds, Math.round(measured)));
  // Something the house already does is not credited to the ledger: the source names a real change only.
  if (opening === PACE.openingSeconds) return house;
  return { ...house, opening, source: "ledger" };
}

/** W4: the longest one framing of a still, seconds. */
export const STILL_BEAT_SECONDS = 5.5;

/**
 * How many beats a still is cut into: one when it is short, locked static by the script, or read rather than looked at
 * (a document, map or print: a moving plane would only blur its words); otherwise enough that no beat passes
 * STILL_BEAT_SECONDS, never a beat under the pace's minimum.
 * @param {any} v @param {number} seconds
 */
export function stillBeats(v, seconds) {
  if (seconds <= STILL_BEAT_SECONDS + 0.2) return 1;
  if (v.move?.locked === true || v.frame === "print" || designed(v)) return 1;
  if (v.shotType && /^(photo-designed|document|diagram|timeline|stat|quote|title|kinetic-type)$/.test(v.shotType)) return 1;
  return Math.max(1, Math.min(Math.ceil(seconds / STILL_BEAT_SECONDS), Math.floor(seconds / PACE.minBeat)));
}

/**
 * B1: the camera move a still gets, in a cycle that never repeats the previous still's move. A still that came in
 * with a real move keeps it unless it is the same move as the still before, in which case its direction is flipped.
 * @param {{ kind?: string, amount?: number, dir?: number, ease?: string, why?: string, locked?: boolean } | null | undefined} move
 * @param {{ kind: string, dir: number } | null} prev
 * @param {number} seconds
 * @returns {{ kind: string, amount: number, dir: number, ease: string, why: string, locked?: boolean }}
 */
export function nextStillMove(move, prev, seconds) {
  const cycle = [
    { kind: "push", dir: 1 }, { kind: "pan", dir: 1 }, { kind: "pull", dir: -1 },
    { kind: "tilt", dir: 1 }, { kind: "drift", dir: -1 }, { kind: "pan", dir: -1 },
  ];
  // A static the script wrote on purpose is kept exactly: the film never overrules a written choice. A scripted
  // push/pan is a move, and the editor still sequences it so two stills in a row do not move the same way.
  if (move && move.locked === true && (move.kind === "hold" || !move.kind)) return { kind: "hold", amount: Number(move.amount) || 0, dir: Number(move.dir) || 1, ease: String(move.ease ?? "linear"), why: String(move.why ?? "the script's own static, kept"), locked: true };
  if (move && move.kind && move.kind !== "hold") {
    const dir = prev && prev.kind === move.kind && prev.dir === (move.dir ?? 1) ? -(move.dir ?? 1) : (move.dir ?? 1);
    if (prev && prev.kind === move.kind && prev.dir === dir) {
      const next = cycle.find((c) => c.kind !== move.kind) ?? cycle[0];
      return { ...next, amount: 0.04, ease: "linear", why: `two stills in a row would move the same way; this one ${next.kind}s instead (B1: a different direction every time)` };
    }
    return { kind: String(move.kind), amount: Number(move.amount) > 0 ? Number(move.amount) : 0.04, dir, ease: String(move.ease ?? "linear"), why: String(move.why ?? "the still keeps its own move") };
  }
  const next = cycle.find((c) => !prev || c.kind !== prev.kind) ?? cycle[0];
  return {
    ...next,
    amount: 0.04,
    ease: "linear",
    why: `every still moves (B1): a ${next.kind} over ${seconds.toFixed(1)} s, a different direction from the still before it`,
  };
}

/** How many equal beats a shot of `seconds` needs under `ceiling`, never a beat under the minimum. */
export function beatCount(/** @type {number} */ seconds, /** @type {number} */ ceiling) {
  if (!(seconds > ceiling)) return 1;
  const need = Math.ceil(seconds / ceiling);
  const room = Math.max(1, Math.floor(seconds / PACE.minBeat));
  return Math.max(1, Math.min(need, room));
}

const KIT_NAMES = ["mechanism", "geomap", "datachart", "callout"];
/**
 * A card whose picture is a finished motion-kit graphic (render/graphics/motion-kit.mjs): named by the shot plan, or a
 * chart with 2+ bars, or a one-place map. Marked once here as `kit`; the renderer and the critic respect the mark.
 */
export function isKitCard(/** @type {any} */ v) {
  if (v.kit === true) return true;
  if (v.type !== "card") return false;
  return KIT_NAMES.includes(v.graphic?.template) || (v.chart?.bars?.length >= 2) || Boolean(v.map && !v.map.to);
}

/** A designed moment keeps its own timing: counters, maps, charts, kinetic type, graphics, chapter titles. */
function designed(/** @type {any} */ v) {
  return isKitCard(v) || v.type !== "clip" || Boolean(v.counter || v.map || v.chart || v.graphic || v.kinetic || v.split || v.moment || v.highlight);
}

/**
 * Split every over-long picture into beats. Returns new segments; the input is not changed.
 * @param {any[]} video the timeline's segments (start, end, frames, type ...)
 * @param {{ captions?: { start: number, end: number, text: string }[], fps?: number, recipe?: ReturnType<typeof filmRecipe>, targets?: { coldOpenSeconds?: number | null, films?: number } | null }} [o] `targets` is the craft ledger's (CRAFT_TARGETS).
 * @returns {{ video: any[], report: { split: number, added: number, stillsPushed: number, longest: number, openingCuts: number, byReason: Record<string, number>, pace: { opening: number, source: "house" | "ledger" } } }}
 */
export function paceVideo(video, o = {}) {
  const fps = o.fps ?? 30;
  const pace = ceilingsFor(o.targets, o.recipe);
  const captions = o.captions ?? [];
  const sayAt = (/** @type {number} */ a, /** @type {number} */ b) => captions.filter((c) => c.start < b && c.end > a).map((c) => c.text).join(" ");
  // Tension builds toward a flash, a counter or a chapter turn: the shots just before one are tension beats.
  const peaks = video.filter((v) => v.transition === "flash" || v.counter || v.chapterTitle).map((v) => v.start);
  const out = [];
  let split = 0;
  let added = 0;
  let held = 0;
  /** @type {{ kind: string, dir: number } | null} */
  let prevStill = null;
  /** @type {Record<string, number>} */
  const byReason = {};
  for (const v of video) {
    const seconds = v.frames / fps;
    const tensionAhead = peaks.some((p) => p >= v.end - 0.01 && p - v.end < PACE.tensionLead);
    const ceiling = shotCeiling({ at: v.start, text: `${sayAt(v.start, v.end)} ${v.brief ?? ""}`, tensionAhead }, pace);
    // A still is never split (its beats would be the same picture twice): it gets motion instead. One told to
    // hold (no camera move, not written by the script: a written static is kept) for over 5 s is given a slow push.
    // A finished kit graphic (v.kit, marked once by the renderer) is never split and never punched in.
    if (isKitCard(v)) { const { punchIns, shakes, ...rest } = v; out.push({ ...rest, kit: true }); continue; }
    if (v.still) {
      // B1: every still carries its own slow move, and no two stills in a row move the same way. A script's locked
      // move is still allowed to set the direction; only a repeat of the still before it is turned around.
      const move = nextStillMove(v.move, prevStill, seconds);
      prevStill = { kind: move.kind, dir: move.dir };
      // W4: a still never sits more than STILL_BEAT_SECONDS on one framing (1 Jan 2027: 4 -> 5.5, the upper quartile of 53 winners): a longer one is re-framed in beats (the same
      // picture, a new camera move each, the second beat punched in), so the eye gets a new angle without a new file.
      const nb = stillBeats(v, seconds);
      if (nb > 1) {
        const base = Math.floor(v.frames / nb);
        let used = 0;
        for (let k = 0; k < nb; k += 1) {
          const frames = k === nb - 1 ? v.frames - used : base;
          const offset = used / fps;
          const start = Math.round((v.start + offset) * 1000) / 1000;
          const end = Math.round((v.start + (used + frames) / fps) * 1000) / 1000;
          /** @type {{ kind: string, amount: number, dir: number, ease: string, why: string, locked?: boolean }} */
          const mv = k === 0 ? move : nextStillMove({ ...move, locked: false, kind: "hold" }, prevStill, frames / fps);
          if (k > 0) prevStill = { kind: mv.kind, dir: mv.dir };
          /** @type {any} */
          const part = { ...v, id: k === 0 ? v.id : `${v.id}.${k + 1}`, start, end, frames, move: mv, beat: k + 1, beats: nb };
          if (k > 0) { delete part.transition; delete part.fadeIn; delete part.title; delete part.chip; delete part.chapterTitle; }
          if (k < nb - 1) delete part.fadeOut;
          for (const key of /** @type {const} */ (["punchIns", "shakes"])) {
            if (v[key]) part[key] = v[key].filter((/** @type {number} */ t) => t >= offset && t < offset + frames / fps).map((/** @type {number} */ t) => Math.round((t - offset) * 1000) / 1000);
            if (part[key] && !part[key].length) delete part[key];
          }
          if (k % 2 === 1) part.punchIns = [...(part.punchIns ?? []), 0];
          out.push(part);
          used += frames;
        }
        added += nb - 1;
        split += 1;
        byReason["a still re-framed in beats (never one framing over 4 s)"] = (byReason["a still re-framed in beats (never one framing over 4 s)"] ?? 0) + 1;
        held += 1;
        continue;
      }
      out.push({ ...v, move });
      held += 1;
      continue;
    }
    // A chapter's opening shot keeps its title on the first beat, which stays long enough to read it.
    const n = designed(v) ? 1 : beatCount(seconds, Math.min(v.chapterTitle ? PACE.chapterBeat : ceiling.seconds, PACE.hardLimit));
    if (n === 1) { out.push(v); continue; }
    split += 1;
    added += n - 1;
    byReason[ceiling.why] = (byReason[ceiling.why] ?? 0) + 1;
    const base = Math.floor(v.frames / n);
    let used = 0;
    for (let k = 0; k < n; k += 1) {
      const frames = k === n - 1 ? v.frames - used : base;
      const offset = used / fps;
      const start = Math.round((v.start + offset) * 1000) / 1000;
      const end = Math.round((v.start + (used + frames) / fps) * 1000) / 1000;
      const speed = v.speed && v.speed > 0 ? v.speed : 1;
      /** @type {any} */
      const part = { ...v, id: k === 0 ? v.id : `${v.id}.${k + 1}`, start, end, frames, sourceIn: v.still ? 0 : Math.round(((v.sourceIn ?? 0) + offset * speed) * 100) / 100, beat: k + 1, beats: n };
      // Only the first beat carries the entry; only the last carries the exit.
      if (k > 0) { delete part.transition; delete part.fadeIn; delete part.title; delete part.chip; delete part.chapterTitle; }
      if (k < n - 1) delete part.fadeOut;
      // The Edit Director's punch-ins and shakes belong to the beat they fall in.
      for (const key of /** @type {const} */ (["punchIns", "shakes"])) {
        if (v[key]) part[key] = v[key].filter((/** @type {number} */ t) => t >= offset && t < offset + frames / fps).map((/** @type {number} */ t) => Math.round((t - offset) * 1000) / 1000);
        if (part[key] && !part[key].length) delete part[key];
      }
      // The second beat, the fourth ...: a punch-in, the editor's cheap new angle on the same take.
      if (k % 2 === 1) part.punchIns = [...(part.punchIns ?? []), 0];
      out.push(part);
      used += frames;
    }
  }
  const lengths = out.filter((v) => v.type !== "black").map((v) => v.frames / fps);
  return { video: out, report: { split, added, stillsPushed: held, longest: lengths.length ? Math.max(...lengths) : 0, openingCuts: out.filter((v) => v.start > 0 && v.start < pace.opening).length, byReason, pace: { opening: pace.opening, source: pace.source } } };
}
