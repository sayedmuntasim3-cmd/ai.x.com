/**
 * One spoken number that a transcriber wrote as two: "two thousand two hundred and nine" heard as "2,200 and nine"
 * (Whisper writes the round head in digits and the tail in words). Read apart, the Johnstown film (run 52797326835,
 * 30 Dec 2026) put "2,200 DEAD" on a thumbnail and lost a safety point on a "bare number", while the voice said 2,209.
 *
 * The join is made only when the tail fills the head's empty places: "2,200 and nine" -> 2,209, "1,000 and 50" -> 1,050,
 * "100 and twenty-five" -> 125. Two numbers that stand side by side stay apart: "between 200 and 300" (the tail does not
 * fit under the head), "in 1889 and 1890" (no empty place), "1900 and five" (a year), "2,200 and nine hundred" (the
 * tail is as big as the head's place), "1 and a half". The spoken words never change; only the written digits do.
 * Pure (browser + Node), no imports.
 */

const ONES = new Map(Object.entries({ one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10, eleven: 11, twelve: 12, thirteen: 13, fourteen: 14, fifteen: 15, sixteen: 16, seventeen: 17, eighteen: 18, nineteen: 19 }));
const TENS = new Map(Object.entries({ twenty: 20, thirty: 30, forty: 40, fifty: 50, sixty: 60, seventy: 70, eighty: 80, ninety: 90 }));
/** After the tail, a word that makes it a number of its own ("and 50 thousand", "and nine point five"). */
const GOES_ON = /^(?:hundred|thousand|million|billion|trillion|point|and|percent|%)$/i;

/** @param {string} t a token as written, punctuation and all */
const bare = (t) => String(t).toLowerCase().replace(/^[^\p{L}\p{N}$]+|[^\p{L}\p{N}%]+$/gu, "");
/** The token ends a clause, so no number runs across it. @param {string} t */
const ends = (t) => /[.,;:!?)"”]$/.test(String(t));

/**
 * The head a tail can complete: an integer of 100 or more with at least two zeros at its end, written as a count
 * ("2,200", "100", "$1,000"), never a four-digit year ("1900") or a decimal.
 * @param {string} t
 * @returns {{ value: number, place: number, prefix: string } | null}
 */
export function openHead(t) {
  const m = /^(\$?)(\d{1,3}(?:,\d{3})+|\d+)$/.exec(String(t));
  if (!m) return null;
  const digits = m[2].replace(/,/g, "");
  // "1900", "2000": four digits with no comma is how a transcriber writes a year.
  if (!m[2].includes(",") && digits.length === 4) return null;
  const value = Number(digits);
  if (!Number.isSafeInteger(value) || value < 100) return null;
  const zeros = /0*$/.exec(digits)?.[0].length ?? 0;
  if (zeros < 2) return null;
  return { value, place: 10 ** zeros, prefix: m[1] };
}

/**
 * The tail that follows "and": one integer in digits ("50"), or a run of number words ("nine", "twenty-five",
 * "twenty five", "three hundred", "three hundred and six"). Null when the words do not make a whole number.
 * @param {string[]} toks the tokens after "and" @returns {{ value: number, used: number } | null}
 */
export function tailValue(toks) {
  const first = String(toks[0] ?? "");
  if (/^\d+[.,;:!?)"”]?$/.test(first)) return { value: Number(first.replace(/\D/g, "")), used: 1 };
  const w = (/** @type {number} */ k) => bare(toks[k] ?? "");
  const small = (/** @type {number} */ k) => ONES.has(w(k)) && (ONES.get(w(k)) ?? 0) < 10;
  let value = 0, k = 0;
  // "three hundred", "three hundred and six"
  if (small(0) && w(1) === "hundred" && !ends(toks[0])) {
    value = (ONES.get(w(0)) ?? 0) * 100; k = 2;
    if (ends(toks[1])) return { value, used: k };
    if (w(2) === "and" && !ends(toks[2]) && (ONES.has(w(3)) || TENS.has(w(3).split("-")[0]))) k = 3;
    else return { value, used: k };
  }
  const parts = w(k).split("-");
  if (parts.length === 2 && TENS.has(parts[0]) && ONES.has(parts[1]) && (ONES.get(parts[1]) ?? 0) < 10) return { value: value + (TENS.get(parts[0]) ?? 0) + (ONES.get(parts[1]) ?? 0), used: k + 1 };
  if (TENS.has(w(k))) {
    value += TENS.get(w(k)) ?? 0;
    if (!ends(toks[k]) && small(k + 1)) return { value: value + (ONES.get(w(k + 1)) ?? 0), used: k + 2 };
    return { value, used: k + 1 };
  }
  if (ONES.has(w(k))) return { value: value + (ONES.get(w(k)) ?? 0), used: k + 1 };
  return value ? { value, used: k } : null;
}

/**
 * Where a run of tokens holds a number written as a head, "and" and a tail, the joined numbers: each with the index of
 * its first token, how many tokens it spans and the digits it reads as. Pure.
 * @param {string[]} tokens
 * @returns {{ at: number, span: number, value: number, text: string }[]}
 */
export function andJoins(tokens) {
  /** @type {{ at: number, span: number, value: number, text: string }[]} */
  const out = [];
  for (let i = 0; i + 2 < tokens.length; i += 1) {
    const head = openHead(tokens[i]);
    if (!head || String(tokens[i + 1]).toLowerCase() !== "and") continue;
    // "between 200 and 300", "from 1,000 and ...": a range names two numbers on purpose.
    if (/^(?:between|from)$/.test(bare(tokens[i - 1] ?? ""))) continue;
    const tail = tailValue(tokens.slice(i + 2));
    if (!tail || tail.value >= head.place) continue;
    const last = tokens[i + 1 + tail.used];
    const after = tokens[i + 2 + tail.used];
    if (!ends(last) && after !== undefined && GOES_ON.test(bare(after))) continue;
    const value = head.value + tail.value;
    const tailPunct = /[^\p{L}\p{N}%]*$/u.exec(String(last))?.[0] ?? "";
    out.push({ at: i, span: 2 + tail.used, value, text: `${head.prefix}${value >= 1000 ? value.toLocaleString("en-US") : String(value)}${tailPunct}` });
    i += 1 + tail.used;
  }
  return out;
}

/**
 * A text with its split numbers joined: "2,200 and nine people" -> "2,209 people". Everything else is left as written.
 * @param {string} text
 */
export function joinAndNumbers(text) {
  const s = String(text ?? "");
  if (!/\d/.test(s) || !/\band\b/i.test(s)) return s;
  const parts = s.split(/(\s+)/);
  const toks = [], where = [];
  for (let k = 0; k < parts.length; k += 1) if (parts[k] && !/^\s+$/.test(parts[k])) { toks.push(parts[k]); where.push(k); }
  const joins = andJoins(toks);
  if (!joins.length) return s;
  for (const j of joins.reverse()) {
    const from = where[j.at], to = where[j.at + j.span - 1];
    parts.splice(from, to - from + 1, j.text);
  }
  return parts.join("");
}
