/**
 * What stands in when a shot's picture cannot be downloaded.
 *
 * Two real films left a black frame there: the Apollo film of 28 Nov 2026 (3.5 s of black at 15.1 s, a
 * title still taken from a clip's first frame) and the self-test film of 29 Nov (shot `SC0008-1`, a
 * `.jpg` planned as a clip, `clipsFailed: 1`). The renderer drew its dark ground with no words on it.
 * A failed shot now keeps its place on the house paper card (a quoted line of its brief, or the title):
 * the film is never black, and no planner code (R1, R3, card type) ever reaches the screen.
 *
 * The decision is a pure function so it can be tested without ffmpeg (render/fallback-card.test.mjs).
 */

/**
 * @param {{ text?: string, brief?: string, title?: string, style?: string }} v a timeline shot
 * @returns {{ text: string, style: "paper" | string }} the stand-in card's words and look
 */
export function standInCard(v) {
  const spoken = String(v?.text ?? "").trim();
  if (spoken) return { text: spoken, style: v?.style ?? "plain" };
  // A brief is the planner's note, never words for the viewer: Deepwater (run 47253377273) showed
  // "R1 kinetic-type card ..." and "R3 work, 2010" on screen. Only a quoted line in it (a card's own
  // words) is shown; otherwise the title, otherwise a quiet paper card with no words.
  const quoted = /["“]([^"”]{3,140})["”]/.exec(String(v?.brief ?? ""))?.[1]?.trim() ?? "";
  const words = quoted || String(v?.title ?? "").trim();
  return { text: words, style: "paper" };
}

/**
 * Apply the stand-in to a shot in place: a failed download leaves a paper card with the shot's brief.
 * @param {{ text?: string, brief?: string, title?: string, style?: string }} v @returns {void}
 */
export function applyStandInCard(v) {
  const card = standInCard(v);
  v.text = card.text;
  v.style = card.style;
}
