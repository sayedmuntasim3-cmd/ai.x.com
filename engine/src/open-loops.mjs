/**
 * Open loops: questions and stakes raised by the narration that must be
 * answered (paid) before the film ends. A loop that is opened and never
 * paid leaves the viewer unsatisfied; the critic blocks on it.
 *
 * Pure: takes the film's scenes, finds the loops, tracks their payoffs,
 * and reports which are still open. No model call, no filesystem.
 */

/**
 * How long the voice has to answer before a loop counts as not paid by it. Without this a word like "because" ten minutes
 * later "paid" any question, so the ledger showed a question open for most of a long film and no other could be asked.
 */
export const PAY_WITHIN_SECONDS = 240;

/** Shared lexical disaster cue. A match is not a verified event or source. */
export const DISASTER = /\b(collaps\w*|disaster|explo\w*|fire|flood\w*|sank|sink\w*|snapp\w*|crash\w*|fail\w*|burst|broke|killed|dead|died|rubble|wreck\w*)\b/i;
/** A word the film says in more than this share of its sentences ("river", "dam") ties no answer to a question. */
const EVERYWHERE_SHARE = 0.04;
/** An explicit answer can connect an immediately adjacent question, but not one minutes before it. */
const DIRECT_ANSWER = /^\s*(?:the (?:answer|reason|truth) (?:was|is)|part of the answer (?:was|is)|here(?:'s| is) (?:why|the answer)|the (?:result|explanation) (?:was|is))\b/i;
// A signpost to a future answer is not the answer. A real Old River voice
// passage said "The answer was already in plain sight if you knew where to look"
// and earned payoff credit before any mechanism had been explained.
const ANSWER_POINTER = /^(?:(?:the (?:answer|reason|truth)|part of the answer) (?:was|is) (?:already\s+)?(?:in plain sight|not obvious|still unknown|yet to be found|about to become clear)|here(?:'s| is) (?:why|the answer)[.!?]?$)/i;
const ASK_DEPTH = /\bhow deep\b/i;
const DEPTH_EVIDENCE = /\b(?:deep(?:er|est)?|depth|down|below|beneath|vertical(?:ly)?|bottom|bed level)\b/i;
const HORIZONTAL_ONLY = /\b(?:between|across|along|wide|width|distance|apart|far side|upstream|downstream)\b/i;
const FUTURE_QUESTION = /\bwhat happens next time\b|\bhow likely is it\b/i;
const FORECAST = /\b(?:believed|suspected|estimated|might|could|likely|possibly)\b/i;
const ANSWER_NUMBER = /\b(?:\d[\d,.]*|one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve|twenty|thirty|forty|fifty|sixty|seventy|eighty|ninety|hundred|thousand|million|billion)\b/i;
const RESULT = /\b(?:as a result|therefore|led to|resulted in|caused|allowed|enabled|made it possible|discovered|found that|found a|showed that|revealed that)\b/i;
// A passage with a shared subject and explanatory language is only a review candidate;
// unlike an explicit payoff, it never grants retention credit automatically.
const SPAN_EXPLANATION = /\b(?:because|therefore|as a result|that means|which means|means that|call this|leaves?|allows?|enables?|resists?|reduces?|shortens?|increases?|loses?|can (?:lose|move|tear|break|hold|survive|carry|support)|(?:gives?|gave) (?:them|it|the \w+) (?:leverage|strength|support))\b/i;
const SPAN_GENERIC = new Set("would could should might really happens happen happened problem something perfectly standing why what where which when how many much long been still more less used take take place".split(" "));
/** @typedef {{start:number,end:number,scenes:string[],terms:string[]}} ReviewSpan */
/** "It was not a prophecy. It was a bill.": a denial is paid by the affirmation straight after it. */
const AFFIRM = /^(?:it|this|that|they|these) (?:was|were|is|are) (?!not\b|n't\b)/i;

/** A stake by denial: what it was NOT, what nobody did. Hyatt (run 47316881380) opened on "the cause was not a storm or an earthquake" and no loop was found. */
const DENIAL = /\b(?:(?:was|were) not|wasn't|weren't) (?:a|an|the|just|caused)\b|\b(?:nobody|no one) (?:checked|noticed|asked|knew|saw|stopped|warned|listened)\b|\bnever (?:checked|noticed|asked|tested|questioned|inspected)\b/i;

/** Patterns that pay a loop: an answer, a resolution, a reveal. */
const PAY_PATTERNS = [
  /\b(because|the reason (?:was|is)|turned out to be|the answer (?:was|is)|it turned out|revealed (?:that|to be)|discovered (?:that|to be)|the truth (?:was|is))\b/i,
  /\b(solved|resolved|explained|understood (?:that|why|how)|figured out|found out)\b/i,
];

/** A scene's spoken text, normalised. @param {any} s */
const textOf = (s) => String(s?.narration ?? s?.text ?? "").replace(/\s+/g, " ").trim();

/** Use a sentence's real word clock only when every token and timestamp
 * matches the scene narration. With old script-only scenes keep the original
 * coarse scene bounds; don't imply that two sentences in one untimed scene
 * are independently timed.
 * @param {any} s @param {number} scene
 */
function exactLoopSentences(s, scene) {
  const text=textOf(s), parts=text.split(/(?<=[.!?])\s+|(?<=[.!?]["\u201d\u2019])\s+(?=[A-Z])/).filter(Boolean);
  const start=Number(s.start??0), end=Number(s.end??start), sc=String(s.sc??`scene-${scene}`);
  const words=Array.isArray(s.words)?s.words:[];
  const joined=words.map((/** @type {any} */ w)=>String(w?.text??"").trim()).join(" ").replace(/\s+/g," ").trim();
  const counts=parts.map(p=>p.split(/\s+/).length);
  const timed=words.length>0&&joined===text&&counts.reduce((a,b)=>a+b,0)===words.length&&
    words.every((/** @type {any} */ w,/** @type {number} */ i)=>Number.isFinite(w?.start)&&Number.isFinite(w?.end)&&w.end>=w.start&&
      w.start>=start-.06&&w.end<=end+.06&&(!i||w.start>=words[i-1].start));
  let at=0;
  return parts.map((part,i)=>{
    const a=timed?words[at].start:start,b=timed?words[at+counts[i]-1].end:end;
    at+=counts[i];return {text:part,start:a,end:b,sc,scene,timed};
  });
}

/** Extract a short loop label (the question or stake) from a sentence. @param {string} sentence */
function extractLoop(sentence) {
  const s = sentence.trim();
  // If it's a question, take the whole question.
  if (/\?[\s"'\u201d\u2019)]*$/.test(s)) return s.slice(0, 120);
  // Otherwise take the clause that opens the loop (up to the first comma or 80 chars).
  const clause = s.split(/[,;]/)[0].trim();
  return clause.length <= 100 ? clause : clause.slice(0, 97) + "…";
}

/** A question the voice holds open without a question mark: "did not know how deep", "asked what would happen", "think about what had just happened". A relative clause ("people who had seen it", "when it does") opens nothing. */
/** Words too common to tie an answer to a question. */
const COMMON = new Set("that this with what when where which have been were they them there their from into than then would could should will just only also about after before over very much many some more most other because happen happened explain explains question answer reason result thing things remember consider today still later january february march april june july august september october november december".split(" "));
const INDIRECT = /\b(?:(?:did not|didn't|does not|doesn't|do not|don't|could not|couldn't|cannot|can't|nobody|no one|no engineer)\s+(?:\w+\s+)?(?:know|knew|understand|understood|see|saw|say|tell)|ask(?:s|ed|ing)?|wonder(?:s|ed)?|think about|consider)\s+(?:exactly\s+|just\s+)?(?:why|how|what|where|whether|who)\b|\b(?:is|was) the (?:part|question) (?:why|how|what)\b/i;
const STAKE = /\b(but (?:why|how|what)|the question|nobody knew|no one knew|remained|still (?:unknown|unclear|mysterious)|would (?:later|eventually|soon)|turned out|the truth|the answer|what (?:really )?happened)\b/i;

/**
 * Does this sentence (or phrase) open a loop: a question, a stake, a promised reveal, a denial? The one test the
 * loop ledger and the shot plan's question cards share (engine/src/shot-plan.mjs stakeLine). A bare number is not one.
 * @param {string} sentence
 */
export function opensLoop(sentence) {
  const t = String(sentence ?? "");
  return /\?["'\u201d\u2019)]*\s*$/.test(t) || INDIRECT.test(t) || STAKE.test(t) || DENIAL.test(t);
}

/**
 * Identify open loops from the film's scenes.
 * A loop is opened when a scene's narration contains a question, stake, or
 * promise of a reveal. It is paid when a later scene answers it.
 *
 * @param {{ sc?: string, start: number, end: number, narration?: string, text?: string }[]} scenes
 * @returns {{ id: string, openedAt: number, openedIn: string, question: string, paidAt: number | null, paidIn: string | null, paid: boolean, reviewSpan?: ReviewSpan }[]}
 */
export function identifyLoops(scenes) {
  const list = Array.isArray(scenes) ? scenes : [];
  const sentences = list.flatMap((s, i) => exactLoopSentences(s,i));
  // Words by their first five letters, so "deep" meets "deeper" and "fail" meets "failed".
  const stems = (/** @type {string} */ t) => new Set(t.toLowerCase().split(/\W+/).filter((w) => w.length > 3 && !COMMON.has(w)).map((w) => w.slice(0, 5)));
  /** @type {Map<string, number>} */
  const seen = new Map();
  for (const s of sentences) for (const w of stems(s.text)) seen.set(w, (seen.get(w) ?? 0) + 1);
  const rare = (/** @type {string} */ w) => (seen.get(w) ?? 0) <= Math.max(3, sentences.length * EVERYWHERE_SHARE);
  /** @type {{ id: string, openedAt: number, openedIn: string, question: string, paidAt: number | null, paidIn: string | null, paid: boolean, reviewSpan?: ReviewSpan }[]} */
  const loops = [];
  sentences.forEach((s, i) => {
    // "The answer was the test." pays a question; it does not ask one.
    // A narrator's question is not the same as one spoken by a participant.
    // Actual 728 contains a quoted phone conversation and a recap; repeatedly
    // reminding viewers of those lines would create false retention loops.
    const following=sentences.slice(i+1,i+4);
    const prior=sentences[i-1]?.text??"";
    const responseTag=/\b(?:[A-Z][a-z-]+|he|she|they) (?:said|replied|answered|told)\b|\b(?:said|replied|answered) (?:[A-Z][a-z-]+|he|she|they)\b/;
    const conversational=/\b(?:you|your|me|my|we|us|our)\b/i.test(s.text);
    const speechBefore=/\b(?:called [A-Z][a-z-]+|told (?:him|her|them))\b/.test(prior)||responseTag.test(prior);
    const reported=/^[A-Z][a-z-]+(?: [A-Z][a-z-]+)? (?:asked|wondered) (?:whether|why|how|what|where|who)\b/.test(s.text);
    const attributedReply=following.some(x=>x.start-s.start<=18&&responseTag.test(x.text));
    const immediateDialogue=conversational&&/\?/.test(s.text)&&(speechBefore||attributedReply);
    const retrospective=/^that (?:is|was) (?:roughly |exactly )?what (?:really )?happened\b/i.test(s.text)||/\b(?:told|showed|revealed|exposed) the truth[.!]?$/i.test(s.text);
    const signpost=/^here is the question\b/i.test(s.text)&&sentences.slice(i+1,i+7).some(x=>x.start-s.start<=18&&/\?/.test(x.text));
    // Source 755: a narrated hearing question already answered in the same
    // sentence is history, not a new promise to the viewer; an "answer may
    // surprise you" after a real question is its signpost, not a second loop.
    const literalQuestion=/\?["'\u201d\u2019)]*\s*$/.test(s.text);
    const embeddedAnswered=!literalQuestion&&/\b(?:asked|wondered) (?:whether|why|how|what|where|who)\b[^.!?]{5,240},\s+(?:[A-Z][a-z-]+|he|she|they) (?:admitted|answered|replied|explained|said)\b/.test(s.text);
    const reportedTopic=!literalQuestion&&/\b(?:on|about|over) the question of\b/i.test(s.text)&&!/(?:would (?:later|eventually|soon)|still unknown|the answer)\b/i.test(s.text);
    const answerSignpost=!literalQuestion&&/^the answer (?:may|might|could|will) surprise you[.!]?$/i.test(s.text)&&/\?\s*$/.test(prior);
    const generalPrinciple=!literalQuestion&&/^a (?:safe|good|well-designed) (?:structure|system|design)\b[^.!?]{0,140}\band asks what happens next[.!]?$/i.test(s.text);
    if(retrospective||signpost||immediateDialogue||(reported&&attributedReply)||embeddedAnswered||reportedTopic||answerSignpost||generalPrinciple)return;
    if (!opensLoop(s.text) || (!/\?/.test(s.text) && /\bthe (?:answer|reason) (?:was|is)\b/i.test(s.text))) return;
    const loop = {
      id: `L${String(loops.length + 1).padStart(2, "0")}`,
      openedAt: s.start,
      openedIn: s.sc,
      question: extractLoop(s.text),
      paidAt: /** @type {number | null} */ (null),
      paidIn: /** @type {string | null} */ (null),
      paid: false,
    };
    const asked = [...stems(loop.question)].filter(rare);
    const next = sentences.slice(i + 1).map((x, j) => ({ ...x, index: i + j + 1 }))
      .filter((x) => (x.scene !== s.scene || (x.timed&&s.timed&&x.start>=s.end)) && x.start > s.start && x.start - s.start <= PAY_WITHIN_SECONDS);
    const overlap = (/** @type {string} */ t) => { const w = stems(t); return asked.filter((a) => w.has(a)).length; };
    const direct = (/** @type {typeof next[number]} */ x) => x.index <= i + 3 && x.start - s.start <= 60
      && !sentences.slice(i + 1, x.index).some((p) => opensLoop(p.text)) && DIRECT_ANSWER.test(x.text);
    // An answer needs evidence linking it to this question. An unrelated "because" or
    // another mention of the same noun is not a payoff. The sole exception is an
    // immediately adjacent explicit answer, with no intervening question.
    // A conservative miss remains unpaid for editorial review instead of inflating the score.
    const realAnswer = (/** @type {typeof next[number]} */ x) => {
      if (ANSWER_POINTER.test(x.text)||/^because\s+of\s+(?:the|a|some)\s+(?:thing|reason|problem)\b[^.!?]{0,65}\b(?:nobody|no one)\s+(?:knew|understood|wanted to explain|could explain)[.!]?$/i.test(x.text)) return false;
      // "How deep was the hole?" cannot be paid by the horizontal length
      // of earth LEFT BETWEEN two scour holes. A direct adjacent quantified
      // answer can omit the axis; a later shared noun and a number cannot.
      if (ASK_DEPTH.test(s.text) && (!ANSWER_NUMBER.test(x.text) ||
        (!DEPTH_EVIDENCE.test(x.text) && (!direct(x) || HORIZONTAL_ONLY.test(x.text))))) return false;
      // A future-risk question needs evidence, not a person's unqualified
      // prediction. Retain the latter for editorial review, not payoff credit.
      if (FUTURE_QUESTION.test(s.text) && FORECAST.test(x.text)) return false;
      return true;
    };
    // Source 755 asks why the water could not be released and immediately
    // answers "Because the main outlet was still waiting for its gate."
    // Accept only a complete explicit causal response immediately following
    // a timed why-question, not a disconnected because or a vague placeholder.
    const immediateCause=(/** @type {typeof next[number]} */ x)=>{
      if(!s.timed||!x.timed||x.index!==i+1||x.start<s.end-.05||x.start-s.end>2||
        !/^(?:(?:and|but|so)\s+)?why\b[^.!?]{4,180}\?$/i.test(s.text.trim())||
        !/^because\s+/i.test(x.text)||/\?/.test(x.text)||/\b(?:perhaps|possibly|maybe|suppose|imagine)\b/i.test(x.text))return false;
      const body=x.text.replace(/^because\s+/i,"");
      return body.split(/\s+/).length>=6&&stems(body).size>=2&&
        /\b(?:was|were|is|are|had|has|have|did|does|could|can|would|failed|broke|stopped|blocked|remained|needed|required|prevented)\b/i.test(body)&&
        !/^(?:it|this|that|they|he|she)\b.{0,10}\b(?:did|was|happened|worked)\b[^.!?]{0,12}[.!]?$/i.test(body);
    };
    // The other complete answers a narrator gives in the very next breath (31 Dec 2026, both films of that day showed
    // these as never answered): "Who checked this? Nobody outside the department.", "Was that unusual in 1926? Not at
    // all.", "So have we solved the problem? Not entirely.", "What was it doing for forty years? It was water." Only the
    // sentence straight after a timed question, only the form that fits the question, and never a shrug.
    const directReply=(/** @type {typeof next[number]} */ x)=>{
      if(!s.timed||!x.timed||x.index!==i+1||x.start<s.end-.05||x.start-s.end>2||!/\?["'\u201d\u2019)]*$/.test(s.text)||/\?/.test(x.text))return false;
      if(/\b(?:knows?|knew|sure|yet|certain|clear|obvious|wonder(?:ed)?|ask(?:ed)?)\b/i.test(x.text))return false;
      const q=s.text.trim().replace(/^.*,\s*so\s+/i,"").replace(/^(?:and|but|so)\s+/i,"").replace(/^the question (?:is|was)[,:]?\s*/i,"");
      const reply=x.text.trim();
      if(/^who\b/i.test(q))return /^(?:nobody|no one)\s+[a-z]/i.test(reply);
      if(/^(?:is|was|are|were|did|does|do|has|have|had|could|can|would|will)\b/i.test(q))return /^(?:yes|no|not (?:at all|entirely|quite|really))(?:[.,!]|$)/i.test(reply);
      if(/^what (?:was|is) (?:it|that|this)\b/i.test(q))return /^it (?:was|is) (?!a? ?(?:monday|tuesday|wednesday|thursday|friday|saturday|sunday)\b)(?!not\b)(?:the |a |an )?[a-z]+(?: [a-z]+)?[.!]$/i.test(reply);
      return false;
    };
    const adjacentEvidence=(/** @type {typeof next[number]} */ x)=>{
      if(x.index>i+3||x.start-s.start>20||sentences.slice(i+1,x.index).some(p=>/\?/.test(p.text)))return false;
      // Same subject and compatible units in consecutive speech: the actual
      // 728 "How much oil?" is immediately followed by an estimate in barrels.
      // A duration, payment or different question is not that answer.
      if(/\bhow much oil\b/i.test(s.text)&&ANSWER_NUMBER.test(x.text)&&
        /\b(?:barrels?|gallons?|lit(?:ers?|res?))\b/i.test(x.text)&&
        !/\b(?:per (?:day|hour)|could hold|capacity|price|cost|dollars?)\b/i.test(x.text))return true;
      // Direct attribution of oversight, not merely another mention of an
      // agency. This is a narrow narrative link, not evidence of blame.
      if(/\bwho (?:was|were) supposed to be watching\b/i.test(s.text)&&
        /\b(?:agency|regulator|authority|inspector\w*)\b/i.test(x.text)&&
        /\b(?:oversaw|overs(ees|ight)|regulat(?:ed|es)|was responsible for (?:monitoring|enforcing))\b/i.test(x.text))return true;
      return false;
    };
    const pay = next.find((x) => realAnswer(x) && !/\?[\s"')]*$/.test(x.text) && (direct(x) || immediateCause(x) || directReply(x) || adjacentEvidence(x) || (
      overlap(x.text) >= 1 && (PAY_PATTERNS.some((p) => p.test(x.text)) || RESULT.test(x.text)
        || (/\bhow (?:many|much|long|wide|deep|high|far)\b/i.test(s.text) && ANSWER_NUMBER.test(x.text)))
    ))) ?? (DENIAL.test(s.text) ? next.find((x) => realAnswer(x) && x.index <= i + 3 && x.start - s.start <= 30 && AFFIRM.test(x.text)
      && !sentences.slice(i + 1, x.index).some((p) => opensLoop(p.text))) : undefined);
    if (pay) Object.assign(loop, { paidAt: pay.start, paidIn: pay.sc, paid: true });
    else if (/\?/.test(s.text) && next.length) {
      // Find a short, continuous passage for editorial review, using the full
      // question rather than its display label. Never bridge another question.
      // Common story nouns can link a candidate span, but cannot make it paid.
      const terms = [...stems(s.text)].filter((w) => ![...SPAN_GENERIC].some((g) => g.slice(0, 5) === w));
      const passage = [];
      for (const x of next) {
        if (x.index > i + 9 || x.end - s.start > 45 || /\?/.test(x.text) || INDIRECT.test(x.text)) break;
        const previous = passage.length ? passage[passage.length - 1].index : i;
        if (sentences.slice(previous + 1, x.index).some((p) => /\?/.test(p.text) || INDIRECT.test(p.text))) break;
        if (passage.length && x.start - passage[passage.length - 1].end > 10) break;
        passage.push(x);
      }
      const subjects = new Set(passage.flatMap((x) => [...stems(x.text)]));
      const matched = terms.filter((w) => subjects.has(w));
      const scenes = [...new Set(passage.map((x) => x.sc))];
      if (passage.length && passage[0].start - s.start <= 20 && scenes.length >= 2
        && matched.length >= 2 && passage.some((x) => SPAN_EXPLANATION.test(x.text))) {
        Object.assign(loop, { reviewSpan: { start: passage[0].start, end: passage[passage.length - 1].end, scenes, terms: matched } });
      }
    }
    loops.push(loop);
  });
  return loops;
}

/**
 * Check the open loops: every loop must be paid before the film ends.
 * @param {{ id: string, openedAt: number, openedIn: string, question: string, paidAt: number | null, paidIn: string | null, paid: boolean, reviewSpan?: ReviewSpan }[]} loops
 * @returns {{ unpaid: { id: string, openedAt: number, openedIn: string, question: string, paidAt: number | null, paidIn: string | null, paid: boolean }[], count: number, paidCount: number, totalCount: number }}
 */
export function checkLoops(loops) {
  const list = Array.isArray(loops) ? loops : [];
  const unpaid = list.filter((l) => !l.paid);
  return {
    unpaid,
    count: unpaid.length,
    paidCount: list.filter((l) => l.paid).length,
    totalCount: list.length,
  };
}

/**
 * Format the open-loop ledger as a readable string.
 * @param {{ id: string, openedAt: number, openedIn: string, question: string, paidAt: number | null, paidIn: string | null, paid: boolean, reviewSpan?: ReviewSpan }[]} loops
 * @returns {string}
 */
export function formatLedger(loops) {
  const list = Array.isArray(loops) ? loops : [];
  if (!list.length) return "No open loops identified.";
  const lines = ["Open-loop ledger:"];
  for (const l of list) {
    const opened = `${Math.floor(l.openedAt / 60)}:${String(Math.round(l.openedAt % 60)).padStart(2, "0")}`;
    const paid = l.paid ? `${Math.floor((l.paidAt ?? 0) / 60)}:${String(Math.round((l.paidAt ?? 0) % 60)).padStart(2, "0")} (${l.paidIn})` : l.reviewSpan ? `PAYOFF NOT EVIDENCED (review ${l.reviewSpan.start.toFixed(1)}–${l.reviewSpan.end.toFixed(1)}s; ${l.reviewSpan.scenes.join(", ")})` : "PAYOFF NOT EVIDENCED";
    lines.push(`  ${l.id}: "${l.question}" — opened ${opened} (${l.openedIn}) → paid ${paid}`);
  }
  const unpaid = list.filter((l) => !l.paid);
  if (unpaid.length) lines.push(`\n  WARNING: ${unpaid.length} loop(s) without an evidenced payoff: ${unpaid.map((l) => l.id).join(", ")}`);
  return lines.join("\n");
}
