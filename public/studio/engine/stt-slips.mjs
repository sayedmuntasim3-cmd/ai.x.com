/**
 * Speech-to-text slips: a word the topic's own research never uses, one voiced/unvoiced letter away from a word
 * it uses again and again ("fast-dracked" for "fast-tracked"). The words are fixed in the transcript, so the film's
 * captions, the .srt/.vtt and the upload kit all agree. Pure (browser + Node).
 *
 * Deliberately narrow: same length, exactly ONE letter different, that pair of letters a recogniser confuses
 * (d/t, b/p, g/k, v/f, s/z), the word at least 6 letters, absent from the vocabulary, and the replacement used
 * at least twice in it. A real word that the vocabulary merely lacks is never changed by a rule this tight.
 */

/** Letter pairs a recogniser swaps (both directions). */
export const CONFUSED = Object.freeze(["dt", "bp", "gk", "vf", "sz"]);
export const SLIP = Object.freeze({ minLength: 6, minUses: 2 });

/** @param {string} a @param {string} b */
function onePhoneticSwap(a, b) {
  if (a.length !== b.length) return false;
  let at = -1;
  for (let i = 0; i < a.length; i++) if (a[i] !== b[i]) { if (at >= 0) return false; at = i; }
  if (at < 0) return false;
  const pair = [a[at], b[at]].sort().join("");
  return CONFUSED.includes(pair);
}

/** Lower-case word counts of a text (hyphenated words count whole and by part). @param {string} text */
export function vocabularyOf(text) {
  /** @type {Map<string, number>} */
  const counts = new Map();
  for (const w of String(text ?? "").toLowerCase().match(/[\p{L}][\p{L}'’-]*/gu) ?? []) {
    const bare = w.replace(/^[-'’]+|[-'’]+$/g, "");
    counts.set(bare, (counts.get(bare) ?? 0) + 1);
    if (bare.includes("-")) for (const part of bare.split("-")) if (part) counts.set(part, (counts.get(part) ?? 0) + 1);
  }
  return counts;
}

/**
 * Fix slips in place (like respellNames). Returns what changed, never throws on odd input.
 * @param {{ text: string }[]} words @param {string} vocabText the topic's research text (the topic pack)
 * @returns {{ changed: number, fixed: { from: string, to: string, index: number }[] }}
 */
export function respellSlips(words, vocabText) {
  const vocab = vocabularyOf(vocabText);
  /** @type {{ from: string, to: string, index: number }[]} */
  const fixed = [];
  if (!vocab.size) return { changed: 0, fixed };
  // what the recording itself says counts as known too: a word said twice is not a one-off slip
  const own = new Map();
  for (const w of words ?? []) for (const part of String(w.text ?? "").toLowerCase().replace(/[^\p{L}'’-]/gu, "").split("-")) if (part) own.set(part, (own.get(part) ?? 0) + 1);
  const candidates = [...vocab.entries()].filter(([w, n]) => w.length >= SLIP.minLength && n >= SLIP.minUses && !w.includes("-"));
  (words ?? []).forEach((w, index) => {
    const raw = String(w.text ?? "");
    const m = /^([^\p{L}]*)([\p{L}'’-]+)([^\p{L}]*)$/u.exec(raw);
    if (!m) return;
    const parts = m[2].split("-");
    let changed = false;
    const out = parts.map((p) => {
      const k = p.toLowerCase();
      if (k.length < SLIP.minLength || vocab.has(k) || (own.get(k) ?? 0) > 1) return p;
      const hits = candidates.filter(([c]) => onePhoneticSwap(k, c));
      if (hits.length !== 1) return p;
      changed = true;
      const to = hits[0][0];
      return /^\p{Lu}/u.test(p) ? to[0].toUpperCase() + to.slice(1) : to;
    });
    if (changed) { const text = m[1] + out.join("-") + m[3]; fixed.push({ from: raw, to: text, index }); w.text = text; }
  });
  return { changed: fixed.length, fixed };
}
