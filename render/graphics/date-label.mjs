// The words on a date plate, taken only from the sentence that says the date (never from the end of the sentence before it).
// Every 23-minute Teton film of 20-21 Dec 2026 showed "THOUGHT. THEN IN THE ROCK SHOWED / 1973" for the line "Then, in 1973,
// the rock showed its hand.": the caption line was cut at eight words, across two sentences.

const LEAD = /^(?:(?:and|but|so|then|now|later|finally|by then|that|when)\b[\s,]*)+/i;
const DANGLING = /(?:\s+(?:the|a|an|of|to|in|on|at|by|for|from|with|and|or|but|that|its|their|his|her|was|were|had|as|into|about|over|under|than|\$?\d[\d,.]*))+$/i;
const ABBR = /\b(?:St|Dr|Mr|Mrs|Mt|No|Jr|U\.S|[A-Z])$/;

/**
 * @param {string} said the words over the shot @param {string} date the date exactly as they write it
 * @param {number} [max] words
 * @returns {string} "the rock showed its hand"; "" when the sentence says nothing beside its date
 */
export function dateLabel(said, date, max = 8) {
  const t = String(said ?? "").replace(/\s+/g, " ").trim();
  const at = t.indexOf(date);
  if (!date || at < 0) return "";
  const before = t.slice(0, at), after = t.slice(at + date.length);
  // The date's own sentence. A point inside a number or an initial ("St. Francis", "3.5") ends nothing.
  const starts = [...before.matchAll(/[.!?;]["”’)]?\s+(?=["“‘(]?[A-Z0-9])/g)].filter((m) => !ABBR.test(before.slice(0, m.index)));
  const from = starts.length ? Number(starts.at(-1)?.index) + String(starts.at(-1)?.[0]).length : 0;
  const stop = [...after.matchAll(/[.!?;]["”’)]?(?=\s|$)/g)].find((m) => !ABBR.test(after.slice(0, m.index)));
  const tidy = (/** @type {string} */ s) => s.replace(/[·—–]+/g, " ").replace(/\s+/g, " ").replace(/^[\s,:;.-]+|[\s,:;.!?-]+$/g, "").replace(LEAD, "").trim();
  // The date's own little words ("in", "on the morning of") leave with it.
  const head = tidy(before.slice(from).replace(/(?:^|[\s,]+)(?:(?:early|late|mid)\s+)?(?:in|on|by|since|until|till|from|during|of|around|about|before|after|for)?(?:\s+(?:early|late|mid|the year|the summer of|the spring of|the winter of))?\s*$/i, ""));
  const tail = tidy(after.slice(0, stop ? stop.index : after.length));
  const words = `${head} ${tail}`.trim().split(" ").filter(Boolean);
  return words.length <= max ? words.join(" ") : words.slice(0, max).join(" ").replace(/[,;:]+$/, "").replace(DANGLING, "");
}
