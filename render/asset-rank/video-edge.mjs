/**
 * Box 9 (BIG-17 Part 3): the video bonus is measured, not felt. Given labelled shots (the best still's total, the best
 * clip's total, and whether the clip really matches the line: "kind matches" and a match score at least the still's),
 * the smallest bonus at which every matching clip wins, and the price of that bonus (non-matching clips that would win).
 * rerank.mjs keeps VIDEO_EDGE = 0.5 until a measurement on the 40 labelled shots (docs/voices lines + their pictures)
 * says otherwise; this function is that measurement. Pure.
 * @param {{ still: number, video: number, videoMatches: boolean }[]} rows
 * @param {{ step?: number, max?: number }} [o]
 * @returns {{ rows: number, matching: number, bonus: number | null, matchingWon: number, wrongWon: number, table: { bonus: number, matchingWon: number, wrongWon: number }[] }}
 */
export function chooseVideoEdge(rows, o = {}) {
  const step = o.step ?? 0.05, max = o.max ?? 1.5;
  const matching = rows.filter((r) => r.videoMatches);
  const table = [];
  /** @type {number | null} */
  let bonus = null;
  for (let b = 0; b <= max + 1e-9; b += step) {
    const bb = Math.round(b * 100) / 100;
    const matchingWon = matching.filter((r) => r.video + bb >= r.still).length;
    const wrongWon = rows.filter((r) => !r.videoMatches && r.video + bb >= r.still).length;
    table.push({ bonus: bb, matchingWon, wrongWon });
    if (bonus === null && matching.length && matchingWon === matching.length) bonus = bb;
  }
  const at = table.find((t) => t.bonus === bonus) ?? table[table.length - 1];
  return { rows: rows.length, matching: matching.length, bonus, matchingWon: at.matchingWon, wrongWon: at.wrongWon, table };
}
