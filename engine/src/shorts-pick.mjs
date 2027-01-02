/**
 * The three Shorts of a film, chosen in code from the film's own words (no
 * model call): a stretch of 30 to 55 s that opens on a strong sentence (a
 * number, a name, a question, a surprise) and closes on a full stop, never
 * inside a sentence, never twice over the same seconds, and spread across the
 * film so the three Shorts are three different moments.
 *
 * A recitation is chosen from whole ayat only: the cut sits in the middle of
 * the measured pause after an ayah whose end two methods agree on, and never
 * inside an ayah (the rule of engine/src/quran-short.mjs, reused here).
 */

import { shortPassages } from "./quran-short.mjs";
import { shortStoryAnalysis, shortLineComplete } from "./story-packaging.mjs";
import { readLines } from "./script-doctor.mjs";

/** @typedef {{ text: string, start: number, end: number, confidence?: number | null }} Word */
/** @typedef {{ text: string, start: number, end: number, words: Word[] }} Sentence */
/** @typedef {{ id: string, start: number, end: number, seconds: number, hook: string, score: number, opensWith: string, closesWith: string, storyEvidence?: ReturnType<typeof shortStoryAnalysis>, openingEvidence?: ReturnType<typeof openingEvidence>, hookEvidence?: ReturnType<typeof shortHook>, openingPixels?: OpeningPixelCheck }} ShortPick */
/** @typedef {{start:number,status:"candidate"|"reject"|"unknown",reason:string,motion?:number|null,changed?:number|null,ocrWords?:number|null,fingerprint?:string|null,rhythm?:{available:boolean,sourceChanges:number,longestHeldSeconds:number,coveredSeconds:number}}} OpeningPixelCheck */
/** @typedef {{ id: string, start: number, end: number, seconds: number, hook: string, surah: number, fromAyah: number, toAyah: number }} QuranPick */

/** Length limits and how many, from the task: a Short is 30 to 55 s. */

export const SHORT_LIMITS = Object.freeze({ min: 30, max: 55, target: 42, count: 3 });

/** Voiceover films (Boss 11, W5): a Short is 45 to 58 s, closer to the YouTube Shorts sweet spot; the Quran keeps SHORT_LIMITS. */
export const VOICE_SHORT_LIMITS = Object.freeze({ min: 45, max: 58, target: 52, count: 3 });

/** A pause this long between words ends a sentence when the transcript has no punctuation. */
export const SENTENCE_PAUSE = 0.7;

/** Words that stop a thumb: a turn, a surprise, a stake. Matched on whole words, lower case. */
export const HOOK_WORDS = Object.freeze([
  "but", "however", "suddenly", "then", "never", "only", "secret", "hidden", "buried", "collapsed",
  "crash", "fire", "flood", "disaster", "warning", "failed", "failure", "error", "mistake", "banned",
  "billion", "million", "thousand", "hundred", "percent", "first", "last", "largest", "biggest",
  "deadliest", "worst", "best", "fastest", "deepest", "tallest", "longest", "oldest", "discovered",
  "forgotten", "abandoned", "survived", "died", "killed", "lost", "found", "stole", "lied", "refused",
]);

/** Number words count as numbers to a viewer's ear. */
export const NUMBER_WORDS = Object.freeze([
  "one", "two", "three", "four", "five", "six", "seven", "eight", "nine", "ten", "eleven", "twelve",
  "twenty", "thirty", "forty", "fifty", "sixty", "seventy", "eighty", "ninety", "hundred", "thousand",
  "million", "billion", "trillion", "half", "double", "triple", "twice", "dozen",
]);

/** @param {number} n */
const r3 = (n) => Math.round(n * 1000) / 1000;

/** The words of a transcript, whatever shape the file came in. @param {any} raw @returns {Word[]} */
export function wordsOf(raw) {
  const list = Array.isArray(raw) ? raw : Array.isArray(raw?.words) ? raw.words : [];
  /** @type {Word[]} */
  const out = [];
  for (const w of list) {
    const text = String(w?.text ?? w?.word ?? "").trim();
    const start = Number(w?.start);
    const end = Number(w?.end);
    if (!text || !Number.isFinite(start) || !Number.isFinite(end) || end < start) continue;
    out.push({ text, start: r3(start), end: r3(end), confidence: typeof w?.confidence === "number" ? w.confidence : null });
  }
  return out.sort((a, b) => a.start - b.start);
}

/** Whether a word ends its sentence: a full stop, a question or an exclamation. @param {string} text */
export function endsSentence(text) {
  return /[.!?…]["'”’)\]]*$/.test(String(text).trim());
}

/**
 * The transcript as sentences: on its punctuation, and on a long pause when the
 * transcript has none (speech-to-text usually carries no full stops).
 * @param {Word[]} words @param {{ pause?: number }} [o]
 * @returns {Sentence[]}
 */
export function sentences(words, o = {}) {
  const pause = o.pause ?? SENTENCE_PAUSE;
  // A punctuated ASR transcript can have dramatic pauses *inside* a sentence.
  // Do not manufacture a sentence boundary there. A lone surname initial or
  // an honorific before a name (St. Francis, J. David Rogers) is not a stop.
  const abbreviation = (/** @type {Word} */ w, /** @type {Word|undefined} */ next) =>
    Boolean(next && /^[A-Z]/.test(next.text) && /^(?:[A-Z]|St|Mr|Mrs|Ms|Dr|Prof|Gen|Capt|Lt|Col|Rev|Sgt|Sr|Jr)\.$/.test(w.text));
  const punctuated = words.some((w,i)=>endsSentence(w.text)&&!abbreviation(w,words[i+1]));
  /** @type {Sentence[]} */
  const out = [];
  /** @type {Word[]} */
  let cur = [];
  const flush = () => {
    if (!cur.length) return;
    const text = cur.map((w) => w.text).join(" ").replace(/\s+([,.;:!?])/g, "$1");
    out.push({ text, start: cur[0].start, end: cur[cur.length - 1].end, words: cur });
    cur = [];
  };
  words.forEach((w, i) => {
    cur.push(w);
    const next = words[i + 1];
    if (!next || (endsSentence(w.text) && !abbreviation(w,next)) ||
        (!punctuated && !abbreviation(w,next) && next.start - w.end >= pause)) flush();
  });
  flush();
  return out;
}

/**
 * How strongly a sentence opens a Short: a question, a number, a named thing or
 * a surprise word. Weak openers ("and so then...") lose a little.
 * @param {string} text
 */
export function hookScore(text) {
  const clean = String(text).trim();
  if (!clean) return 0;
  const words = clean.replace(/[^\p{L}\p{N}'’-]+/gu, " ").trim().split(/\s+/).filter(Boolean);
  let score = 0;
  if (/\?/.test(clean)) score += 3;
  if (/\d/.test(clean)) score += 2.5;
  if (words.some((w) => NUMBER_WORDS.includes(w.toLowerCase()))) score += 1.5;
  // A capital inside the sentence is a name (the first word's capital is just grammar).
  if (words.slice(1).some((w) => /^[A-Z][a-z]/.test(w))) score += 1.5;
  const hooks = words.filter((w) => HOOK_WORDS.includes(w.toLowerCase().replace(/[^\p{L}]/gu, ""))).length;
  score += Math.min(3, hooks * 0.75);
  if (/^(and|so|then|but|also|well|okay|now)\b/i.test(clean)) score -= 0.75;
  if (words.length < 4) score -= 1;
  return Math.round(score * 100) / 100;
}

/** The words of a sentence a viewer would notice: numbers, names, hooks. @param {string} text */
export function strongWords(text) {
  const words = String(text).replace(/[^\p{L}\p{N}'’-]+/gu, " ").trim().split(/\s+/).filter(Boolean);
  return words.filter((w, i) => /\d/.test(w) || NUMBER_WORDS.includes(w.toLowerCase()) || HOOK_WORDS.includes(w.toLowerCase().replace(/[^\p{L}]/gu, "")) || (i > 0 && /^[A-Z][a-z]/.test(w)) || w.endsWith("?"));
}

/**
 * The line held on screen for the first seconds: the opening sentence's first
 * clause, at most `max` characters, cut at a word, never mid-word.
 * @param {string} text @param {number} [max]
 */
export function hookText(text, max = 64) {
  const clean = String(text).trim().replace(/\s+/g, " ");
  if (clean.length <= max) return clean.replace(/[.!?…]+$/, "");
  const cut = clean.slice(0, max + 1);
  const at = cut.lastIndexOf(" ");
  return (at > 24 ? cut.slice(0, at) : clean.slice(0, max)).replace(/[,;:.\s]+$/, "");
}

/**
 * Find a short verbatim hook, never truncate a quantity or a qualifier.
 * Prefer a complete 3–7 word sentence, then a self-contained clause from
 * the first three sentences. No safe excerpt means no invented hook.
 * @param {string[]} texts
 */
export function shortHook(texts) {
  /** @type {{text:string,kind:string,sentence:number,rank:number}[]} */
  const options = [];
  const dangling = /^(?:it|its|this|that|these|those|they|he|she|his|her|their|both|some|another|each|the (?:other|same|second|next)|(?:part|most|half|all|one|two|many|few|the rest) of (?:it|them|this|that|these|those)|none|neither|nor|and|but|so|or|then|later|there|here|because|which|who|where|when)\b/i;
  // An excerpt must not turn a rejected, uncertain or attributed explanation into a claim.
  // Keep complete sentences eligible, but do not lift clauses out of these contexts.
  const qualifier = /\b(?:if|unless|whether|would|could|might|may|almost|nearly|no|not|never|neither|nor|none|nothing|nobody|cannot|only|without|except|excluded|ruled\s+out|failed\s+to|alleged|reportedly|reported|claimed|said|believed|estimated|suggested|suggests|likely|unlikely|possible|possibly|uncertain|unconfirmed|unproven|witness(?:es)?|according\s+to|model|simulation|test)\b|\b[\p{L}]+n['’]t\b/iu;
  texts.slice(0, 3).forEach((source, sentence) => {
    const text = source.trim().replace(/\s+/g, " ");
    if (!/[.!?…]["”')]?$/.test(text) || /(?:^|\s)(?:[A-Z]|St|Mr|Mrs|Ms|Dr|Prof)\.$/.test(text)) return;
    const parts = [{ text, kind: "sentence" }];
    // Don't extract a clause from a qualified or hypothetical statement.
    if (!qualifier.test(text)) for (const part of text.split(/[,;:]\s+/)) {
      if (part !== text) parts.push({ text: part, kind: "clause" });
    }
    for (const part of parts) {
      const line = part.text.trim().replace(/[.!…]+$/, "");
      // A standalone toll is not a documentary's curiosity/mechanism hook; preserve it in the narration.
      if (/^(?:[\p{L}\p{N}’-]+\s+){0,4}(?:people|persons|workers|residents|children|victims|passengers|crew\s+members)\s+(?:died|were\s+killed|lost\s+their\s+lives)$/iu.test(line)) continue;
      // A faithful excerpt can still be misleading if its referent is missing.
      if (/^(?:sometimes|usually|often|occasionally|then|now|later)\s+(?:it|they|he|she|this|that|those|these)\b/i.test(line) || /\bthe (?:other|same|first|second|next)$/i.test(line) || /^the (?:first|second|third|fourth|fifth|last|next) (?:link|factor|reason|one|thing|step)\b/i.test(line) || /\b(?:gave|giving|called|calling|named|naming) (?:it|them)\b/i.test(line) || /\b(?:it|them|this|that|those|these)$/i.test(line)) continue;
      const count = line.split(/\s+/).filter(Boolean).length;
      if (count < 3 || count > 7 || line.length > 64 || dangling.test(line) || !shortLineComplete(part.text) || /[,;:]$/.test(line)) continue;
      const l = readLines(part.text)[0];
      if (!l || l.filler || (part.kind === "clause" && (l.heat < 1.5 && !l.why && !l.question))) continue;
      // A clause must not end in a bare number or unfinished preposition.
      if (part.kind === "clause" && /(?:\b(?:a|an|the|of|and|or|to|in|at|by|for|with|than)|\d)\s*$/i.test(line)) continue;
      const rank = hookScore(line) + Math.max(0, l.heat) + (part.kind === "sentence" ? 1 : 0) - sentence * 0.75;
      options.push({ text: line, kind: part.kind, sentence, rank });
    }
  });
  const best = options.sort((a, b) => b.rank - a.rank || a.sentence - b.sentence)[0];
  return best ? { text: best.text, kind: best.kind, sentence: best.sentence, basis: "verbatim narration excerpt; review meaning" }
    : { text: "", kind: null, sentence: null, basis: "no safe 3–7 word excerpt in first three sentences" };
}

/** @typedef {{id?:string,start:number,end:number,type?:string}} OpeningShot */
/** @typedef {{id?:string,shows?:boolean,kindFit?:boolean,held?:boolean,kindMatch?:string}} MatchRow */

/**
 * First-second evidence from the existing shot plan and match-score rows.
 * This is PRE-RENDER picture evidence, never actual played-frame motion.
 * Missing, overlapping or mismatched rows do not become a positive claim.
 * @param {number} start
 * @param {OpeningShot[]} shots
 * @param {MatchRow[]} rows
 */
export function openingEvidence(start, shots, rows) {
  const first = shots.filter(s => Number.isFinite(s.start) && Number.isFinite(s.end) && s.end > s.start && s.end > start && s.start < start + 1)
    .sort((a,b) => a.start - b.start);
  const starting = first.filter(s => s.start <= start && s.end > start);
  const head = starting.length === 1 ? starting[0] : null;
  const ambiguous = first.some((s,i) => i > 0 && s.start < first[i-1].end - 0.001);
  /** @type {Map<string,MatchRow|null>} */
  const byId = new Map();
  for (const row of rows) if (row.id) byId.set(row.id, byId.has(row.id) ? null : row);
  const eligible = (/** @type {OpeningShot} */ s) => {
    const r = s.id ? byId.get(s.id) : null;
    return r?.shows === true && r.kindFit === true && r.held === false && r.kindMatch === "footage";
  };
  let end = start, seconds = 0;
  for (const s of first.filter(eligible)) {
    const a = Math.max(start, end, s.start), b = Math.min(start + 1, s.end);
    if (b > a) { seconds += b - a; end = b; }
  }
  const row = head?.id ? byId.get(head.id) : null;
  const card = /^(?:card|title|text|kinetic-type|stat|quote|document)$/i.test(head?.type ?? "");
  const kind = !head || ambiguous ? "unknown" : card ? "planned-card" : eligible(head) ? "matched-footage-candidate"
    : row && (row.shows === false || row.kindFit === false || row.held === true) ? "mismatch"
    : row?.kindMatch === "still" ? "matched-or-unverified-still" : "unknown";
  return { kind, shot: head?.id ?? null, matchedFootageSeconds: ambiguous ? 0 : r3(seconds),
    basis: "pre-render shot plan + match-score; final pixels unverified" };
}

/**
 * Candidate stretches: every run of whole sentences 30 to 55 s long.
 * @param {Sentence[]} sents @param {{ min?: number, max?: number, target?: number, story?: (texts: string[]) => number, storyAnalysis?: typeof shortStoryAnalysis, shots?: OpeningShot[], matchRows?: MatchRow[] }} [o]
 */
export function candidates(sents, o = {}) {
  const min = o.min ?? SHORT_LIMITS.min;
  const max = o.max ?? SHORT_LIMITS.max;
  const target = o.target ?? SHORT_LIMITS.target;
  /** @type {(ShortPick & { index: number, last: number, opensWith: string, closesWith: string })[]} */
  const out = [];
  for (let i = 0; i < sents.length; i += 1) {
    const opening = openingEvidence(sents[i].start, o.shots ?? [], o.matchRows ?? []);
    const earlyHook = shortHook(sents.slice(i, i + 3).map(s => s.text));
    for (let j = i; j < sents.length; j += 1) {
      const seconds = sents[j].end - sents[i].start;
      if (seconds > max) break;
      if (seconds < min) continue;
      const hook = hookScore(sents[i].text);
      const punch = sents.slice(i, j + 1).reduce((n, s) => n + strongWords(s.text).length, 0);
      const fit = 1 - Math.abs(seconds - target) / target;
      const texts = sents.slice(i, j + 1).map(s => s.text);
      const analysis = o.storyAnalysis?.(texts);
      const hookEvidence = j >= i + 2 ? earlyHook : shortHook(texts);
      const storyScore = analysis?.score ?? (o.story ? o.story(texts) : 0);
      const storyBonus = analysis ? (analysis.complete ? 3 : -1.5) : 0;
      const visualBonus = opening.kind === "matched-footage-candidate" ? 3 + 2 * opening.matchedFootageSeconds
        : opening.kind === "planned-card" || opening.kind === "mismatch" ? -3 : 0;
      out.push({
        id: "",
        index: i,
        last: j,
        start: r3(sents[i].start),
        end: r3(sents[j].end),
        seconds: r3(seconds),
        hook: hookEvidence.text,
        score: r3(hook + Math.min(3, punch * 0.3) + fit * 2 + storyScore + storyBonus + visualBonus + (hookEvidence.text ? 1 : -3)),
        ...(analysis ? { storyEvidence: analysis } : {}),
        openingEvidence: opening, hookEvidence,
        opensWith: sents[i].text,
        closesWith: sents[j].text,
      });
    }
  }
  return out;
}

/**
 * Choose up to `count` candidates that do not overlap, one from each stretch of
 * the film first (so the three Shorts are three different moments), then the
 * best of what is left.
 * @template {{ start: number, end: number }} T
 * @param {T[]} cands @param {{ count?: number, total: number, distinct?: (a:T,b:T)=>boolean, rank?: (a:T,b:T)=>number }} o
 */
function spread(cands, o) {
  const count = o.count ?? SHORT_LIMITS.count;
  const total = Math.max(o.total, 0.001);
  const bucket = (/** @type {T} */ c) => Math.min(count - 1, Math.max(0, Math.floor((c.start / total) * count)));
  const free = (/** @type {T} */ c, /** @type {T[]} */ chosen) => chosen.every((x) => (c.end <= x.start + 1e-6 || c.start >= x.end - 1e-6) && (!o.distinct || o.distinct(c,x)));
  /** @type {T[]} */
  const chosen = [];
  /** @type {T[]} */
  const sorted = [...cands].sort(o.rank ?? ((a, b) => (/** @type {any} */ (b).score ?? 0) - (/** @type {any} */ (a).score ?? 0)));
  for (let b = 0; b < count; b += 1) {
    const pick = sorted.find((c) => bucket(c) === b && free(c, chosen));
    if (pick) chosen.push(pick);
  }
  // The rest of the film's thirds, then any gap at all: a three-Short set beats two.
  for (const c of sorted) {
    if (chosen.length >= count) break;
    if (chosen.includes(c) || !free(c, chosen)) continue;
    chosen.push(c);
  }
  return chosen.sort((a, b) => a.start - b.start);
}

/** @typedef {{count?:number,min?:number,max?:number,target?:number,duration?:number,pause?:number,shots?:OpeningShot[],matchRows?:MatchRow[],openingChecks?:OpeningPixelCheck[]}} VoicePickOptions */
/** @param {Word[] | {words:Word[]}} words @param {VoicePickOptions} o */
function voiceCandidatePool(words,o) {
  const list=wordsOf(words);
  const fullSentences=sentences(list,{pause:o.pause});
  const total=o.duration&&Number.isFinite(o.duration)&&o.duration>0?o.duration:(fullSentences.at(-1)?.end??0);
  // Verified picture end is a hard limit, not a bucket hint. Keep whole sentences.
  const firstOutside=fullSentences.findIndex(s=>s.end>total+1e-6);
  const sents=firstOutside<0?fullSentences:fullSentences.slice(0,firstOutside);
  const all=candidates(sents,{min:VOICE_SHORT_LIMITS.min,max:VOICE_SHORT_LIMITS.max,target:VOICE_SHORT_LIMITS.target,storyAnalysis:shortStoryAnalysis,...o}).filter(c=>c.end<=total+.001);
  return {total,all};
}

/** Compare a 64-bit coarse image difference hash. Near duplicates are a
 * warning about repeated opening composition, not a semantic detector.
 * @param {string|null|undefined} a @param {string|null|undefined} b */
export function nearOpeningFingerprint(a,b){
 if(!a||!b||!/^([0-9a-f]{16})$/i.test(a)||!/^([0-9a-f]{16})$/i.test(b))return false;
 let distance=0;
 for(let i=0;i<16;i++){let v=parseInt(a[i],16)^parseInt(b[i],16);while(v){distance+=v&1;v>>=1;}if(distance>4)return false;}
 return true;
}
/** @param {ShortPick} c */
const qualifiedVoice=c=>Number(c.storyEvidence?.complete===true&&Boolean(c.hook)&&c.openingEvidence?.kind==="matched-footage-candidate"&&c.openingEvidence.matchedFootageSeconds>=.95);
/** @param {ShortPick} a @param {ShortPick} b */
const textRank=(a,b)=>qualifiedVoice(b)-qualifiedVoice(a)||Number(Boolean(b.hook))-Number(Boolean(a.hook))||Number(b.storyEvidence?.complete===true)-Number(a.storyEvidence?.complete===true)||b.score-a.score||a.start-b.start;

/**
 * An inexpensive bounded list of distinct source starts to actually inspect.
 * Spread across the available picture, then rank text. Nothing sampled here is
 * a semantic verdict or a guarantee of source footage quality.
 * @param {Word[] | {words:Word[]}} words @param {VoicePickOptions} [o]
 */
export function shortlistVoiceOpenings(words,o={}) {
  const {total,all}=voiceCandidatePool(words,o);
  const sorted=[...all].sort(textRank);
  /** @type {{start:number,end:number}[]} */const out=[];
  const count=Math.max(1,Math.min(3,o.count??3));
  for(let part=0;part<count;part++){
    let used=0;
    for(const c of sorted){
      if(!c.hook||Math.min(count-1,Math.floor(c.start/Math.max(.001,total)*count))!==part)continue;
      if(out.some(x=>Math.abs(x.start-c.start)<3))continue;
      out.push({start:c.start,end:c.end});
      if(++used>=8)break;
    }
  }
  return out.sort((a,b)=>a.start-b.start);
}

/**
 * The Shorts of a spoken film. If actual opening checks are supplied, reject
 * known bad starts and use only the inspected subset. Passing visual proxy
 * only ranks candidates; it never establishes semantic relevance or readiness.
 * @param {Word[] | { words: Word[] }} words
 * @param {VoicePickOptions} [o]
 * @returns {ShortPick[]}
 */
export function pickVoiceShorts(words,o={}) {
  const {total,all:pool}=voiceCandidatePool(words,o);
  const checks=new Map((o.openingChecks??[]).map(c=>[c.start,c]));
  const all=o.openingChecks?pool.filter(c=>checks.has(c.start)&&checks.get(c.start)?.status!=="reject").map(c=>({...c,openingPixels:checks.get(c.start)})):pool;
  if(!all.length)return [];
  const want=o.count??VOICE_SHORT_LIMITS.count;
  const key=(/** @type {string|null|undefined} */ t)=>String(t??"").toLowerCase().replace(/[^\p{L}\p{N}]+/gu," ").trim();
  const distinct=(/** @type {ShortPick} */ a,/** @type {ShortPick} */ b)=>{
    const aHook=key(a.hook);
    const moment=(/** @type {ShortPick} */ x)=>[key(x.storyEvidence?.turn??x.opensWith),key(x.storyEvidence?.payoff??x.closesWith)].join("|");
    return (!aHook||aHook!==key(b.hook))&&moment(a)!==moment(b)&&!nearOpeningFingerprint(a.openingPixels?.fingerprint,b.openingPixels?.fingerprint);
  };
  const rhythm=(/** @type {ShortPick} */ c)=>c.openingPixels?.rhythm?.available?Math.min(3,c.openingPixels.rhythm.sourceChanges)*.25-Math.max(0,c.openingPixels.rhythm.longestHeldSeconds-4)*.25:0;
  const rank=(/** @type {ShortPick} */ a,/** @type {ShortPick} */ b)=>Number(b.openingPixels?.status==="candidate")-Number(a.openingPixels?.status==="candidate")||rhythm(b)-rhythm(a)||textRank(a,b);
  /** @type {typeof all} */ const strong=[];
  if(total>=480)for(const c of [...all].sort(rank)){if(strong.length>=want)break;if(strong.every(x=>(c.start-x.end>=90||x.start-c.end>=90)&&distinct(c,x)))strong.push(c);}
  const chosen=strong.length>=want?strong.sort((a,b)=>a.start-b.start):spread(all,{count:want,total,distinct,rank});
  return chosen.map((c,k)=>({id:`short-${k+1}`,start:c.start,end:c.end,seconds:c.seconds,hook:c.hook,score:c.score,opensWith:c.opensWith,closesWith:c.closesWith,storyEvidence:c.storyEvidence,openingEvidence:c.openingEvidence,hookEvidence:c.hookEvidence,...(c.openingPixels?{openingPixels:c.openingPixels}:{})}));
}

/**
 * The Shorts of a recitation: whole ayat only, cut in the measured pause
 * between two ayat (the same rule that cuts the long recitation film).
 * @param {{ ayat: { surah: number, ayah: number, start: number, end: number, sure: boolean, repeat?: boolean }[] }} location
 * @param {number} totalSeconds
 * @param {{ count?: number, min?: number, max?: number, target?: number }} [o]
 * @returns {QuranPick[]}
 */
export function pickQuranShorts(location, totalSeconds, o = {}) {
  const count = o.count ?? SHORT_LIMITS.count;
  const min = o.min ?? SHORT_LIMITS.min;
  const max = o.max ?? SHORT_LIMITS.max;
  const target = o.target ?? SHORT_LIMITS.target;
  const all = shortPassages(location, totalSeconds).filter((p) => p.seconds >= min && p.seconds <= max);
  const ranked = all
    .map((p) => ({ ...p, score: Math.round((1 - Math.abs(p.seconds - target) / target) * 100) / 100 }))
    .sort((a, b) => b.score - a.score || a.cutIn - b.cutIn);
  const chosen = spread(ranked.map((p) => ({ ...p, start: p.cutIn, end: p.cutOut })), { count, total: totalSeconds });
  return chosen.map((p, k) => ({
    id: `short-${k + 1}`,
    start: p.cutIn,
    end: p.cutOut,
    seconds: p.seconds,
    hook: `Surah ${p.surah}, ${p.fromAyah === p.toAyah ? `ayah ${p.fromAyah}` : `ayat ${p.fromAyah}–${p.toAyah}`}`,
    surah: p.surah,
    fromAyah: p.fromAyah,
    toAyah: p.toAyah,
  }));
}

/**
 * Captions in the Shorts' own style: 2 to 4 words at a time (never one word
 * alone when the words allow it, never more than four), broken at sentence
 * ends and when a line would sit too long.
 * @param {Word[]} words @param {{ min?: number, max?: number, maxSeconds?: number }} [o]
 * @returns {{ start: number, end: number, text: string, words: Word[] }[]}
 */
export function captionChunks(words, o = {}) {
  const min = o.min ?? 2;
  const max = o.max ?? 4;
  const maxSeconds = o.maxSeconds ?? 3.2;
  const list = wordsOf(words);
  /** @type {Word[][]} */
  const chunks = [];
  /** @type {Word[]} */
  let cur = [];
  for (const w of list) {
    if (cur.length) {
      const long = w.end - cur[0].start > maxSeconds;
      const full = cur.length >= max;
      const afterStop = endsSentence(cur[cur.length - 1].text) && cur.length >= min;
      if (full || long || afterStop) { chunks.push(cur); cur = []; }
    }
    cur.push(w);
  }
  if (cur.length) chunks.push(cur);
  // Rebalance: a chunk of one word is moved next to its neighbour, never left alone on screen.
  for (let k = 0; k < chunks.length; k += 1) {
    if (chunks[k].length >= min) continue;
    const prev = chunks[k - 1];
    const next = chunks[k + 1];
    const moved = prev && prev.length > min ? prev.pop() : undefined;
    if (moved) chunks[k] = [moved, ...chunks[k]];
    else if (next && next.length < max) { chunks[k] = [...chunks[k], ...next]; chunks.splice(k + 1, 1); k -= 1; }
  }
  return chunks.filter((c) => c.length).map((c) => ({
    start: c[0].start,
    // A word with no measurable length still gets a frame of screen time.
    end: r3(Math.max(c[c.length - 1].end, c[0].start + 0.1)),
    text: c.map((w) => w.text).join(" "),
    words: c,
  }));
}

/**
 * How a 16:9 film is turned upright for one stretch: a card (words, a map, a
 * chart) is information spread across the frame, so the whole frame is kept and
 * the space above and below is filled with a blurred copy; a filmed subject is
 * normally centred, so it is centre-cropped and enlarged.
 * @param {{ type?: string, subject?: string, focus?: string }[]} shots the shots the stretch covers
 */
export function reframeMode(shots) {
  const informative = /^(card|chart|map|title|text|graphic|diagram)$/i;
  const central = /^(centre|center)$/i;
  const covered = shots.filter((s) => informative.test(String(s.type ?? "")) || /chart|map|diagram|title card|graphic/i.test(String(s.subject ?? "")));
  if (covered.length && !covered.every((s) => central.test(String(s.focus ?? "")))) return "blurred";
  return "crop";
}
