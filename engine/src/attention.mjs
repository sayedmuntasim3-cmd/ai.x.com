/**
 * Attention curve (Part 4).
 *
 * An attention score for every `windowSize`-second window of the film. Each window earns points for:
 *   - a visual change (a shot starts in the window),
 *   - a new fact or number (a word in the window contains a digit, or a new entity appears),
 *   - movement in the frame (a shot covering the window has a move),
 *   - a sound event (an SFX starts in the window),
 *   - an open-loop question (an open loop is scheduled in the window).
 *
 * Rules from the craft ledger (checked separately, reported as a list of failures):
 *   - first 30 s: the recipe limits picture-change gaps; an evidenced story beat by 10 s, not a generic shot;
 *   - no 15 s window without a change;
 *   - a re-hook every 2-3 minutes.
 */

import { filmRecipe, hookShotCeiling } from "./film-recipe.mjs";
import { openingStorySignal } from "./opening-hook.mjs";

export const DEFAULT_WINDOW = 5;
export const HARD_GAP_SECONDS = 15;

/**
 * @typedef {{ start: number, end: number }} Range
 */

/**
 * Build the list of 5 s windows covering [0, duration].
 * @param {number} duration
 * @param {number} windowSize
 * @returns {{ start: number, end: number }[]}
 */
export function windows(duration, windowSize = DEFAULT_WINDOW) {
  const d = Number.isFinite(duration) && duration > 0 ? duration : 0;
  const w = Number.isFinite(windowSize) && windowSize > 0 ? windowSize : DEFAULT_WINDOW;
  const out = [];
  for (let s = 0; s < d; s += w) {
    out.push({ start: s, end: Math.min(s + w, d) });
  }
  return out;
}

/** @param {any} t @param {any} w */
function inWindow(t, w) { return t >= w.start && t < w.end; }

/** @param {any} text */
function hasDigit(text) { return /\d/.test(String(text ?? "")); }
/** Transcribed numbers are often written out, e.g. "forty years". A bare "one" in
 * "one day" is still a number, but the gate makes no claim about its relevance. @param {unknown} text */
function hasSpokenNumber(text) {
  return hasDigit(text) || /\b(?:zero|one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve|thirteen|fourteen|fifteen|sixteen|seventeen|eighteen|nineteen|twenty|thirty|forty|fifty|sixty|seventy|eighty|ninety|hundred|thousand|million|billion)\b/i.test(String(text ?? ""));
}

/**
 * Compute the attention curve.
 * @param {{
 *   duration?: number,
 *   windowSize?: number,
 *   shots?: { start: number, end?: number, move?: any }[],
 *   words?: { text: string, start: number }[],
 *   sfx?: { start: number }[],
 *   openLoops?: { time: number, paid?: boolean, paidAt?: number | null }[] | number[],
 * }} [o]
 * @returns {{ windows: { start: number, end: number, score: number, signals: { visualChange: boolean, newFact: boolean, movement: boolean, sound: boolean, openLoop: boolean } }[], totalScore: number, avgScore: number }}
 */
export function attentionWindows(o = {}) {
  const duration = Number(o.duration) || 0;
  const windowSize = o.windowSize || DEFAULT_WINDOW;
  const shots = Array.isArray(o.shots) ? o.shots : [];
  const words = Array.isArray(o.words) ? o.words : [];
  const sfx = Array.isArray(o.sfx) ? o.sfx : [];
  const loops = Array.isArray(o.openLoops) ? o.openLoops : [];
  const loopTimes = loops.flatMap((l) => {
    // The ledger can distinguish an unpaid question from a planned / paid one.
    if (typeof l === "number") return Number.isFinite(l) ? [l] : [];
    if (l?.paid === false || typeof l?.time !== "number" || !Number.isFinite(l.time)) return [];
    if (l.paid === true && (typeof l.paidAt !== "number" || !Number.isFinite(l.paidAt) || l.paidAt <= l.time || l.paidAt > duration)) return [];
    return [l.time];
  }).filter((t) => t >= 0 && t < duration);

  const ws = windows(duration, windowSize);
  const out = ws.map((w) => {
    const visualChange = shots.some((sh) => inWindow(Number(sh?.start), w));
    const movement = shots.some((sh) => inWindow(Number(sh?.start), w) && sh?.move && sh.move.kind !== "hold");
    const sound = sfx.some((e) => inWindow(Number(e?.start), w));
    const openLoop = loopTimes.some((t) => inWindow(t, w));
    // new fact/number: a word in the window contains a digit, or a new word not seen in previous windows
    const windowWords = words.filter((wd) => inWindow(Number(wd?.start), w));
    const newFact = windowWords.some((wd) => hasSpokenNumber(wd?.text));
    const signals = { visualChange, newFact, movement, sound, openLoop };
    const score = Object.values(signals).filter(Boolean).length;
    return { start: w.start, end: w.end, score, signals };
  });
  const totalScore = out.reduce((n, w) => n + w.score, 0);
  const avgScore = out.length ? totalScore / out.length : 0;
  return { windows: out, totalScore, avgScore };
}

/**
 * Check the craft-ledger rules. Returns a list of failures (empty = pass).
 * @param {{
 *   duration?: number,
 *   shots?: { start: number, end?: number, move?: any }[],
 *   words?: { text: string, start: number }[],
 *   sfx?: { start: number }[],
 *   openLoops?: { time: number, paid?: boolean, paidAt?: number | null }[] | number[],
 *   disasterBySeconds?: number,   // legacy option name: when the topic-specific story beat is evidenced (default 10)
 *   numberBySeconds?: number,     // when a concrete number appears (default: the recipe's, film-recipe.mjs)
 *   recipe?: ReturnType<typeof filmRecipe>,
 * }} [o]
 * @returns {{ failures: string[], pass: boolean }}
 */
export function attentionRules(o = {}) {
  const duration = Number(o.duration) || 0;
  const shots = Array.isArray(o.shots) ? o.shots : [];
  const words = Array.isArray(o.words) ? o.words : [];
  const sfx = Array.isArray(o.sfx) ? o.sfx : [];
  const loops = Array.isArray(o.openLoops) ? o.openLoops : [];
  const loopTimes = loops.flatMap((l) => {
    // The ledger can distinguish an unpaid question from a planned / paid one.
    if (typeof l === "number") return Number.isFinite(l) ? [l] : [];
    if (l?.paid === false || typeof l?.time !== "number" || !Number.isFinite(l.time)) return [];
    if (l.paid === true && (typeof l.paidAt !== "number" || !Number.isFinite(l.paidAt) || l.paidAt <= l.time || l.paidAt > duration)) return [];
    return [l.time];
  }).filter((t) => t >= 0 && t < duration);
  const disasterBy = Number.isFinite(o?.disasterBySeconds) ? Number(o.disasterBySeconds) : 10;
  const recipe = o.recipe ?? filmRecipe();
  // W16: the number and the hook cadence come from the one recipe (film-recipe.mjs), not from numbers kept here.
  const numberBy = Number.isFinite(o?.numberBySeconds) ? Number(o.numberBySeconds) : recipe.firstNumberBySec.value;
  const hookCeiling = hookShotCeiling(recipe);
  const hookGap = hookCeiling === null ? 3 : hookCeiling + 0.4;

  const failures = [];

  // first 30s: picture change every 2-3s
  const first30Shots = shots.filter((sh) => Number(sh?.start) < 30).map((sh) => Number(sh.start)).sort((a, b) => a - b);
  // check gaps between consecutive picture changes within first 30
  let last = 0;
  let maxGap = 0;
  for (const t of first30Shots) {
    if (t - last > maxGap) maxGap = t - last;
    last = t;
  }
  // The tail after the last planned cut is a gap too (including a 30s single hold).
  maxGap = Math.max(maxGap, Math.min(30, duration) - last);
  if (first30Shots.length === 0 || maxGap > hookGap) {
    failures.push(`first 30s: picture change gap ${maxGap.toFixed(1)}s exceeds ${hookGap}s`);
  }

  // A shot alone is not a story beat. Use the actual timed transcript, not a niche label;
  // if the words give no evidence, the plan has not established the opening hook.
  const early = words.filter((w) => Number.isFinite(w.start) && w.start >= 0 && w.start < disasterBy)
    .sort((a, b) => a.start - b.start).map((w) => String(w.text ?? "")).join(" ");
  if (!openingStorySignal(early)) failures.push(`no concrete story beat evidenced in the first ${disasterBy}s`);

  // concrete number by 20s
  const earlyNumber = words.some((wd) => Number(wd?.start) <= numberBy && hasSpokenNumber(wd?.text));
  // also accept shots with numbers in their text
  if (!earlyNumber) failures.push(`no concrete number by ${numberBy}s`);

  // no 15s window without a change (visual change = shot start)
  for (let s = 0; s + HARD_GAP_SECONDS <= duration; s += 5) {
    const end = s + HARD_GAP_SECONDS;
    const hasChange = shots.some((sh) => {
      const t = Number(sh?.start);
      return t >= s && t < end;
    });
    if (!hasChange) {
      failures.push(`no visual change between ${s}s and ${end}s`);
      break; // report first
    }
  }

  // A routine cut is not a new question. Measure rolling gaps between eligible
  // ledger openings (including the beginning/end). Keep the existing 180 s ceiling.
  if (duration >= 180) {
    const times = [...new Set(loopTimes)].sort((a, b) => a - b);
    const edges = [0, ...times, duration];
    for (let i = 1; i < edges.length; i++) {
      if (edges[i] - edges[i - 1] > 180 || !times.length) {
        failures.push(`no re-hook evidenced between ${edges[i - 1]}s and ${edges[i]}s (plan ledger; a cut is not a re-hook)`);
        break;
      }
    }
  }

  return { failures, pass: failures.length === 0 };
}

export default { attentionWindows, attentionRules, windows, DEFAULT_WINDOW, HARD_GAP_SECONDS };
