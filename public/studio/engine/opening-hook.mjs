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
  const alive = (/** @type {typeof lines[number]} */ l) => Boolean(l.question || l.stake || (l.heat ?? 0) > 0 || DISASTER.test(l.text) || DANGER.test(l.text) || (l.person && !l.named) || personNames(l.text).some((n) => !NOT_A_PERSON.test(n)));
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
  const person = lines.find((l) => personNames(l.text).some((n) => !NOT_A_PERSON.test(n)));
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
const STRONG_DESIGN = new Set(["title", "kinetic-type", "quote"]);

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
  const hasSound = !!first && (Boolean(first.sound) || STRONG_DESIGN.has(first.type));
  const firstWords = scenes[0]?.narration ? (/** @type {any} */ (scenes[0]).words?.[0]?.start ?? scenes[0].start ?? 0) : (scenes[0]?.start ?? 0);
  const voiceStartsQuickly = firstWords < 1.5;

  // Event: the first scene's narration mentions an event (action verb or number).
  const firstNarration = String(scenes[0]?.narration ?? scenes[0]?.text ?? "").trim();
  const hasEvent = /\d/.test(firstNarration) || /\b(failed|crashed|exploded|collapsed|sank|died|broke|fell|struck|hit|blew|tore|split)\b/i.test(firstNarration);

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
  if (!strong) return { shotId: null, suggestion: "no strong shot found in the first 5 seconds; add a title or kinetic-type card at 0s" };
  if (strong.start <= 0.5) return { shotId: strong.id, suggestion: "opening is already strong" };
  return { shotId: strong.id, suggestion: `move shot ${strong.id} (${strong.type}) to 0s` };
}
