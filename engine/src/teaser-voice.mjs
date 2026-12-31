/**
 * W16: the cold-open teaser VOICE line. The film opens on the owner's own most dramatic sentence, cut from his recording
 * (5 to 10 s, whole sentences, nothing rewritten, nothing synthesised), then a short pause, then the film in its own order.
 * The planner then sees one more scene at the start (the same sentence), so the existing picture search finds the strongest
 * climax pictures for it and the title lands after it. Pure (words in, words out); the audio cut is local/voice-film.mjs.
 *
 * Why in the words and not in the renderer: the renderer's clock is the recording. Moving the recording and its word
 * times together by one constant keeps every later time (captions, chapters, music cues, moments) true without a second clock.
 */

import { sentencesOf as coachSentences, substantiveQuestion, voiceCoach, openingQuestionEdit } from "./voice-coach.mjs";
import { openingStorySignal, humanRiskEvents, physicalThreatCue, namesPhysicalReferent } from "./opening-hook.mjs";
import { wavLayout, decodeWavFrames } from "./wav.mjs";

export const TEASER = Object.freeze({
  minSeconds: 5,
  maxSeconds: 10,
  /** A teaser is a flash-FORWARD: the line must come from this deep into the recording, so it is never heard twice within a minute. */
  afterSeconds: 60,
  /** Leaves the last 90 s alone: a closing line is a takeaway, not a teaser. */
  beforeEndSeconds: 90,
  /** Silence between the teaser and the film (a breath, and a clear scene break for the planner). */
  gapSeconds: 0.9,
  /** The failure's own line comes from the first 78 % of the film. */
  eventBefore: 0.78,
  /** Room kept around the cut so no word is clipped. */
  padStart: 0.06,
  padEnd: 0.18,
});

const DRAMA = /\b(collaps\w*|fell|fall\w*|crash\w*|explo\w*|burn\w*|fire|flood\w*|sank|sink\w*|snapp\w*|broke|broken|tore|trapped|buried|rubble|debris|screams?|panic|rescue\w*|died|dead|killed|deaths?|victims?|failed|failure|disaster|never|nobody|hundred|million)\b/i;
/**
 * The failure happening (winning edge 5, WINNING-EDGES.md: the niche's five best hooks open on the climax), told as it happens (past, or the
 * storyteller's present), never the noun ("within days of the collapse") and never a supposing.
 */
const EVENT = /\b(collapsed|sagged|gave way|crumbled|breached|wall of water|broke (?:through|apart|away|open|loose|in (?:two|half))|(?:was|were) (?:torn|ripped|swept|blown)|tore|ripped|snapped|burst|ruptured|exploded|blew (?:out|up|apart)|buckled|toppled|crashed|capsized|sank|plunged|dropped (?:into|onto|toward)|fell(?! (?:to|by|behind|under|short|within))|came down|washed away|swept (?:away|through|over|down)|slammed|roared|split (?:open|apart|in)|let go|poured (?:through|out|over|down)|gives way|breaks (?:apart|away|open|loose)|bursts|snaps|explodes|sweeps (?:away|through|over|down)|crashes|(?:falls|drops|plunges) (?:into|onto|toward)|tears (?:apart|open|loose|through)|slams|rips)\b/gi;
/** What fails or strikes. */
const THING = /\b(dam|reservoir|crest|wall|embankment|bridge|span|deck|towers?|walkways?|roof|floors?|building|columns?|slab|garage|tank|chain|eyebar|link|cable|hanger|rig|platform|drill|ship|hull|vessel|tunnel|crane|levee|gate|spillway|pipe|plant|reactor|train|track|station|steel|concrete|mast|section|side|water|wave|flood|mud|oil|gas|molasses|fire|cars?|trucks?|houses?|town)\b/i;
/** The clock running: "at 11:55 in the morning", "two minutes later", "within seconds". */
const CLOCK = /\b(\d{1,2}[:.]\d{2}|\d{1,2} ?[ap]\.?m\.?|o'clock|noon|midnight|seconds?|minutes?|suddenly|all at once|moments? later)\b/i;
/** Paperwork, money, aftermath and study: true, but nobody stays for it. */
const PAPER = /\b(contracts?|awarded|costs?|worth|dollars|\$|budget|lawsuit|suit|settle\w*|estimated|official|toll|reports?|reported\w*|stud(?:y|ied|ies)|researchers?|investigat\w*|conclu\w*|inspect\w*|agency|administration|commission|board|law|codes?|years? (?:later|before|after)|until the|traced|recorded|alarm system|log (?:entry|showed)|trouble signal|test (?:rig|specimen))\b|\$/i;
/** Somebody else's disaster, brought in to compare. */
const ELSEWHERE = /\b(another|this time|elsewhere|years (?:later|before|earlier)|in history|ever since)\b/i;
const SUPPOSED = /\b(if|could|would|might|may|should|had (?:never|not)|possible|possibly|perhaps|maybe|imagine|think about|suppose)\b/i;
const NUMBER = /\d/;
/** Specific discovery or striking outcome can anchor a non-disaster documentary.
 * The existing opening checker supplies the genre-independent narrative signal. */
const DISCOVERY = /\b(?:discovered|revealed|uncovered|found evidence|survived|adapted|transformed|invented|became the first|changed how|worked by|recovered)\b/i;
/** A reference to the event in a subordinate time clause is not the event happening
 * in the selected sentence. Surfside replay: "Before the tower fell, the alarm recorded..."
 * was incorrectly boosted as a collapse. @param {string} text */
function eventClause(text) {
  const t = String(text ?? "");
  // If no comma separates the clause, decline the event bonus rather than guess.
  if (/^\s*(?:(?:about|roughly|nearly|just|only)\s+)?(?:[\w:-]+\s+){0,6}(?:before|after)\b/i.test(t)) {
    const comma = t.indexOf(",");
    return comma < 0 ? "" : t.slice(comma + 1);
  }
  return t;
}
/** Count asserted events only. A real replay opened on "the rig never let go":
 * the negated event received the same climax bonus as a real failure.
 * Keep the actual sentence eligible for other story/stakes signals, but never
 * turn a denial into proof of an event. @param {string} text */
function assertedEvents(text) {
  const negative = /\b(?:never|not(?!\s+only\b)|no longer|(?:did|does|do|had|has|have|was|were|could|would|can)n['’]t)\b(?:\s+[\w'’-]+){0,2}\s*$/i;
  const events = [...text.matchAll(new RegExp(EVENT.source, "gi"))];
  events.push(...humanRiskEvents(text));
  return events.filter((m) => !negative.test(text.slice(0, m.index))).length;
}
const CONNECTOR = /^(but|and|so|then|or|because|which|that|this|these|those|he|she|they|it)\b/i;
// A standalone cold open cannot start a countdown relative to a scene the
// viewer has not seen. Teton 727 selected "Two minutes later" over its own
// preceding absolute-clock collapse line. A relative continuation is fine
// inside the excerpt (or after a grounded opening), never as its first line.
const RELATIVE_CLOCK = /^(?:\s*(?:at its peak|by then|at (?:about )?the same time|at that moment)\b|\s*(?:(?:about|roughly|nearly|just|only)\s+)?(?:\d+(?:[.,]\d+)?|one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve|fifteen|twenty|thirty|sixty|a|an|a few|a couple of|several|half an?)\s+(?:seconds?|minutes?|hours?|days?|weeks?|months?|years?|moments?)\s+later\b)/i;
const END = /[.!?]["'”’)]*$/;
/** "the St. Francis Dam collapsed" is one sentence: cut at "St.", the film's own opening read as ending on "Francis Dam collapsed" two
 * tenths too late, and a line from the middle was put in front of it (run 52928834042, 31 Dec 2026). */
const ABBREVIATION = /^["'“‘(]*(?:St|Mt|Ft|Mr|Mrs|Ms|Dr|Prof|Gen|Col|Capt|Lt|Sgt|Gov|Sen|Rep|Jr|Sr|No|vs|[A-Z]|(?:[A-Z]\.)+[A-Z])\.$/;

/** @param {any} w */
const num = (w) => Number(w);

/**
 * Sentences of the word list: [{ from, to, text, words:[i..j] }]. A sentence ends at end punctuation, or at a pause of 0.55 s.
 * @param {{ text: string, start: number, end: number }[]} words
 */
export function teaserSentences(words) {
  /** @type {{ i: number, j: number, from: number, to: number, text: string }[]} */
  const out = [];
  let i = 0;
  for (let k = 0; k < words.length; k += 1) {
    const w = words[k];
    const next = words[k + 1];
    const stop = (END.test(String(w.text ?? "").trim()) && !(next && ABBREVIATION.test(String(w.text ?? "").trim()) && /^[A-Z]/.test(String(next.text ?? "").trim()))) || !next || num(next.start) - num(w.end) >= 0.55;
    if (!stop) continue;
    const slice = words.slice(i, k + 1);
    out.push({ i, j: k, from: num(words[i].start), to: num(w.end), text: slice.map((x) => String(x.text ?? "").trim()).join(" ") });
    i = k + 1;
  }
  return out;
}

/**
 * The owner's strongest line for a teaser: one or two whole consecutive sentences, 5 to 10 s long, after the opening and
 * before the last minute. The failure itself, told as it happens, wins (22 Dec 2026: 3 of 4 real Teton films opened on "a
 * construction contract worth about $39 million was awarded", because a number and a "million" outscored the collapse); without
 * such a line: drama words, numbers and a sentence that stands alone. Null when nothing qualifies.
 * @param {{ text: string, start: number, end: number }[]} words
 * @param {{ totalSeconds?: number }} [o]
 * @returns {{ from: number, to: number, seconds: number, text: string, score: number, wordFrom: number, wordTo: number } | null}
 */
export function pickTeaser(words, o = {}) {
  const ws = (Array.isArray(words) ? words : []).filter((w) => w && Number.isFinite(num(w.start)) && Number.isFinite(num(w.end)));
  if (ws.length < 12) return null;
  const total = o.totalSeconds ?? num(ws[ws.length - 1].end);
  const sentences = teaserSentences(ws);
  // The voice coach's "strongest line" (engine/src/voice-coach.mjs: a number and a stake, short, early, not a question) is the
  // anchor: a window that holds it wins. The coach's own detectors (stake words, numbers) score the rest; nothing is scored twice.
  const strongest = voiceCoach({ words: ws.map((w) => ({ text: String(w.text ?? ""), start: num(w.start), end: num(w.end) })) }).strongest;
  /** @type {any} */
  let best = null;
  for (let a = 0; a < sentences.length; a += 1) {
    for (let b = a; b <= Math.min(a + 1, sentences.length - 1); b += 1) {
      const from = sentences[a].from, to = sentences[b].to;
      if (RELATIVE_CLOCK.test(sentences[a].text)) continue;
      const seconds = to - from;
      if (seconds < TEASER.minSeconds || seconds > TEASER.maxSeconds) continue;
      if (from < TEASER.afterSeconds || to > total - TEASER.beforeEndSeconds) continue;
      // The pause inside a two-sentence line must be a breath, not a gap in the story.
      if (b > a && num(ws[sentences[b].i].start) - num(ws[sentences[a].j].end) > 1.2) continue;
      const text = sentences.slice(a, b + 1).map((s) => s.text).join(" ");
      // A long ASR pause can split a sentence at a comma, not at its end.
      // Run 722: "..., called the riser," was picked as the end of a teaser.
      // Leave the qualifier in the body rather than opening on a dangling clause.
      if (/[,;:—–-]["'”’)]*$/.test(sentences[b].text.trim())) continue;
      const drama = (text.match(new RegExp(DRAMA.source, "gi")) ?? []).length;
      const flags = coachSentences(ws.slice(sentences[a].i, sentences[b].j + 1).map((w) => ({ text: String(w.text ?? ""), start: num(w.start), end: num(w.end) })));
      const stake = flags.some((x) => x.stake), number = flags.some((x) => x.number);
      const agrees = Boolean(strongest) && Number(strongest?.at) >= from - 0.5 && Number(strongest?.at) < to;
      const paper = PAPER.test(text) || SUPPOSED.test(text);
      const eventTexts = sentences.slice(a, b + 1).map((x) => eventClause(x.text)).filter((t) => assertedEvents(t) > 0 && (THING.test(t) || humanRiskEvents(t).length > 0) && !SUPPOSED.test(t) && !ELSEWHERE.test(t) && !PAPER.test(t));
      const events = eventTexts.length;
      const verbs = eventTexts.reduce((n, t) => n + assertedEvents(t), 0);
      // The film's own failure is told before its last quarter; after that, a collapse is a comparison or a lesson.
      const happens = events && from <= total * TEASER.eventBefore ? 14 + Math.min(verbs, 3) + (events > 1 ? 2 : 0) + (CLOCK.test(text) ? 3 : 0) : 0;
      // The failure as it happens, then the stake (deaths, collapse, failure), then the number, then drama words; the coach's own pick breaks the tie in favour of agreement.
      const discovery = !SUPPOSED.test(text) && !ELSEWHERE.test(text) && !CONNECTOR.test(sentences[a].text) &&
        DISCOVERY.test(text) && openingStorySignal(text) === "action";
      // A complete actual event followed by its timed consequence is an
      // intelligible mini-story, not a free-standing peak statistic.
      const timedConsequence = b>a && events===2 && RELATIVE_CLOCK.test(sentences[b].text) &&
        namesPhysicalReferent(sentences[a].text) && !CONNECTOR.test(sentences[a].text);
      const score = (timedConsequence ? 4 : 0) + (discovery ? 8 : 0) + (stake ? 6 : 0) + (number ? 3 : 0) + Math.min(drama, 4) + (agrees ? (paper ? 2 : 8) : 0) + happens + (paper ? -5 : 0) + (CONNECTOR.test(sentences[a].text) ? -3 : 1) + (/\?\s*$/.test(text) ? -1 : 0) + (b === a ? 0.5 : 0);
      if (drama === 0 && !stake && !happens && !discovery) continue;
      if (!happens && /\b(?:alarm system|trouble signal|log entry|recorded a signal)\b/i.test(text)) continue; // a teaser must show the disaster or its stake, not a bare number
      if (!best || score > best.score || (score === best.score && from < best.from)) best = { from, to, seconds, text, score, wordFrom: sentences[a].i, wordTo: sentences[b].j };
    }
  }
  if (!best) return null;
  const before = best.wordFrom > 0 ? num(ws[best.wordFrom - 1].end) : 0;
  const after = best.wordTo + 1 < ws.length ? num(ws[best.wordTo + 1].start) : total;
  const from = Math.max(before + 0.01, best.from - TEASER.padStart);
  const to = Math.min(after - 0.01, best.to + TEASER.padEnd);
  return { ...best, from: Math.round(from * 1000) / 1000, to: Math.round(to * 1000) / 1000, seconds: Math.round((to - from) * 1000) / 1000 };
}

/** @typedef {{ from: number, to: number, wordFrom: number, wordTo: number, at: number }} TeaserSource */
/** @typedef {NonNullable<ReturnType<typeof pickTeaser>> & { segments?: TeaserSource[], gapSeconds?: number, offset?: number }} OpeningTeaser */
const msRound = (/** @type {number} */ v) => Math.round(v * 1000) / 1000;

/**
 * Extend the existing source-bound teaser when the recording itself contains a
 * specific event and a complete but late opening question. Never invent a line
 * or choose a far-later re-hook. Keep the original body and its one offset; the
 * question is heard again only after >=60 s, like the original teaser rule.
 * If the authentic question is already early, do not delay it beyond the target.
 * @param {{ text: string, start: number, end: number }[]} words
 * @param {{ totalSeconds?: number }} [o]
 * @returns {OpeningTeaser | null}
 */
export function pickOpeningTeaser(words, o = {}) {
  // The base selector's indices are for a timed word list; reject corrupted or
  // out-of-order lists before choosing slices of the original recording.
  if (!Array.isArray(words) || words.some((w,i) => !w || !Number.isFinite(w.start) || !Number.isFinite(w.end) || w.start < 0 || w.end < w.start || (i > 0 && w.start < words[i-1].start))) return null;
  const base = pickTeaser(words, o);
  if (!base) return null;
  const total = o.totalSeconds ?? num(words.at(-1)?.end);
  if (!Number.isFinite(total) || total < 120) return base;
  const goal = 15, between = 0.25, maxGap = 1.5;
  const sentences = teaserSentences(words);
  const questionIndex = sentences.findIndex((s) => substantiveQuestion(s.text, s.j - s.i + 1));
  const question = sentences[questionIndex];
  if (!question || question.from > 90) return base;
  if (question.to <= goal) return question.to + base.seconds + TEASER.gapSeconds > goal ? null : base;
  // Teton 755 already narrates the named failure and its immediate human
  // consequence in the first ten seconds, with its actual central question
  // at 18.34–20.42s. Prepending a second climax cannot meet 15s (the
  // repeat floor forbids moving that question), and delays the existing
  // promise. Preserve the complete voice; the coach still flags it late.
  // Only protect a specific, asserted crisis and its immediate consequence
  // with the same physical referent in a substantive first-30s question.
  const denied=/\b(?:never|not|no longer|didn['’]t)\b/i;
  if(question.to<=30){
    const early=sentences.slice(0,questionIndex).filter(s=>s.to<=10&&END.test(s.text.trim()));
    const named=early.find(s=>!SUPPOSED.test(s.text)&&!denied.test(s.text)&&!PAPER.test(s.text)&&namesPhysicalReferent(s.text)&&
      (assertedEvents(eventClause(s.text))>0||/\b(?:dam|bridge|building|structure|rig|tower|levee|gate|reactor|vessel|embankment)\b.{0,30}\bfailed\b/i.test(s.text))&&
      [...s.text.toLowerCase().matchAll(new RegExp(THING.source,"gi"))].some(m=>new RegExp("\\b"+m[0]+"\\b","i").test(question.text)));
    const consequence=named&&early.find(s=>s.from>=named.from&&s.from-named.to<=2&&!SUPPOSED.test(s.text)&&!denied.test(s.text)&&
      /\b(?:died|killed|injured|trapped|washed away|flooded|lost their lives)\b/i.test(s.text));
    if(consequence)return null;
  }
  // A pause-split, context-less or speculative fragment must not become the purpose.
  if (question.i < 1 || question.j + 1 >= words.length || question.to - question.from < 2 || question.to - question.from > 7) return base;
  /** @param {NonNullable<ReturnType<typeof pickTeaser>>} setup @param {typeof question} [q] */
  const pair=(setup,q=question)=>{
    if(!q||q.i<1||q.j+1>=words.length||q.to-q.from<2||q.to-q.from>7)return null;
    const from = msRound(Math.max(num(words[q.i - 1].end) + 0.01, q.from - TEASER.padStart));
    const to = msRound(Math.min(num(words[q.j + 1].start) - 0.01, q.to + TEASER.padEnd));
    if(!openingStorySignal(setup.text)||openingStorySignal(setup.text)==="question"||(q.from<setup.to&&q.to>setup.from))return null;
    const at=msRound(setup.seconds+between),seconds=msRound(at+to-from);
    if(!(to>from)||at+q.to-from>goal||seconds>goal-TEASER.gapSeconds)return null;
    // Same 60s repeat floor, including the setup source.
    const gapSeconds=Math.max(TEASER.gapSeconds,Math.ceil((TEASER.afterSeconds-to)*1000)/1000);
    const offset=msRound(seconds+gapSeconds);
    if(gapSeconds>maxGap||offset>goal||offset+from-at<TEASER.afterSeconds-0.001||offset+setup.from<TEASER.afterSeconds-0.001)return null;
    return {...setup,text:`${setup.text} ${q.text}`,seconds,offset,gapSeconds,segments:[
      {from:setup.from,to:setup.to,wordFrom:setup.wordFrom,wordTo:setup.wordTo,at:0},
      {from,to,wordFrom:q.i,wordTo:q.j,at}
    ]};
  };
  const original=pair(base);
  if(original)return original;
  // Old River 705: the 9.74s "Low Sill" record flow left no room for
  // the direct question. Its own earlier complete statement ("Mississippi
  // River ... leave its own bed") makes a shorter, self-contained setup.
  // Only use nearby, fact-stated, explicitly overlapping topic words.
  const stop=new Set("what when where which would could should might there their these those about because before after more than this that they them then were been have with from into most want own make really years year every biggest".split(" "));
  const terms=(/** @type {string} */ t)=>new Set((t.toLowerCase().match(/[a-z]{3,}/g)??[]).filter(w=>!stop.has(w)));
  const qTerms=terms(question.text);
  // Fresh same-script 705 read: the exact factual setup began at 56.13s
  // and occupied 4.84s of spoken words; the measured quiet edge made the
  // excerpt at least 5s. The body offset still delayed its recurrence past
  // 60s. Use the existing pair's repeat-floor check, not an overly strict
  // pre-padding timestamp/duration prefilter.
  const linked=sentences.filter(s=>s.from>=TEASER.afterSeconds-goal&&s.to<=question.from&&question.from-s.to<=18&&
    s.to-s.from>=TEASER.minSeconds-TEASER.padStart-TEASER.padEnd&&s.to-s.from<=TEASER.maxSeconds&&END.test(s.text.trim())&&!/\?$/.test(s.text.trim())&&!CONNECTOR.test(s.text)&&!RELATIVE_CLOCK.test(s.text)&&!SUPPOSED.test(s.text))
    .map(s=>({s,overlap:[...terms(s.text)].filter(w=>qTerms.has(w)).length})).filter(x=>x.overlap>=2)
    .sort((a,b)=>b.overlap-a.overlap||b.s.to-a.s.to);
  for(const {s,overlap} of linked){
    const f=msRound(Math.max(s.i?num(words[s.i-1].end)+0.01:0,s.from-TEASER.padStart));
    const e=msRound(Math.min(s.j+1<words.length?num(words[s.j+1].start)-0.01:total,s.to+TEASER.padEnd));
    if(e-f<TEASER.minSeconds||e-f>TEASER.maxSeconds+0.24)continue;
    const alternative=pair({from:f,to:e,seconds:msRound(e-f),text:s.text,score:overlap,wordFrom:s.i,wordTo:s.j});
    if(!alternative)continue;
    // A linked question can repeat the opening fact without exposing the
    // reason it matters. If the very next question adds a concrete near-loss
    // or failure, admit the complete contiguous factual chain before it only
    // when that chain names the physical thing it is asking about. Actual
    // fresh Old River 705 source fits the three-sentence setup and near-loss
    // question in 15s; the older slower read does not. Do not force this on
    // other films, skip a question with no new risk, or cut a deictic question
    // away from its spoken referent.
    const next=sentences[questionIndex+1];
    const a=sentences.indexOf(s);
    const chain=a>=0?sentences.slice(a,questionIndex):[];
    const tail=chain.at(-1);
    if(next&&substantiveQuestion(next.text,next.j-next.i+1)&&next.from-question.to<=2&&next.from<=90&&physicalThreatCue(next.text)&&!physicalThreatCue(question.text)&&
       chain.length>=2&&chain.length<=3&&tail&&namesPhysicalReferent(tail.text)&&
       chain.every((c,k)=>END.test(c.text.trim())&&!/\?$/.test(c.text.trim())&&!SUPPOSED.test(c.text)&&(k===0||c.from-chain[k-1].to<=1.2))&&
       question.from-tail.to<=1.2){
      const end=msRound(Math.min(num(words[tail.j+1].start)-.01,tail.to+TEASER.padEnd));
      if(end-f>=TEASER.minSeconds&&end-f<=TEASER.maxSeconds+.24){
        const richer=pair({from:f,to:end,seconds:msRound(end-f),text:chain.map(c=>c.text).join(" "),score:overlap,wordFrom:s.i,wordTo:tail.j},next);
        if(richer)return richer;
      }
    }
    return alternative;
  }
  return base;
}

/** Validate the persisted two-excerpt recipe; legacy single excerpts keep their old contract.
 * Throw instead of silently pretending a malformed two-cut recipe is a single cut. @param {any} t @returns {TeaserSource[] | null} */
export function validatedTeaserSources(t) {
  if (t?.segments === undefined) return null;
  if (!Array.isArray(t.segments) || t.segments.length !== 2 || ![t.from,t.to,t.seconds,t.gapSeconds,t.offset].every(Number.isFinite)) throw new Error("Invalid opening teaser sources");
  /** @type {TeaserSource[]} */
  const a = t.segments.map((/** @type {any} */ s) => ({ from: Number(s.from), to: Number(s.to), at: Number(s.at), wordFrom: Number(s.wordFrom), wordTo: Number(s.wordTo) }));
  let end = 0;
  for (const s of a) {
    if (![s.from,s.to,s.at,s.wordFrom,s.wordTo].every(Number.isFinite) || s.from < 0 || s.to <= s.from || s.at < end - 0.001 || !Number.isInteger(s.wordFrom) || !Number.isInteger(s.wordTo) || s.wordFrom < 0 || s.wordTo < s.wordFrom) throw new Error("Invalid opening teaser cut");
    end = s.at + s.to - s.from;
  }
  if (a[0].at !== 0 || Math.abs(a[0].from - Number(t.from)) > 0.001 || Math.abs(a[0].to - Number(t.to)) > 0.001 || Math.abs(a[1].at - (a[0].to - a[0].from) - 0.25) > 0.002 || a[0].to-a[0].from < 5 || a[0].to-a[0].from > 10.25 || a[1].to-a[1].from < 2 || a[1].to-a[1].from > 7.25 || (a[0].wordFrom <= a[1].wordTo && a[1].wordFrom <= a[0].wordTo) || (a[0].from < a[1].to && a[1].from < a[0].to) || Math.abs(end - Number(t.seconds)) > 0.002 || t.seconds > 15 || !Number.isFinite(t.gapSeconds) || t.gapSeconds < 0.9 || t.gapSeconds > 1.5 || !Number.isFinite(t.offset) || Math.abs(t.offset - end - t.gapSeconds) > 0.002 || t.offset > 15.001) throw new Error("Invalid opening teaser clock");
  return a;
}

/**
 * The words of the film with the teaser in front: the teaser's own words re-timed from 0, every later word moved by
 * one constant. Nothing is added to what the owner said.
 * @param {{ text: string, start: number, end: number }[]} words
 * @param {OpeningTeaser} teaser
 * @param {{ gapSeconds?: number }} [o]
 */
export function withTeaser(words, teaser, o = {}) {
  const gap = o.gapSeconds ?? teaser.gapSeconds ?? TEASER.gapSeconds;
  const offset = Math.round((teaser.seconds + gap) * 1000) / 1000;
  const r = (/** @type {number} */ v) => Math.round(v * 1000) / 1000;
  const segments = validatedTeaserSources(teaser) ?? [{ from: teaser.from, to: teaser.to, wordFrom: teaser.wordFrom, wordTo: teaser.wordTo, at: 0 }];
  if (teaser.segments && Math.abs(gap - (teaser.gapSeconds ?? 0)) > 0.001) throw new Error("Opening teaser gap does not match its saved recipe");
  if (teaser.segments && segments.some((s) => !words[s.wordFrom] || !words[s.wordTo] || words[s.wordFrom].start < s.from - 0.001 || words[s.wordTo].end > s.to + 0.001)) throw new Error("Opening teaser words do not match its source window");
  const head = segments.flatMap((s) => words.slice(s.wordFrom, s.wordTo + 1).map((w) => ({ ...w, start: r(s.at + Math.max(0, num(w.start) - s.from)), end: r(s.at + num(w.end) - s.from) })));
  const rest = words.map((w) => ({ ...w, start: r(num(w.start) + offset), end: r(num(w.end) + offset) }));
  return { words: [...head, ...rest], offset, teaserSeconds: teaser.seconds, gapSeconds: gap, headWords: head.length };
}

/** Review-only exact PCM permutation of the opening question. This accepts
 * a four-window candidate from voiceCoach and the original unmodified WAV.
 * Refuses malformed, non-partitioning, word-crossing or audible cuts. The
 * original is untouched; the caller must explicitly review the result
 * before using it for scene planning. No automatic edit in the film path.
 * @param {ArrayBuffer} source
 * @param {{ text:string,start:number,end:number }[]} words
 * @param {any} candidate
 */
export function prepareOpeningQuestionMove(source, words, candidate) {
  const layout=wavLayout(source), rate=layout.sampleRate, stride=layout.frameBytes;
  const size=layout.dataSize;
  if(!size||size%stride!==0||layout.dataStart+size>source.byteLength||
    source.byteLength-layout.dataStart-size>1||rate<8000||!Number.isSafeInteger(rate))
    throw new Error("Opening edit requires a complete PCM WAV");
  const frames=size/stride;
  const ws=candidate?.sourceWindows;
  if(candidate?.status!=="editor-review"||!Array.isArray(ws)||ws.length!==4||ws.some(w=>!w||!Number.isFinite(w.from)||!Number.isFinite(w.to)||w.from<0||w.to<=w.from))
    throw new Error("Invalid opening question edit");
  if(ws.some((w,i)=>Boolean(w.tailThroughEof)!==(i===3))||ws[0].from!==0)
    throw new Error("Opening edit must retain the complete source tail");
  const fresh=openingQuestionEdit(coachSentences(words));
  if(!fresh||fresh.question!==candidate.question||fresh.sourceWindows.some((w,i)=>Math.abs(w.from-ws[i].from)>1e-6||Math.abs(w.to-ws[i].to)>1e-6))
    throw new Error("Opening edit does not match the original transcript");
  const ranges=ws.map(w=>({from:Math.round(w.from*rate),to:w.tailThroughEof?frames:Math.round(w.to*rate)}));
  const [a,b,c,d]=ranges;
  if(a.to!==c.from||c.to!==b.from||b.to!==d.from||a.from!==0||d.to!==frames||
    ranges.some(w=>!Number.isSafeInteger(w.from)||!Number.isSafeInteger(w.to)||w.to<=w.from||w.to>frames))
    throw new Error("Opening edit windows do not form one exact permutation");
  // Keep a real quiet margin either side of every cut, in all channels.
  // Aligned word gaps alone cannot prove the recording is silent.
  const margin=Math.ceil(rate*.03), limit=.01;
  for(const cut of [a.to,b.from,b.to]){
    if(cut<margin||cut+margin>frames)throw new Error("Opening edit lacks a quiet margin");
    const clip=source.slice(layout.dataStart+(cut-margin)*stride,layout.dataStart+(cut+margin)*stride);
    const samples=decodeWavFrames(clip,layout);
    if(samples.some(ch=>ch.some(v=>!Number.isFinite(v)||Math.abs(v)>limit)))
      throw new Error("Opening edit cut is not quiet in the source audio");
  }
  if(!Array.isArray(words)||!words.length||words.some((w,i)=>!w||typeof w.text!=="string"||![w.start,w.end].every(Number.isFinite)||w.start<0||w.end<w.start||w.end>frames/rate||i>0&&w.start<words[i-1].start))
    throw new Error("Opening edit needs the original timed words");
  /** @type {{index:number,shift:number}[]} */
  const wordMap=[];
  /** @type {typeof words} */
  const moved=[];
  let cursor=0;
  for(const w of ranges){
    const from=w.from/rate,to=w.to/rate, shift=(cursor-w.from)/rate;
    for(let i=0;i<words.length;i++){
      const word=words[i];
      if(word.start>=from&&word.end<=to){
        wordMap.push({index:i,shift});moved.push({...word,start:word.start+shift,end:word.end+shift});
      }
    }
    cursor+=w.to-w.from;
  }
  if(cursor!==frames||wordMap.length!==words.length||new Set(wordMap.map(w=>w.index)).size!==words.length||
    moved.some((w,i)=>i>0&&w.start<moved[i-1].start))
    throw new Error("Opening edit crosses or duplicates a word");
  const bytes=new Uint8Array(source.slice(0)), original=new Uint8Array(source);
  cursor=0;
  for(const w of ranges){
    bytes.set(original.subarray(layout.dataStart+w.from*stride,layout.dataStart+w.to*stride),layout.dataStart+cursor*stride);
    cursor+=w.to-w.from;
  }
  return {audio:bytes.buffer,words:moved,wordMap,ranges,sampleRate:rate,frames,seconds:frames/rate,status:"editor-review"};
}

/** The ffmpeg filter graph that lays the teaser cut, a pause and the whole recording end to end (no overlap, 25 ms fades). @param {OpeningTeaser} t @param {number} [gap] */
export function teaserFilter(t, gap = t.gapSeconds ?? TEASER.gapSeconds) {
  const segments = validatedTeaserSources(t);
  if (segments) {
    if (Math.abs(gap - (t.gapSeconds ?? 0)) > 0.001) throw new Error("Opening teaser gap does not match its saved recipe");
    const filters = segments.map((s,i) => `[0:a]atrim=start=${s.from}:end=${s.to},asetpts=PTS-STARTPTS,afade=t=in:d=0.025,afade=t=out:st=${Math.max(0,s.to-s.from-0.04).toFixed(3)}:d=0.04,adelay=${Math.round(s.at*1000)}:all=1[t${i}]`);
    filters.push(`[0:a]asetpts=PTS-STARTPTS,adelay=${Math.round((t.seconds + gap)*1000)}:all=1[m]`);
    filters.push(`${segments.map((_,i)=>`[t${i}]`).join("")}[m]amix=inputs=${segments.length+1}:normalize=0:duration=longest[o]`);
    return filters.join(";");
  }
  const d = t.seconds;
  const ms = Math.round((d + gap) * 1000);
  return `[0:a]atrim=start=${t.from}:end=${t.to},asetpts=PTS-STARTPTS,afade=t=in:d=0.025,afade=t=out:st=${Math.max(0, d - 0.04).toFixed(3)}:d=0.04[t];[0:a]asetpts=PTS-STARTPTS,adelay=${ms}:all=1[m];[t][m]amix=inputs=2:normalize=0:duration=longest[o]`;
}

/**
 * The saved word list of an earlier run that already had the teaser laid in front (local/voice-film.mjs writes it into
 * run/words.json, marked `teaser: { offset, head }`) goes back to the plain transcript of the recording: the teaser's copy
 * of the words is dropped and every later time moves back by the offset. Without the marker nothing is guessed (null).
 * Why: a resumed run read those words as the plain transcript, so the scenes ran ~10 s past the recording
 * ("The scenes end at 386.69, the recording at 376.87") and Tacoma, Quebec and Hyatt failed at "words" on every retry.
 * @param {any[]} words @param {{ offset?: number, head?: number } | null | undefined} marker
 * @returns {any[] | null}
 */
export function withoutTeaser(words, marker) {
  const offset = num(marker?.offset), head = Math.floor(num(marker?.head));
  if (!Array.isArray(words) || !(offset > 0) || !(head > 0) || head >= words.length) return null;
  const r = (/** @type {number} */ v) => Math.round(v * 1000) / 1000;
  return words.slice(head).map((w) => ({ ...w, start: r(num(w.start) - offset), end: r(num(w.end) - offset) }));
}

/**
 * A saved transcript belongs to this recording only if it does not run past it. A transcript that ends well after the
 * recording (a teaser-laid copy of an older run, or another recording's words) is not reused: it is asked again.
 * @param {any[]} words @param {number} totalSeconds @param {number} [slackSeconds]
 */
export function wordsFitRecording(words, totalSeconds, slackSeconds = 1.5) {
  const ws = Array.isArray(words) ? words : [];
  if (!ws.length || !(totalSeconds > 0)) return true;
  const last = Math.max(...ws.map((w) => num(w.end)).filter((v) => Number.isFinite(v)));
  return !Number.isFinite(last) || last <= totalSeconds + slackSeconds;
}

/**
 * A pack saved without its teaser (render/edit-pack.mjs `pack.teaser`): the teaser is read back out of the saved word
 * list alone. Its words appear twice, first as the cold open (timed from the cut's start), again in the recording; the
 * shift between the two copies is from + offset, and the cut's length comes from the head's last word and the word after
 * the copy, exactly as pickTeaser padded it. The film's length is NOT used: its last shot can end anywhere (Jeddah Tower,
 * Dec 17: the shots ran past the words, the offset read from them was wrong and five re-makes stopped).
 * @param {any[]} words the pack's words (teaser laid in) @param {number} _filmSeconds unused (kept for callers)
 * @param {number} voiceSeconds the re-mastered voice without a teaser
 * @returns {{ from: number, to: number, seconds: number, offset: number, gapSeconds: number } | null}
 */
export function inferTeaser(words, _filmSeconds, voiceSeconds) {
  const w = Array.isArray(words) ? words : [];
  if (w.length < 40 || !(voiceSeconds > 0)) return null;
  const r = (/** @type {number} */ v) => Math.round(v * 1000) / 1000;
  const gap = TEASER.gapSeconds;
  const same = (/** @type {number} */ a, /** @type {number} */ b) => String(w[a]?.text) === String(w[b]?.text);
  for (let m = 4; m <= 80 && m < w.length; m += 1) {
    // The head is m words of at most a teaser's length, then a pause before the recording starts again.
    if (num(w[m - 1].end) > TEASER.maxSeconds + 1 || num(w[m].start) - num(w[m - 1].end) < gap * 0.8) continue;
    for (let j = 0; m + j + m < w.length; j += 1) {
      if (!same(0, m + j)) continue;
      const shift = num(w[m + j].start) - num(w[0].start);
      let ok = true;
      for (let i = 1; i < m && ok; i += 1) ok = same(i, m + j + i) && Math.abs(num(w[m + j + i].start) - num(w[i].start) - shift) < 0.03;
      if (!ok) continue;
      const fromHead = r(num(w[m - 1].end) + TEASER.padEnd);
      const fromNext = r(num(w[m + j + m].start) - shift - 0.01);
      const seconds = r(Math.min(fromHead, fromNext));
      const offset = r(seconds + gap);
      const from = r(shift - offset);
      const to = r(from + seconds);
      const last = Math.max(...w.map((x) => num(x.end)).filter(Number.isFinite));
      // The copy lies inside the recording, the cut is a teaser's length, and the words then fit the re-mastered voice.
      if (seconds < 2 || seconds > TEASER.maxSeconds + 1 || from < 0 || to > voiceSeconds + 0.5 || last - offset > voiceSeconds + 1.5) continue;
      return { from, to, seconds, offset, gapSeconds: gap };
    }
  }
  return null;
}
