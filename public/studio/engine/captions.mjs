/**
 * Caption text for the screen and the caption file: what the recogniser heard,
 * with the marks that only matter when it is written down fixed.
 *
 * The rule is display only. A word's time and the order of the words never
 * change, and no word is added or dropped; the spoken words stay exactly what
 * the voice said. What changes is how a line reads:
 *
 * - a comma the recogniser heard as its own word joins the number it belongs
 *   to ("400 ,000" reads "400,000");
 * - a word the recogniser split joins back when the recording itself uses the
 *   joined form somewhere else ("to gether" reads "together") — the smaller
 *   vocabulary of the recording is the only dictionary, so no word is invented;
 * - a clock time reads as a clock time ("at 9 32" reads "at 9:32", "9 32 pm"
 *   reads "9:32 pm"); a pair of numbers with no time word near it is left alone,
 *   because "in 1967 500 people" is not a time;
 * - a name the recording capitalises somewhere is capitalised everywhere
 *   ("tacoma" reads "Tacoma" when the transcript also says "Tacoma");
 * - no line starts with punctuation, and no punctuation is separated from the
 *   word before it by a space.
 */

/** A word as the recogniser timed it. @typedef {{ text: string, start: number, end: number, confidence?: number | null }} TimedWord */
/** A caption line. @typedef {{ start: number, end: number, text: string, words?: TimedWord[] }} Caption */

/** A token that is only punctuation (" ,", " .", " ?", " %", " )"). */
const PUNCT_ONLY = /^[,.;:!?%)\]”"']+$/;
/** Punctuation that never starts a line. */
const LEADING = /^[,.;:—–\-!?%)\]}”"']+\s*/;

/** @param {string} s */
const key = (s) => s.replace(/^[^\p{L}\p{N}]+|[^\p{L}\p{N}]+$/gu, "").toLowerCase();

/** Words that are never a name, whatever the recogniser's casing around a stray full stop. */
const FUNCTION_WORDS = new Set("the a an and or but so of in on at to for from by with as is was were be been it its this that these those he she they we you i his her their our your not no yes if then than when while after before into over under about because there here what which who whom how why".split(" "));

/**
 * The words the recording itself uses as one word, and the names it
 * capitalises in the middle of a sentence. Both come from the whole transcript,
 * so one film is its own dictionary; nothing is carried between films.
 * @param {TimedWord[]} words
 */
export function captionVocabulary(words) {
  /** @type {Set<string>} */
  const vocab = new Set();
  /** @type {Set<string>} */
  const names = new Set();
  const list = (words ?? []).map((w) => String(w?.text ?? "")).filter(Boolean);
  for (const text of list) {
    const k = key(text);
    if (k.length >= 4) vocab.add(k);
  }
  // A name is a word capitalised where it is not the first word of a sentence: the
  // recogniser already knows it is a name there, and that knowledge is reused elsewhere.
  // Not a function word ("The" after a stray full stop would capitalise every "the" in the film: Hyatt run 48623848529,
  // "from The ceiling"), and not a word that is mostly written lower case.
  /** @type {Map<string, { cap: number, low: number }>} */
  const seen = new Map();
  for (let i = 0; i < list.length; i += 1) {
    const bare = list[i].replace(/^[^\p{L}]+|[^\p{L}]+$/gu, "");
    if (!bare) continue;
    const k = bare.toLowerCase();
    const row = seen.get(k) ?? { cap: 0, low: 0 };
    if (!/^\p{Lu}/u.test(bare)) row.low += 1;
    else {
      const before = i > 0 ? list[i - 1] : "";
      if (!(i === 0 || /[.!?][”"']?$/.test(before))) row.cap += 1;
    }
    seen.set(k, row);
  }
  for (const [k, row] of seen) if (row.cap > 0 && row.cap > row.low && !FUNCTION_WORDS.has(k)) names.add(k);
  return { vocab, names };
}

/**
 * One caption's text, fixed for reading. Times and word order are untouched.
 * @param {string} text @param {{ vocab?: Set<string>, names?: Set<string> }} [o]
 * @returns {string}
 */
export function formatCaptionText(text, o = {}) {
  const vocab = o.vocab ?? new Set();
  const names = o.names ?? new Set();
  /** @type {string[]} */
  const out = [];
  for (const raw of String(text ?? "").split(/\s+/).filter(Boolean)) {
    const last = out[out.length - 1];
    // " ," belongs to the word before it, with no space ("400 ,000" -> "400,000").
    if (last !== undefined && PUNCT_ONLY.test(raw)) { out[out.length - 1] = last + raw; continue; }
    // The thousands group after that comma belongs to the same number ("400, 000" -> "400,000").
    if (last !== undefined && /\d,$/.test(last) && /^\d{3}$/.test(raw)) { out[out.length - 1] = last + raw; continue; }
    // A split word rejoins only when the recording itself uses the joined form.
    if (last !== undefined && /^[a-z]{1,4}$/.test(last) && /^[a-z]{2,}$/.test(raw)) {
      const joined = last + raw;
      // A compound elsewhere is not proof of a recognition error here.
      // Preserve articles, proper names and independently attested words:
      // "a way", "deep water" and "back up" all occur beside their compounds.
      const separate = /^(a|an|the)$/.test(last) || names.has(joined) ||
        (vocab.has(last) && (vocab.has(raw) || FUNCTION_WORDS.has(raw) || raw === "up"));
      if (!separate && vocab.has(joined)) { out[out.length - 1] = joined; continue; }
    }
    out.push(raw);
  }
  let line = out.join(" ");
  // A clock time: only next to a time word, so plain numbers are never turned into one.
  line = line.replace(/\b(at|by|around|about)\s+(\d{1,2})\s+(\d{2})\b/gi, (m, p, h, mm) => `${p} ${h}:${mm}`);
  line = line.replace(/\b(\d{1,2})\s+(\d{2})\s*(a\.?m\.?|p\.?m\.?|o'clock)\b/gi, (m, h, mm, ap) => `${h}:${mm} ${ap}`);
  // A name the film capitalises somewhere is capitalised here too.
  line = line.split(" ").map((w) => {
    if (!/^[a-z]/.test(w)) return w;
    const k = key(w);
    if (names.has(k)) return w.charAt(0).toUpperCase() + w.slice(1);
    return w;
  }).join(" ");
  line = line.replace(LEADING, "").replace(/\s+([,.;:!?%])/g, "$1").replace(/\s{2,}/g, " ").trim();
  return line;
}

/**
 * Every caption of a film, fixed for reading. The spoken words keep their times
 * and their order; only what is written changes.
 * @param {Caption[]} captions @param {TimedWord[]} transcript the whole recording's words
 * @returns {Caption[]}
 */
export function formatCaptions(captions, transcript) {
  const { vocab, names } = captionVocabulary(transcript ?? []);
  return (captions ?? []).map((c) => {
    const text = formatCaptionText(c.text, { vocab, names });
    const words = c.words?.length
      ? c.words.map((w) => ({ ...w, text: formatCaptionText(w.text, { vocab, names }) || w.text }))
      : c.words;
    return { ...c, text: text || c.text, ...(words ? { words } : {}) };
  });
}

/**
 * The spoken words no caption covers: a word is covered when a caption's
 * words hold it at the same time. Used by the caption tests; the film's own
 * coverage share is measured by render/critic.mjs on the timeline.
 * @param {TimedWord[]} words @param {Caption[]} captions
 * @returns {TimedWord[]}
 */
export function uncaptionedWords(words, captions) {
  const lines = (captions ?? []).filter((c) => Array.isArray(c.words) && c.words.length);
  if (!lines.length) {
    // Captions without word times: fall back to the caption's own stretch.
    return (words ?? []).filter((w) => !(captions ?? []).some((c) => w.start >= c.start - 0.001 && w.end <= c.end + 0.001));
  }
  return (words ?? []).filter((w) => !lines.some((c) => (c.words ?? []).some((x) => Math.abs(x.start - w.start) < 0.002 && Math.abs(x.end - w.end) < 0.002)));
}


// ============================================================================
// Accessibility captions: SRT, VTT, SDH, transcript, audio descriptions
// ============================================================================

/** Format seconds as SRT timestamp (HH:MM:SS,mmm). @param {number} t */
function srtTime(t) {
  const ms = Math.max(0, Math.round(t * 1000));
  const h = Math.floor(ms / 3600000);
  const m = Math.floor((ms % 3600000) / 60000);
  const s = Math.floor((ms % 60000) / 1000);
  const rem = ms % 1000;
  return `${String(h).padStart(2, "0")}:${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")},${String(rem).padStart(3, "0")}`;
}

/** Wrap text to a max line length. @param {string} text @param {number} max */
function wrapText(text, max = 42) {
  const words = String(text ?? "").split(/\s+/).filter(Boolean);
  const lines = [];
  let cur = "";
  for (const w of words) {
    if (cur && cur.length + 1 + w.length > max) { lines.push(cur); cur = w; }
    else cur = cur ? `${cur} ${w}` : w;
  }
  if (cur) lines.push(cur);
  return lines.join("\n");
}

/** Generate SRT captions from voice scenes. @param {{ sc?: string, start: number, end: number, narration?: string, text?: string }[]} scenes @returns {string} */
export function toSrt(scenes) {
  const list = Array.isArray(scenes) ? scenes : [];
  const entries = [];
  let idx = 0;
  for (const sc of list) {
    const text = String(sc.narration ?? sc.text ?? "").trim();
    if (!text) continue;
    const sentences = text.split(/(?<=[.!?])\s+/).filter(Boolean);
    if (sentences.length <= 1) {
      idx += 1;
      entries.push(`${idx}\n${srtTime(sc.start)} --> ${srtTime(sc.end)}\n${wrapText(text)}\n`);
    } else {
      const dur = sc.end - sc.start;
      const perSentence = dur / sentences.length;
      for (let i = 0; i < sentences.length; i++) {
        idx += 1;
        const s = sc.start + i * perSentence;
        const e = sc.start + (i + 1) * perSentence;
        entries.push(`${idx}\n${srtTime(s)} --> ${srtTime(e)}\n${wrapText(sentences[i])}\n`);
      }
    }
  }
  return entries.join("\n");
}

/** Generate WebVTT captions. @param {{ sc?: string, start: number, end: number, narration?: string, text?: string }[]} scenes @returns {string} */
export function toVtt(scenes) {
  const srt = toSrt(scenes);
  const vtt = srt.replace(/(\d{2}:\d{2}:\d{2}),(\d{3})/g, "$1.$2").replace(/^\d+\n/gm, "");
  return `WEBVTT\n\n${vtt.trim()}\n`;
}

/** Generate SDH captions. @param {{ sc?: string, start: number, end: number, narration?: string, text?: string }[]} scenes @param {{ sounds?: { at: number, description: string }[] }} [opts] @returns {string} */
export function toSdh(scenes, opts = {}) {
  const sounds = Array.isArray(opts?.sounds) ? opts.sounds : [];
  const list = Array.isArray(scenes) ? scenes : [];
  const entries = [];
  let idx = 0;
  for (const sc of list) {
    const text = String(sc.narration ?? sc.text ?? "").trim();
    if (!text) continue;
    const sceneSounds = sounds.filter((s) => s.at >= sc.start && s.at < sc.end);
    const soundDesc = sceneSounds.map((s) => `[${s.description}]`).join(" ");
    const fullText = soundDesc ? `${soundDesc} ${text}` : text;
    idx += 1;
    entries.push(`${idx}\n${srtTime(sc.start)} --> ${srtTime(sc.end)}\n${wrapText(fullText)}\n`);
  }
  return entries.join("\n");
}

/** Generate a full transcript. @param {{ sc?: string, start: number, end: number, narration?: string, text?: string }[]} scenes @returns {string} */
export function toTranscript(scenes) {
  const list = Array.isArray(scenes) ? scenes : [];
  const lines = [];
  for (const sc of list) {
    const text = String(sc.narration ?? sc.text ?? "").trim();
    if (!text) continue;
    const stamp = `${Math.floor(sc.start / 60)}:${String(Math.round(sc.start % 60)).padStart(2, "0")}`;
    lines.push(`[${stamp}] ${text}`);
  }
  return lines.join("\n\n");
}

/** Generate audio description markers. @param {{ id: string, type: string, subject?: string, start: number, end: number }[]} shots @returns {{ at: number, duration: number, description: string }[]} */
export function audioDescriptions(shots) {
  const list = Array.isArray(shots) ? shots : [];
  const visual = new Set(["diagram", "timeline", "document", "title"]);
  const out = [];
  for (const sh of list) {
    if (!visual.has(sh.type)) continue;
    const subject = String(sh.subject ?? "").trim();
    if (!subject) continue;
    out.push({
      at: sh.start,
      duration: Math.round((sh.end - sh.start) * 10) / 10,
      description: `${sh.type} card: ${subject.slice(0, 100)}`,
    });
  }
  return out;
}
