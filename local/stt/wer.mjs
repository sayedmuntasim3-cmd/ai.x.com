/**
 * Word error rate: how many words a transcription got wrong, against the words
 * that were really said. The reference is the text the narrator was given, so
 * the number measures the recogniser alone (the voice is the same for every
 * model, so the model is the only thing that differs).
 *
 * Words are compared case-insensitively and without punctuation, the usual way
 * speech-to-text is scored: "400,000" and "400000" are the same word, and a
 * full stop is not an error. Nothing else is forgiven — a missing word, an extra
 * word and a wrong word each count once.
 */

/** @param {string} text */
export function words(text) {
  return String(text ?? "")
    .toLowerCase()
    .replace(/[\u2018\u2019]/g, "'")
    .replace(/[^\p{L}\p{N}'\s]/gu, " ")
    .replace(/\s+/g, " ")
    .trim()
    .split(" ")
    .filter(Boolean);
}

/**
 * Levenshtein distance between two lists of words: the fewest insertions,
 * deletions and substitutions that turn one into the other.
 * @param {string[]} a @param {string[]} b
 */
export function editDistance(a, b) {
  const prev = new Array(b.length + 1);
  const cur = new Array(b.length + 1);
  for (let j = 0; j <= b.length; j += 1) prev[j] = j;
  for (let i = 1; i <= a.length; i += 1) {
    cur[0] = i;
    for (let j = 1; j <= b.length; j += 1) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      cur[j] = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + cost);
    }
    for (let j = 0; j <= b.length; j += 1) prev[j] = cur[j];
  }
  return prev[b.length];
}

/**
 * The word error rate of a transcription against the words that were said.
 * @param {string} reference the text the narrator was given
 * @param {string} heard the transcription
 * @returns {{ wer: number, errors: number, words: number, insertions: number, deletions: number, substitutions: number }}
 */
export function wordErrorRate(reference, heard) {
  const ref = words(reference);
  const got = words(heard);
  if (!ref.length) throw new Error("The reference text has no words to score against.");
  const errors = editDistance(ref, got);
  // The split of the distance into the three kinds of error, so a model's weakness is named.
  const counts = alignCounts(ref, got);
  return {
    wer: Math.round((errors / ref.length) * 1000) / 1000,
    errors,
    words: ref.length,
    insertions: counts.insertions,
    deletions: counts.deletions,
    substitutions: counts.substitutions,
  };
}

/**
 * The three kinds of edit behind the distance, from the same table.
 * @param {string[]} a @param {string[]} b
 */
export function alignCounts(a, b) {
  const d = Array.from({ length: a.length + 1 }, () => new Array(b.length + 1).fill(0));
  for (let i = 0; i <= a.length; i += 1) d[i][0] = i;
  for (let j = 0; j <= b.length; j += 1) d[0][j] = j;
  for (let i = 1; i <= a.length; i += 1) {
    for (let j = 1; j <= b.length; j += 1) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      d[i][j] = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + cost);
    }
  }
  let i = a.length, j = b.length;
  let insertions = 0, deletions = 0, substitutions = 0;
  while (i > 0 || j > 0) {
    const cost = i && j && a[i - 1] === b[j - 1] ? 0 : 1;
    if (i && j && d[i][j] === d[i - 1][j - 1] + cost) {
      if (cost) substitutions += 1;
      i -= 1; j -= 1;
    } else if (i && d[i][j] === d[i - 1][j] + 1) { deletions += 1; i -= 1; }
    else { insertions += 1; j -= 1; }
  }
  return { insertions, deletions, substitutions };
}

/**
 * A markdown table of a benchmark, the shape the PR and the docs show.
 * @param {{ model: string, wer: number, seconds: number, minutesOfAudio: number, errors: number, words: number }[]} rows
 * @param {{ pick?: string, reason?: string }} [o]
 */
export function benchTable(rows, o = {}) {
  const pct = (/** @type {number} */ n) => `${Math.round(n * 1000) / 10}%`;
  const lines = [
    "| model | word error rate | seconds for the clip | minutes per 40-minute voice | 40 min on a 2-core runner |",
    "|---|---|---|---|---|",
    ...rows.map((r) => {
      const rtf = r.minutesOfAudio ? r.seconds / (r.minutesOfAudio * 60) : 0;
      return `| ${r.model} | ${pct(r.wer)} (${r.errors}/${r.words}) | ${r.seconds.toFixed(1)} | ${(rtf * 40).toFixed(1)} | ${rtf * 40 <= 15 ? "inside 15 minutes" : "over 15 minutes"} |`;
    }),
  ];
  if (o.pick) lines.push("", `Chosen: **${o.pick}**${o.reason ? ` — ${o.reason}` : ""}.`);
  return lines.join("\n");
}
