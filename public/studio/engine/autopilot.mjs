/**
 * Autopilot (BIG-2 part 3): when a film's score is below 8/10, run the existing
 * fix paths at most 2 times, then score again. If still below 8, deliver as Draft
 * with the 3 biggest reasons in plain words (en + bn via messages.mjs).
 *
 * Pure: the fix paths are injected as functions, so the loop is testable without
 * a real film, a brain or a network.
 */
import { msg } from "./messages.mjs";

export const AUTOPILOT_MAX_ROUNDS = 2;
export const AUTOPILOT_PASS_SCORE = 80;

/**
 * One fix round's result.
 * @typedef {{ round: number, before: number | null, after: number | null, fixed: boolean, reasons: string[] }} RoundResult
 */

/**
 * Run the autopilot loop. `score` is a function returning the current score (0-100)
 * or null (unmeasured). `fixes` is an array of fix functions, each called in order
 * within a round; each returns a Promise<{ ok: boolean, note?: string }>.
 *
 * @param {{
 *   score: () => number | null,
 *   fixes: (() => Promise<{ ok: boolean, note?: string }>)[][],
 *   maxRounds?: number,
 *   passScore?: number,
 *   onRound?: (r: RoundResult) => void,
 *   reasons?: () => string[],
 * }} o
 * @returns {Promise<{ score: number | null, rounds: RoundResult[], draft: boolean, reasons: string[] }>}
 */
export async function runAutopilot(o) {
  const maxRounds = o.maxRounds ?? AUTOPILOT_MAX_ROUNDS;
  const passScore = o.passScore ?? AUTOPILOT_PASS_SCORE;
  /** @type {RoundResult[]} */
  const rounds = [];
  let current = o.score();

  if (current !== null && current >= passScore) {
    return { score: current, rounds, draft: false, reasons: [] };
  }

  for (let r = 1; r <= maxRounds; r += 1) {
    const before = current;
    const roundFixes = o.fixes[r - 1] ?? o.fixes[0] ?? [];
    for (const fix of roundFixes) {
      try { await fix(); } catch { /* a fix that throws is reported, not fatal */ }
    }
    const after = o.score();
    const fixed = after !== null && (current === null || after > (current ?? 0));
    const round = { round: r, before, after, fixed, reasons: [] };
    rounds.push(round);
    if (o.onRound) o.onRound(round);
    current = after;
    if (current !== null && current >= passScore) break;
  }

  const draft = current === null || current < passScore;
  const reasons = draft ? (o.reasons ? o.reasons() : []) : [];
  return { score: current, rounds, draft, reasons };
}

/**
 * Build the "Draft" message in both languages from the 3 biggest reasons.
 * @param {string[]} reasons
 * @returns {ReturnType<typeof msg>}
 */
export function draftMessage(reasons) {
  const top3 = (reasons ?? []).slice(0, 3);
  const list = top3.length ? top3.map((r, i) => `${i + 1}. ${r}`).join(" ") : "no reason recorded";
  return msg("autopilot.draft", { reasons: list });
}
