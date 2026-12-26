/**
 * E4: land every cut and number card on the word it belongs to.
 *
 * The audit (sync-audit.mjs) found a third of the cuts in a pause between words, and number cards up to 4 s before
 * the number is said. This moves a shot's start to the nearest word start (within `window`) when it sits in a gap,
 * and a number card onto the moment its number is spoken. The shot before gives or takes the time (its end follows),
 * no shot becomes shorter than `minSeconds`, and the voice never moves: only the picture's clock does.
 */
import { SYNC, auditWords, distanceToWord, isNumberCard, numberOf, numberSpokenAt } from "./sync-audit.mjs";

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
    const value = isNumberCard(s) ? numberOf(String(s.text ?? s.counter?.text ?? s.subject ?? "")) : null;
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

/**
 * Phase 4 (16 Dec 2026): the number a viewer sees lands on the word that says it, in the renderer's own timeline.
 * snapShots runs on the plan, but the renderer adds number graphics afterwards (design fill, callouts, counters), and
 * a card that came in late was never pulled earlier. Run 49814109695 (16 Dec): 12 graphic numbers, 11 more than 0.3 s
 * from their word (worst 3 s). Here every shot that shows a number (a counter, a number card, a callout's value) moves
 * its cut, both ways, onto the moment the number is spoken; the shot before gives or takes the time, frames stay exact.
 * @param {any[]} video the renderer's shots (start, end, frames), changed in place
 * @param {{ start: number, end: number, text: string }[]} wordsIn
 * @param {{ fps?: number, minSeconds?: number, lead?: number }} [o] lead: how early the graphic arrives (it is drawn as the word starts)
 * @returns {{ moved: { id: string, from: number, to: number }[], kept: number, rippled: { id: string, from: number, to: number }[], folded: { id: string, from: number, to: number }[] }}
 */
export function landNumbers(video, wordsIn, o = {}) {
  const words = auditWords(wordsIn);
  const fps = o.fps ?? 30, minLen = o.minSeconds ?? 1.0, lead = o.lead ?? 0.08;
  /** @type {{ id: string, from: number, to: number }[]} */
  const moved = [];
  /** Shots beside it that slid to make room, and doubled number graphics that were folded away. @type {{ id: string, from: number, to: number }[]} */
  const rippled = [], folded = /** @type {{ id: string, from: number, to: number }[]} */ ([]);
  const REACH = 4;
  let kept = 0;
  if (!words.length || !Array.isArray(video)) return { moved, kept, rippled, folded };
  const r3 = (/** @type {number} */ x) => Math.round(x * 1000) / 1000;
  const shownText = (/** @type {any} */ v) => {
    const g = v?.graphic;
    if (g && !Array.isArray(g) && (g.template === "callout" || g.template === "counter")) return String(g.data?.value ?? g.data?.text ?? "");
    return isNumberCard(v) ? String(v.text ?? v.counter?.text ?? v.subject ?? "") : "";
  };
  const shown = (/** @type {any} */ v) => numberOf(shownText(v));
  // Source-backed paired approximations are one graphic with two quantities. Keep
  // the first value for timing, but require the entire pair (including its unit)
  // to agree before folding; a nearby single figure is not that same graphic.
  const pair = (/** @type {any} */ v) => {
    const text = shownText(v).toLowerCase().trim().replace(/\s+/g, " ");
    return /^about \d[\d,.]*(?: (?:thousand|million|billion))? and \d[\d,.]*(?: |$)/.test(text) ? text : null;
  };
  const sameNumber = (/** @type {any} */ a, /** @type {any} */ b) => shown(a) === shown(b) && pair(a) === pair(b);
  for (let i = 1; i < video.length; i += 1) {
    const cur = video[i], prev = video[i - 1];
    const value = shown(cur);
    if (value === null || value === undefined) continue;
    const start = Number(cur.start), end = Number(cur.end);
    const said = numberSpokenAt(value, words, start);
    if (said === null || said === undefined || !Number.isFinite(said) || Math.abs(said - start) > 6) continue;
    if (Math.abs(said - start) <= SYNC.withinSeconds) { kept += 1; continue; }
    if (Math.abs(Number(prev.end) - start) > 0.05) continue; // not adjacent: leave it
    // The shot before already says this number on its word: two graphics for one figure, the late one goes and the first holds
    // (Teton film 592, 22 Dec: "10 years" on its word, then a second "10 years" 0.9 s late).
    if (said < start && sameNumber(prev, cur) && Math.abs(Number(prev.start) - said) <= SYNC.withinSeconds && framesOf(prev) + framesOf(cur) <= 6 * fps) {
      resize(prev, framesOf(prev) + framesOf(cur)); prev.end = cur.end;
      folded.push({ id: String(cur.id ?? i), from: r3(start), to: Number(prev.start) });
      video.splice(i, 1); i -= 1;
      continue;
    }
    const to = Math.round(Math.max(0, said - lead) * fps) / fps;
    const k = Math.round((to - start) * fps); // frames the cut moves (+ later, - earlier)
    const pf = framesOf(prev);
    const cf = framesOf(cur);
    // The number keeps 0.6 s on screen after its word, and no shot falls under minSeconds (a shot already shorter may only grow).
    // When the neighbour alone cannot give the time, up to REACH shots pass it along: each gives what it can and slides the rest,
    // so the number still lands (Teton films 545 and 572, 20 Dec: a "240" 1.6 s after its word because the shot before was short).
    if (cf - k < Math.round(0.6 * fps) || cf - k < floorOf(cf)) {
      if (k <= 0) continue;
      const next = video[i + 1];
      // The next shot already says this number on its word: two graphics for one figure, the early one goes and the shot before holds.
      if (next && sameNumber(next, cur) && Math.abs(Number(next.start) - said) <= SYNC.withinSeconds && Math.abs(Number(next.start) - end) <= 0.05) {
        resize(prev, pf + cf); prev.end = next.start;
        folded.push({ id: String(cur.id ?? i), from: r3(start), to: Number(next.start) });
        video.splice(i, 1); i -= 1;
        continue;
      }
      const plan = reach(i + 1, 1, Math.max(Math.round(0.6 * fps), floorOf(cf)) - (cf - k));
      if (!plan) continue;
      apply(i, k, [{ at: i - 1, give: -k }, { at: i, give: k - plan.reduce((n, x) => n + x.give, 0) }, ...plan]);
      continue;
    }
    const plan = k >= 0 ? [{ at: i - 1, give: -k }] : reach(i - 1, -1, -k);
    if (!plan) continue;
    apply(i, k, [{ at: i, give: k }, ...plan]);
  }
  return { moved, kept, rippled, folded };

  /** Frames a shot of f frames must keep. @param {number} f */
  function floorOf(f) { return Math.min(Math.round(minLen * fps), f); }
  /** @param {any} v */
  function framesOf(v) { return Number(v.frames) || Math.round((Number(v.end) - Number(v.start)) * fps); }
  /** @param {any} v @param {number} f */
  function resize(v, f) { v.frames = f; if (Number.isFinite(Number(v.seconds))) v.seconds = r3(f / fps); }
  /**
   * Who gives `need` frames, walking from shot `from` in direction `dir`; null when they cannot, or when a shot on the way
   * shows a number that sliding would take off its own word.
   * @param {number} from @param {1 | -1} dir @param {number} need
   */
  function reach(from, dir, need) {
    /** @type {{ at: number, give: number }[]} */
    const out = [];
    for (let j = from, left = need, n = 0; n < REACH && j >= 0 && j < video.length; j += dir, n += 1) {
      const v = video[j], beside = video[j - dir];
      if (beside && Math.abs(dir > 0 ? Number(v.start) - Number(beside.end) : Number(v.end) - Number(beside.start)) > 0.05) return null;
      const f = framesOf(v), give = Math.min(left, Math.max(0, f - floorOf(f)));
      out.push({ at: j, give });
      left -= give;
      // The start of this shot slides by what was still owed when it moved: before giving (later), or after giving (earlier).
      const slide = dir > 0 ? left + give : -left;
      const value = shown(v);
      if (slide && value !== null && value !== undefined) {
        const at = Number(v.start), word = numberSpokenAt(value, words, at);
        if (word !== null && word !== undefined && Math.abs(at + slide / fps - word) > SYNC.withinSeconds && Math.abs(at + slide / fps - word) > Math.abs(at - word)) return null;
      }
      if (left <= 0) return out;
    }
    return null;
  }
  /** Frames change hands, then every cut between the first and the last giver is laid again. @param {number} i @param {number} k @param {{ at: number, give: number }[]} gives */
  function apply(i, k, gives) {
    const first = Math.min(...gives.map((g) => g.at)), last = Math.max(...gives.map((g) => g.at));
    const was = video.slice(first, last + 1).map((v) => Number(v.start));
    for (const g of gives) resize(video[g.at], framesOf(video[g.at]) - g.give);
    for (let j = first; j <= last; j += 1) {
      if (j > first) video[j].start = video[j - 1].end;
      if (j < last || last === i) video[j].end = r3(Number(video[j].start) + video[j].frames / fps);
      const from = was[j - first], to = Number(video[j].start);
      if (Math.abs(to - from) > 0.001) (j === i ? moved : rippled).push({ id: String(video[j].id ?? j), from: r3(from), to });
    }
  }
}
