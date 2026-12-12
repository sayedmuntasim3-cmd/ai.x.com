/**
 * Proper names the speech-to-text mishears ("Canemaw" for "Conemaugh", "Unjur" for "Unger"), fixed from the event's own
 * vocabulary. Two steps, both free and local, both pure (browser + Node):
 *   1. before the recogniser: `nameVocabulary` builds the glossary (names the topic pack spells) that the recogniser gets as
 *      its initial prompt and hotwords (local/stt/transcribe.py --prompt / --hotwords);
 *   2. after it: `respellNamesFuzzy` maps a name the recogniser still got wrong onto the vocabulary, by SOUND (a phonetic key)
 *      and only then by spelling, never on a word that is not capitalised mid-sentence.
 * What it never does: touch a word at the start of a sentence, a word the recording also says in lower case, a short word,
 * or a word with two equally good answers. `respellSlips` (stt-slips.mjs) stays the one-letter fixer for lower-case words.
 */

export const NAMES = Object.freeze({ maxVocabulary: 80, minUses: 2, minLength: 5 });

/** All string values of a JSON text joined by newlines (a bare string is its own text). @param {string} text */
function plainText(text) {
  try {
    /** @type {string[]} */
    const out = [];
    const walk = (/** @type {any} */ v) => { if (typeof v === "string") { if (!/^https?:|^[\w./-]+\.(jpe?g|png|pdf|svg)$/i.test(v)) out.push(v); } else if (Array.isArray(v)) v.forEach(walk); else if (v && typeof v === "object") Object.values(v).forEach(walk); };
    const data = JSON.parse(text);
    // A topic pack: the event's own words (timeline, shot script, title); its picture records are archive catalogue text full of loose words.
    if (data && typeof data === "object" && !Array.isArray(data) && (data.timeline || data.shotScript)) { walk([data.title, data.timeline, data.shotScript]); const a = data.shotScript?.aliases; if (Array.isArray(a)) out.push(a.map((x) => String(x).replace(/\b[a-z]/g, (c) => c.toUpperCase())).join(" and ") + "."); }
    else walk(data);
    return out.join("\n");
  } catch { return String(text ?? ""); }
}

/**
 * The names a text spells: capitalised words that are not the first word of a sentence, most used first.
 * @param {string} text the topic pack (JSON text or plain text)
 * @param {{ max?: number, minUses?: number, extra?: string[] }} [o]
 * @returns {{ names: string[], prompt: string, hotwords: string }}
 */
export function nameVocabulary(text, o = {}) {
  const plain = plainText(text);
  /** @type {Map<string, { n: number, lower: number }>} */
  const seen = new Map();
  const lowerUses = new Map();
  for (const line of plain.split(/\n+/)) {
    const toks = line.match(/[A-Za-z][A-Za-z'’-]*|[.!?]/g) ?? [];
    let start = true;
    for (const t of toks) {
      if (/^[.!?]$/.test(t)) { start = true; continue; }
      if (/^[A-Z][a-z]/.test(t) && !start && t.length >= 4) seen.set(t, { n: (seen.get(t)?.n ?? 0) + 1, lower: 0 });
      else if (/^[a-z]/.test(t)) lowerUses.set(t, (lowerUses.get(t) ?? 0) + 1);
      start = false;
    }
  }
  const min = o.minUses ?? NAMES.minUses;
  const names = [...seen.entries()].filter(([w, v]) => v.n >= min && (lowerUses.get(w.toLowerCase()) ?? 0) <= v.n).sort((a, b) => b[1].n - a[1].n || a[0].localeCompare(b[0])).map(([w]) => w);
  const all = [...new Set([...(o.extra ?? []), ...names])].slice(0, o.max ?? NAMES.maxVocabulary);
  return { names: all, prompt: all.length ? `Names in this recording: ${all.join(", ")}.` : "", hotwords: all.join(" ") };
}

/**
 * How a name sounds, as a short key: silent gh, ph=f, soft g/c, y as a vowel, every vowel run one "a", doubled letters one,
 * a trailing w/h dropped. Two spellings of one sound share a key ("Conemaugh" and "Canemaw" are both "kanama").
 * @param {string} word
 */
export function phoneticKey(word) {
  let s = String(word ?? "").toLowerCase().replace(/[^a-z]/g, "");
  if (!s) return "";
  s = s.replace(/^kn/, "n").replace(/^wr/, "r").replace(/^ps/, "s").replace(/ough|augh/g, "a").replace(/gh/g, "").replace(/ph/g, "f").replace(/ck/g, "k").replace(/sch/g, "sk").replace(/tch/g, "ch").replace(/x/g, "ks").replace(/q/g, "k");
  s = s.replace(/c(?=[eiy])/g, "s").replace(/g(?=[eiy])/g, "j").replace(/c/g, "k").replace(/z/g, "s");
  s = s.replace(/[aeiouy]+/g, "a").replace(/(.)\1+/g, "$1").replace(/[wh]+$/g, "").replace(/(?<=a)[wh]/g, "");
  return s;
}

/** @param {string} a @param {string} b */
function edit(a, b) {
  const row = Array.from({ length: b.length + 1 }, (_, j) => j);
  for (let i = 1; i <= a.length; i++) {
    let prev = row[0];
    row[0] = i;
    for (let j = 1; j <= b.length; j++) { const t = row[j]; row[j] = Math.min(row[j] + 1, row[j - 1] + 1, prev + (a[i - 1] === b[j - 1] ? 0 : 1)); prev = t; }
  }
  return row[b.length];
}

/**
 * Fix misheard names in place (like respellSlips). A match must sound the same: same phonetic key, or one edit apart when the key
 * has 6+ letters and the first sound agrees; one best answer only.
 * @param {{ text: string }[]} words @param {string[]} vocabulary names (nameVocabulary().names)
 * @returns {{ changed: number, fixed: { from: string, to: string, index: number }[] }}
 */
export function respellNamesFuzzy(words, vocabulary) {
  /** @type {{ from: string, to: string, index: number }[]} */
  const fixed = [];
  const vocab = [...new Set((vocabulary ?? []).map((v) => String(v).trim()).filter((v) => v.length >= NAMES.minLength))];
  if (!vocab.length || !words?.length) return { changed: 0, fixed };
  const known = new Set(vocab.map((v) => v.toLowerCase()));
  const keyed = vocab.map((v) => ({ v, k: phoneticKey(v) }));
  // a word the recording says in lower case anywhere is an ordinary word, never a misheard name
  const lower = new Set(words.map((w) => String(w.text ?? "")).filter((t) => /^[a-z]/.test(t)).map((t) => t.toLowerCase().replace(/[^a-z'’-]/g, "")));
  words.forEach((w, index) => {
    const raw = String(w.text ?? "");
    const m = /^([^\p{L}]*)(\p{Lu}[\p{L}'’]+)([^\p{L}]*)$/u.exec(raw);
    if (!m) return;
    const name = m[2];
    const before = index > 0 ? String(words[index - 1].text ?? "") : ".";
    if (/[.!?…]["”’)]*$/.test(before) || index === 0) return;
    const low = name.toLowerCase();
    if (name.length < NAMES.minLength || known.has(low) || lower.has(low)) return;
    const k = phoneticKey(name);
    if (k.length < 3) return;
    const scored = keyed.map(({ v, k: vk }) => ({ v, d: edit(k, vk), vk })).filter((x) => x.d === 0 || (x.d === 1 && k.length >= 6 && x.vk.length >= 6 && x.vk[0] === k[0])).sort((a, b) => a.d - b.d);
    if (!scored.length) return;
    const best = scored.filter((x) => x.d === scored[0].d);
    if (best.length !== 1) return;
    const text = m[1] + best[0].v + m[3];
    fixed.push({ from: raw, to: text, index });
    w.text = text;
  });
  return { changed: fixed.length, fixed };
}
