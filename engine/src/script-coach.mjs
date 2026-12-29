/**
 * The script coach: the owner's draft narration, checked before he records it (BIG-4 part 1).
 *
 * The story, screenplay, research, quality and audience desks already exist (place 1 of
 * docs/AGENT_MAP.md), but they only ran on the Idea film. Here they run on the words the owner
 * is about to read into the microphone, in code first, then one optional free-brain pass.
 *
 * It never rewrites his words. Every mark names a rule, why it matters and one suggested
 * rewrite; the owner accepts or ignores each one in the studio's Script coach tab. A rule that
 * cannot be measured (no topic, no chapter marks, no shot script) is named as unmeasured,
 * never quietly passed.
 */
import { CRAFT_TARGETS } from "./craft-targets.mjs";
import { identifyLoops } from "./open-loops.mjs";
import { msg } from "./messages.mjs";
import { spokenValue } from "./research-crew.mjs";

const round2 = (/** @type {number} */ v) => Math.round(v * 100) / 100;
const clamp = (/** @type {number} */ v, /** @type {number} */ lo, /** @type {number} */ hi) => Math.max(lo, Math.min(hi, v));

/** A message in both languages, ready for a mark or the studio. */
const both = (/** @type {string} */ code, /** @type {Record<string, any>} */ params = {}) => {
  const m = msg(code, params);
  return { en: m.en, bn: m.bn };
};

export const COACH = Object.freeze({
  version: 2,
  wordsPerSecond: 2.4, // the same read time the shot script counts (145 words a minute)
  hookSeconds: 30,
  loopSeconds: 90,
  heldReference: 0.93, // the winners hold a question open in 93 % of five-second windows (the film's attention ruler)
  heldSeconds: 20, // a question answered sooner than this was not held
  rehookShare: 0.1,
  rehookMinSeconds: 30,
  sentenceWords: 38,
  chapterShare: 0.5, // a chapter within half to one and a half of the ledger's chapter
});

/** The six numbers on the score card, in the order the studio shows them. */
export const COACH_SCORES = Object.freeze(["hook", "loops", "pace", "clarity", "facts", "safety"].map((id) => ({ id, label: both(`coach.score.${id}`) })));

const WPS = COACH.wordsPerSecond;

// --------------------------------------------------------------------------------------------- text

/** @typedef {{ text: string, start: number, end: number, words: number, at: number, endsAt: number }} Sentence */

/** Every sentence with its own character offsets and its read time (never a copy of the text). */
function splitSentences(/** @type {string} */ text) {
  /** @type {[number, number][]} */
  const spans = [];
  let from = 0;
  for (const m of String(text).matchAll(/[.!?]+["'”’)\]]*/g)) {
    const to = m.index + m[0].length;
    if (text.slice(from, to).trim()) spans.push([from, to]);
    from = to;
  }
  if (text.slice(from).trim()) spans.push([from, text.length]);
  /** @type {Sentence[]} */
  const out = [];
  let wordsBefore = 0;
  for (const [a, b] of spans) {
    const raw = text.slice(a, b);
    const lead = raw.search(/\S/);
    const start = a + Math.max(0, lead);
    const trimmed = text.slice(start, b).trimEnd();
    const end = start + trimmed.length;
    const words = countWords(trimmed);
    out.push({ text: trimmed, start, end, words, at: wordsBefore / WPS, endsAt: (wordsBefore + words) / WPS });
    wordsBefore += words;
  }
  return out;
}

/** The words a read counts: every token that carries a letter or a digit. */
function countWords(/** @type {string} */ text) {
  let n = 0;
  for (const m of String(text ?? "").matchAll(/[^\s]+/g)) if (/[\p{L}\p{N}]/u.test(m[0])) n += 1;
  return n;
}

/** Every word token with its own offsets. */
function tokensOf(/** @type {string} */ text) {
  /** @type {{ text: string, start: number, end: number }[]} */
  const out = [];
  for (const m of String(text ?? "").matchAll(/[^\s]+/g)) out.push({ text: m[0], start: m.index, end: m.index + m[0].length });
  return out;
}

const NUMWORD = new Set("zero one two three four five six seven eight nine ten eleven twelve thirteen fourteen fifteen sixteen seventeen eighteen nineteen twenty thirty forty fifty sixty seventy eighty ninety hundred thousand million billion trillion point".split(" "));

/** @typedef {{ start: number, end: number, value: number, date: boolean, quote: string }} NumberRun */

/**
 * Every spoken number in one sentence with its character offsets. A hyphenated run
 * ("nineteen eighty-one") is read as its parts; a time ("nine-forty") is not a number of this kind
 * when it has no value from the same words.
 * @param {string} sentence
 */
function numberRuns(sentence) {
  /** @type {{ word: string, start: number, end: number }[]} */
  const parts = [];
  for (const m of String(sentence).matchAll(/[^\s]+/g)) {
    const tok = m[0];
    let at = m.index;
    for (const piece of tok.split(/(-)/)) {
      if (piece === "-") { at += 1; continue; }
      const start = at;
      at += piece.length;
      parts.push({ word: piece, start, end: at });
    }
  }
  /** @type {NumberRun[]} */
  const runs = [];
  /** @type {typeof parts} */
  let cur = [];
  const close = () => {
    if (!cur.length) return;
    const words = cur.map((p) => p.word.toLowerCase().replace(/[^a-z]/g, "")).filter(Boolean);
    const v = spokenValue(words);
    if (v && v.value !== null && Number.isFinite(Number(v.value))) {
      const first = cur[0], last = cur[cur.length - 1];
      let end = last.end;
      while (end > first.start && /[.,;:!?)\]"'”’]/.test(sentence[end - 1])) end -= 1;
      const quote = sentence.slice(first.start, end);
      // A year is spoken as "nineteen eighty-one" or "two thousand ten"; "sixteen hundred" is a count.
      const firstWord = words[0] ?? "";
      const yearLike = /^(nineteen|twenty)$/.test(firstWord) || (words.includes("thousand") && /^(two|twenty)$/.test(firstWord));
      const year = Number(v.value) >= 1000 && Number(v.value) <= 2100 && Number.isInteger(Number(v.value)) && yearLike;
      runs.push({ start: first.start, end, value: Number(v.value), date: year, quote });
    }
    cur = [];
  };
  for (const p of parts) {
    const w = p.word.toLowerCase().replace(/[^a-z]/g, "");
    if (NUMWORD.has(w)) cur.push(p);
    else close();
  }
  close();
  return runs;
}

const STOP = new Set("a an the and or but of to in on at by for from with that this these those it its is are was were be been being we us our you your he she they them their his her not no can will shall have has had who which what when where how all any so as than then there here do did does about above across against along among around into onto over under upon through throughout toward towards up down out off near past since until via within without if because while whether yet nor just too also very much many most more less some such own same other another each every".split(" "));

/** The words of the film's topic that name the disaster (a, an, the and "collapse" are not names). */
function topicKeywords(/** @type {string} */ topic) {
  return [...new Set(String(topic ?? "").toLowerCase().match(/[\p{L}\p{N}]+/gu) ?? [])].filter((w) => w.length >= 4 && !STOP.has(w));
}

const CAP = /[A-Z]/;
const SENTENCE_START_WORDS = new Set("The A An This That These Those It Its He She They We You I In On At By For From With And But Or If When While After Before As So Then There Here What Why How Who Which His Her Their Our My Your No Not Never Now Later Just Still Yet Also Only First Second Third One Two Three Four Five Six Seven Eight Nine Ten".split(" "));
/** Capitalised words that are adjectives, not names: "American law" is not a company. */
const NOT_A_NAME = new Set("American English Bangla Arabic British European African Asian Indian Western Eastern Northern Southern Native Civil World Great Modern Ancient Global Old New Local National International".split(" "));
const KNOWN_ACRONYMS = new Set("AI US UK OK TV DVD CD ID".split(" "));

/** The capitalised names a sentence carries (not its first word, which is capital for grammar). */
function namesOf(/** @type {Sentence} */ s) {
  /** @type {string[]} */
  const out = [];
  for (const t of tokensOf(s.text)) {
    const atSentenceStart = t.start === 0;
    const w = t.text.replace(/^[^\p{L}]+|[^\p{L}]+$/gu, "");
    if (!w || atSentenceStart || !CAP.test(w[0])) continue;
    if (/^[A-Z]{2,}$/.test(w)) continue; // an acronym is the clarity rule's business
    if (SENTENCE_START_WORDS.has(w) || NOT_A_NAME.has(w)) continue;
    out.push(w);
  }
  return out;
}

/** The first sentence whose read time is inside the first `seconds`, else the sentence that crosses it. */
function sentenceAt(/** @type {Sentence[]} */ sentences, /** @type {number} */ seconds) {
  return sentences.find((s) => s.at <= seconds && s.endsAt > seconds) ?? sentences[0] ?? null;
}

/**
 * An acronym is explained when the capitalised words just before it spell it
 * (National Bureau of Standards (NBS)). Connectors like "of" are skipped.
 * @param {string} before
 * @param {string} acronym
 */
function explainedBefore(before, acronym) {
  const words = tokensOf(before).map((t) => t.text.replace(/[^\p{L}]+/gu, "")).filter(Boolean);
  if (!words.length) return false;
  let need = acronym.length;
  let initials = "";
  for (let i = words.length - 1; i >= 0 && initials.length < need; i -= 1) {
    const w = words[i];
    if (!CAP.test(w[0])) continue;
    initials = w[0] + initials;
  }
  return initials === acronym;
}

/** What the source windows recognise: a report, a court, a regulator, a study, a year. */
const SOURCE_RX = /\b(according to|report|reports|reported|investigat\w*|board|court|regulator|commission|agency|audit|study|review|verdict|ruling|concluded|found that|NBS|NTSB|CSB|FEMA|OSHA|(19|20)\d{2})\b/i;

/** A sentence plus its neighbours, for a source that sits beside the claim. */
function sourceNear(/** @type {Sentence[]} */ sentences, /** @type {number} */ i) {
  return [sentences[i - 1], sentences[i], sentences[i + 1]].filter(Boolean).map((s) => s.text).join(" ");
}

const BLAME_RX = /\b(negligent|negligence|guilty|to blame|blamed|at fault|culpable|responsible for|lied|cover(?:ed)? up|falsified|reckless|gross misconduct)\b/gi;
const ABSOLUTE_RX = /\b(never|always|every single|guaranteed|guarantees?|proves?|proof|impossible|undeniably|undoubtedly|no one|nobody|the only|first ever|100%)\b/gi;

const LOOP_RX = /\b(what happened|why did|why was|why would|how did|how could|the real reason|the answer|we'?ll come back|stay with me|keep (?:this|that) in mind|but that'?s not|not the whole story|it gets worse|it wasn't just|there is more|more on that|later,? we)\b/i;

// --------------------------------------------------------------------------------------------- measurements

/**
 * Check the owner's draft. The result is measurements, marks and a score card; the draft itself
 * is never edited.
 *
 * @param {{
 *   text: string,
 *   topic?: string,
 *   shotScript?: any,
 *   chapters?: (string | { title?: string, text: string })[] | null,
 *   at?: string,
 *   brainMarks?: any[],
 * }} o
 * @returns {{
 *   at: string, version: number, words: number, seconds: number, sentences: number,
 *   unmeasured: { id: string, why: { en: string, bn: string } }[],
 *   measurements: Record<string, any>,
 *   scores: { id: string, label: { en: string, bn: string }, value: number | null, of: number, measured: { en: string, bn: string } }[],
 *   marks: any[],
 * }}
 */
export function coachScript(o) {
  const text = String(o?.text ?? "");
  const at = String(o?.at ?? new Date().toISOString().slice(0, 10));
  const shotScript = o?.shotScript && typeof o.shotScript === "object" ? o.shotScript : null;
  const topic = String(o?.topic ?? shotScript?.topic ?? "").trim();
  const sentences = splitSentences(text);
  const words = countWords(text);
  const seconds = round2(words / WPS);
  /** The word index at a character offset, so a mark's time is a read time, not a character count. */
  /** @type {{ at: number, words: number }[]} */
  const wordStarts = [];
  let wordSeen = 0;
  for (const t of tokensOf(text)) if (/[\p{L}\p{N}]/u.test(t.text)) { wordStarts.push({ at: t.start, words: wordSeen }); wordSeen += 1; }
  const timeOf = (/** @type {number} */ pos) => {
    let lo = 0, hi = wordStarts.length - 1, best = 0;
    while (lo <= hi) { const mid = (lo + hi) >> 1; if (wordStarts[mid].at <= pos) { best = wordStarts[mid].words; lo = mid + 1; } else hi = mid - 1; }
    return best / WPS;
  };
  /** @type {any[]} */
  const marks = [];

  /** @param {number} start @param {number} end @param {string} rule @param {{en:string,bn:string}} why @param {{en:string,bn:string}} fix @param {"fail"|"info"} [kind] */
  const mark = (start, end, rule, why, fix, kind = "fail") => {
    const a = Math.max(0, Math.min(text.length, Math.floor(start)));
    const b = Math.max(a + 1, Math.min(text.length, Math.ceil(end)));
    const quote = text.slice(a, b);
    if (!quote.trim()) return;
    const id = `m${marks.length + 1}`;
    marks.push({ id, start: a, end: b, quote, rule, kind, why, fix, time: round2(timeOf(a)) });
  };

  // --- the shot script's own facts: numbers, years and source notes it already carries.
  const scriptNumbers = new Set();
  const scriptYears = new Set();
  if (shotScript) {
    const pieces = [
      ...(Array.isArray(shotScript.beats) ? shotScript.beats : []).flatMap((/** @type {any} */ b) => [b?.text, b?.show, b?.sourceNote, JSON.stringify(b?.graphic ?? {})]),
      ...(Array.isArray(shotScript.sources) ? shotScript.sources : []),
    ].filter(Boolean).join(" ");
    for (const s of splitSentences(pieces)) for (const n of numberRuns(s.text)) {
      scriptNumbers.add(n.value);
      if (n.value >= 1000 && n.value <= 2100) scriptYears.add(n.value);
    }
    for (const m of pieces.matchAll(/\b(19|20)\d{2}\b/g)) scriptYears.add(Number(m[0]));
  }
  const scriptHas = (/** @type {number} */ v) => scriptNumbers.has(v) || scriptNumbers.has(Math.round(v)) || (v >= 1e3 && scriptNumbers.has(Math.round(v / 1e3) * 1e3));

  // --- hook: the disaster's name inside the first 30 s of read time.
  /** @type {any[]} */
  const unmeasured = [];
  const keywords = topicKeywords(topic);
  let namedAt = null;
  if (!keywords.length) {
    unmeasured.push({ id: "hook.name", why: both("coach.unmeasured.topic") });
  } else {
    for (const s of sentences) {
      if (s.at > COACH.hookSeconds) break;
      const low = s.text.toLowerCase();
      if (keywords.some((k) => new RegExp(`\\b${k.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}`, "u").test(low))) { namedAt = round2(s.at); break; }
    }
  }

  // --- the first number or name inside the first 30 s (a date is not a stake).
  let firstNumberAt = null;
  for (const s of sentences) {
    if (s.at > COACH.hookSeconds) break;
    const n = numberRuns(s.text).filter((x) => !x.date);
    if (n.length) { firstNumberAt = round2(s.at); break; }
  }
  let firstNameAt = null;
  for (const s of sentences) {
    if (s.at > COACH.hookSeconds) break;
    if (namesOf(s).length) { firstNameAt = round2(s.at); break; }
  }
  const firstMarkAt = firstNumberAt !== null ? firstNumberAt : firstNameAt;
  const hookSentence = sentenceAt(sentences, COACH.hookSeconds) ?? sentences[0] ?? null;
  if (keywords.length && (namedAt === null || namedAt > COACH.hookSeconds)) {
    if (hookSentence) mark(hookSentence.start, hookSentence.end, "hook-disaster", both("coach.mark.hookDisaster", { topic }), both("coach.fix.hookDisaster", { topic }));
  }
  if (firstMarkAt === null && hookSentence) {
    mark(hookSentence.start, hookSentence.end, "hook-number", both("coach.mark.hookNumber"), both("coach.fix.hookNumber"));
  }

  // --- open loops: a marker at least every 90 s (the tail is the ending's payoff, not a gap).
  /** @type {number[]} */
  const loopTimes = [];
  for (const s of sentences) {
    if (/\?["'”’)\]]*\s*$/.test(s.text) || LOOP_RX.test(s.text)) loopTimes.push(s.at);
  }
  // The tail after the last marker is the ending's payoff, not a gap.
  const gaps = [];
  let maxGap = 0;
  let gapFrom = 0;
  /** @type {Sentence | null} */
  let gapSentence = null;
  /** The sentence where the film has gone `loopSeconds` past the last open loop. */
  const whereLoopWasNeeded = (/** @type {number} */ from) => sentences.find((s) => s.at <= from + COACH.loopSeconds && s.endsAt > from + COACH.loopSeconds) ?? sentences.find((s) => s.at >= from + COACH.loopSeconds) ?? null;
  for (const t of loopTimes) {
    const gap = t - gapFrom;
    gaps.push({ from: gapFrom, to: t, seconds: round2(gap) });
    if (gap > maxGap) { maxGap = gap; gapSentence = whereLoopWasNeeded(gapFrom); }
    gapFrom = t;
  }
  if (!loopTimes.length) { maxGap = seconds; gapSentence = whereLoopWasNeeded(0); }
  const tailGap = loopTimes.length ? round2(seconds - gapFrom) : 0;
  if (maxGap > COACH.loopSeconds && gapSentence) {
    mark(gapSentence.start, gapSentence.end, "loop-gap", both("coach.mark.loopGap", { seconds: Math.round(maxGap) }), both("coach.fix.loopGap"));
  }

  // --- held questions: the film's attention ruler (engine/src/retention-proxy.mjs) counts a 5-second window only while a
  // question the voice asked is still open and is answered later. Deepwater v5 asked a question every 90 s and still held
  // one open in 1-3 % of windows (film 797, 28 Dec), because each was answered in the next sentence: the gap check alone
  // gave it full marks. The same ledger as the film (engine/src/open-loops.mjs), on the read time.
  const asked = identifyLoops(sentences.map((x, k) => ({ sc: `S${k + 1}`, start: x.at, end: x.endsAt, narration: x.text })));
  const heldLoops = asked.filter((l) => l.paid && typeof l.paidAt === "number" && l.paidAt - l.openedAt >= COACH.heldSeconds);
  let heldWindows = 0, windows = 0;
  for (let w = 0; w + 5 <= seconds + 1e-9; w += 5) { windows += 1; if (heldLoops.some((l) => l.openedAt <= w && Number(l.paidAt) >= w + 5)) heldWindows += 1; }
  const heldShare = windows ? heldWindows / windows : 0;
  // The questions that were not held: asked with a question mark and either answered at once or never linked to an answer.
  const notHeld = asked.filter((l) => /\?/.test(l.question) && !heldLoops.includes(l)).slice(0, 3);
  for (const l of notHeld) {
    const x = sentences.find((y) => y.text.includes(l.question) || l.question.includes(y.text.trim()));
    if (x) mark(x.start, x.end, "loop-held", both("coach.mark.loopHeld"), both("coach.fix.loopHeld"));
  }

  // --- re-hook: a new question, number or name near the middle.
  const mid = seconds / 2;
  const window = Math.max(COACH.rehookMinSeconds, seconds * COACH.rehookShare);
  const inWindow = (/** @type {number} */ t) => t >= mid - window && t <= mid + window;
  const seenNumber = new Set();
  let rehookFound = loopTimes.some(inWindow);
  let rehookAt = null;
  for (const s of sentences) {
    if (!inWindow(s.at)) { for (const n of numberRuns(s.text)) seenNumber.add(n.value); continue; }
    for (const n of numberRuns(s.text)) if (!seenNumber.has(n.value)) { rehookFound = true; rehookAt = rehookAt ?? round2(s.at); seenNumber.add(n.value); }
    if (!rehookFound && namesOf(s).length) { rehookFound = true; rehookAt = rehookAt ?? round2(s.at); }
  }
  if (!rehookFound) {
    const s = sentences.find((x) => x.at >= mid) ?? sentences[sentences.length - 1];
    if (s) mark(s.start, s.end, "rehook", both("coach.mark.rehook", { time: clock(mid) }), both("coach.fix.rehook"));
  }
  const rehookScore = rehookFound ? 10 : 6;

  // --- sentences over 38 words.
  let longCount = 0;
  /** @type {{ words: number, sentence: Sentence | null }} */
  let longest = { words: 0, sentence: null };
  for (const s of sentences) {
    if (s.words > longest.words) longest = { words: s.words, sentence: s };
    if (s.words <= COACH.sentenceWords) continue;
    longCount += 1;
    mark(s.start, s.end, "long-sentence", both("coach.mark.longSentence", { words: s.words }), both("coach.fix.longSentence"));
  }

  // --- acronyms never written out.
  const acronyms = new Map();
  for (const s of sentences) {
    for (const m of s.text.matchAll(/\b[A-Z][A-Z0-9]{1,5}\b/g)) {
      const a = m[0];
      if (KNOWN_ACRONYMS.has(a) || /^\d/.test(a)) continue;
      if (acronyms.has(a)) continue;
      const before = s.text.slice(Math.max(0, m.index - 240), m.index);
      if (explainedBefore(before, a)) continue;
      acronyms.set(a, { start: s.start + m.index, end: s.start + m.index + a.length });
    }
  }
  for (const [a, pos] of acronyms) mark(pos.start, pos.end, "acronym", both("coach.mark.acronym", { name: a }), both("coach.fix.acronym", { name: a }));

  // --- absolute claims.
  const absolutes = [];
  for (const s of sentences) {
    for (const m of s.text.matchAll(ABSOLUTE_RX)) {
      absolutes.push({ word: m[0], start: s.start + m.index });
      mark(s.start + m.index, s.start + m.index + m[0].length, "absolute", both("coach.mark.absolute", { word: m[0] }), both("coach.fix.absolute"));
    }
  }

  // --- a living person or a company blamed without a source (a name near the blame, not an adjective).
  let blameCount = 0;
  sentences.forEach((s, i) => {
    const rx = new RegExp(BLAME_RX.source, "i");
    const m = rx.exec(s.text);
    if (!m) return;
    if (SOURCE_RX.test(sourceNear(sentences, i))) return;
    const at = m.index;
    /** @type {{ word: string, start: number, distance: number } | null} */
    let nearest = null;
    for (const t of tokensOf(s.text)) {
      const w = t.text.replace(/^[^\p{L}]+|[^\p{L}]+$/gu, "");
      if (!w || t.start === 0 || !CAP.test(w[0]) || /^[A-Z]{2,}$/.test(w) || SENTENCE_START_WORDS.has(w) || NOT_A_NAME.has(w)) continue;
      const distance = Math.min(Math.abs(t.start - at), Math.abs(t.start + w.length - at));
      if (distance > 60) continue; // about eight words: a name for the accusation, not a distant one
      if (!nearest || distance < nearest.distance) nearest = { word: w, start: t.start, distance };
    }
    if (!nearest) {
      // A company named in lower case ("the company", "the firm") is still a blamed subject.
      const org = /\b(the (?:company|firm|club|contractor|builder|owners?|engineers?|architect|developer|government|agency|city|state))\b/i.exec(s.text);
      if (!org) return;
      nearest = { word: org[1], start: org.index, distance: Math.abs(org.index - at) };
    }
    blameCount += 1;
    mark(s.start, s.end, "blame", both("coach.mark.blame", { name: nearest.word }), both("coach.fix.blame"));
  });

  // --- numbers without a source in the draft or its own shot script.
  let totalNumbers = 0;
  let sourcedNumbers = 0;
  let totalDates = 0;
  let unsourcedDates = 0;
  sentences.forEach((s, i) => {
    const near = sourceNear(sentences, i);
    for (const n of numberRuns(s.text)) {
      const date = n.date;
      const sourced = SOURCE_RX.test(near) || scriptHas(n.value);
      if (date) {
        if (shotScript) {
          totalDates += 1;
          if (!scriptYears.has(n.value)) {
            unsourcedDates += 1;
            mark(s.start + n.start, s.start + n.end, "date-check", both("coach.mark.dateCheck", { value: n.value }), both("coach.fix.dateCheck"));
          }
          continue;
        }
      }
      totalNumbers += 1;
      if (sourced) sourcedNumbers += 1;
      else mark(s.start + n.start, s.start + n.end, "number-source", both("coach.mark.numberSource", { value: n.value }), both("coach.fix.numberSource"));
    }
  });

  // --- chapters, when the draft marks them, against the ledger's target.
  const chapterList = Array.isArray(o?.chapters) ? o.chapters.filter((c) => c && (typeof c === "string" || typeof c?.text === "string")) : chaptersInText(text);
  const chapterTarget = Number(CRAFT_TARGETS?.chapterSeconds ?? 0) || null;
  const chapters = [];
  if (!chapterList.length) {
    unmeasured.push({ id: "chapters", why: both("coach.unmeasured.chapters", { target: chapterTarget ?? "" }) });
  } else {
    for (let i = 0; i < chapterList.length; i += 1) {
      const c = chapterList[i];
      const t = typeof c === "string" ? c : String(c?.text ?? "");
      const title = typeof c === "string" ? `Chapter ${i + 1}` : String(c?.title ?? `Chapter ${i + 1}`);
      const secondsOf = round2(countWords(t) / WPS);
      chapters.push({ title, seconds: secondsOf });
      if (chapterTarget && (secondsOf < chapterTarget * (1 - COACH.chapterShare) || secondsOf > chapterTarget * (1 + COACH.chapterShare))) {
        const s = sentences[0];
        if (s) mark(s.start, Math.min(text.length, s.start + Math.max(1, title.length)), "chapter", both("coach.mark.chapter", { name: title, seconds: Math.round(secondsOf), target: chapterTarget }), both("coach.fix.chapter", { target: chapterTarget }));
      }
    }
  }

  // --- the code's own marks, then (if one was made) the free brain's, never rewritten.
  const brain = Array.isArray(o?.brainMarks) ? o.brainMarks : [];
  for (const b of brain) {
    const quote = String(b?.quote ?? "");
    const at = text.indexOf(quote);
    if (at < 0 || quote.length < 8) continue;
    if (!b?.why?.en || !b?.fix?.en) continue;
    mark(at, at + quote.length, "brain", { en: String(b.why.en), bn: String(b.why.bn ?? b.why.en) }, { en: String(b.fix.en), bn: String(b.fix.bn ?? b.fix.en) }, "info");
  }

  // --- the score card, measured, never a pass for what could not be measured.
  const longShare = sentences.length ? longCount / sentences.length : 0;
  const averageWords = sentences.length ? words / sentences.length : 0;
  const longSpan = longest.sentence;
  const sentencesOver = longSpan && longSpan.words > COACH.sentenceWords ? longest.words : 0;

  const hookValue = (() => {
    if (keywords.length) {
      const named = namedAt !== null && namedAt <= COACH.hookSeconds;
      if (named && firstMarkAt !== null) return 10;
      if (named || firstMarkAt !== null) return 7;
      if (namedAt !== null && namedAt <= 60) return 4;
      return 0;
    }
    if (firstMarkAt === null) return 0;
    return firstMarkAt <= COACH.hookSeconds ? 10 : firstMarkAt <= 60 ? 5 : 0;
  })();
  const hookMeasured = both("coach.measured.hook", {
    name: namedAt === null ? (keywords.length ? "—" : "?") : clock(namedAt),
    number: firstMarkAt === null ? "—" : clock(firstMarkAt),
    topic: keywords.length ? 1 : 0,
  });

  const loopGapScore = maxGap <= COACH.loopSeconds ? 10 : Math.max(0, 10 - 2 * Math.ceil((maxGap - COACH.loopSeconds) / 45));
  const heldScore = clamp(Math.round((10 * heldShare) / COACH.heldReference), 0, 10);
  const loopsValue = Math.round((loopGapScore + rehookScore + heldScore) / 3);
  const loopsMeasured = both("coach.measured.loops", {
    gap: Math.round(maxGap),
    limit: COACH.loopSeconds,
    rehook: rehookFound ? clock(rehookAt ?? mid) : "—",
    held: Math.round(heldShare * 100),
    reference: Math.round(COACH.heldReference * 100),
  });

  const paceValue = clamp(10 - Math.round(longShare * 40) - (averageWords > 28 ? 2 : 0), 0, 10);
  const paceMeasured = both("coach.measured.pace", { count: longCount, words: COACH.sentenceWords, average: Math.round(averageWords) });

  const clarityValue = clamp(10 - 2 * acronyms.size, 0, 10);
  const clarityMeasured = both("coach.measured.clarity", { count: acronyms.size });

  const factValue = totalNumbers ? clamp(Math.round((10 * sourcedNumbers) / totalNumbers) - 2 * unsourcedDates, 0, 10) : (shotScript && totalDates ? 10 : null);
  const factsMeasured = totalNumbers || totalDates
    ? both("coach.measured.facts", { sourced: sourcedNumbers, numbers: totalNumbers, dates: totalDates })
    : both("coach.measured.factsNone");

  const safetyValue = clamp(Math.round(10 - 1.5 * absolutes.length - 3 * blameCount), 0, 10);
  const safetyMeasured = both("coach.measured.safety", { absolute: absolutes.length, blame: blameCount });

  /** @type {Record<string, { value: number | null, measured: {en:string,bn:string} }>} */
  const byId = {
    hook: { value: hookValue, measured: hookMeasured },
    loops: { value: loopsValue, measured: loopsMeasured },
    pace: { value: paceValue, measured: paceMeasured },
    clarity: { value: clarityValue, measured: clarityMeasured },
    facts: { value: factValue, measured: factsMeasured },
    safety: { value: safetyValue, measured: safetyMeasured },
  };
  const scores = COACH_SCORES.map((s) => ({ id: s.id, label: s.label, value: byId[s.id].value, of: 10, measured: byId[s.id].measured }));

  marks.sort((a, b) => a.start - b.start || a.end - b.end);
  marks.forEach((m, i) => { m.id = `m${i + 1}`; });

  return {
    at,
    version: COACH.version,
    words,
    seconds,
    sentences: sentences.length,
    unmeasured,
    measurements: {
      wordsPerSecond: WPS,
      hookSeconds: COACH.hookSeconds,
      loopSeconds: COACH.loopSeconds,
      topic: topic || null,
      namedAt,
      firstNumberAt,
      firstNameAt,
      firstMarkAt,
      maxLoopGapSeconds: round2(maxGap),
      tailGapSeconds: tailGap,
      loopGaps: gaps,
      loopMarkers: loopTimes.length,
      heldQuestionShare: round2(heldShare),
      heldQuestions: heldLoops.length,
      rehook: { found: rehookFound, at: rehookAt, windowSeconds: round2(window) },
      longSentences: longCount,
      longestSentenceWords: sentencesOver,
      averageSentenceWords: round2(averageWords),
      acronyms: [...acronyms.keys()],
      absolutes: absolutes.length,
      blame: blameCount,
      numbers: { total: totalNumbers, sourced: sourcedNumbers },
      dates: { total: totalDates, inShotScript: totalDates - unsourcedDates, checked: Boolean(shotScript) },
      chapters,
      chapterTarget,
    },
    scores,
    marks,
  };
}

/** "92 s" or "4:05" for a read-time position. */
function clock(/** @type {number} */ seconds) {
  const s = Math.max(0, Math.round(seconds));
  return s < 60 ? `${s} s` : `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
}

/**
 * Chapters marked in the draft itself: a line that starts "Chapter 1", "Part 2", "## ..." or a
 * "0:00" time. A draft with no mark has no chapters to measure, never zero chapters.
 * @param {string} text
 */
function chaptersInText(text) {
  const lines = String(text).split(/\r?\n/);
  /** @type {{ title: string, text: string }[]} */
  const out = [];
  /** @type {{ title: string, lines: string[] } | null} */
  let cur = null;
  for (const line of lines) {
    const m = /^\s*(?:#{1,3}\s+|chapter\s+\d+\b.*|part\s+\d+\b.*|(?:\d{1,2}:)?\d{1,2}:\d{2}\b.*)$/i.exec(line);
    if (m) {
      if (cur) out.push({ title: cur.title, text: cur.lines.join("\n") });
      cur = { title: line.trim().slice(0, 80), lines: [] };
      continue;
    }
    if (cur) cur.lines.push(line);
  }
  if (cur) out.push({ title: cur.title, text: cur.lines.join("\n") });
  return out.length >= 2 ? out : [];
}

// --------------------------------------------------------------------------------------------- the page

const ESC = { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" };

/** The owner's own text as HTML, with each mark wrapped, never rewritten. */
export function coachMarkedHtml(/** @type {string} */ text, /** @type {any[]} */ marks, /** @type {"en"|"bn"} */ lang = "en") {
  const src = String(text ?? "");
  const usable = (Array.isArray(marks) ? marks : [])
    .filter((m) => m && Number.isFinite(m.start) && Number.isFinite(m.end) && m.end > m.start)
    .sort((a, b) => a.start - b.start || b.end - a.end);
  const chosen = [];
  let last = 0;
  for (const m of usable) {
    if (m.start < last) continue;
    chosen.push(m);
    last = m.end;
  }
  let out = "";
  let at = 0;
  for (const m of chosen) {
    out += esc(src.slice(at, m.start));
    const why = m.why?.[lang] ?? m.why?.en ?? "";
    out += `<mark class="coach-mark coach-${m.kind === "info" ? "info" : "fail"}" data-mark="${esc(m.id)}" title="${esc(why)}">${esc(src.slice(m.start, m.end))}</mark>`;
    at = m.end;
  }
  out += esc(src.slice(at));
  return out.replace(/\n/g, "<br>");
}

function esc(/** @type {string} */ s) {
  return String(s).replace(/[&<>"']/g, (c) => ESC[/** @type {keyof typeof ESC} */ (c)]);
}

/** The report as a file the owner can keep: what was measured, the score card and every mark. */
export function coachReportMarkdown(/** @type {any} */ report, /** @type {{ title?: string, topic?: string }} */ o = {}) {
  const r = report ?? {};
  const m = r.measurements ?? {};
  const lines = [];
  lines.push(`# Script coach report: ${String(o.title ?? o.topic ?? "the draft")}`);
  lines.push("");
  lines.push(`Measured ${r.at ?? ""} (script coach v${r.version ?? COACH.version}). ${r.sentences ?? 0} sentences, ${r.words ?? 0} words, about ${clock(r.seconds ?? 0)} at ${WPS} words a second. The draft itself was never edited.`);
  lines.push("");
  lines.push("## Score card");
  lines.push("");
  lines.push("| Score | Value | What was measured |");
  lines.push("|---|---|---|");
  for (const s of r.scores ?? []) lines.push(`| ${s.label?.en ?? s.id} | ${s.value === null ? "not measured" : `${s.value} / ${s.of}`} | ${String(s.measured?.en ?? "").replace(/\|/g, "/")} |`);
  lines.push("");
  lines.push("## Unmeasured (named, never passed)");
  lines.push("");
  if (!(r.unmeasured ?? []).length) lines.push("- None.");
  for (const u of r.unmeasured ?? []) lines.push(`- ${u.id}: ${u.why?.en ?? ""}`);
  lines.push("");
  lines.push("## Marks");
  lines.push("");
  if (!(r.marks ?? []).length) lines.push("No mark: the code found nothing to change.");
  (r.marks ?? []).forEach((/** @type {any} */ mk, /** @type {number} */ i) => {
    lines.push(`### ${i + 1}. ${mk.rule}${mk.kind === "info" ? " (advice)" : ""}`);
    lines.push("");
    lines.push(`At ${clock(mk.time ?? 0)} into the read.`);
    lines.push("");
    lines.push(`> ${String(mk.quote ?? "").replace(/\n/g, " ")}`);
    lines.push("");
    lines.push(`**Why:** ${mk.why?.en ?? ""}`);
    lines.push("");
    lines.push(`**One suggested rewrite:** ${mk.fix?.en ?? ""}`);
    lines.push("");
  });
  lines.push("## Notes");
  lines.push("");
  lines.push("- The owner accepts or ignores each mark; the platform never rewrites his words.");
  lines.push("- A mark is advice about a rule, not a fact claim about the world: every number still needs its own source in the film's script.");
  lines.push("");
  return `${lines.join("\n")}\n`;
}

// --------------------------------------------------------------------------------------------- the free brain pass

export const COACH_SYSTEM = [
  "You are the script coach of a documentary channel. You read a narration draft the owner is about to record and mark only the places that break one rule. You never rewrite the draft.",
  'Answer with one JSON array only: [{"quote":"the exact words from the draft, one sentence or less","rule":"hook|loop|rehook|pace|clarity|fact|safety|story","why":"one short reason for the owner","fix":"one suggested rewrite, advice only"}].',
  "Rules: the hook names the disaster and lands a number or a name in the first 30 s; an open loop at least every 90 s, held 1 to 3 minutes before its answer; a re-hook near the middle; no sentence over 38 words; every acronym written out; no absolute claim; no living person or company blamed without a source; every number sourced; the dates match the film's shot script.",
  "Quote the draft word for word. If a rule is already met, say nothing about it. At most 12 marks; an empty array is a good answer.",
].join("\n");

/**
 * Read the brain's marks. Only a quote that is really in the draft survives; the rest are counted
 * as dropped, never used.
 * @param {string} reply @param {string} text
 * @returns {{ marks: { quote: string, rule: string, why: { en: string, bn: string }, fix: { en: string, bn: string } }[], dropped: number }}
 */
export function parseCoachReply(reply, text) {
  const t = String(reply ?? "");
  const a = t.indexOf("["), b = t.lastIndexOf("]");
  const o = t.indexOf("{"), c = t.lastIndexOf("}");
  /** @type {any} */
  let v = null;
  try { if (a >= 0 && b > a) v = JSON.parse(t.slice(a, b + 1)); } catch { /* try the object form */ }
  if (!v) { try { if (o >= 0 && c > o) v = JSON.parse(t.slice(o, c + 1)); } catch { return { marks: [], dropped: 0 }; } }
  /** @type {any[]} */
  const rows = Array.isArray(v) ? v : Array.isArray(v?.marks) ? v.marks : [];
  const src = String(text ?? "");
  const marks = rows
    .filter((r) => r && typeof r.quote === "string" && r.quote.trim().length >= 8 && typeof r.fix === "string" && r.fix.trim())
    .map((r) => ({ quote: r.quote.trim().slice(0, 400), rule: String(r.rule ?? "brain").slice(0, 40), why: { en: String(r.why ?? "").slice(0, 400), bn: String(r.why ?? "").slice(0, 400) }, fix: { en: r.fix.trim().slice(0, 400), bn: r.fix.trim().slice(0, 400) } }))
    .filter((r) => src.includes(r.quote));
  return { marks, dropped: Math.max(0, rows.length - marks.length) };
}

/**
 * The code's report, plus one optional free-brain pass. A brain that fails or invents a quote
 * changes nothing; the code-only marks always stand.
 * @param {{ brain?: { call: (req: any) => Promise<{ text?: string }> } | null, maxCalls?: number, batchChars?: number } & Parameters<typeof coachScript>[0]} o
 */
export async function coachWithBrain(o) {
  const base = coachScript(o);
  const text = String(o?.text ?? "");
  const brain = o?.brain ?? null;
  if (!brain) return { ...base, brainUsed: false, calls: 0, dropped: 0, stopped: "" };
  const system = `${COACH_SYSTEM}\n\nThe film's topic: ${o?.topic ?? base.measurements?.topic ?? "(not named)"}. The code already measured: ${base.scores.map((s) => `${s.id} ${s.value ?? "not measured"}`).join(", ")}.`;
  const batches = [];
  const size = Math.max(2000, Number(o?.batchChars ?? 12000));
  for (let i = 0; i < text.length; i += size) batches.push(text.slice(i, i + size));
  let calls = 0, dropped = 0, stopped = "";
  /** @type {any[]} */
  const marks = [];
  for (const part of batches) {
    if (calls >= (o?.maxCalls ?? 2)) break;
    try {
      const reply = await brain.call({ stage: "RC", system: [{ text: system, cache: true }], messages: [{ role: "user", content: [{ text: `The draft:\n\n${part}` }] }], maxTokens: 1200, effort: "low" });
      calls += 1;
      const got = parseCoachReply(reply?.text ?? "", text);
      dropped += got.dropped;
      for (const m of got.marks) if (!marks.some((x) => x.quote === m.quote)) marks.push(m);
    } catch (e) {
      const why = String(/** @type {any} */ (e)?.message ?? e).slice(0, 160);
      stopped = why || "the free brain failed";
      break;
    }
  }
  const merged = marks.length ? coachScript({ ...o, brainMarks: marks }) : base;
  return { ...merged, brainUsed: calls > 0, calls, dropped, stopped };
}
