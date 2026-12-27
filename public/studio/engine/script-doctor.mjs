/**
 * The script doctor: a narration read the way a viewer decides to stay or leave, before it is recorded.
 *
 * The script coach (script-coach.mjs) marks single broken rules. This one reads the story: does it open on its most
 * dramatic moment, is the stake clear in thirty seconds, is there always a question waiting for its answer, where does it
 * go slow, is a person standing beside the machine, does the end land. It gives notes line by line and a second version
 * the owner may choose to voice. His own text is never touched: the second version is a separate text with every change named.
 *
 * The code part needs no model. With a free brain (`doctorWithBrain`) weak paragraphs are rewritten one part at a time,
 * and every rewrite passes the fact guard (`guardRewrite`) or is thrown away: no number, name, quote or scene detail that
 * the draft or an opened source does not hold.
 */
import { factSentences, measuresIn } from "./fact-measures.mjs";
import { sameValue } from "./fact-pack.mjs";
import { opensLoop } from "./open-loops.mjs";
import { normalize, unsourcedNamesIn } from "./story-critic.mjs";
import { WATCH_MEASURED } from "./watch-measured.mjs";

export const DOCTOR = Object.freeze({ wordsPerSecond: 2.4, opening: 15, stakeBy: 30, questionEvery: 90, slowLimit: 45, humanEvery: 150, ending: 45, sectionWords: 640 });

// ------------------------------------------------------------------------------------------------ what a sentence does

/** Something physical is happening now, and it is going wrong. */
const ACTION = /\b(?:collaps\w+|gave way|burst\w*|broke (?:apart|loose|through)|snapp\w+|tore|torn|ripp\w+|shatter\w+|explo\w+|swallow\w+|plung\w+|swept|slammed|crush\w+|buckl\w+|fell|falling|drop(?:ped|ping)|sank|ran|running for|jump\w+|climb\w+|pulled|dragged|slid\w*|roar\w*|scream\w*|blew|engulf\w+|caught fire|ignit\w+|drown\w*|buried|trapped|wiped off|poured|surged|struck|twist\w+|sway\w+|smash\w+|rac(?:ed|ing)|breach\w*|sagged|let go)\b/i;
/** The failure itself, not a company that "ran" furnaces or rain that "fell". */
const BREAK = /\b(?:collaps(?:ed|ing)|gave way|burst|broke (?:apart|loose|through)|snapped|tore|ripp(?:ed|ing)|explod\w+|explosion\w*|swallowed|plung\w+|swept|slammed|crushed|buckled|(?:bridge|span|dam|tower|walkways?|deck|roof|slab|wall|cars?|people|building|floors?|tank) (?:\w+ )?(?:fell|dropped|sank)|began to (?:fall|come down|collapse|slide)|trapped|drowned|wave|twist(?:ed|ing)|sagged|surged|roar\w*|on fire|caught fire|let go|came apart|split through|toppl\w+|folded into|apartments sliced)\b/i;
const DEATH = /\b(?:di(?:ed|e|es)|dead|death\w*|kill\w*|lives|drown\w*|victims?|bod(?:y|ies)|surviv\w*|trapped|injur\w+|missing|orphan\w*|funerals?)\b/i;
const LOSS = /\b(?:destroy\w*|wiped|homeless|lost everything|evacuat\w+|disaster|catastroph\w+|worst|deadliest|ruin\w*)\b/i;
/** A person doing something, not an institution. */
const PERSON = /\b(?:man|men|woman|women|child(?:ren)?|boy|girl|mother|father|wife|husband|son|daughter|family|families|driver|operator|operators|workers?|crews?|engineers?|foreman|guard|nurse|doctor|policeman|officers?|deput(?:y|ies)|witness(?:es)?|survivors?|passengers?|neighbou?rs?|residents?|farmers?|reporter|professor|keeper|captain|sailors?|firem[ae]n|firefighters?|couple|guests?|he|she)\b/i;
const NAMED = /\b[A-Z][a-z]+ (?:[A-Z]\. )?(?:Mc|Mac|O')?[A-Z][a-z]+\b/;
const ORG = /\b(?:Dam|Bridge|River|County|City|Company|Bureau|Department|Board|Commission|Act|University|College|Army|Corps|Creek|Valley|Lake|Street|Avenue|Tower|Towers|United|States|New|North|South|West|East|Hotel|Survey|House|Safety|National|Federal|Falls|Reservoir|Ocean|Gulf|Beach|Park|Point|Fort|Saint|San|Los)\b/;
const CLOCK = /\b(?:o'clock|(?:one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve) (?:o'?clock|fifteen|thirty|forty|fifty|oh)|a\.m\.|p\.m\.|noon|midnight|minutes? (?:later|before|after)|seconds? later|hours? (?:later|before)|that (?:morning|night|evening)|at dawn)\b/i;
const TURN = /^(?:but|then|and then|instead|yet|until|suddenly|only|still|nobody|no one|not (?:one|a single))\b|\b(?:but nobody|but no one|what (?:they|nobody|no one)|turned out|except)\b/i;
const COMPARE = /\b(?:picture (?:a|an|this)|think of|imagine|like (?:a|an|the)|as if|it is as though|the same way|the size of|as (?:tall|long|heavy|wide|deep|thin|thick|fast|hard) as|no (?:wider|thicker|bigger|longer) than)\b/i;
const WHY = /\b(?:because|the (?:reason|cause|flaw|answer)|that is why|caused|which meant|so when|the result|investigators? (?:found|concluded)|the panel (?:found|said)|the (?:most )?probable cause|(?:report|inquiry|investigation|commission|committee) (?:found|said|concluded|blamed))\b/i;
/** Talk about the film, or a remark that says nothing: a viewer hears it as permission to leave. */
const FILLER = /^(?:by the end of this (?:film|video)|in this (?:film|video)|we will (?:follow|look|see|explore)|and we will look|let(?:'s| us) (?:take a look|dive|begin|start)|before we (?:begin|start)|as we (?:will|shall) see|to understand (?:this|that|why|what), we (?:need|have) to|this is the story of|keep (?:that|this) in mind)\b/i;
const LESSON = /^(?:so,? )?what (?:is|was|are|can we learn from|does) (?:the|this) (?:lesson|takeaway|moral)|^(?:the|its|a) (?:lesson|takeaway|moral)\b|^in (?:conclusion|summary|the end)\b/i;
const NEEDS_BEFORE = /^(?:it|this|that|these|those|they|he|she|his|her|their|its|both|another|the (?:other|second|same|next)|soon|later|then|and|but|so|also)\b/i;

/** What might have been, what people say, what a camera or a model showed: not the event. */
const HYPOTHETICAL = /\b(?:if|would|could|might|may|imagine|suppose|legend|mothman|myth|rumou?rs?|curse|footage|simulation|model|experiment|sandcastle|years? (?:before|earlier|later))\b/i;

/** @typedef {{ i: number, p: number, text: string, words: number, at: number, end: number, heat: number, question: boolean, loop: boolean, stake: boolean, person: boolean, named: boolean, turn: boolean, why: boolean, compare: boolean, number: boolean, filler: boolean }} Line */

const count = (/** @type {string} */ t) => (t.match(/[\p{L}\p{N}][\p{L}\p{N}'’-]*/gu) ?? []).length;
const r1 = (/** @type {number} */ v) => Math.round(v * 10) / 10;
const cap10 = (/** @type {number} */ v) => Math.max(0, Math.min(10, r1(v)));
export const clockOf = (/** @type {number} */ s) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, "0")}`;

/** The people a sentence names (two capitalised words that are not a place or a body). @param {string} sentence @returns {string[]} */
export const personNames = (sentence) => (sentence.match(new RegExp(NAMED, "g")) ?? []).filter((x) => !ORG.test(x));

/** Every sentence with its read time and what it does to a viewer. @param {string} text @returns {Line[]} */
export function readLines(text) {
  /** @type {Line[]} */
  const out = [];
  let words = 0;
  paragraphsOf(text).forEach((para, p) => {
    for (const s of factSentences(para)) {
      const n = count(s);
      if (!n) continue;
      out.push({ i: out.length, p, text: s, at: words / DOCTOR.wordsPerSecond, end: (words + n) / DOCTOR.wordsPerSecond, ...classifySentence(s) });
      words += n;
    }
  });
  return out;
}

/** What one sentence does to a viewer: the flags every doctor line, script-check line and opening-rule line carries. @param {string} s */
export function classifySentence(s) {
  const n = count(s);
  const named = personNames(s).length > 0;
  const person = named || PERSON.test(s);
  const number = measuresIn(s).some((m) => m.dim !== "year" && m.dim !== "date");
  const heat = (ACTION.test(s) ? 2 : BREAK.test(s) ? 1.6 : 0) + ((s.match(new RegExp(ACTION, "gi")) ?? []).length > 1 ? 1 : 0) + (DEATH.test(s) ? 1.5 : 0) + (LOSS.test(s) ? 0.7 : 0) + (person ? 0.8 : 0) + (CLOCK.test(s) ? 0.8 : 0) + (TURN.test(s) ? 0.5 : 0) - (n > 30 ? 0.7 : 0);
  const question = /\?["”']?$/.test(s);
  return { words: n, heat, question, loop: question || (opensLoop(s) && !WHY.test(s)) || TEASE.test(s), stake: DEATH.test(s) || (LOSS.test(s) && number), person, named, turn: TURN.test(s), why: WHY.test(s), compare: COMPARE.test(s), number, filler: FILLER.test(s) };
}
/** A promise the film must keep: "that shape will matter later". */
const TEASE = /\b(?:will matter|would matter|remember (?:that|this|the)|nobody (?:asked|noticed|checked|knew)|no one (?:asked|noticed|checked|knew)|would (?:cost|prove|come back)|had (?:no idea|\w+ (?:minutes|hours|days) (?:left|to live))|one (?:detail|thing|decision|number) )\b/i;

/** @param {string} text */
export const paragraphsOf = (text) => String(text ?? "").replace(/\r/g, "").split(/\n\s*\n/).map((p) => p.replace(/\s+/g, " ").trim()).filter(Boolean);

// ------------------------------------------------------------------------------------------------ the score

/** Each thing measured, its weight in the total, and what it asks. */
export const DOCTOR_DIMS = Object.freeze([
  { id: "coldOpen", weight: 1.5 }, { id: "stakes", weight: 1.2 }, { id: "questions", weight: 1.3 }, { id: "payoff", weight: 1 }, { id: "slow", weight: 1.5 },
  { id: "human", weight: 1.2 }, { id: "mechanism", weight: 1 }, { id: "turns", weight: 0.8 }, { id: "ending", weight: 1 }, { id: "voice", weight: 0.8 },
]);

/** Does this line give a viewer a reason to stay a little longer? @param {Line} l */
const holds = (l) => l.heat >= 2 || l.question || (l.loop && !l.filler) || l.stake || (l.turn && (l.person || l.number)) || (l.named && l.heat >= 1) || l.compare || (l.why && l.words <= 28);

/** The stretches with nothing that holds. @param {Line[]} lines */
export function slowStretches(lines) {
  /** @type {{ from: number, to: number, seconds: number, first: number, last: number }[]} */
  const out = [];
  let start = -1;
  const close = (/** @type {number} */ end) => {
    if (start < 0) return;
    const a = lines[start], b = lines[end];
    if (b.end - a.at > DOCTOR.slowLimit) out.push({ from: a.at, to: b.end, seconds: Math.round(b.end - a.at), first: a.i, last: b.i });
    start = -1;
  };
  lines.forEach((l, i) => { if (holds(l)) close(i - 1); else if (start < 0) start = i; });
  close(lines.length - 1);
  return out;
}

/** The hottest short run of lines that stands on its own: what a cold open should be. @param {Line[]} lines */
export function peakMoment(lines) {
  const total = lines.at(-1)?.end ?? 0;
  let best = null, top = -1;
  for (let a = 0; a < lines.length; a += 1) for (let b = a + 1; b < Math.min(lines.length, a + 5); b += 1) {
    const run = lines.slice(a, b + 1);
    const secs = run[run.length - 1].end - run[0].at;
    if (secs < 9 || secs > 26 || run.some((l) => l.question || l.filler) || run[0].p !== run[run.length - 1].p && run[run.length - 1].p - run[0].p > 1) continue;
    // A thing that might have happened, a legend, a camera: none of them is the moment itself.
    if (run.some((l) => HYPOTHETICAL.test(l.text))) continue;
    if (/\b(?:that|those|these|such) (?!morning|night|day|evening|afternoon)[a-z]+/i.test(run[0].text)) continue;
    if (NEEDS_BEFORE.test(run[0].text) || run[0].at > total * 0.72 || /\b(?:19|20|nineteen|twenty)\b.*\b(?:19|20|nineteen|twenty)\b/i.test(run[0].text)) continue;
    if (!run.some((l) => BREAK.test(l.text)) || !run.some((l) => (l.person || l.number || CLOCK.test(l.text)) && l.heat >= 1.5)) continue;
    const heat = run.reduce((s, l) => s + Math.max(0, l.heat) * l.words, 0) / run.reduce((s, l) => s + l.words, 0);
    // The failure itself, told with a person and a clock, beats a general line about loss.
    const v = heat + run.filter((l) => BREAK.test(l.text)).length * 0.5 + (run.some((l) => l.person && BREAK.test(l.text)) ? 0.8 : 0) + (run.some((l) => CLOCK.test(l.text)) ? 0.5 : 0) - (run[0].at > total * 0.8 ? 1.5 : 0);
    if (v > top) { top = v; best = { first: a, last: b, at: run[0].at, heat: r1(heat), value: v, text: run.map((l) => l.text).join(" ") }; }
  }
  return best;
}

/**
 * Read a script. Same text, same answer; nothing is rewritten.
 * @param {{ text: string, topic?: string }} o
 */
export function doctorScript(o) {
  const lines = readLines(o.text);
  const total = lines.at(-1)?.end ?? 0;
  /** @type {Record<string, number>} */
  const score = {};
  /** @type {{ line: number, at: number, dim: string, text: string, code: string, params: Record<string, any> }[]} */
  const notes = [];
  const note = (/** @type {Line | undefined} */ l, /** @type {string} */ dim, /** @type {string} */ code, /** @type {Record<string, any>} */ params = {}) => { if (l) notes.push({ line: l.i, at: Math.round(l.at), dim, text: l.text, code, params }); };
  if (lines.length < 8) return { lines, seconds: Math.round(total), score, total: null, notes, peak: null, slow: [], facts: {} };

  // 1. The cold open: the first seconds against the hottest moment the script itself holds.
  const peak = peakMoment(lines);
  const open = lines.filter((l) => l.at < DOCTOR.opening);
  const heat = (/** @type {Line[]} */ ls) => ls.reduce((s, l) => s + Math.max(0, l.heat) * l.words, 0) / Math.max(1, ls.reduce((s, l) => s + l.words, 0));
  const openHeat = heat(open), share = peak ? Math.min(1, openHeat / Math.max(0.5, peak.heat)) : 1;
  const scene = open.some((l) => CLOCK.test(l.text) || (l.person && ACTION.test(l.text)));
  score.coldOpen = cap10(2 + share * 6 + (scene ? 2 : 0));
  if (peak && peak.at > 60 && score.coldOpen < 7.5) note(lines[0], "coldOpen", "doctor.cold", { at: clockOf(peak.at), quote: peak.text });

  // 2. The stake.
  const stake = lines.find((l) => l.stake);
  score.stakes = cap10(!stake ? 1 : stake.at <= DOCTOR.stakeBy ? 10 : 10 - (stake.at - DOCTOR.stakeBy) / 8);
  if (!stake || stake.at > DOCTOR.stakeBy) note(stake ?? lines[Math.min(4, lines.length - 1)], "stakes", "doctor.stake", { at: stake ? clockOf(stake.at) : "-", target: DOCTOR.stakeBy });

  // 3. A question open every 60-90 s (up to the ending, where the answers are).
  const opens = lines.filter((l) => l.question || (l.loop && !l.filler));
  const until = Math.max(60, total - 60);
  let last = 0, over = 0, worst = 0;
  for (const t of [...opens.map((l) => l.at).filter((t) => t < until), until]) {
    const gap = t - last;
    worst = Math.max(worst, gap);
    if (gap > DOCTOR.questionEvery) { over += gap - DOCTOR.questionEvery; note(lines.find((l) => l.at >= last + 75), "questions", "doctor.question", { seconds: Math.round(gap), from: clockOf(last) }); }
    last = t;
  }
  score.questions = cap10(10 - (over / Math.max(60, until)) * 14 - (opens.filter((l) => l.question).length < 3 ? 2 : 0));

  // 4. Every question is answered, and not at once: an answer nobody waited for is worth nothing.
  const asked = lines.filter((l) => l.question);
  const answers = asked.map((q) => ({ q, a: lines.find((l) => l.i > q.i && !l.question && (l.why || (sharedWords(q.text, l.text) >= 2 && (l.number || l.heat >= 1.5)))) ?? null }));
  const unanswered = answers.filter((x) => !x.a);
  for (const x of unanswered.slice(0, 4)) note(x.q, "payoff", "doctor.unanswered");
  const big = lines.filter((l) => l.why && l.at > total * 0.45).length;
  score.payoff = cap10((asked.length ? (1 - unanswered.length / asked.length) * 7 : 3) + (big >= 2 ? 3 : big * 1.5));

  // 5. Slow stretches.
  const slow = slowStretches(lines);
  const slowTime = slow.reduce((s, x) => s + x.seconds - DOCTOR.slowLimit * 0.5, 0);
  score.slow = cap10(10 - (slowTime / total) * 22 - Math.max(0, (slow.length ? Math.max(...slow.map((x) => x.seconds)) : 0) - 60) / 30);
  for (const x of slow) note(lines[x.first], "slow", "doctor.slow", { seconds: x.seconds, from: clockOf(x.from), to: clockOf(x.to) });

  // 6. A person beside the machine.
  const people = lines.filter((l) => l.person);
  const named = new Set(lines.filter((l) => l.named).flatMap((l) => (l.text.match(new RegExp(NAMED, "g")) ?? []).filter((x) => !ORG.test(x))));
  let lastP = 0, lone = 0;
  for (const t of [...people.map((l) => l.at), total]) { if (t - lastP > DOCTOR.humanEvery) { lone += t - lastP - DOCTOR.humanEvery; note(lines.find((l) => l.at >= lastP + 60), "human", "doctor.human", { seconds: Math.round(t - lastP), from: clockOf(lastP) }); } lastP = t; }
  score.human = cap10(3 + Math.min(4, named.size) + Math.min(3, (people.length / lines.length) * 12) - (lone / total) * 12);
  if (named.size < 2) note(people.find((l) => l.heat >= 2) ?? people[0] ?? lines[0], "human", "doctor.noname", { named: named.size });

  // 7. The mechanism: a cause, and one picture a child could hold.
  const causes = lines.filter((l) => l.why).length, pictures = lines.filter((l) => l.compare).length;
  score.mechanism = cap10(Math.min(5, causes * 0.8) + Math.min(5, pictures * 1.7));
  if (pictures < 2) note(lines.find((l) => l.why && l.at > total * 0.3) ?? lines.find((l) => l.why), "mechanism", "doctor.picture", { pictures });

  // 8. Turns: the story changes direction, and holds something back for the last third.
  const turns = lines.filter((l) => l.turn).length;
  const late = lines.filter((l) => l.at > total * 0.62 && l.at < total * 0.9 && (l.why || l.turn || l.stake)).length;
  score.turns = cap10(Math.min(6, (turns / Math.max(1, total / 60)) * 6) + Math.min(4, late * 0.8));
  if (score.turns < 6) note(lines.find((l) => l.at > total * 0.62), "turns", "doctor.turns", { share: Math.round(WATCH_MEASURED.targets.revealAt[1] * 100) });

  // 9. The ending: a last image or fact, short, no summing up.
  const tail = lines.filter((l) => l.at >= total - DOCTOR.ending - 25);
  const lesson = lines.find((l) => l.at > total * 0.85 && LESSON.test(l.text)), end = lines[lines.length - 1];
  const callback = sharedWords(end.text + " " + (lines.at(-2)?.text ?? ""), lines.slice(0, 12).map((l) => l.text).join(" ")) >= 2;
  score.ending = cap10(4 + (lesson ? 0 : 2) + (end.words <= 16 ? 1.5 : 0) + (callback ? 1.5 : 0) + (tail.some((l) => l.heat >= 1.5 || l.named) ? 1 : 0));
  if (lesson) note(lesson, "ending", "doctor.lesson");
  if (end.words > 16) note(end, "ending", "doctor.lastLine", { words: end.words });

  // 10. Written for the ear: short sentences of uneven length, no talk about the film itself.
  const avg = lines.reduce((s, l) => s + l.words, 0) / lines.length, sd = Math.sqrt(lines.reduce((s, l) => s + (l.words - avg) ** 2, 0) / lines.length);
  const long = lines.filter((l) => l.words > 30), filler = lines.filter((l) => l.filler);
  score.voice = cap10(10 - Math.max(0, avg - 16) * 0.8 - Math.max(0, 5 - sd) * 0.8 - long.length * 0.5 - filler.length * 0.8);
  for (const l of filler) note(l, "voice", "doctor.filler");
  for (const l of long.slice(0, 6)) note(l, "voice", "doctor.long", { words: l.words });

  const w = DOCTOR_DIMS.reduce((s, d) => s + d.weight, 0);
  return { lines, seconds: Math.round(total), score, total: r1(DOCTOR_DIMS.reduce((s, d) => s + score[d.id] * d.weight, 0) / w), notes: notes.sort((a, b) => a.at - b.at), peak, slow, facts: { worstQuestionGap: Math.round(worst), questions: asked.length, unanswered: unanswered.length, named: named.size, slow: slow.length, longestSlow: slow.length ? Math.max(...slow.map((x) => x.seconds)) : 0 } };
}

const COMMON = new Set("the and that this with from what when where which who why how did was were had has have for not but they them their there then than into over under about after before would could should been being its his her our your you one two three only just more most very".split(" "));
/** @param {string} a @param {string} b */
function sharedWords(a, b) {
  const w = (/** @type {string} */ t) => new Set(normalize(t).split(" ").filter((x) => x.length > 3 && !COMMON.has(x)).map((x) => x.slice(0, 6)));
  const B = w(b);
  return [...w(a)].filter((x) => B.has(x)).length;
}

// ------------------------------------------------------------------------------------------------ for this audience

/** Words these viewers read as clickbait (engine/data/audience-profile.json, point calm-true). */
const SHOUT = /\b(?:shocking(?:ly)?|you won'?t believe|insane(?:ly)?|unbelievabl[ey]|mind[- ]?blowing|jaw[- ]?dropping|gone wrong)\b/i;
const CAUSE_ASKED = /\b(?:why|how (?:did|does|could|can)|what (?:actually |really )?(?:caused|went wrong|happened\?|broke|failed))\b/i;
/** A cause told without "because": how one thing led to the next. */
const CAUSE_TOLD = /\b(?:led to|which (?:made|meant|let)|(?:can|could) create|feedback|the failures? (?:was|were)|(?:was|were) (?:actually|really) |too (?:weak|thin|small|brittle|shallow|light) |had (?:corroded|cracked|eroded|rusted|washed))\b/i;

/** British spellings and words a US viewer would see in the captions (they take the script's own words). */
export const BRITISH = /\b(?:neighbour\w*|colour\w*|harbour\w*|behaviour\w*|labour\w*|favour\w*|honour\w*|rumour\w*|(?:kilo)?metres?|(?:kilo)?litres?|centre[sd]?|centralis\w+|defence|offence|fibres?|theatres?|storeys?|sceptic\w*|grey\w*|programmes?|travell(?:ed|ing|er|ers)|cancell(?:ed|ing)|modell(?:ed|ing)|labell(?:ed|ing)|fuelled|organis\w+|recognis\w+|reorganis\w+|normalis\w+|civilis\w+|stabilis\w+|utilis\w+|channell(?:ed|ing)|realis(?:e|ed|es|ing)|analys(?:e|ed|ing)|amongst|whilst|learnt|burnt|tonnes?|lorry|lorries|aluminium|mould\w*|ageing|judgement|plough\w*|per cent|tyres?|kerb)\b/gi;

/**
 * The narration against what this audience stays for (engine/data/audience-profile.json). Advice with timecodes:
 * no word is changed.
 * @param {{ text: string, profile: any, title?: string }} o
 * @returns {{ code: string, point: string, at: number, detail: string, fix: string }[]}
 */
export function audienceNotes(o) {
  const rules = o.profile?.script, lines = readLines(o.text);
  if (!rules || lines.length < 8) return [];
  /** @type {{ code: string, point: string, at: number, detail: string, fix: string }[]} */
  const out = [];
  const causes = lines.filter((l) => l.why || CAUSE_TOLD.test(l.text)), by = Number(rules.causeAskedBy);
  const asked = lines.find((l) => l.why || CAUSE_TOLD.test(l.text) || (CAUSE_ASKED.test(l.text) && !l.filler));
  if (!asked || asked.at > by) out.push({ code: "audience-cause-late", point: "want-cause", at: 0, detail: asked ? `the why of the failure is first raised at ${clockOf(asked.at)}; this audience should hear it by ${clockOf(by)}` : "no sentence asks or says why it failed (read by wording)", fix: "Show the open question on screen in the first minute; next recording, ask it aloud." });
  if (causes.length < Number(rules.causeLines)) out.push({ code: "audience-cause-thin", point: "want-cause", at: 0, detail: `only ${causes.length} sentence(s) are worded as a cause; these viewers come to learn how it failed (at least ${rules.causeLines})`, fix: "Carry the mechanism with diagrams; next recording, explain the cause in steps." });
  // Only a promise sells: the title and the first 30 seconds. "An unbelievable amount of rock" mid-film is just speech.
  if (o.title && SHOUT.test(o.title)) out.push({ code: "audience-shout", point: "calm-true", at: 0, detail: `the title "${o.title.slice(0, 90)}" sounds like clickbait to this audience`, fix: "Name the thing and the true stake instead." });
  for (const l of lines.filter((x) => x.at < DOCTOR.stakeBy && SHOUT.test(x.text)).slice(0, 4)) out.push({ code: "audience-shout", point: "calm-true", at: Math.round(l.at), detail: `"${l.text.slice(0, 90)}" sounds like clickbait to this audience`, fix: "Keep it off cards, title and thumbnail; next recording, say the fact instead." });
  const british = [...new Set((String(o.text).match(BRITISH) ?? []).map((w) => w.toLowerCase()))];
  if (british.length) out.push({ code: "audience-british-spelling", point: "us-english", at: Math.round(lines.find((l) => british.some((w) => l.text.toLowerCase().includes(w)))?.at ?? 0), detail: `British spelling or words the captions will show: ${british.slice(0, 8).join(", ")}`, fix: "Use the American form in the script before recording." });
  return out;
}

// ------------------------------------------------------------------------------------------------ the second version

/**
 * The changes code can make without inventing a word: the strongest moment also opens the film, talk about the film
 * itself goes, a "what is the lesson" question goes, an over-long sentence is cut where it already joins two.
 * @param {{ text: string, topic?: string }} o @returns {{ text: string, changes: { kind: string, at: number, before: string, after: string }[] }}
 */
export function improveByCode(o) {
  const d = doctorScript(o);
  let paras = paragraphsOf(o.text);
  /** @type {{ kind: string, at: number, before: string, after: string }[]} */
  const changes = [];
  const swap = (/** @type {string} */ from, /** @type {string} */ to, /** @type {string} */ kind, /** @type {number} */ at) => {
    const i = paras.findIndex((p) => p.includes(from));
    if (i < 0) return;
    paras[i] = paras[i].replace(from, () => to).replace(/\s+/g, " ").trim();
    changes.push({ kind, at, before: from, after: to });
  };
  for (const l of d.lines) if (l.filler) swap(l.text, "", "filler", l.at);
  for (const l of d.lines) if (l.at > d.seconds * 0.85 && l.question && LESSON.test(l.text)) swap(l.text, "", "lesson", l.at);
  for (const l of d.lines) if (l.words > 30) {
    const m = /^(.{40,}?[a-z]),? (?:and|but|so) ((?:the|it|he|she|they|a|an|its|their|his|her|[A-Z])\b[^,]* (?:was|were|had|did|could|would|is|are|[a-z]+ed)\b.{12,})$/.exec(l.text);
    if (m) swap(l.text, `${m[1]}. ${m[2][0].toUpperCase()}${m[2].slice(1)}`, "split", l.at);
  }
  paras = paras.filter(Boolean);
  if (d.peak && d.score.coldOpen < 7.5 && d.peak.at > 60) {
    paras.unshift(d.peak.text);
    changes.unshift({ kind: "cold-open", at: 0, before: "", after: d.peak.text });
    // The human cost follows the moment at once: the line that says it moves up, out of its old place.
    // Never a line that leans on the one before it: "2,200 of them were dead" would now speak of other people.
    const cost = d.lines.find((l) => l.stake && DEATH.test(l.text) && l.number && l.words <= 22 && !NEEDS_BEFORE.test(l.text) && !/\b(?:them|they|their|those|these|this|that|it|he|she|his|her|others?|more)\b(?! than)/i.test(l.text));
    if (cost && cost.at > 12 && cost.at < 120 && !d.peak.text.includes(cost.text)) {
      swap(cost.text, "", "stake-up", cost.at);
      paras = paras.filter(Boolean);
      paras.splice(1, 0, cost.text);
    }
  }
  return { text: paras.filter(Boolean).join("\n\n"), changes };
}

/** Sound, sight and feeling a source would have to give: a rewrite may not make them up. */
const INVENTED = /\b(?:scream\w*|pray\w*|terrif\w+|horrif\w+|trembl\w+|heart(?:s)? (?:pound\w*|rac\w+|sank)|silen(?:ce|t)|whisper\w*|shout\w*|yell\w*|cr(?:ied|ying)|tears?|sweat\w*|smell\w*|deafening|thunder\w*|roar\w*|groan\w*|creak\w*|shudder\w*|froze|panic\w*|desperate\w*|coffee|breakfast|smil\w+|laugh\w*|stared|gasp\w*|realiz\w+|realis\w+|knew|felt|feared|hoped|believed|thought|heard|saw|watched|begg\w+|warned|ignored|refused|lied|hid|secret\w*|cover(?:ed)?[- ]up|negligen\w+|greed\w*|arrogan\w+|sirens?|dark(?:ness)?|sun(?:ny|rise|set)?|rain\w*|fog|cold|freezing|icy)\b/gi;

/**
 * May this rewrite stand in for the original? Every number, name, quotation and scene detail must be in the draft or in
 * the opened sources; nothing the original states as a number may be lost; the length stays near.
 * @param {{ before: string, after: string, draft: string, evidence?: string, min?: number, max?: number }} o
 * @returns {{ ok: boolean, why: string }}
 */
export function guardRewrite(o) {
  const after = String(o.after ?? "").trim(), known = `${o.draft}\n${o.evidence ?? ""}`;
  if (!after) return { ok: false, why: "empty" };
  const ratio = count(after) / Math.max(1, count(o.before));
  if (ratio < (o.min ?? 0.7)) return { ok: false, why: `only ${Math.round(ratio * 100)} % of the part came back; return the whole part, every paragraph` };
  if (ratio > (o.max ?? 1.35)) return { ok: false, why: `${Math.round(ratio * 100)} % of the part's length; shorten it` };
  if (/[#*_`<>{}[\]]|\b(?:narrator|scene \d|cut to|voice-?over)\b/i.test(after)) return { ok: false, why: "not plain narration" };
  if (/[—–]/.test(after) && !/[—–]/.test(o.draft)) return { ok: false, why: "dash" };
  const have = factSentences(known).flatMap((s) => measuresIn(s));
  for (const s of factSentences(after)) for (const m of measuresIn(s)) {
    if (m.dim === "count" && m.value <= 3) continue;
    if (!have.some((h) => h.dim === m.dim && (sameValue(m, h) || sameValue(h, m)) || (h.value === m.value && m.value > 12))) return { ok: false, why: `number not in the draft or the sources: ${m.said}` };
  }
  const nsource = ` ${normalize(known)} `;
  const names = unsourcedNamesIn(after, { nsource, title: new Set() });
  if (names.length) return { ok: false, why: `name not in the draft or the sources: ${names[0].name}` };
  for (const q of after.matchAll(/["“]([^"”]{6,})["”]/g)) if (!nsource.includes(normalize(q[1]))) return { ok: false, why: "a quotation nobody gave" };
  const low = known.toLowerCase();
  for (const w of after.match(INVENTED) ?? []) if (!low.includes(w.toLowerCase().slice(0, 5))) return { ok: false, why: `detail not in the draft or the sources: ${w}` };
  // The facts of the part survive: at most one figure of it may be left out.
  const lost = factSentences(o.before).flatMap((s) => measuresIn(s)).filter((m) => m.dim !== "count" || m.value > 3).filter((m) => !factSentences(after).flatMap((s) => measuresIn(s)).some((h) => h.dim === m.dim && sameValue(h, m)));
  if (lost.length > 1) return { ok: false, why: `facts lost: ${lost.map((m) => m.said).slice(0, 3).join(", ")}` };
  return { ok: true, why: "" };
}

/**
 * What a free brain does wrong in a good rewrite, taken out line by line (seen on the Teton run of 22 Dec 2026): a source fact
 * dropped into the wrong scene, a question answered in the next breath, a line the script already says.
 * @param {{ before: string, after: string, rest?: string }} o `rest` is the script outside this part
 */
export function tidyRewrite(o) {
  const own = contentOf(o.before), rest = factSentences(o.rest ?? "").map(contentOf), had = new Set(factSentences(o.before).map(normalize));
  /** @type {Set<string>[]} */
  const seen = [];
  const like = (/** @type {Set<string>} */ a, /** @type {Set<string>} */ b) => { const n = [...a].filter((x) => b.has(x)).length; return n / Math.max(1, Math.min(a.size, b.size)); };
  /** @type {string[]} */
  const dropped = [];
  const paras = paragraphsOf(o.after).map((para) => {
    const words = [...contentOf(para)], fresh = !factSentences(para).some((s) => had.has(normalize(s)));
    if (fresh && words.length >= 8 && words.filter((w) => own.has(w)).length / words.length < 0.4) { dropped.push(para); return ""; }
    const sents = factSentences(para);
    return sents.filter((s, i) => {
      if (had.has(normalize(s))) { seen.push(contentOf(s)); return true; }
      const c = contentOf(s);
      const next = sents[i + 1];
      const answered = /\?["”']?$/.test(s) && next && !/\?["”']?$/.test(next) && ([...contentOf(next)].filter((x) => c.has(x)).length >= 2 || measuresIn(next).some((m) => m.dim !== "count" || m.value > 3));
      const twice = c.size >= 4 && (seen.some((x) => x.size >= 4 && like(c, x) >= 0.75) || rest.some((x) => x.size >= 4 && like(c, x) >= 0.8));
      if (answered || twice) { dropped.push(s); return false; }
      seen.push(c);
      return true;
    }).join(" ");
  });
  return { text: paras.filter(Boolean).join("\n\n"), dropped };
}
/** @param {string} t */
const contentOf = (t) => new Set(normalize(t).split(" ").filter((x) => x.length > 3 && !COMMON.has(x)).map((x) => x.slice(0, 6)));

/** The script in parts a small free brain can hold, cut at paragraphs. @param {string} text */
export function doctorParts(text) {
  /** @type {string[][]} */
  const out = [[]];
  let n = 0;
  for (const p of paragraphsOf(text)) {
    const w = count(p);
    if (n && n + w > DOCTOR.sectionWords) { out.push([]); n = 0; }
    out[out.length - 1].push(p);
    n += w;
  }
  // A last part of a few lines joins the one before it.
  if (out.length > 1 && count(out[out.length - 1].join(" ")) < 90) { const last = /** @type {string[]} */ (out.pop()); out[out.length - 1].push(...last); }
  return out.map((p) => p.join("\n\n"));
}

export const DOCTOR_SYSTEM = [
  "You edit narration for a documentary channel about engineering disasters. American English, spoken aloud by one narrator. You rewrite one part of a script so that viewers do not leave.",
  "Hard rules. Use only facts in the draft or in SOURCES. Never add a number, date, name, quotation, sound, weather, thought or feeling that is not there. Never say who is to blame beyond what the draft or SOURCES say. Keep every fact of the part. Write numbers as words, the way the draft does. No headings, no lists, no dashes, no talk about \"this film\" or \"we will see\".",
  "Craft. Short sentences of uneven length. One idea each. Concrete nouns, active verbs, a person doing something wherever the facts allow it. Say what went wrong before you explain it. Where the notes ask for a question, plant one plain question whose answer comes later in the script; never answer it in the next line. Explain a mechanism with one everyday picture. Cut empty lines. No clichés: never \"little did they know\", \"fateful\", \"a ticking time bomb\", \"sealed their fate\", \"the unthinkable\", \"chilling\", \"but here is the thing\".",
  "A question is never answered in the sentence after it, and never repeats the sentence before it. Say each fact once. Keep the events in the order the part tells them; a SOURCES fact goes only where the part already speaks of that same thing. Return the whole part from its first line to its last, never only the opening.",
  "Keep the length within fifteen percent. Reply with the rewritten part only: plain paragraphs with an empty line between them.",
].join("\n");

/**
 * The request for one part: its notes, its place in the film and the source lines that touch it.
 * @param {{ part: string, index: number, parts: number, notes: string[], before: string, after: string, sources: string[], topic: string, opening?: string }} o
 */
export function doctorRequest(o) {
  return [
    `Topic: ${o.topic}. Part ${o.index + 1} of ${o.parts}.`,
    o.before ? `The line just before this part: ${o.before}` : "This part opens the film.",
    o.after ? `What comes next: ${o.after}` : "This part ends the film. End on a concrete last image or fact in one short sentence. No lesson, no summary.",
    o.opening ? `Open the film inside this moment, in the present of the story, in the first two sentences: ${o.opening}\nThen the human cost, then the one question the whole film answers. All in the first ninety words. The rest of the part follows.` : "",
    o.notes.length ? `Problems a viewer would feel here:\n- ${o.notes.join("\n- ")}` : "No single fault was measured here; make it tighter and keep what works.",
    o.sources.length ? `SOURCES (you may use these facts):\n- ${o.sources.join("\n- ")}` : "",
    `THE PART:\n${o.part}`,
  ].filter(Boolean).join("\n\n");
}

/** The sources' sentences closest to a part, for a person or a detail the draft leaves out. @param {string} part @param {any} pack @param {number} [n] */
export function sourceLinesFor(part, pack, n = 7) {
  if (!pack?.evidence?.length) return [];
  const chain = new Set((pack.causeChain ?? []).map((/** @type {any} */ c) => c.evidence)), who = new Set((pack.people ?? []).map((/** @type {any} */ p) => p.evidence));
  return pack.evidence.filter((/** @type {any} */ e) => e.text.length < 260 && !/^(?:it|this|they|he|she)\b/i.test(e.text)).map((/** @type {any} */ e) => ({ t: e.text, s: sharedWords(e.text, part) + (who.has(e.id) ? 1 : 0) + (chain.has(e.id) ? 1 : 0) + (PERSON.test(e.text) && ACTION.test(e.text) ? 1.5 : 0) - e.text.length / 200 }))
    .filter((/** @type {any} */ x) => x.s >= 3).sort((/** @type {any} */ a, /** @type {any} */ b) => b.s - a.s).slice(0, n).map((/** @type {any} */ x) => x.t);
}

/** One line for a part's note, in plain words for the brain. @param {{ code: string, params: Record<string, any>, text: string }} n */
export const noteLine = (n) => (/** @type {Record<string, () => string>} */ ({
  "doctor.cold": () => "The film does not open on its strongest moment.",
  "doctor.stake": () => "What was lost (lives, homes) comes too late.",
  "doctor.question": () => `No open question for ${n.params.seconds} seconds. Plant one near: "${n.text.slice(0, 90)}"`,
  "doctor.unanswered": () => `This question never gets a plain answer: "${n.text.slice(0, 110)}"`,
  "doctor.slow": () => `Nothing holds the viewer for ${n.params.seconds} seconds, starting at: "${n.text.slice(0, 90)}". Tighten it, and put a person, a consequence or a turn into it.`,
  "doctor.human": () => `No person for ${n.params.seconds} seconds.`,
  "doctor.noname": () => "No named person. Use one from SOURCES if there is one.",
  "doctor.picture": () => "The cause has no everyday picture. Give it one.",
  "doctor.turns": () => "The story runs straight on. Let one fact turn it.",
  "doctor.lesson": () => "It ends by announcing a lesson. End on a fact or an image.",
  "doctor.lastLine": () => "The last line is too long.",
  "doctor.filler": () => `Empty line: "${n.text.slice(0, 90)}"`,
  "doctor.long": () => `Too long for one breath: "${n.text.slice(0, 90)}"`,
})[n.code]?.() ?? n.code);

/**
 * One part through the free brain, guarded. A refused rewrite is asked once more with the reason, then the draft stands.
 * @param {{ brain: { call: (r: any) => Promise<{ text?: string }> }, text: string, parts: string[], index: number, topic: string, pack?: any }} o
 */
export async function doctorPart(o) {
  const d = doctorScript({ text: o.text, topic: o.topic });
  const part = o.parts[o.index];
  const mine = new Set(readLines(part).map((l) => l.text));
  const notes = d.notes.filter((n) => mine.has(n.text)).map(noteLine);
  const first = o.index === 0;
  const evidence = (o.pack?.evidence ?? []).map((/** @type {any} */ e) => e.text).join("\n");
  const ask = doctorRequest({ part, index: o.index, parts: o.parts.length, notes: [...new Set(notes)].slice(0, 8), before: first ? "" : readLines(o.parts[o.index - 1]).at(-1)?.text ?? "", after: readLines(o.parts[o.index + 1] ?? "").slice(0, 2).map((l) => l.text).join(" "), sources: sourceLinesFor(part, o.pack), topic: o.topic, opening: first && d.peak && d.score.coldOpen < 9 ? d.peak.text : "" });
  let why = "", calls = 0;
  for (let t = 0; t < 2; t += 1) {
    const res = await o.brain.call({ stage: "DOCTOR", system: [{ text: DOCTOR_SYSTEM, cache: true }], messages: [{ role: "user", content: [{ text: why ? `${ask}\n\nYour last try was refused: ${why}. Fix exactly that.` : ask }] }], maxTokens: 2600, effort: "low" });
    calls += 1;
    const raw = paragraphsOf(String(res?.text ?? "").replace(/^```\w*|```$/g, "").replace(/[\u2010\u2011]/g, "-").replace(/[\u202f\u00a0]/g, " ").replace(/\s*[—–]\s*/g, ", ")).join("\n\n");
    const after = tidyRewrite({ before: part, after: raw, rest: o.parts.filter((_, i) => i !== o.index).join("\n\n") }).text;
    const g = guardRewrite({ before: part, after, draft: o.text, evidence, max: first ? 1.5 : 1.35 });
    if (g.ok) return { text: after, changed: true, why: "", calls };
    why = g.why;
  }
  return { text: part, changed: false, why, calls };
}

/**
 * The whole treatment: code first, then the free brain part by part. The version kept is the one that scores best, so a
 * weak brain can only fail to help. A brain that stops leaves the parts it did not reach as code left them.
 * @param {{ text: string, topic?: string, pack?: any, brain?: any, log?: (s: string) => void, onPart?: (part: number, parts: number) => void }} o
 */
export async function doctorWithBrain(o) {
  const topic = String(o.topic ?? ""), before = doctorScript(o), code = improveByCode(o);
  const byCode = doctorScript({ text: code.text, topic });
  let best = { text: code.text, report: byCode, by: "code" }, stopped = "", calls = 0;
  /** @type {{ part: number, changed: boolean, why: string }[]} */
  const log = [];
  if (o.brain) {
    const parts = doctorParts(o.text), done = [...parts];
    for (let i = 0; i < parts.length && !stopped; i += 1) {
      o.onPart?.(i + 1, parts.length);
      try {
        const r = await doctorPart({ brain: o.brain, text: o.text, parts, index: i, topic, pack: o.pack });
        calls += r.calls;
        // A rewrite that does not make the whole script hold better is not worth his voice: the draft's own words stay.
        const trial = [...done]; trial[i] = r.text;
        const was = doctorScript({ text: done.join("\n\n"), topic }).total ?? 0, now = doctorScript({ text: trial.join("\n\n"), topic }).total ?? 0;
        const better = r.changed && now > was, why = r.changed ? (better ? "" : `no better (${was} to ${now})`) : r.why;
        if (better) done[i] = r.text;
        log.push({ part: i + 1, changed: better, why });
        o.log?.(`part ${i + 1}/${parts.length}: ${better ? `rewritten (${was} to ${now})` : `kept (${why})`}`);
      } catch (e) { stopped = String(/** @type {any} */ (e)?.message ?? e).slice(0, 160); }
    }
    best = bestVersion([{ text: done.join("\n\n"), by: "brain" }, { text: improveByCode({ text: done.join("\n\n"), topic }).text, by: "brain" }, { text: code.text, by: "code" }], topic);
  }
  return { before, after: best.report, text: best.text, by: best.by, changes: code.changes, parts: log, calls, stopped };
}

/** The brain behind an address that holds the key (the studio's /api/coach): the request goes out, the words come back, every guard runs here. @param {(ask: string) => Promise<string>} send */
export const brainThrough = (send) => ({ call: async (/** @type {any} */ r) => ({ text: await send(String(r.messages[0].content[0].text)) }) });

/** @param {{ text: string, by: string }[]} list @param {string} topic */
export function bestVersion(list, topic) {
  return list.map((x) => ({ ...x, report: doctorScript({ text: x.text, topic }) })).sort((a, b) => (b.report.total ?? 0) - (a.report.total ?? 0))[0];
}
