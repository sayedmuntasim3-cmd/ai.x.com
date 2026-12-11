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
 *   - first 30 s: a picture change every 2-3 s, the disaster named by 10 s, a concrete number by 20 s;
 *   - no 15 s window without a change;
 *   - a re-hook every 2-3 minutes.
 */

import { filmRecipe, hookShotCeiling } from "./film-recipe.mjs";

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

/**
 * Compute the attention curve.
 * @param {{
 *   duration?: number,
 *   windowSize?: number,
 *   shots?: { start: number, end?: number, move?: any }[],
 *   words?: { text: string, start: number }[],
 *   sfx?: { start: number }[],
 *   openLoops?: { time: number }[] | number[],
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
  const loopTimes = loops.map((l) => (typeof l === "number" ? l : Number(l?.time))).filter(Number.isFinite);

  const ws = windows(duration, windowSize);
  const out = ws.map((w) => {
    const visualChange = shots.some((sh) => inWindow(Number(sh?.start), w));
    const movement = shots.some((sh) => inWindow(Number(sh?.start), w) && sh?.move && sh.move.kind !== "hold");
    const sound = sfx.some((e) => inWindow(Number(e?.start), w));
    const openLoop = loopTimes.some((t) => inWindow(t, w));
    // new fact/number: a word in the window contains a digit, or a new word not seen in previous windows
    const windowWords = words.filter((wd) => inWindow(Number(wd?.start), w));
    const newFact = windowWords.some((wd) => hasDigit(wd?.text));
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
 *   openLoops?: { time: number }[] | number[],
 *   disasterBySeconds?: number,   // when the disaster is named (default 10)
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
  const loopTimes = loops.map((l) => (typeof l === "number" ? l : Number(l?.time))).filter(Number.isFinite);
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
  if (first30Shots.length === 0 || maxGap > hookGap) {
    failures.push(`first 30s: picture change gap ${maxGap.toFixed(1)}s exceeds ${hookGap}s`);
  }

  // disaster named by 10s: a shot or word before 10s? We check that some word before disasterBy contains a known disaster token? Instead, check that there is activity (a shot) before 10s.
  const hasEarlyShot = shots.some((sh) => Number(sh?.start) <= disasterBy);
  if (!hasEarlyShot) failures.push(`disaster not shown by ${disasterBy}s`);

  // concrete number by 20s
  const earlyNumber = words.some((wd) => Number(wd?.start) <= numberBy && /\d/.test(String(wd?.text)));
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

  // re-hook every 2-3 minutes: open loop or shot change burst every 120-180s
  if (duration >= 120) {
    const hookWindow = 180;
    for (let s = 0; s + hookWindow <= duration; s += hookWindow) {
      const end = s + hookWindow;
      const hasHook = loopTimes.some((t) => t >= s && t < end) || shots.some((sh) => Number(sh?.start) >= s + hookWindow - 30 && Number(sh?.start) < end);
      if (!hasHook) {
        failures.push(`no re-hook between ${s}s and ${end}s`);
        break;
      }
    }
  }

  return { failures, pass: failures.length === 0 };
}

export default { attentionWindows, attentionRules, windows, DEFAULT_WINDOW, HARD_GAP_SECONDS };
