/**
 * Opening hook: the first 3 seconds of the film must have a strong visual,
 * an event and sound. No long intro, no logo, no silence. This module checks
 * the opening and suggests fixes.
 *
 * Pure: takes the shot plan and voice scenes, checks the first 3 seconds,
 * and reports problems.
 *
 * It also holds the opening rules of docs/research/YOUTUBE-RULES.md sections 4 and 13 (25-26 Dec), one place for
 * the script check before a voice is made (local/script-check.mjs) and the finished film's critic (render/critic.mjs):
 * one question by 20 s, a named person by 60 s, and never more than 15 s of lecture (no person, danger or clock) in
 * the first two minutes.
 */
import { classifySentence, personNames } from "./script-doctor.mjs";
import { DISASTER } from "./retention-planner.mjs";

/**
 * The opening rules from docs/research/YOUTUBE-RULES.md sections 4, 5 and 13 (25 Dec): the average viewer of the
 * channel's first upload left at the end of a 35-second lecture that came before any question. Seconds.
 */
export const OPENING = Object.freeze({ questionBy: 20, personBy: 60, lectureMax: 15, watch: 120 });
const DANGER = /\b(?:holes?|digging|shook|shak\w+|warn\w*|menace|threat\w*|danger\w*|leak\w*|crack\w*|kill\w*|could fall|wash(?:ed)? away|disappear\w*)\b/i;
/** Two capitals that are no person: a sentence's first word, a month, a place, the event's own name. */
const NOT_A_PERSON = /^(?:In|On|At|By|From|So|Then|And|But|The|Near|For|When|After|Before)\b|\b(?:January|February|March|April|May|June|July|August|September|October|November|December|Flood|Horizon|Orleans|Rouge|Angeles|Francisquito|Company|Club|Nevada)\b/;
const DRY = /\b(?:feet|foot|miles?|tons?|acres?|yards?|meters?)\b[^.?!]{0,20}\b(?:tall|high|long|wide|deep|thick)\b/i;
const CHEAP = /\b(?:furthermore|in conclusion|catastrophic\w*|delv(?:e|es|ing)|testament to|crucial\w*|it is worth noting|unprecedented|in this (?:video|film)|welcome back|(?:like and )?subscribe)\b/gi;

/**
 * The opening rules on a script's own lines (each with `at`, `end`, `text` and the doctor's flags).
 * @param {{ at: number, end: number, text: string, question?: boolean, stake?: boolean, heat?: number, person?: boolean, named?: boolean }[]} lines
 */
export function openingRules(lines) {
  // Two capitalized words are not proof of a person. In the current Hyatt
  // script, "at the Hyatt Regency in Kansas City" previously counted a hotel
  // at 0s as the first person, hiding the real engineer's arrival at 26.7s
  // on its estimated script clock.
  const namedPerson = (/** @type {string} */ text) => personNames(text).some(n => {
    if(NOT_A_PERSON.test(n))return false;
    const i=text.indexOf(n),before=text.slice(0,i),after=text.slice(i+n.length);
    const venue= /\b(?:at|in|inside|outside|near|from|across)\s+(?:the\s+)?$/i.test(before) &&
      (/\b(?:Regency|Hotel|Center|Centre|Arena|Plaza|Station|Terminal|Museum|Hall|Palace|Theatre|Theater)\b/.test(n)||/^\s+(?:in|at|on|near)\b/i.test(after));
    return !venue;
  });
  const alive = (/** @type {typeof lines[number]} */ l) => Boolean(l.question || l.stake ||
    (l.heat ?? 0) > 0 || DISASTER.test(l.text) || DANGER.test(l.text) ||
    (l.person && !l.named) || namedPerson(l.text));
  let lecture = { seconds: 0, from: 0 }, from = -1, row = 0, inRow = null;
  for (const l of lines.filter((x) => x.at < OPENING.watch)) {
    if (alive(l)) from = -1;
    else {
      if (from < 0) from = l.at;
      if (l.end - from > lecture.seconds) lecture = { seconds: l.end - from, from };
    }
    row = l.question ? row + 1 : 0;
    if (row >= 3 && inRow === null) inRow = l.at;
  }
  const person = lines.find((l) => namedPerson(l.text));
  return {
    questionAt: lines.find((l) => l.question)?.at ?? null,
    personAt: person?.at ?? null,
    lecture: { seconds: Math.round(lecture.seconds), from: Math.round(lecture.from) },
    questionsInRow: inRow,
    dry: lines.filter((l) => l.at < OPENING.personBy && DRY.test(l.text) && !l.stake && !DISASTER.test(l.text) && !DANGER.test(l.text)).map((l) => ({ at: l.at, line: l.text })),
    cheap: lines.flatMap((l) => (l.text.match(CHEAP) ?? []).map((word) => ({ word: word.toLowerCase(), at: l.at }))),
  };
}

/** The opening rules on spoken sentences with real times (a film's captions): classify each, then measure. @param {{ at: number, end: number, text: string }[]} sentences */
export function openingRulesOfSentences(sentences) {
  return openingRules(sentences.map((s) => ({ ...s, ...classifySentence(s.text) })));
}

/** A shot counts as a strong opening visual. */
const STRONG_OPEN = new Set(["live-video", "archival-video", "photo-2.5D", "photo-designed", "title", "kinetic-type"]);

/** A designed moment in the first 3 seconds is a strong hook. */
// A designed visual is not sound. Planned cues and timed speech are separate evidence.
import { opensLoop } from "./open-loops.mjs";

// Human relevance is a concrete story beat, not a mandatory disaster motif.
// These patterns are deliberately conservative; they recognize explicit action
// in a danger context rather than claiming any number of people is at risk.
const HUMAN_EVENT = /\b(?:escaped (?:by|from|through|into)|jumped (?:from|into|off|overboard)|pulled (?:him|her|them|people|workers) (?:out|free|to safety)|carried (?:him|her|them|people|workers) to safety)\b/gi;
const HUMAN_AT_RISK = /\b(?:survivors?|crew|workers?|people|passengers?|rescuers?|men|women|children|families|residents)\b/i;
const DANGER_CONTEXT = /\b(?:burning|fire|smoke|water|sea|lifeboats?|rafts?|trapped|rubble|flood|collapsed|explosion|danger|safety)\b/i;
const NEGATED_OR_UNCERTAIN = /\b(?:if|could|would|might|may|should|possible|possibly|perhaps|maybe|imagine|suppose)\b/i;
/** Return source-text matches for direct human risk actions. No asserted story is invented. @param {string} text */
export function humanRiskEvents(text) {
  const s = String(text ?? "");
  if (!HUMAN_AT_RISK.test(s) || !DANGER_CONTEXT.test(s) || NEGATED_OR_UNCERTAIN.test(s)) return [];
  const negative = /\b(?:never|not(?!\s+only\b)|no longer|(?:did|does|do|had|has|have|was|were|could|would|can)n['’]t)\b(?:\s+[\w'’-]+){0,2}\s*$/i;
  return [...s.matchAll(new RegExp(HUMAN_EVENT.source, "gi"))].filter((m) => !negative.test(s.slice(0, m.index)));
}

/** Existing near-loss question cue shared by the source teaser and voice coach.
 * This is a concrete physical threat, not a human casualty or a verified
 * disaster claim. A deictic question needs a spoken referent in context.
 * @param {string} text */
export const physicalThreatCue = (text) => /\b(?:nearly (?:wash(?:ed)? away|fall|fell|collaps\w*|fail\w*|break|broke|sink|sank|explode\w*|give way|gave way)|(?:why|how)\b.{0,90}\b(?:collapsed|failed|washed away|gave way|sank|ruptured|exploded))\b/i.test(text);
/** @param {string} text */
export const namesPhysicalReferent = (text) => /\b(?:structure|dam|bridge|building|wall|levee|gate|rig|platform|ship|vessel|tower|foundation|tunnel|reactor|barrier|embankment|support)\b/i.test(text);

/** A conservative narrative cue, not a verified claim, title payment or viewer retention.
 * Accept a specific action, discovered contrast, meaningful quantity, or concrete
 * curiosity question. Applies to nature, science, history, human stories and engineering.
 * @param {string} text
 * @returns {"question"|"action"|"contrast"|"quantity"|null}
 */
export function openingStorySignal(text) {
  const t = String(text ?? "").replace(/\s+/g, " ").trim();
  if (!t || /^(?:welcome|hello everyone|in this (?:video|episode|film|documentary)|today we (?:look|explore|tell))/i.test(t)) return null;
  // Do not count a generic question like "Did you know?" as a meaningful hook.
  if (opensLoop(t) && t.split(/\s+/).length >= 5 && !/^(?:did you know|have you ever wondered|what happens next)\s*[?!.]*$/i.test(t)) return "question";
  if (/\b(?:failed|crashed|exploded|collapsed|sank|died|broke|fell|struck|hit|blew|tore|split|discovered|found|revealed|escaped|survived|vanished|crossed|invented|built|changed|transformed|outlived|returned|recovered|left|gained|lost|saved|adapted|migrated|evolved|began|ended|opened|closed|launched|grew|shrank)\b/i.test(t) && t.split(/\s+/).length >= 4) return "action";
  if (/\b(?:but|yet|instead|whereas|until|unlike|despite)\b/i.test(t) && t.split(/\s+/).length >= 6) return "contrast";
  if (/\b(?:\d[\d,.]*|one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve|twenty|thirty|forty|fifty|sixty|seventy|eighty|ninety|hundreds?|thousands?|millions?|billions?)\s+(?:(?:hundred|thousand|million|billion)\s+)?(?:people|workers|species|animals|years|days|hours|minutes|seconds|miles|kilometers|kilometres|meters|metres|feet|tons|tonnes|percent|dollars|euros|degrees)\b/i.test(t) || /(?:\d\s*%|\$\s*\d)/.test(t)) return "quantity";
  return null;
}

/**
 * Check the opening hook: first 3 seconds.
 * @param {{ shots?: { id: string, type: string, subject?: string, start: number, end: number, sound?: string }[], scenes?: { start: number, end: number, narration?: string, text?: string, words?: { start: number }[] }[] }} [o]
 * @returns {{ ok: boolean, firstShot: { id: string, type: string, seconds: number } | null, visualBeat: boolean, hasSound: boolean, hasEvent: boolean, problems: string[] }}
 */
export function checkOpening(o = {}) {
  const shots = Array.isArray(o.shots) ? o.shots : [];
  const scenes = Array.isArray(o.scenes) ? o.scenes : [];
  const problems = [];

  // First shot.
  const sorted = [...shots].sort((a, b) => a.start - b.start);
  const first = sorted[0] ?? null;
  const firstShot = first ? { id: first.id, type: first.type, seconds: Math.round((first.end - first.start) * 10) / 10 } : null;

  // Visual beat: first shot is a strong type and starts at 0.
  const visualBeat = !!first && first.start <= 0.5 && STRONG_OPEN.has(first.type);

  // Sound: first shot has a sound cue, or the voice starts within 1.5s.
  const hasSound = !!first && Boolean(first.sound);
  const firstScene = [...scenes].sort((a, b) => a.start - b.start)[0];
  const speech = String(firstScene?.narration ?? firstScene?.text ?? "").trim();
  const firstWords = firstScene?.words?.length ? firstScene.words[0].start : firstScene?.start;
  const voiceStartsQuickly = Boolean(speech) && typeof firstWords === "number" && Number.isFinite(firstWords) && firstWords >= 0 && firstWords < 1.5;

  // Event: the first scene's narration mentions an event (action verb or number).
  // This is a first-scene text proxy; without word text/timing don't claim a rendered event.
  const hasEvent = Boolean(openingStorySignal(speech));

  if (!first) problems.push("no shots planned");
  if (first && first.start > 0.5) problems.push(`first shot starts at ${first.start}s, should start at 0`);
  if (!visualBeat) problems.push(`first shot type "${first?.type}" is not a strong opening visual`);
  if (!hasSound && !voiceStartsQuickly) problems.push("no sound cue in the first 3 seconds");
  if (!hasEvent) problems.push("first scene has no event or number");

  return {
    ok: problems.length === 0,
    firstShot,
    visualBeat,
    hasSound: hasSound || voiceStartsQuickly,
    hasEvent,
    problems,
  };
}

/**
 * Suggest an improved opening: move the first strong shot to position 0.
 * @param {{ shots?: { id: string, type: string, start: number, end: number }[] }} [o]
 * @returns {{ shotId: string | null, suggestion: string }}
 */
export function suggestOpening(o = {}) {
  const shots = Array.isArray(o.shots) ? o.shots : [];
  const strong = shots.find((s) => STRONG_OPEN.has(s.type) && s.start <= 5);
  if (!strong) return { shotId: null, suggestion: "no strong shot found in the first 5 seconds; use a relevant evidenced visual at 0s, or a clearly labelled designed explanation when no authentic visual exists" };
  if (strong.start <= 0.5) return { shotId: strong.id, suggestion: "opening is already strong" };
  return { shotId: strong.id, suggestion: `move shot ${strong.id} (${strong.type}) to 0s` };
}
