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
