/**
 * Majority vote over multiple answers (Part 2).
 * Used on the hook and the picture choice: run the model twice, keep the answer that agrees.
 */

/**
 * Majority vote over a list of parsed answers (objects). Returns the answer that appears most often
 * (by JSON equality) plus the agreement count.
 * @param {any[]} answers
 * @returns {{ winner: any, count: number, total: number, agreed: boolean }}
 */
export function majorityVote(answers) {
  const list = Array.isArray(answers) ? answers : [];
  if (!list.length) return { winner: null, count: 0, total: 0, agreed: false };
  const counts = new Map();
  for (const a of list) {
    const key = JSON.stringify(a);
    counts.set(key, (counts.get(key) ?? 0) + 1);
  }
  let bestKey = null; let bestCount = 0;
  for (const [k, c] of counts) {
    if (c > bestCount) { bestCount = c; bestKey = k; }
  }
  const winner = bestKey == null ? null : JSON.parse(bestKey);
  return { winner, count: bestCount, total: list.length, agreed: bestCount > list.length / 2 };
}

/**
 * Majority vote over scalar strings (e.g. a chosen picture id).
 * @param {string[]} answers
 * @returns {{ winner: string|null, count: number, total: number, agreed: boolean }}
 */
export function majorityVoteStrings(answers) {
  const list = Array.isArray(answers) ? answers.filter((x) => typeof x === "string") : [];
  if (!list.length) return { winner: null, count: 0, total: 0, agreed: false };
  const counts = new Map();
  for (const a of list) counts.set(a, (counts.get(a) ?? 0) + 1);
  let best = null; let bestCount = 0;
  for (const [k, c] of counts) if (c > bestCount) { bestCount = c; best = k; }
  return { winner: best, count: bestCount, total: list.length, agreed: bestCount > list.length / 2 };
}

export default { majorityVote, majorityVoteStrings };
