/**
 * Self-check pass (Part 2): "list what in your answer is not in the transcript".
 *
 * Pure helpers for extracting candidate facts (names, numbers) and checking presence.
 */

/** Extract candidate proper nouns / names (capitalised words of length >= 3). */
/** @param {any} [text] */
export function extractNames(text = "") {
  const out = new Set();
  const re = /\b[A-Z][a-zA-Z]{2,}\b/g;
  let m;
  while ((m = re.exec(String(text ?? ""))) !== null) out.add(m[0]);
  return [...out];
}

/** Extract candidate numbers (integers and decimals, with optional commas). */
/** @param {any} [text] */
export function extractNumbers(text = "") {
  const out = new Set();
  const re = /\b\d{1,3}(?:,\d{3})*(?:\.\d+)?\b/g;
  let m;
  while ((m = re.exec(String(text ?? ""))) !== null) out.add(m[0].replace(/,/g, ""));
  return [...out];
}

/**
 * Check which names/numbers in `answer` are absent from `transcript`.
 * @param {string} answer
 * @param {string} transcript
 * @returns {{ names: string[], numbers: string[], invented: string[] }}
 */
export function selfCheck(answer, transcript) {
  const t = String(transcript ?? "");
  const tLower = t.toLowerCase();
  const names = extractNames(answer);
  const numbers = extractNumbers(answer);
  const inventedNames = names.filter((n) => !tLower.includes(n.toLowerCase()));
  const inventedNumbers = numbers.filter((n) => !t.includes(n) && !t.includes(n.replace(/,/g, "")));
  return { names: inventedNames, numbers: inventedNumbers, invented: [...inventedNames, ...inventedNumbers] };
}

/**
 * Build a self-check prompt instruction.
 * @param {string} transcript
 * @returns {string}
 */
export function selfCheckInstruction(transcript) {
  return `After answering, list every name, number or fact in your answer that is NOT present in this transcript: "${String(transcript).slice(0, 500)}". If none, reply "none".`;
}

export default { extractNames, extractNumbers, selfCheck, selfCheckInstruction };
