/**
 * Opening hook: the first 3 seconds of the film must have a strong visual,
 * an event and sound. No long intro, no logo, no silence. This module checks
 * the opening and suggests fixes.
 *
 * Pure: takes the shot plan and voice scenes, checks the first 3 seconds,
 * and reports problems.
 */

/** A shot counts as a strong opening visual. */
const STRONG_OPEN = new Set(["live-video", "archival-video", "photo-2.5D", "photo-designed", "title", "kinetic-type"]);

/** A designed moment in the first 3 seconds is a strong hook. */
// A designed visual is not sound. Planned cues and timed speech are separate evidence.
import { opensLoop } from "./open-loops.mjs";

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
