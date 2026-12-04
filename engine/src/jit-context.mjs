/**
 * Just-in-time context: a card (diagram, quote, document, timeline) must
 * appear on screen when the voice mentions its subject, not before and not
 * after. Showing it early spoils the reveal; showing it late wastes the
 * moment. This module checks the alignment.
 *
 * Pure: takes the shot plan and the voice scenes, checks each designed
 * card's timing against the narration, and reports misalignments.
 */

/** Designed card types that carry a subject from the voice. */
const CARD_TYPES = new Set(["title", "kinetic-type", "quote", "document", "timeline", "diagram"]);

/**
 * Normalise a string for comparison (lowercase, strip punctuation).
 * @param {string} s
 */
const norm = (s) => String(s ?? "").toLowerCase().replace(/[^a-z0-9\s]/g, "").replace(/\s+/g, " ").trim();

/**
 * Find the earliest time a subject phrase appears in the voice.
 * @param {string} subject @param {{ start: number, end: number, narration?: string, text?: string }[]} scenes
 * @returns {number | null}
 */
export function subjectSpokenAt(subject, scenes) {
  return subjectSpokenIn(subject, scenes)?.start ?? null;
}

/**
 * The scene (start and end) in which the voice first names a subject. A scene may run 20 s, so a card is on
 * time anywhere inside it, not only at its first second.
 * @param {string} subject @param {{ start: number, end: number, narration?: string, text?: string }[]} scenes
 * @returns {{ start: number, end: number } | null}
 */
export function subjectSpokenIn(subject, scenes) {
  const s = norm(subject);
  if (!s) return null;
  const words = s.split(" ").filter((w) => w.length > 2);
  if (!words.length) return null;
  const at = (/** @type {any} */ sc) => ({ start: Number(sc.start ?? 0), end: Number(sc.end ?? sc.start ?? 0) });
  for (const sc of scenes ?? []) {
    const text = norm(sc.narration ?? sc.text ?? "");
    if (words.every((w) => text.includes(w))) return at(sc);
    // Partial match: at least half the words.
    const hits = words.filter((w) => text.includes(w)).length;
    if (hits >= Math.ceil(words.length / 2) && hits >= 1) return at(sc);
  }
  return null;
}

/**
 * Check each designed card's timing against the narration.
 * A card is "just in time" when its start is within a tolerance of when
 * the voice first mentions its subject.
 *
 * @param {{ shots?: { id: string, type: string, subject?: string, start: number, end: number, scene: string }[], scenes?: { sc?: string, start: number, end: number, narration?: string, text?: string }[] }} [o]
 * @param {{ tolerance?: number }} [opts]
 * @returns {{ cards: { shotId: string, type: string, subject: string, cardStart: number, spokenAt: number | null, delta: number | null, inTime: boolean }[], inTimeCount: number, totalCount: number, problems: string[] }}
 */
export function checkJit(o = {}, opts = {}) {
  const tolerance = opts.tolerance ?? 3;
  const shots = Array.isArray(o.shots) ? o.shots : [];
  const scenes = Array.isArray(o.scenes) ? o.scenes : [];
  const cards = [];
  const problems = [];

  for (const sh of shots) {
    if (!CARD_TYPES.has(sh.type)) continue;
    const subject = String(sh.subject ?? "").replace(/^[""]|[""]$/g, "").trim();
    if (!subject) continue;
    const said = subjectSpokenIn(subject, scenes);
    const spokenAt = said ? said.start : null;
    // Zero inside the scene that names the subject, else the distance to its nearest edge.
    const delta = said ? Math.round((sh.start < said.start ? sh.start - said.start : sh.start > said.end ? sh.start - said.end : 0) * 10) / 10 : null;
    const inTime = delta !== null && Math.abs(delta) <= tolerance;
    cards.push({
      shotId: sh.id,
      type: sh.type,
      subject: subject.slice(0, 80),
      cardStart: sh.start,
      spokenAt,
      delta,
      inTime,
    });
    if (spokenAt === null) {
      problems.push(`${sh.id}: subject "${subject.slice(0, 40)}" not found in narration`);
    } else if (!inTime) {
      problems.push(`${sh.id}: card at ${sh.start}s, subject spoken at ${spokenAt}s (delta ${delta}s, tolerance ${tolerance}s)`);
    }
  }

  return {
    cards,
    inTimeCount: cards.filter((c) => c.inTime).length,
    totalCount: cards.length,
    problems,
  };
}

/**
 * Suggest a better start time for a misaligned card.
 * @param {{ shotId: string, spokenAt: number | null, cardStart: number }} card
 * @returns {number | null}
 */
export function suggestStart(card) {
  if (card.spokenAt === null) return null;
  return Math.round(card.spokenAt * 10) / 10;
}
