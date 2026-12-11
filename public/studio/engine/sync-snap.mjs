/**
 * E4: land every cut and number card on the word it belongs to.
 *
 * The audit (sync-audit.mjs) found a third of the cuts in a pause between words, and number cards up to 4 s before
 * the number is said. This moves a shot's start to the nearest word start (within `window`) when it sits in a gap,
 * and a number card onto the moment its number is spoken. The shot before gives or takes the time (its end follows),
 * no shot becomes shorter than `minSeconds`, and the voice never moves: only the picture's clock does.
 */
import { NUMBER_CARD_TYPES, SYNC, auditWords, distanceToWord, numberOf, numberSpokenAt } from "./sync-audit.mjs";

/**
 * @param {any[]} shots in film order, each { start, end, type, ... }
 * @param {any} wordsIn
 * @param {{ window?: number, minSeconds?: number }} [o]
 * @returns {{ shots: any[], moved: number, numbersMoved: number }}
 */
export function snapShots(shots, wordsIn, o = {}) {
  const words = auditWords(wordsIn);
  const out = shots.map((s) => ({ ...s }));
  if (!words.length) return { shots: out, moved: 0, numbersMoved: 0 };
  const window = o.window ?? 1.0;
  const minLen = o.minSeconds ?? 1.0;
  let moved = 0, numbersMoved = 0;
  /** @param {number} i @param {number} to */
  const move = (i, to) => {
    const prev = i > 0 ? out[i - 1] : null;
    const cur = out[i];
    if (prev && Math.abs(Number(prev.end) - Number(cur.start)) > 0.05) return false; // not adjacent: leave it
    // W10: a shot is never made shorter than minSeconds, and a shot that is already shorter than that (a 0.3 s kinetic flash)
    // is never made shorter at all (it may grow). Before, every such flash refused every move: 9 of the 12 late items on Hyatt.
    const keep = (/** @type {any} */ x, /** @type {number} */ len) => Math.min(minLen, Number(x.end) - Number(x.start)) <= len + 1e-9;
    if (prev && !keep(prev, to - Number(prev.start))) return false;
    if (!keep(cur, Number(cur.end) - to)) return false;
    if (prev) prev.end = Math.round(to * 1000) / 1000;
    cur.start = Math.round(to * 1000) / 1000;
    if (Number.isFinite(Number(cur.seconds))) cur.seconds = Math.round((Number(cur.end) - to) * 1000) / 1000;
    if (prev && Number.isFinite(Number(prev.seconds))) prev.seconds = Math.round((to - Number(prev.start)) * 1000) / 1000;
    return true;
  };
  for (let i = 1; i < out.length; i += 1) {
    const s = out[i];
    const value = NUMBER_CARD_TYPES.has(String(s.type)) || s.counter ? numberOf(String(s.text ?? s.counter?.text ?? s.subject ?? "")) : null;
    if (value !== null && value !== undefined) {
      const said = numberSpokenAt(value, words, Number(s.start));
      if (said !== null && said !== undefined && Math.abs(said - Number(s.start)) > SYNC.withinSeconds && said > Number(s.start) && said < Number(s.end) - 0.3) {
        if (move(i, said)) { numbersMoved += 1; moved += 1; }
        continue;
      }
    }
    const off = distanceToWord(Number(s.start), words);
    if (off === null || off <= SYNC.withinSeconds) continue;
    // Where a cut in a pause can land: the next word's start, or the end of the word just said (the picture changes as
    // the sentence finishes). Nearest first; the first one that keeps every shot long enough wins.
    const t0 = Number(s.start);
    const spots = [];
    for (const w of words) {
      const ws = /** @type {number} */ (w.start), we = /** @type {number} */ (w.end);
      if (Math.abs(ws - t0) <= window) spots.push(ws);
      if (we <= t0 && t0 - we <= window) spots.push(we + SYNC.wordSpanSlack);
    }
    spots.sort((a, b) => Math.abs(a - t0) - Math.abs(b - t0));
    for (const to of spots) { if (move(i, to)) { moved += 1; break; } }
  }
  return { shots: out, moved, numbersMoved };
}
