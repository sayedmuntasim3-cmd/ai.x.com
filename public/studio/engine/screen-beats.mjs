/**
 * Screen beats (31 Dec 2026, lane C): the narration is fixed, so the SCREEN carries the question, the stake and the turn.
 * Every beat is a lower-third (the shot's `title`, the same place loop-reminders.mjs writes) over the picture already there:
 * never a new card, so the card share does not move and no drawing loses its seconds.
 *
 * Why here and not only in the plan: the holding rules (holding.mjs) plan question, chapter and takeaway CARDS, and the render's
 * picture passes later turn most of them back into pictures, so their words were lost (both films of 31 Dec: "HOW MANY DIED?",
 * the clocks and the takeaway card never reached the screen). This runs after those passes, on the timeline that is drawn.
 *
 * Only words the voice says (a whole sentence, or its own figure with its own unit) and the questions of the loop ledger
 * (curiosity.mjs, open-loops.mjs). Nothing is written for the owner. Pure.
 */
import { ANSWERS } from "./curiosity.mjs";
import { opensLoop } from "./open-loops.mjs";
import { questionLine } from "./loop-reminders.mjs";
import { inDigits } from "./spoken-digits.mjs";

export const BEATS = Object.freeze({
  /** The stake is on screen by this second (film-laws.mjs LAW.stakeBy). */
  stakeBy: 33,
  /** The longest stretch without a re-hook, and for how much of the film's start that is held. */
  rehookEvery: 32,
  rehookUntil: 180,
  /** The cold open and the opening plate have the first seconds to themselves. */
  quietStart: 8,
  /** A lower-third needs this long to be read. */
  minShot: 1.9,
  maxChars: 72,
  takeawayChars: 100,
  endScreenSeconds: 20,
});

/** @typedef {{ text: string, start: number, end: number }} Sentence */

/**
 * Timed words as sentences, each with its own words (`from` is a word's place in the text). A name's "St.", "Dr." or initial ends none.
 * The one reader of timed words: the screen lines and the explanations (render/explain-sequences.mjs) both use it.
 * @param {any[]} words
 */
export function wordSentences(words) {
  /** @type {(Sentence & { words: { text: string, start: number, end: number, from: number }[] })[]} */
  const out = [];
  let line = /** @type {any[]} */ ([]), at = 0;
  const close = () => { if (line.length) out.push({ text: line.map((w) => w.text).join(" "), start: line[0].start, end: line[line.length - 1].end, words: line }); line = []; at = 0; };
  for (const w of words ?? []) {
    const text = String(w?.text ?? "").trim();
    if (!text || !Number.isFinite(Number(w.start))) continue;
    line.push({ text, start: Number(w.start), end: Number(w.end ?? w.start), from: at });
    at += text.length + 1;
    if (/[.!?]["'\u201d\u2019)]*$/.test(text) && !/^(?:[A-Z]|St|Dr|Mr|Mrs|Ms|Gov|Gen|No|Mt|Ft|Jr|Sr|U\.S)\.$/.test(text)) close();
  }
  close();
  return out;
}

/** The sentences of the captions' words. @param {any[]} captions */
export const captionSentences = (captions) => wordSentences((captions ?? []).flatMap((c) => c.words ?? []));

const tidy = (/** @type {string} */ s) => inDigits(s.replace(/\s+/g, " ").trim()).replace(/^(?:and|but|so)\s+/i, "").replace(/^./, (c) => c.toUpperCase());
const whole = (/** @type {string} */ text, /** @type {number} */ max) => (text.length <= max && text.split(" ").length >= 3 ? text : null);

/** A figure the voice says with its own unit ("40 years", "185 feet", "November 2018"), else null. @param {string} sentence */
export function saidFigure(sentence) {
  const t = inDigits(sentence);
  const m = /\b(?:(?:about|nearly|more than|at least|less than|over)\s+)?\d[\d,.]*(?:\s+(?:billion|million))?[\s-](?:years?|months?|days?|hours?|minutes?|seconds?|feet|miles?|inches|gallons|tons?|people|dams|percent)(?:\s+(?:old|long|high|wide|deep|before [a-z ]{3,20}?(?=[.,;]|$)|later|earlier|away))?\b|\b(?:January|February|March|April|May|June|July|August|September|October|November|December)(?:\s+\d{1,2}(?:st|nd|rd|th)?,)?\s+(?:1[6-9]|20)\d\d\b|\bin (?:1[6-9]|20)\d\d\b/i.exec(t);
  return m ? m[0].replace(/^./, (c) => c.toUpperCase()) : null;
}

/** A sentence on which the story turns. */
const TURN = /^(?:but|then|yet|until|instead|suddenly|nobody|no one|never|almost at once|for the first time)\b|^(?:and )?that (?:is|was) (?:exactly )?(?:what|when|why)\b|\b(?:there is one|but there|failed\b|warned|collapsed|changed|problem|error)\b/i;

/**
 * What one sentence can put on screen, and how strong a hook it is (3 a question, 2 a figure, 1 a turn).
 * @param {Sentence} s @returns {{ text: string, kind: string, rank: number } | null}
 */
export function hookOf(s) {
  const line = tidy(s.text);
  if (/\?$/.test(line)) { const q = questionLine(s.text); return q && !q.endsWith("…?") ? { text: q, kind: "question", rank: 3 } : null; }
  const figure = saidFigure(s.text);
  if (figure) return { text: whole(line, BEATS.maxChars) ?? figure, kind: "number", rank: 2 };
  if ((TURN.test(s.text) || opensLoop(s.text)) && whole(line, BEATS.maxChars)) return { text: line, kind: "turn", rank: 1 };
  return null;
}

/**
 * The film's own stated loss or cost: the largest death toll, else the largest money figure, in a sentence the voice says.
 * @param {Sentence[]} sentences @returns {(Sentence & { line: string, kind: string }) | null}
 */
export function statedStake(sentences) {
  for (const kind of ["toll", "cost"]) {
    const test = ANSWERS.find((a) => a.kind === kind)?.test;
    const found = sentences.map((s) => ({ ...s, line: tidy(s.text), kind }))
      .filter((s) => test?.test(s.text) && !/\?$/.test(s.text) && !/\b(?:could|might|would|may|if)\b/i.test(s.text) && whole(s.line, BEATS.maxChars));
    const size = (/** @type {string} */ t) => Math.max(0, ...(t.match(/\d[\d,]*/g) ?? []).map((n) => Number(n.replace(/,/g, ""))).filter((n) => n < 1600 || n > 2100));
    if (found.length) return found.sort((a, b) => size(b.line) - size(a.line) || a.start - b.start)[0];
  }
  return null;
}

/** The closing lesson in the voice's own words: a line that stands alone, from the last stretch of the film. @param {Sentence[]} sentences @param {number} duration */
export function takeawayLine(sentences, duration) {
  const tail = sentences.filter((s) => s.start >= duration - 60 && s.start < duration - 4 && !/\?$/.test(s.text)
    && !/^(?:and|but|so|they|it|that|this|he|she|which|or)\b/i.test(s.text) && s.text.split(" ").length >= 5 && whole(tidy(s.text), BEATS.takeawayChars));
  const lesson = /\b(?:lesson|safest|matters|remember|reminder|never again|not the same|both things|should|must|always|only)\b/i;
  return tail.filter((s) => lesson.test(s.text)).at(-1) ?? tail.at(-1) ?? null;
}

/** A shot that already puts words or a designed thing on screen. @param {any} v */
const speaks = (v) => Boolean(v.type === "card" || v.openingTitle || v.title || v.third || v.moment || v.counter || v.chart || v.map || v.chapterTitle || v.dateStamp || (v.graphic && v.graphic.template));
/** A picture a lower-third can sit on. @param {any} v */
const free = (v) => v.type === "clip" && v.url && !speaks(v) && !v.smallDocument && !v.highlight && !v.kit && !v.openingStamp && !v.coldOpen && !v.split?.length
  && Number(v.end) - Number(v.start) >= BEATS.minShot;

/**
 * Put the beats on a timeline. Returns the new shot list, what was placed and what could not be, and `closed`: the planted
 * questions the stake answers earlier than the ledger planned (id -> second it is answered on screen).
 * @param {{ video: any[], captions: any[], loops?: any[], duration: number }} o
 */
export function screenBeats(o) {
  const video = (o.video ?? []).map((v) => ({ ...v }));
  const duration = Number(o.duration) || 0;
  const sentences = captionSentences(o.captions);
  const loops = o.loops ?? [];
  /** @type {{ at: number, shot: string, kind: string, text: string }[]} */ const placed = [];
  /** @type {{ at: number, kind: string, reason: string }[]} */ const skipped = [];
  /** @type {Record<string, number>} */ const closed = {};
  const last = duration - BEATS.endScreenSeconds;
  const shown = (/** @type {string} */ text) => video.some((v) => [v.title, v.type === "card" ? v.text : ""].some((t) => String(t ?? "").toLowerCase() === text.toLowerCase()));

  /** The free shot that starts nearest `at`, within [from, to]. */
  const put = (/** @type {string} */ kind, /** @type {string} */ text, /** @type {number} */ at, /** @type {number} */ from, /** @type {number} */ to) => {
    if (shown(text)) return null;
    const v = video.filter((x) => free(x) && Number(x.start) >= from - 1e-6 && Number(x.start) <= to).sort((a, b) => Math.abs(a.start - at) - Math.abs(b.start - at))[0];
    if (!v) { skipped.push({ at, kind, reason: `no free picture between ${from.toFixed(0)} and ${to.toFixed(0)} s for "${text.slice(0, 40)}"` }); return null; }
    v.title = text;
    v.beat_ = kind;
    placed.push({ at: Number(v.start), shot: String(v.id ?? ""), kind, text });
    return v;
  };

  // 1. The stake, by 33 s.
  const stake = statedStake(sentences);
  if (!stake) skipped.push({ at: 0, kind: "stake", reason: "the narration states no death toll or money figure" });
  else {
    const at = Math.max(BEATS.quietStart, Math.min(stake.start, BEATS.stakeBy - 5));
    const v = put("stake", stake.line, at, BEATS.quietStart, BEATS.stakeBy - BEATS.minShot);
    if (v) for (const l of loops) if (l.planted && l.kind === stake.kind && l.paidAt > v.start && l.openedAt < v.start) closed[l.id] = Number(v.start);
  }

  // 2. The takeaway, once, at the end (placed before the hooks so no hook takes its picture).
  const take = duration > 0 ? takeawayLine(sentences, duration) : null;
  if (take) put("takeaway", tidy(take.text), take.start, take.start - 0.5, Math.min(duration - 4, take.start + 14));
  else skipped.push({ at: last, kind: "takeaway", reason: "no closing sentence that stands alone" });

  // 3. Questions: asked on screen when they open, and closed with the voice's own answering line where it is evidenced.
  for (const l of loops) {
    const opened = Number(l.openedAt);
    const paidAt = closed[l.id] ?? (l.paid ? Number(l.paidAt) : null);
    const q = questionLine(l.question);
    if (!q || q.endsWith("…?") || !(opened < last)) continue;
    // A question the voice asks is heard; on screen it earns its place in the first three minutes or when it is answered.
    if (!l.planted && opened > BEATS.rehookUntil && paidAt === null) continue;
    // The question may sit on the picture already running when it is asked, and never comes up after its answer.
    put("question", q, opened, Math.max(BEATS.quietStart, opened - 3.5), Math.min(Math.max(opened, BEATS.quietStart) + 8, paidAt === null ? Infinity : paidAt - 1));
    if (paidAt === null || closed[l.id] !== undefined || !(paidAt < last)) continue;
    const answer = sentences.find((s) => Math.abs(s.start - paidAt) < 0.6);
    const line = answer ? whole(tidy(answer.text), BEATS.takeawayChars) ?? saidFigure(answer.text) : null;
    if (line) put("answer", line, paidAt, paidAt - 0.6, paidAt + 8);
  }

  // 4. A re-hook at least every 32 s through the first three minutes.
  const until = Math.min(BEATS.rehookUntil, last);
  const marks = () => video.filter(speaks).map((v) => Number(v.start)).filter((t) => t < until).sort((a, b) => a - b);
  let from = 0;
  for (let guard = 0; guard < 40 && from + BEATS.rehookEvery < until; guard += 1) {
    const next = marks().find((t) => t > from + 0.5);
    if (next !== undefined && next - from <= BEATS.rehookEvery) { from = next; continue; }
    const hi = from + BEATS.rehookEvery;
    const lo = Math.max(BEATS.quietStart, from + 5);
    const pool = sentences.filter((s) => s.start >= lo && s.start <= hi).map((s) => ({ s, h: hookOf(s) })).filter((x) => x.h && !shown(x.h.text))
      // The strongest hook first; among equals the later one, so the stretch left behind is shorter.
      .sort((a, b) => /** @type {any} */ (b.h).rank - /** @type {any} */ (a.h).rank || b.s.start - a.s.start);
    let done = null;
    for (const x of pool) {
      const h = /** @type {{ text: string, kind: string }} */ (x.h);
      const reasons = skipped.length;
      done = put(h.kind, h.text, x.s.start, x.s.start - 0.6, Math.min(hi, x.s.start + 6));
      if (done) break;
      skipped.length = reasons;
    }
    if (done) { from = Number(done.start); continue; }
    skipped.push({ at: from, kind: "rehook", reason: `no line of the voice and free picture for a re-hook between ${from.toFixed(0)} and ${hi.toFixed(0)} s` });
    from = next ?? hi;
  }

  for (const v of video) if (v.beat_) { v.screenBeat = v.beat_; delete v.beat_; }
  return { video, placed: placed.sort((a, b) => a.at - b.at), skipped, closed };
}
