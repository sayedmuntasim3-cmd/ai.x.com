/**
 * What YouTube's Test & Compare taught (31 Dec 2026, lane T): the owner types which of a film's three thumbnails won, the category that won
 * gains a little and the ones that lost give a little. Few tests move little: a category's weight is its share of wins beyond the one in
 * three that chance gives, shrunk as if twelve undecided tests had been seen before, and never more than 0.8 of a point.
 * Pure (browser + Node). The record: engine/data/thumb-winners.json; the command: tools/thumb-winner.mjs.
 */

/** Tests of pure chance that every category starts with. */
export const PRIOR = 12;
/** The most a category may gain or lose, in points of ten. */
export const MOST = 0.8;

/**
 * @typedef {{ video: string, at?: string, categories: string[], winner: string | null, words?: string[] }} Test  `winner`: "A", "B", "C", or null when YouTube said there was none
 * @param {{ tests?: Test[] }} record @returns {Record<string, number>} points to add to a candidate of each category
 */
export function categoryWeights(record) {
  /** @type {Record<string, { won: number, shown: number }>} */
  const seen = {};
  for (const t of record?.tests ?? []) {
    const cats = t.categories ?? [], k = t.winner ? "ABC".indexOf(String(t.winner).toUpperCase()) : -1;
    // Three of one category teach nothing about categories.
    if (new Set(cats).size < 2) continue;
    for (const [i, c] of cats.entries()) {
      const s = (seen[c] ??= { won: 0, shown: 0 });
      s.shown += 1;
      s.won += k < 0 ? 1 / cats.length : i === k ? 1 : 0;
    }
  }
  return Object.fromEntries(Object.entries(seen).map(([c, s]) => [c, Math.round(Math.max(-MOST, Math.min(MOST, ((s.won + PRIOR / 3) / (s.shown + PRIOR) - 1 / 3) * 4)) * 100) / 100]));
}

/** Add or correct one film's result. @param {{ tests?: Test[] }} record @param {Test} test @returns {{ tests: Test[] }} */
export function recordTest(record, test) {
  if (!/^[\w-]{11}$/.test(String(test.video))) throw new Error(`"${test.video}" is no YouTube video id`);
  if (!Array.isArray(test.categories) || test.categories.length < 2 || test.categories.length > 3) throw new Error("two or three categories, in the order A, B, C");
  if (test.winner !== null && !"ABC".slice(0, test.categories.length).includes(String(test.winner).toUpperCase())) throw new Error(`the winner is A${test.categories.length > 1 ? ", B" : ""}${test.categories.length > 2 ? ", C" : ""} or none`);
  return { ...record, tests: [...(record?.tests ?? []).filter((t) => t.video !== test.video), { ...test, winner: test.winner === null ? null : String(test.winner).toUpperCase() }] };
}
