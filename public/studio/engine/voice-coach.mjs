/**
 * The voice coach (W11, 11 Dec 2026): what the owner's recorded WORDS will do to a viewer, and what to change in
 * his NEXT recording. His words are never rewritten; this reads them.
 *
 * Extends the script coach (engine/src/script-coach.mjs, which checks a draft before recording, by estimated read
 * time) to a finished voiceover film: it uses the real word times of the recording (words.json) and the numbers
 * Gemini measured on winning films (engine/src/watch-measured.mjs, docs/research/YOUTUBE_WATCH_MEASURED.md):
 * a first number by ~14 s, a first stake by ~43 s.
 *
 * Pure, no network, no model. Every sentence it shows comes from the recording; every message is in en + bn.
 */
import { msg } from "./messages.mjs";
import { WATCH_MEASURED } from "./watch-measured.mjs";
import { humanRiskEvents } from "./opening-hook.mjs";

const round1 = (/** @type {number} */ v) => Math.round(v * 10) / 10;
const both = (/** @type {string} */ code, /** @type {Record<string, any>} */ p = {}) => { const m = msg(code, p); return { en: m.en, bn: m.bn }; };

const NUMBER_WORDS = new Set(("two three four five six seven eight nine ten eleven twelve thirteen fourteen fifteen sixteen seventeen eighteen nineteen twenty thirty forty fifty sixty seventy eighty ninety hundred thousand million billion").split(" "));
const STAKE = /^(dead|died|die|death|deaths|killed|kill|lives|injured|trapped|collapsed|collapse|collapsed|failed|failure|disaster|catastrophe|tragedy|victims|victim|fatal|deadliest|destroyed|lost|million|billion|burned|flooded|drowned|exploded|explosion)$/i;
const LOOP = /\b(but why|what no ?one|the real reason|the answer|here is the (problem|catch)|and yet|nobody (knew|noticed|saw)|what (happened|went wrong)|how (did|could|was)|why (did|was|would|had)|you will see|we will get to|one question)\b/i;
const PAYOFF = /\b(because|the reason|turned out|the cause|that is why|which meant|the answer|it was the)\b/i;

/** @param {string} t */
const bare = (t) => String(t ?? "").replace(/[^\p{L}\p{N}'-]/gu, "");
/** @param {string} t */
const isDigits = (t) => /\d/.test(t);

/**
 * @param {{ text: string, start: number, end: number }[]} words
 * @returns {{ text: string, start: number, end: number, number: boolean, stake: boolean, name: boolean, loop: boolean, payoff: boolean, question: boolean, wordCount: number }[]}
 */
export function sentencesOf(words) {
  /** @type {any[]} */
  const out = [];
  /** @type {typeof words} */
  let cur = [];
  const flush = () => {
    if (!cur.length) return;
    const text = cur.map((w) => w.text).join(" ").replace(/\s+([,.;:!?])/g, "$1");
    const bareWords = cur.map((w) => bare(w.text));
    const number = cur.some((w, i) => {
      const b = bareWords[i].toLowerCase();
      if (isDigits(w.text)) return true;
      if (b === "one") return /^(hundred|thousand|million|billion)$/i.test(bareWords[i + 1] ?? "");
      return NUMBER_WORDS.has(b.replace(/-.*/, ""));
    });
    const stake = bareWords.some((b) => STAKE.test(b)) || humanRiskEvents(text).length > 0;
    const name = cur.some((w, i) => i > 0 && /^\p{Lu}[\p{L}'-]+$/u.test(bare(w.text)) && !/^(I|The|It|But|And|Then|They|He|She|We|This|That|There|In|On|At)$/.test(bare(w.text)));
    out.push({ text, start: cur[0].start, end: cur[cur.length - 1].end, number, stake, name, loop: /\?\s*$/.test(text) || LOOP.test(text), payoff: PAYOFF.test(text), question: /\?\s*$/.test(text), wordCount: cur.length });
    cur = [];
  };
  for (const w of words) {
    if (!w || typeof w.text !== "string" || !Number.isFinite(w.start)) continue;
    cur.push({ text: w.text, start: w.start, end: Number.isFinite(w.end) ? w.end : w.start });
    if (/[.?!]["')\]]*$/.test(w.text.trim()) && !/^(Mr|Mrs|Dr|St|No|U\.S|vs)\.$/.test(w.text.trim())) flush();
  }
  flush();
  return out;
}

/** An explicit substantive question candidate, not proof of the film's central promise. @param {string} text @param {number} wordCount */
export function substantiveQuestion(text, wordCount) {
  return wordCount >= 5 && /\?\s*$/.test(text) && /^(?:(?:and|but|so)\s+)?(?:why|how|what|when|where|which|who)\b/i.test(text) && !/^(?:(?:and|but|so)\s+)?(?:what happens next|what happened next|what does that mean)\s*\?$/i.test(text);
}

/** The first 8 words of a sentence, for a quote. @param {string} t */
const lead = (t) => { const w = t.split(/\s+/); return w.slice(0, 10).join(" ") + (w.length > 10 ? "…" : ""); };
/** @param {number} s */
export const clock = (s) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, "0")}`;

/**
 * @param {{ words?: { text: string, start: number, end: number }[], topic?: string, targets?: { firstNumberBy?: number, firstStakeBy?: number, openingQuestionBy?: number, loopEvery?: number, abstractMax?: number } }} o
 */
export function voiceCoach(o = {}) {
  const sum = /** @type {any} */ (WATCH_MEASURED).summary ?? {};
  const T = {
    firstNumberBy: o.targets?.firstNumberBy ?? Number(sum.firstNumberAtSec),
    firstStakeBy: o.targets?.firstStakeBy ?? Number(sum.firstStakeAtSec),
    openingQuestionBy: o.targets?.openingQuestionBy ?? 15,
    loopEvery: o.targets?.loopEvery ?? 90,
    abstractMax: o.targets?.abstractMax ?? 60,
  };
  for (const k of /** @type {const} */ (["firstNumberBy", "firstStakeBy"])) if (!Number.isFinite(T[k])) T[k] = k === "firstNumberBy" ? 14 : 43.5;
  const s = sentencesOf(o.words ?? []);
  const total = s.length ? s[s.length - 1].end : 0;
  /** @type {{ code: string, at: number, quote: string, why: { en: string, bn: string }, tip: { en: string, bn: string } }[]} */
  const leave = [];
  const firstNum = s.find((x) => x.number);
  const firstStake = s.find((x) => x.stake);
  // A bare "here is the question" is not the central question. Exact spoken
  // timing of a substantive, complete explicit question is evidence to review;
  // implicit narrative promises can also work, so absence is unverified, not a
  // failed or perfectly timed hook. A literal question alone proves no payoff.
  const firstQuestion = s.find((x) => substantiveQuestion(x.text, x.wordCount));
  const questionEvidence = firstQuestion ? firstQuestion.end <= T.openingQuestionBy ? "early-explicit" : "late-explicit" : "unverified";
  if (firstQuestion && questionEvidence === "late-explicit" && firstQuestion.start < 120 && total >= 60) {
    // Warn on the first real question in the opening, not a far-later re-hook.
    const q = lead(firstQuestion.text);
    leave.push({ code: "opening-question-late", at: round1(firstQuestion.start), quote: q, why: both("voice.coach.questionLate", { start: round1(firstQuestion.start), end: round1(firstQuestion.end), target: T.openingQuestionBy }), tip: both("voice.coach.tipQuestion", { quote: q, target: T.openingQuestionBy }) });
  }
  if (s.length && (!firstNum || firstNum.start > T.firstNumberBy)) {
    const at = firstNum ? firstNum.start : total;
    const q = firstNum ? lead(firstNum.text) : lead(s[0].text);
    leave.push({ code: "number-late", at: round1(at), quote: q, why: both("voice.coach.numberLate", { at: clock(at), target: Math.round(T.firstNumberBy), none: firstNum ? 0 : 1 }), tip: both("voice.coach.tipNumber", { quote: q, target: Math.round(T.firstNumberBy) }) });
  }
  if (s.length && (!firstStake || firstStake.start > T.firstStakeBy)) {
    const at = firstStake ? firstStake.start : total;
    const q = firstStake ? lead(firstStake.text) : lead(s[0].text);
    leave.push({ code: "stake-late", at: round1(at), quote: q, why: both("voice.coach.stakeLate", { at: clock(at), target: Math.round(T.firstStakeBy), none: firstStake ? 0 : 1 }), tip: both("voice.coach.tipStake", { quote: q, target: Math.round(T.firstStakeBy) }) });
  }
  // Open loops: the longest stretch with no question or promise.
  const loopTimes = s.filter((x) => x.loop).map((x) => x.start);
  const marks = [0, ...loopTimes, total];
  let gap = 0, gapAt = 0;
  for (let i = 1; i < marks.length; i += 1) if (marks[i] - marks[i - 1] > gap) { gap = marks[i] - marks[i - 1]; gapAt = marks[i - 1]; }
  if (s.length && gap > T.loopEvery) {
    const near = s.find((x) => x.start >= gapAt) ?? s[0];
    leave.push({ code: loopTimes.length ? "loop-gap" : "no-loop", at: round1(gapAt), quote: lead(near.text), why: both(loopTimes.length ? "voice.coach.loopGap" : "voice.coach.noLoop", { gap: Math.round(gap), at: clock(gapAt), every: T.loopEvery }), tip: both("voice.coach.tipLoop", { at: clock(gapAt + T.loopEvery / 2), every: T.loopEvery }) });
  }
  // Abstract stretch: a run of sentences with no number, no name, no stake.
  let runStart = -1, best = { len: 0, at: 0, i: 0 };
  s.forEach((x, i) => {
    const concrete = x.number || x.name || x.stake || x.question;
    if (!concrete) { if (runStart < 0) runStart = i; const len = x.end - s[runStart].start; if (len > best.len) best = { len, at: s[runStart].start, i: runStart }; } else runStart = -1;
  });
  if (best.len > T.abstractMax) leave.push({ code: "abstract", at: round1(best.at), quote: lead(s[best.i].text), why: both("voice.coach.abstract", { len: Math.round(best.len), at: clock(best.at), max: T.abstractMax }), tip: both("voice.coach.tipAbstract", { at: clock(best.at + 30) }) });
  // Payoff: promises opened, answers given.
  const loops = s.filter((x) => x.loop).length, payoffs = s.filter((x) => x.payoff).length;
  if (loops > 0 && payoffs < Math.ceil(loops / 2)) leave.push({ code: "no-payoff", at: round1(total), quote: lead(s[s.length - 1].text), why: both("voice.coach.noPayoff", { loops, payoffs }), tip: both("voice.coach.tipPayoff", {}) });
  leave.sort((a, b) => a.at - b.at);

  // The strongest line: a number and a stake, short, in the first 60 % of the film, not a question.
  const cand = s.map((x) => ({ x, v: (x.number ? 3 : 0) + (x.stake ? 3 : 0) + (x.name ? 1 : 0) - (x.wordCount > 30 ? 3 : 0) - (x.wordCount < 5 ? 3 : 0) - (x.start > total * 0.6 ? 2 : 0) - (x.question ? 2 : 0) })).sort((a, b) => b.v - a.v || a.x.start - b.x.start)[0];
  const strongest = cand && cand.v > 0 ? { quote: cand.x.text, at: round1(cand.x.start), thumbText: thumbWords(cand.x.text), why: both("voice.coach.strongest", { at: clock(cand.x.start) }) } : null;
  const tips = [...leave.map((l) => l.tip)];
  const filler = ["voice.coach.tipCold", "voice.coach.tipThumb", "voice.coach.tipEvery", "voice.coach.tipEnd", "voice.coach.tipShort"];
  for (const code of filler) if (tips.length < 5) tips.push(both(code, { quote: strongest?.quote ?? "", target: Math.round(T.firstNumberBy) }));
  return {
    version: 1, seconds: round1(total), sentences: s.length, targets: T,
    measured: { firstNumberAt: firstNum ? round1(firstNum.start) : null, firstStakeAt: firstStake ? round1(firstStake.start) : null, firstExplicitQuestionAt: firstQuestion ? round1(firstQuestion.start) : null, firstExplicitQuestionCompleteAt: firstQuestion ? round1(firstQuestion.end) : null, openingQuestionEvidence: questionEvidence, longestLoopGap: Math.round(gap), longestAbstractRun: Math.round(best.len), loops, payoffs },
    leavePoints: leave, strongest, tips: tips.slice(0, 5),
  };
}

const UNITS = /** @type {Record<string, number>} */ ({ zero: 0, one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10, eleven: 11, twelve: 12, thirteen: 13, fourteen: 14, fifteen: 15, sixteen: 16, seventeen: 17, eighteen: 18, nineteen: 19, twenty: 20, thirty: 30, forty: 40, fifty: 50, sixty: 60, seventy: 70, eighty: 80, ninety: 90 });
const BIG = /** @type {Record<string, number>} */ ({ hundred: 100, thousand: 1000, million: 1e6, billion: 1e9 });

/**
 * The biggest spoken number of a sentence as a short numeral: "one hundred fourteen" -> "114", "fourteen and a half million" -> "14 MILLION".
 * @param {string[]} t tokens @returns {{ numeral: string, next: number } | null}
 */
function firstNumeral(t) {
  /** @type {{ numeral: string, next: number, value: number }[]} */
  const found = [];
  for (let i = 0; i < t.length; i += 1) {
    const w = bare(t[i]).toLowerCase().replace(/-/g, " ");
    if (/^\d[\d,.]*$/.test(bare(t[i]).replace(/,/g, "")) && !/^(1[5-9]|20)\d\d$/.test(bare(t[i]).replace(/,/g, ""))) { found.push({ numeral: bare(t[i]), next: i + 1, value: Number(bare(t[i]).replace(/,/g, "")) || 0 }); continue; }
    const parts = w.split(" ");
    if (!parts.every((x) => x in UNITS || x in BIG) || !(parts[0] in UNITS || parts[0] in BIG)) continue;
    if (parts[0] === "one" && !(i + 1 < t.length && bare(t[i + 1]).toLowerCase() in BIG) && parts.length === 1) continue;
    let total = 0, cur = 0, k = i, mult = "";
    for (; k < t.length; k += 1) {
      const x = bare(t[k]).toLowerCase();
      if (x in UNITS) { cur += UNITS[x]; continue; }
      if (x in BIG) { if (BIG[x] >= 1e6) { total += (cur || 1) * BIG[x]; cur = 0; mult = x; } else cur = (cur || 1) * BIG[x]; continue; }
      if (x === "and" || x === "a" || x === "half") continue;
      break;
    }
    const value = total + cur;
    const numeral = mult ? `${Math.round(value / BIG[mult] * 10) / 10} ${mult.toUpperCase()}` : String(value);
    found.push({ numeral, next: k, value }); i = Math.max(i, k - 1);
  }
  return found.sort((a, b) => b.value - a.value)[0] ?? null;
}

/** A thumbnail line from a sentence: its biggest number and what it counts ("114 DEAD"). @param {string} text */
export function thumbWords(text) {
  const t = text.replace(/[^\p{L}\p{N}\s'.,-]/gu, " ").split(/\s+/).filter(Boolean);
  const n = firstNumeral(t);
  const stake = t.map(bare).find((w) => STAKE.test(w) && !/^(million|billion)$/i.test(w));
  const what = stake ?? (n ? bare(t[n.next] ?? "") : "");
  return [n?.numeral, what].filter(Boolean).join(" ").toUpperCase().trim();
}

/** The report a person reads, one language. @param {ReturnType<typeof voiceCoach>} r @param {"en" | "bn"} [lang] */
export function voiceCoachMarkdown(r, lang = "en") {
  const L = (/** @type {{ en: string, bn: string }} */ m) => m[lang];
  const lines = [`# ${L(both("voice.coach.title"))}`, "", L(both("voice.coach.intro", { minutes: Math.round(r.seconds / 60), sentences: r.sentences })), ""];
  lines.push(`## ${L(both("voice.coach.leaveHead"))}`, "");
  if (!r.leavePoints.length) lines.push(L(both("voice.coach.leaveNone")), "");
  for (const p of r.leavePoints) lines.push(`- **${clock(p.at)}** — ${L(p.why)} “${p.quote}”`);
  lines.push("", `## ${L(both("voice.coach.strongHead"))}`, "");
  lines.push(r.strongest ? `“${r.strongest.quote}” (${clock(r.strongest.at)}) — ${L(r.strongest.why)}${r.strongest.thumbText ? ` ${L(both("voice.coach.thumb", { text: r.strongest.thumbText }))}` : ""}` : L(both("voice.coach.strongNone")));
  lines.push("", `## ${L(both("voice.coach.tipsHead"))}`, "");
  r.tips.forEach((t, i) => lines.push(`${i + 1}. ${L(t)}`));
  lines.push("", `_${L(both("voice.coach.foot", { n: /** @type {any} */ (WATCH_MEASURED).n ?? 0 }))}_`, "");
  return lines.join("\n");
}
