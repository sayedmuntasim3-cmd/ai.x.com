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
import { humanRiskEvents, physicalThreatCue, namesPhysicalReferent } from "./opening-hook.mjs";

const round1 = (/** @type {number} */ v) => Math.round(v * 10) / 10;
const both = (/** @type {string} */ code, /** @type {Record<string, any>} */ p = {}) => { const m = msg(code, p); return { en: m.en, bn: m.bn }; };

const NUMBER_WORDS = new Set(("two three four five six seven eight nine ten eleven twelve thirteen fourteen fifteen sixteen seventeen eighteen nineteen twenty thirty forty fifty sixty seventy eighty ninety hundred thousand million billion").split(" "));
const STAKE = /^(dead|died|die|death|deaths|killed|kill|lives|injured|trapped|collapsed|collapse|collapsed|failed|failure|disaster|catastrophe|tragedy|victims|victim|fatal|deadliest|destroyed|lost|million|billion|burned|flooded|drowned|exploded|explosion)$/i;
// A retrospective description or answer is not a fresh question. These are
// explicit forward-looking *cues*, not an assertion of a viewer's mental state.
const LOOP = /^(?:(?:and|but|so)\s+)?(?:here is the (?:problem|catch)\b|(?:you will see|we will get to)\b|(?:what no ?one (?:knew|noticed|saw)|nobody (?:knew|noticed|saw))\b)/i;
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

/** Bound a real physical-risk question to the immediately preceding named
 * subject. The first Old River teaser had its true risk at 10.13s, but the
 * older lexical stake detector reported a first stake after 379s.
 * @param {ReturnType<typeof sentencesOf>} sentences @param {number} i */
function physicalRiskContext(sentences,i) {
  const q=sentences[i];
  if(!q||!q.question||!physicalThreatCue(q.text)||/\b(?:what if|imagine|suppose|might|could|would|never|didn't|did not)\b/i.test(q.text))return null;
  if(namesPhysicalReferent(q.text))return [];
  const tail=sentences[i-1];
  if(!tail||tail.question||!namesPhysicalReferent(tail.text)||q.start-tail.end>2||q.start<tail.end-.04)return null;
  const context=[tail];
  for(let j=i-2;j>=Math.max(0,i-3);j--){const p=sentences[j];if(p.question||context[0].start-p.end>2||q.end-p.start>15)break;context.unshift(p);}
  return context.map(({text,start,end})=>({text,start,end}));
}

// A bare deictic choice is not a self-contained question, even if it has five words.
const CHOICE_QUESTION = /^(?:(?:and|but|so)\s+)?which (?:one|of (?:these|the two|them))\b/i;

/** An explicit substantive question candidate, not proof of the film's central promise. @param {string} text @param {number} wordCount */
export function substantiveQuestion(text, wordCount) {
  return !CHOICE_QUESTION.test(text) && wordCount >= 5 && /\?\s*$/.test(text) && /^(?:(?:and|but|so)\s+)?(?:why|how|what|when|where|which|who)\b/i.test(text) && !/^(?:(?:and|but|so)\s+)?(?:what happens next|what happened next|what does that mean)\s*\?$/i.test(text);
}

/** A choice question gets credit only with both actual, contiguous observations.
 * The raw 722 source contains "One gauge said pressure. The other said zero.
 * Which one would you believe?" Moving the question alone loses the reason to
 * care. This is a bounded editor-review signal, not proof of an answer.
 * @param {ReturnType<typeof sentencesOf>} sentences @param {number} i */
export function questionContext(sentences,i) {
  const q = sentences[i];
  if (!q || q.wordCount < 5 || !/\?\s*$/.test(q.text)) return null;
  if (substantiveQuestion(q.text,q.wordCount)) return [];
  if (!CHOICE_QUESTION.test(q.text) || i < 2) return null;
  const a=sentences[i-2], b=sentences[i-1];
  if(a.wordCount<3 || b.wordCount<3 || a.question || b.question ||
     !/^one\s+\S+/i.test(a.text) || !/^the other\s+\S+/i.test(b.text) ||
     q.end-a.start>12 || a.end>b.start || b.end>q.start ||
     b.start-a.end>2 || q.start-b.end>2) return null;
  const tail=(/** @type {string} */ text)=>text.toLowerCase().replace(/^one\s+\S+\s+|^the other\s+/i,"").replace(/[^a-z0-9 ]/g,"").trim();
  if(!tail(a.text)||tail(a.text)===tail(b.text)) return null;
  return [a,b].map(({text,start,end})=>({text,start,end}));
}

/** Explicit invitations or future explanations can carry a film without an interrogative.
 * These are candidates for editorial review, never a score or proof of a completed promise. */
// A real audience-facing comparator (user's non-Zupona Deepwater clip)
// opens with two incompatible observations, their shared system, then the
// accepted decision. No literal question is necessary to make a promise.
// Keep all four sentences as source evidence, not a generated question.
 /** @param {ReturnType<typeof sentencesOf>} ss @param {number} i */
function contrastPromiseContext(ss,i){
  const group=ss.slice(i-3,i+1);
  if(group.length!==4||group[0].start>8||group[3].end>15||group.some((p,j)=>p.question||(j>0&&(p.start<group[j-1].end-.05||p.start-group[j-1].end>2))))return null;
  const [a,b,c,d]=group;
  const first=/^one\s+([a-z-]+)\s+(?:said|showed|read|reported|measured|recorded)\s+(.+?)[.!]$/i.exec(a.text);
  const second=/^(?:another|the other)(?:\s+[a-z-]+)?\s+(?:said|showed|read|reported|measured|recorded)\s+(.+?)[.!]$/i.exec(b.text);
  if(!first||!second||first[2].toLowerCase()===second[1].toLowerCase())return null;
  if(!/^both\b[^.!?]{0,90}\b(?:same|one)\b/i.test(c.text)||!/^but\b[^.!?]{0,120}\b(?:treated|accepted|explained|interpreted|considered|judged|declared|dismissed)\b/i.test(d.text))return null;
  return group.slice(0,3).map(({text,start,end})=>({text,start,end}));
}
/** An editor-only, lossless source-clock move candidate for a late opening
 * question. No clip is moved or recording rewritten here. Require a named
 * asserted crisis, immediate consequence and a question with that named
 * referent; use midpoints of existing pauses, never a word interior.
 * @param {ReturnType<typeof sentencesOf>} sentences
 */
export function openingQuestionEdit(sentences) {
  const qi=sentences.findIndex((_,i)=>questionContext(sentences,i)!==null);
  const q=sentences[qi];
  if(!q||q.end<=15||q.end>30||qi<3||qi>=sentences.length-1)return null;
  const invalid=/\b(?:if|could|would|might|perhaps|imagine|suppose|never|not|didn['’]t)\b/i;
  const object=/\b(?:dam|bridge|building|structure|rig|tower|levee|gate|reactor|vessel|embankment)\b/gi;
  const names=(/** @type {string} */ t)=>[...t.matchAll(new RegExp(object.source,"gi"))].map(m=>m[0].toLowerCase());
  const named=sentences.findIndex((s,i)=>i<qi&&s.end<=10&&!s.question&&!invalid.test(s.text)&&
    /\b(?:failed|collapsed|breached|exploded|sank|gave way|washed away|ruptured)\b/i.test(s.text)&&
    names(s.text).some(n=>names(q.text).includes(n)));
  if(named<0)return null;
  const next=sentences[named+1];
  if(!next||named+1>=qi-1||next.end>10||next.start-sentences[named].end>2||next.question||invalid.test(next.text)||
    !/\b(?:died|killed|injured|trapped|washed away|lost their lives|flooded)\b/i.test(next.text))return null;
  const gap=(/** @type {ReturnType<typeof sentencesOf>[number]} */ a,/** @type {ReturnType<typeof sentencesOf>[number]} */ b)=> b.start-a.end>=.15&&b.start-a.end<=2 ? (a.end+b.start)/2 : null;
  const insert=gap(next,sentences[named+2]),from=gap(sentences[qi-1],q),to=gap(q,sentences[qi+1]);
  if(insert===null||from===null||to===null||!(0<insert&&insert<from&&from<to))return null;
  const projected=insert+q.end-from;
  if(projected>15)return null;
  return {status:"editor-review",question:q.text,originalStart:q.start,originalEnd:q.end,projectedStart:round1(insert+q.start-from),projectedEnd:round1(projected),
    sourceWindows:[{from:0,to:insert},{from,to},{from:insert,to:from},{from:to,to:sentences.at(-1)?.end??q.end,tailThroughEof:true}],
    note:"Same words and total source span; retain trailing recording through EOF. Candidate only, requires authorized media and a real splice review"};
}

const ARC_PROMISE = /\b(?:show (?:you|us) (?:how|why|what)|(?:find|figure) out (?:why|how|what)|(?:to understand|to (?:really )?appreciate)\b[^.!?]{0,140}\b(?:need|have) to|what (?:the )?(?:investigations?|researchers?|scientists?) (?:found|discovered)\b[^.!?]{0,90}\bwould)\b/i;
const ARC_GENERIC = new Set("about after again around because before being could every first going happened have here looked might people really should something still their there these thing those through today under very was were what where which while will with would years your from into than them themselves hundred thousands million billion theirs ourselves yourself many much that this they said other".split(" "));
const arcTerms = (/** @type {string} */ text) => new Set(text.toLowerCase().match(/[a-z]{4,}/g)?.filter((w) => !ARC_GENERIC.has(w)).map((w) => w.slice(0,4)) ?? []);
const ARC_PROGRESS = /\b(?:because|as a result|therefore|meant|means|found|discovered|revealed|showed|explained|instead|changed|led to|made (?:it|the)|allowed|enabled|so that|became|explanation|decision|treated|interpreted|assumed|dismissed|accepted|decided|concluded|mistook|ignored)\b/i;
/**
 * Full-film check of the opening's promise. It scans the actual timed voice from
 * beginning to end, preserving source text; candidates are not semantic proof.
 * A long-arc answer can arrive well after the local-loop 240s window and can
 * consist of several sections rather than one magic "because" sentence.
 * @param {ReturnType<typeof sentencesOf>} sentences
 */
export function openingArcReview(sentences) {
  const total = sentences.at(-1)?.end ?? 0;
  const openingIndex = sentences.findIndex((s,i) => s.start < 120 && (questionContext(sentences,i)!==null || ARC_PROMISE.test(s.text) || contrastPromiseContext(sentences,i)!==null));
  const opening = sentences[openingIndex];
  const ending = sentences.filter((s) => s.end > total - 90).map(({text,start,end}) => ({text,start,end}));
  if (!opening) return { status: "unverified", opening: null, earlyProgress: [], progress: [], ending,progressTiming:null };
  const context = sentences.filter((s) => s.start <= opening.start && s.end > opening.start - 30);
  const exact = opening.text.toLowerCase().replace(/[^a-z0-9]/g,"");
  const choiceContext=questionContext(sentences,openingIndex);
  const riskContext=physicalRiskContext(sentences,openingIndex);
  const contrastContext=contrastPromiseContext(sentences,openingIndex);
  const evidenceContext=choiceContext?.length?choiceContext:riskContext?.length?riskContext:contrastContext??[];
  const terms = arcTerms(evidenceContext.length?evidenceContext.map(s=>s.text).join(" ")+" "+opening.text:opening.text);
  const openingResult={text:opening.text,start:opening.start,end:opening.end,kind:choiceContext!==null?"question":contrastContext?"implicit-contrast":"promise",...(evidenceContext.length?{context:evidenceContext}:{})};
  const supporting = arcTerms(context.map((s) => s.text).join(" "));
  const start = Math.max(120,opening.end);
  // A fast explanation is not a failure to pay off the hook. The previous
  // >120s-only search missed a real 722 cut's contradictory readings moved
  // from 196–201s to 102–107s. Report early candidate evidence separately;
  // do not convert a matching word or a repeated question into an answer.
  const normalized=(/** @type {string} */ text)=>text.toLowerCase().replace(/[^a-z0-9]/g,"");
  const setupTexts=new Set([exact,...evidenceContext.map(s=>normalized(s.text))]);
  // A washed-away foundation can be explained as digging, scour or loss of
  // ground without the literal words "wash away". This remains a candidate
  // evidence span, never an automatic resolution or retention credit.
  const processQuestion=riskContext!==null&&/\bwash(?:ed)? away\b/i.test(opening.text);
  const processEvidence=(/** @type {string} */ text)=>processQuestion&&/\b(?:river|water|ground|foundation|soil|hole|scour)\b/i.test(text)&&/\b(?:dug|digging|scour\w*|erod\w*|undermin\w*|disappear\w*|eaten out|washed away)\b/i.test(text);
  // The actual Teton opening asks what hid in the rock after reporting
  // rising monitoring wells. Its first new evidence is the comparison of
  // well water against the reservoir, not an explicit "because" sentence.
  // Only admit a comparative measurement that shares the actual observed
  // entity and two source terms with preceding factual context, not any
  // later sentence containing a generic comparison or a repeated setup.
  const observationNouns=/\b(?:wells?|gauges?|sensors?|readings?|pressure|temperatures?|levels?|measurements?)\b/gi;
  const obs=(/** @type {string} */ text)=>[...text.matchAll(new RegExp(observationNouns.source,"gi"))].map(m=>m[0].toLowerCase());
  const contextComparison=(/** @type {ReturnType<typeof sentencesOf>[number]} */ line)=>{
    const text=line.text;
    if(!namesPhysicalReferent(opening.text)||! /\b(?:faster|slower|higher|lower|greater|less|more|earlier) than\b/i.test(text)||! /\b(?:climb\w*|ris(?:e|ing|en)|rose|fell|fall\w*|read\w*|show\w*|measur\w*|report\w*|chang\w*)\b/i.test(text))return false;
    const current=obs(text),tokens=arcTerms(text);
    // A source-linked edit can put the question before its supporting evidence.
    // Admit the immediate post-question setup only when it is still before this
    // comparison, within 12s of the question and attached to the named context.
    const reference=context.concat(sentences.filter(c=>c.start>=opening.end&&c.end<=Math.min(opening.end+12,line.start)));
    return reference.some(c=>!c.question&&c.end<=line.start&&normalized(c.text)!==normalized(text)&&
      /\b(?:climb\w*|ris(?:e|ing|en)|rose|fell|fall\w*|read\w*|show\w*|measur\w*|report\w*|chang\w*)\b/i.test(c.text)&&
      obs(c.text).some(n=>current.includes(n))&&[...arcTerms(c.text)].filter(w=>tokens.has(w)).length>=2)
      && !reference.some(c=>normalized(c.text)===normalized(text));
  };
  const earlyChoices=sentences.filter(s=>s.start>=opening.end&&s.end<=Math.min(120,total)&&
    !s.question&&!setupTexts.has(normalized(s.text))&&(ARC_PROGRESS.test(s.text)||processEvidence(s.text)||contextComparison(s))).map(s=>({
      s,matched:[...arcTerms(s.text)].filter(w=>terms.has(w)).concat(processEvidence(s.text)?["physical-process"]:[],contextComparison(s)?["source-context-comparison"]:[]),support:[...arcTerms(s.text)].filter(w=>supporting.has(w))
    })).filter(x=>x.matched.length>0).sort((a,b)=>b.matched.length-a.matched.length||b.support.length-a.support.length||a.s.start-b.s.start);
  const early=earlyChoices[0];
  const earlyProgress=early?[(()=>{
    const passage=sentences.filter(s=>s.start>=Math.max(opening.end,early.s.start-12)&&s.end<=Math.min(120,early.s.end+10));
    return {start:passage[0]?.start??early.s.start,end:passage.at(-1)?.end??early.s.end,text:passage.map(s=>s.text).join(" "),matched:early.matched,evidenceAt:early.s.start,evidenceEnd:early.s.end,evidenceText:early.s.text};
  })()]:[];
  // A house editorial check, not a universal YouTube retention threshold:
  // the short cut should deliver a concrete intermediate answer earlier.
  const progressBy=Math.min(60,Math.max(25,total*.15));
  const firstCandidate=earlyChoices.slice().sort((a,b)=>a.s.start-b.s.start)[0];
  const progressTiming={targetSeconds:round1(progressBy),firstCandidateAt:firstCandidate?round1(firstCandidate.s.start):null,status:firstCandidate?(firstCandidate.s.end<=progressBy?"candidate-in-window":"late-candidate"):"unverified"};
  if (total <= start) return {status:"editor-review",opening:openingResult,earlyProgress,progress:[],ending,progressTiming};
  /** @type {{start:number,end:number,text:string,matched:string[]}[]} */
  const progress = [];
  // One candidate from each third of the remaining narrative; an absent
  // candidate is not a claim that no answer exists (synonyms and visuals matter).
  for(let k=0;k<3;k++) {
    const lo = start+(total-start)*k/3, hi = start+(total-start)*(k+1)/3;
    const choices = sentences.filter((s) => s.start >= lo && s.start < hi && !s.question &&
      !setupTexts.has(normalized(s.text)) && (ARC_PROGRESS.test(s.text)||processEvidence(s.text))).map((s) => ({
      s, matched:[...arcTerms(s.text)].filter((w)=>terms.has(w)).concat(processEvidence(s.text)?["physical-process"]:[]), support:[...arcTerms(s.text)].filter((w)=>supporting.has(w))
    })).filter((x)=>x.matched.length>0).sort((a,b)=>b.matched.length-a.matched.length || b.support.length-a.support.length || a.s.start-b.s.start);
    const choice=choices[0];
    if(choice) {
      const passage=sentences.filter((s)=>s.start >= choice.s.start-12 && s.end <= choice.s.end+30);
      progress.push({text:passage.map((s)=>s.text).join(" "),start:passage[0]?.start ?? choice.s.start,end:passage.at(-1)?.end ?? choice.s.end,matched:choice.matched});
    }
  }
  return {status:"editor-review",opening:openingResult,earlyProgress,progress,ending,progressTiming};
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
  const firstStakeIndex=s.findIndex((x,i)=>x.stake||physicalRiskContext(s,i)!==null);
  const firstStake=s[firstStakeIndex];
  const firstStakeBasis=firstStake?(firstStake.stake?"spoken-stake-cue":"grounded-physical-risk-question"):null;
  // A bare "here is the question" is not the central question. Exact spoken
  // timing of a substantive, complete explicit question is evidence to review;
  // implicit narrative promises can also work, so absence is unverified, not a
  // failed or perfectly timed hook. A literal question alone proves no payoff.
  const firstQuestion = s.find((_,i) => questionContext(s,i)!==null);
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
  const hasLoop=(/** @type {ReturnType<typeof sentencesOf>[number]} */ x,/** @type {number} */ i)=>Boolean(contrastPromiseContext(s,i)) || ARC_PROMISE.test(x.text) || x.loop && (!CHOICE_QUESTION.test(x.text)||questionContext(s,i)!==null);
  // The same exact question repeated by an opening teaser is a reminder, not
  // narrative progress. Preserve it for review without counting it as a new
  // cue. This exposed false new cues in the real Old River voice clock.
  const seenLoop=new Set();
  const loopCues=s.filter(hasLoop).map(({text,start,end})=>{
    const key=text.toLowerCase().replace(/[^a-z0-9]/g, "");
    const repeated=seenLoop.has(key);seenLoop.add(key);
    return {text,start,end,repeated};
  });
  const loopTimes=loopCues.filter(c=>!c.repeated).map(c=>c.start);
  const marks = [0, ...loopTimes, total];
  // An explicitly grounded callback can revive the opening promise without
  // adding a new question. Keep it as editor evidence, never a measured
  // retention beat, semantic payoff, or automatic loop-gap reset.
  const callbacks=s.flatMap((x,i)=>{
    const ref=/^(?:now (?:go back|return) to|remember) (?:that|those|the) ([a-z]+(?: [a-z]+){0,2})[.!]$/i.exec(x.text);
    if(!ref||x.question)return [];
    const phrase=ref[1].toLowerCase();
    const antecedent=s.slice(0,i).find(p=>p.end<=x.start-5&&new RegExp("\\b"+phrase+"\\b","i").test(p.text));
    if(!antecedent)return [];
    return [{text:x.text,start:x.start,end:x.end,antecedent:{text:antecedent.text,start:antecedent.start,end:antecedent.end}}];
  });
  const gaps=marks.slice(1).map((end,i)=>({start:marks[i],end,seconds:round1(end-marks[i])})).sort((a,b)=>b.seconds-a.seconds||a.start-b.start);
  const gap=gaps[0]?.seconds??0,gapAt=gaps[0]?.start??0;
  if (s.length && gap > T.loopEvery) {
    const near = s.find((x) => x.start >= gapAt) ?? s[0];
    leave.push({ code: loopTimes.length ? "loop-gap" : "no-loop", at: round1(gapAt), quote: lead(near.text), why: both(loopTimes.length ? "voice.coach.loopGap" : "voice.coach.noLoop", { gap: Math.round(gap), at: clock(gapAt), every: T.loopEvery }), tip: both("voice.coach.tipLoop", { at: clock(gapAt + T.loopEvery / 2), every: T.loopEvery }) });
  }
  // Abstract stretch: a run of sentences with no number, no name, no stake.
  let runStart = -1, best = { len: 0, at: 0, i: 0 };
  s.forEach((x, i) => {
    const concrete = x.number || x.name || x.stake || (x.question && hasLoop(x,i));
    if (!concrete) { if (runStart < 0) runStart = i; const len = x.end - s[runStart].start; if (len > best.len) best = { len, at: s[runStart].start, i: runStart }; } else runStart = -1;
  });
  if (best.len > T.abstractMax) leave.push({ code: "abstract", at: round1(best.at), quote: lead(s[best.i].text), why: both("voice.coach.abstract", { len: Math.round(best.len), at: clock(best.at), max: T.abstractMax }), tip: both("voice.coach.tipAbstract", { at: clock(best.at + 30) }) });
  // A "because" inside a question is not an answer; neither do nine
  // connective words prove nine resolved promises. Keep candidate evidence
  // separate, with truthful status; semantic payoff still requires review.
  const payoffCues=s.filter(x=>x.payoff&&!x.question).map(({text,start,end})=>({text,start,end}));
  const loops = loopTimes.length, payoffs = payoffCues.length;
  if (loops > 0 && payoffs < Math.ceil(loops / 2)) leave.push({ code: "no-payoff", at: round1(total), quote: lead(s[s.length - 1].text), why: both("voice.coach.noPayoff", { loops, payoffs }), tip: both("voice.coach.tipPayoff", {}) });
  leave.sort((a, b) => a.at - b.at);

  // The strongest line: a number and a stake, short, in the first 60 % of the film, not a question.
  const realStake = (/** @type {ReturnType<typeof sentencesOf>[number]} */ x) => humanRiskEvents(x.text).length>0 || x.text.split(/\s+/).map(bare).some(w=>STAKE.test(w)&&!/^(million|billion)$/i.test(w));
  const cand = s.map((x) => ({ x, v: (firstNumeral(x.text.split(/\s+/)) ? 3 : 0) + (realStake(x) ? 3 : 0) + (x.name ? 1 : 0) - (x.wordCount > 30 ? 3 : 0) - (x.wordCount < 5 ? 3 : 0) - (x.start > total * 0.6 ? 2 : 0) - (x.question ? 2 : 0) })).sort((a, b) => b.v - a.v || a.x.start - b.x.start)[0];
  const strongest = cand && cand.v > 0 ? { quote: cand.x.text, at: round1(cand.x.start), thumbText: thumbWords(cand.x.text), why: both("voice.coach.strongest", { at: clock(cand.x.start) }) } : null;
  const tips = [...leave.map((l) => l.tip)];
  const filler = ["voice.coach.tipCold", "voice.coach.tipThumb", "voice.coach.tipEvery", "voice.coach.tipEnd", "voice.coach.tipShort"];
  for (const code of filler) if (tips.length < 5) tips.push(both(code, { quote: strongest?.quote ?? "", target: Math.round(T.firstNumberBy) }));
  return {
    version: 1, seconds: round1(total), sentences: s.length, targets: T,
    measured: { firstNumberAt: firstNum ? round1(firstNum.start) : null, firstStakeAt: firstStake ? round1(firstStake.start) : null, firstStakeBasis, firstExplicitQuestionAt: firstQuestion ? round1(firstQuestion.start) : null, firstExplicitQuestionCompleteAt: firstQuestion ? round1(firstQuestion.end) : null, openingQuestionEvidence: questionEvidence, longestLoopGap: Math.round(gap), longestAbstractRun: Math.round(best.len), loops, payoffs },
    leavePoints: leave, strongest, tips: tips.slice(0, 5), openingArc: openingArcReview(s), openingQuestionEdit:openingQuestionEdit(s),
    loopReview:{status:"editor-review",loopCues,payoffCues,callbacks,gaps:gaps.filter(g=>g.seconds>T.loopEvery)},
  };
}

const UNITS = /** @type {Record<string, number>} */ ({ zero: 0, one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10, eleven: 11, twelve: 12, thirteen: 13, fourteen: 14, fifteen: 15, sixteen: 16, seventeen: 17, eighteen: 18, nineteen: 19, twenty: 20, thirty: 30, forty: 40, fifty: 50, sixty: 60, seventy: 70, eighty: 80, ninety: 90 });
const BIG = /** @type {Record<string, number>} */ ({ hundred: 100, thousand: 1000, million: 1e6, billion: 1e9 });

/** Explicit calendar dates are chronology, not a quantity of casualties or damage.
 * Only mask a year in a clear calendar phrase; leave ordinary measurements alone.
 * @param {string[]} tokens
 */
function calendarNumerals(tokens) {
  const t=tokens.map(w=>bare(w).toLowerCase()), skip=new Set();
  const month=/^(?:january|february|march|april|may|june|july|august|september|october|november|december)$/;
  const day=/^(?:\d{1,2}(?:st|nd|rd|th)?|first|second|third|fourth|fifth|sixth|seventh|eighth|ninth|tenth|eleventh|twelfth|thirteenth|fourteenth|fifteenth|sixteenth|seventeenth|eighteenth|nineteenth|twentieth|thirtieth|(?:twenty|thirty)-(?:first|second|third|fourth|fifth|sixth|seventh|eighth|ninth))$/;
  for(let i=0;i<t.length;i++){
    if(month.test(t[i])&&day.test(t[i+1]??""))skip.add(i+1);
    const context = /^(?:in|since|by|until|during|from)$/.test(t[i-1]??"") ||
      t.slice(Math.max(0,i-3),i).some(x=>month.test(x));
    if(!context)continue;
    if(/^(?:18|19|20)\d{2}$/.test(t[i])){skip.add(i);continue;}
    if(!/^(?:eighteen|nineteen|twenty)$/.test(t[i]))continue;
    if(!/^(?:ten|eleven|twelve|thirteen|fourteen|fifteen|sixteen|seventeen|eighteen|nineteen|twenty|thirty|forty|fifty|sixty|seventy|eighty|ninety)(?:-(?:one|two|three|four|five|six|seven|eight|nine))?$/.test(t[i+1]??""))continue;
    // e.g. 1976, not a measurement like "nineteen seventy-pound bags".
    skip.add(i);skip.add(i+1);
    if(!t[i+1].includes("-")&&/^(?:one|two|three|four|five|six|seven|eight|nine)$/.test(t[i+2]??""))skip.add(i+2);
  }
  return skip;
}

/**
 * The biggest spoken number of a sentence as a short numeral: "one hundred fourteen" -> "114", "fourteen and a half million" -> "14.5 MILLION".
 * @param {string[]} t tokens @returns {{ numeral: string, next: number } | null}
 */
function firstNumeral(t) {
  /** @type {{ numeral: string, next: number, value: number }[]} */
  const found = [];
  const dates=calendarNumerals(t);
  for (let i = 0; i < t.length; i += 1) {
    if(dates.has(i))continue;
    const w = bare(t[i]).toLowerCase().replace(/-/g, " ");
    const digit=t[i].replace(/^[\s"'($£€]+|[\s"'.,;:!?%)]+$/g,"");
    if (/^\d[\d,]*(?:\.\d+)?$/.test(digit) && !/^(1[5-9]|20)\d\d$/.test(digit.replace(/,/g, ""))) {
      const value=Number(digit.replace(/,/g, ""))||0;
      const scale=bare(t[i+1]??"").toLowerCase();
      if(scale==="million"||scale==="billion"||scale==="thousand"){
        found.push({numeral:scale==="thousand"?String(value*BIG[scale]):digit+" "+scale.toUpperCase(),next:i+2,value:value*BIG[scale]});i+=1;
      }else found.push({numeral:digit,next:i+1,value});
      continue;
    }
    const parts = w.split(" ");
    if (!parts.every((x) => x in UNITS || x in BIG) || !(parts[0] in UNITS || parts[0] in BIG)) continue;
    if (parts[0] === "one" && !(i + 1 < t.length && bare(t[i + 1]).toLowerCase() in BIG) && parts.length === 1) continue;
    let total = 0, cur = 0, k = i, mult = "";
    for (; k < t.length; k += 1) {
      if(dates.has(k))break;
      const x = bare(t[k]).toLowerCase();
      if (x in UNITS) { cur += UNITS[x]; continue; }
      const [ten,one,...rest]=x.split("-");
      if(!rest.length && UNITS[ten]>=20 && UNITS[ten]%10===0 && UNITS[one]>0&&UNITS[one]<10){cur+=UNITS[ten]+UNITS[one];continue;}
      if(x==="and"&&cur>0&&bare(t[k+1]??"").toLowerCase()==="a"&&bare(t[k+2]??"").toLowerCase()==="half"){
        cur+=.5;k+=2;continue;
      }
      if (x in BIG) { if (BIG[x] >= 1e6) { total += (cur || 1) * BIG[x]; cur = 0; mult = x; } else cur = (cur || 1) * BIG[x]; continue; }
      if (x === "and" && (bare(t[k+1]??"").toLowerCase() in UNITS)) continue;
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
  if(r.loopReview?.gaps.length){
    lines.push("",lang==="bn"?"আরও যাচাইযোগ্য দীর্ঘ অংশ (দর্শকের প্রকৃত চলে যাওয়ার সময় নয়):":"Additional long intervals to review (not actual viewer exits):");
    for(const g of r.loopReview.gaps.slice(0,5))lines.push(`- ${clock(g.start)}–${clock(g.end)} (${g.seconds}s)`);
    for(const c of r.loopReview.callbacks??[])lines.push(`- **${clock(c.start)}** — ${lang==="bn"?"আগের তথ্যের সম্ভাব্য পুনঃসংযোগ":"Source-grounded callback for review"}: ${c.text} (${clock(c.antecedent.start)}: ${c.antecedent.text})`);
  }
  lines.push("", `## ${L(both("voice.coach.strongHead"))}`, "");
  lines.push(r.strongest ? `“${r.strongest.quote}” (${clock(r.strongest.at)}) — ${L(r.strongest.why)}${r.strongest.thumbText ? ` ${L(both("voice.coach.thumb", { text: r.strongest.thumbText }))}` : ""}` : L(both("voice.coach.strongNone")));
  if(r.openingQuestionEdit){const e=r.openingQuestionEdit;lines.push("",lang==="bn"?`- সম্পাদকের যাচাইযোগ্য প্রস্তাব: প্রশ্নটি ${e.originalEnd.toFixed(1)}s-এর বদলে ${e.projectedEnd.toFixed(1)}s-এ শেষ হতে পারে। মূল বক্তব্য বাদ বা যোগ নয়; এখনো কোনো অডিও/ভিডিও সম্পাদনা হয়নি।`:`- Editorial move candidate: question could complete at ${e.projectedEnd.toFixed(1)}s instead of ${e.originalEnd.toFixed(1)}s. All source words preserved in the plan; no audio/video edit performed.`);}
  const arc = r.openingArc;
  if (arc && r.seconds >= 120) {
    lines.push("", lang === "bn" ? "## শুরুর প্রতিশ্রুতি থেকে শেষের উত্তর: সম্পাদকীয় যাচাই" : "## Opening promise to ending: editorial review", "");
    lines.push(arc.opening ? `- **${clock(arc.opening.start)}** — ${arc.opening.text}` : (lang === "bn" ? "শুরুর মূল প্রতিশ্রুতি স্বয়ংক্রিয়ভাবে শনাক্ত হয়নি।" : "Opening promise not automatically identified."));
    for (const c of arc.opening?.context??[]) lines.push(`  - **${clock(c.start)}** — ${c.text}`);
    if(arc.progressTiming) {
      const p=arc.progressTiming;
      lines.push(lang==="bn"?`- শুরুর প্রতিশ্রুতির পর প্রথম সম্ভাব্য প্রমাণ: ${p.firstCandidateAt===null?"অযাচাইকৃত":clock(p.firstCandidateAt)}; সম্পাদকীয় লক্ষ্য ${clock(p.targetSeconds)}। এটি দর্শক ধরে রাখার মাপ নয়।`:`- First potential progress: ${p.firstCandidateAt===null?"unverified":clock(p.firstCandidateAt)}; editorial target ${clock(p.targetSeconds)}. Not a measured viewer result.`);
    }
    for (const p of arc.earlyProgress??[]) lines.push(`- **${clock(p.evidenceAt)}** — ${lang==="bn"?"প্রথম দুই মিনিটের সম্ভাব্য ব্যাখ্যা":"Early candidate evidence (first two minutes)"}: ${p.evidenceText} (${clock(p.start)}–${clock(p.end)}: ${p.text})`);
    for (const p of arc.progress) lines.push(`- **${clock(p.start)}** — ${p.text}`);
    lines.push("",lang === "bn" ? "শেষের বক্তব্য (মূল প্রশ্নের উত্তর মিলিয়ে দেখুন):" : "Ending (compare against the original promise):");
    for (const p of arc.ending) lines.push(`- **${clock(p.start)}** — ${p.text}`);
    lines.push("",lang === "bn" ? "এগুলো সম্ভাব্য প্রমাণ, উত্তর বা দর্শক ধরে রাখার স্বয়ংক্রিয় স্কোর নয়।" : "These are review candidates, not verified payoffs or a viewer-retention score.");
  }
  lines.push("", `## ${L(both("voice.coach.tipsHead"))}`, "");
  r.tips.forEach((t, i) => lines.push(`${i + 1}. ${L(t)}`));
  lines.push("", `_${L(both("voice.coach.foot", { n: /** @type {any} */ (WATCH_MEASURED).n ?? 0 }))}_`, "");
  return lines.join("\n");
}
