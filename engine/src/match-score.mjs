/**
 * Box 5 (BIG-13 Part 3): the picture-to-voice match score. Every shot is measured on three things:
 *   - similarity: OpenCLIP similarity of the picture to the sentence said (render/asset-rank/rank.py; typical 0.15-0.35);
 *   - namesEvent: the picture's own record names the event or the line (bankTrusted, recordTrusted, or its title shares a
 *     distinctive word of the line);
 *   - kindFit: the picture is a real picture of the kind the shot asked for (a held loop or a missing pick never fits).
 * A placed pick keeps its kind in `kind` (rerank.mjs deletes mediaType), so a video pick is read as video from either.
 * A shot "shows its words" when kindFit and (namesEvent or similarity >= SIM_SHOWS). The film passes the release gate
 * only at MATCH_FLOOR percent or more of its shots. Pure.
 */

/** OpenCLIP similarity at or above which a real picture of the right kind counts as showing the line. */
export const SIM_SHOWS = 0.22;
/** Percent of shots that must show their words before a film is released. */
export const MATCH_FLOOR = 90;

/**
 * @param {{ pick: any, held?: boolean, similarity: number | null, namesLine: boolean | null, wantKind?: string, trusted?: boolean }} x
 * @returns {{ similarity: number | null, namesEvent: boolean, kindFit: boolean, shows: boolean }}
 */
export function scoreShot(x) {
  const pick = x.pick ?? null;
  const kindFit = Boolean(pick) && !x.held && (!x.wantKind || (x.wantKind === "video") === (String(pick?.mediaType ?? pick?.kind ?? "image") === "video"));
  const namesEvent = Boolean(pick) && (x.trusted === true || pick?.bankTrusted === true || x.namesLine === true);
  const sim = typeof x.similarity === "number" ? x.similarity : null;
  return { similarity: sim, namesEvent, kindFit, shows: kindFit && (namesEvent || (sim ?? 0) >= SIM_SHOWS) };
}

/**
 * @param {{ shows: boolean, held?: boolean, id?: string, score?: number }[]} rows
 * @returns {{ shots: number, matched: number, held: number, share: number, floor: number, ok: boolean, worst5: string[] }}
 */
export function summariseMatch(rows) {
  const shots = rows.length;
  const matched = rows.filter((r) => r.shows).length;
  const share = shots ? Math.round((matched / shots) * 1000) / 10 : 0;
  const worst5 = [...rows].sort((a, b) => (a.score ?? 0) - (b.score ?? 0)).slice(0, 5).map((r) => String(r.id ?? ""));
  return { shots, matched, held: rows.filter((r) => r.held).length, share, floor: MATCH_FLOOR, ok: shots > 0 && share >= MATCH_FLOOR, worst5 };
}

/** At most this share of a film's shots may change a real picture of something else for a labelled drawing of the line. */
export const REDRAW_SHARE = 0.12;

/**
 * The shots whose real picture shows something else than their line (film 51534959760: bird kennels under "a troubled record on safety"),
 * worst first: there a labelled drawing of what is said may stand in. A line that states a fact keeps what it has, and so does an empty line. Pure.
 * @param {{ index: number, line: string, shows: boolean, similarity: number | null, fact: boolean }[]} rows @param {number} shots how many shots the film has
 */
export function shotsToRedraw(rows, shots) {
  return rows.filter((r) => !r.shows && !r.fact && String(r.line ?? "").trim())
    .sort((a, b) => (a.similarity ?? 0) - (b.similarity ?? 0))
    .slice(0, Math.floor(shots * REDRAW_SHARE)).map((r) => r.index);
}

/** The judges' "yes" that counts as "this picture shows its line" (refusal is far lower: frame-judge-two.mjs JUDGE_UNDER). */
export const SURE_SHOWS = 0.5;

/**
 * The same question asked of the film as it plays: of the pictures on screen, how many did the judges say yes to for their own line.
 * match-score.json is written when the pictures are picked; in the Hyatt film (run 52975478289) 60 of 65 shots had no pick yet and took
 * a bank picture later, so "4 of 65 shown pictures" spoke of pictures nobody saw. A picture without a verdict counts as no.
 * With under 80 % judged the reading says "too few judged" and still counts every unseen picture as no, so it can hold a film back and never lets
 * one pass; before, the plan's word match stood in for the screen (run 53097949687: 26 of 37 judged, "17 %"). Null when no judge looked at all. Pure.
 * @param {any} timeline @returns {{ shots: number, matched: number, refused: number, unseen: number, few: boolean, share: number, showsLine: number, onlyTopic: number } | null}
 */
export function shownMatch(timeline) {
  const shown = (timeline?.video ?? []).filter((/** @type {any} */ v) => v?.url && v.type !== "card" && !v.graphic);
  const judged = shown.filter((/** @type {any} */ v) => typeof v.eyes?.sure === "number");
  if (!judged.length) return null;
  const matched = judged.filter((/** @type {any} */ v) => v.eyes.fits !== false && v.eyes.sure >= SURE_SHOWS).length;
  return { shots: shown.length, matched, unseen: shown.length - judged.length, few: judged.length < 0.8 * shown.length, refused: judged.filter((/** @type {any} */ v) => v.eyes.fits === false).length, share: Math.round((matched / shown.length) * 1000) / 10,
    // The second question, apart: passed pictures that show the line itself, and those that show only the story.
    showsLine: judged.filter((/** @type {any} */ v) => v.eyes.shows === true).length, onlyTopic: judged.filter((/** @type {any} */ v) => v.eyes.shows === false).length };
}
