/**
 * The .srt of a voiceover film (squad 8 Quality Checkers, role quality-subtitle-text), built from the
 * real word timings the speech-to-text pass measured — never from a guess and never from the machine's
 * punctuation alone.
 *
 * The rules, from prompts/4 squad 8/10 that code can hold:
 *   - names are spelled as in the script (a misheard name takes the script's spelling);
 *   - at most 2 lines, at most 42 characters a line, readable at phone size;
 *   - no line ends on a weak word (the, a, of, to, and ...), so a caption never reads cut off;
 *   - a cue is at least 0.8 s and at most 7 s, and cues never overlap;
 *   - burned captions stay optional; this .srt always exists for the upload.
 * Pure (browser + Node): no disk, no network, no brain.
 */
import { formatCaptionText } from "./captions.mjs";

/** The caption numbers, once. */
export const SUB = Object.freeze({ maxLines: 2, maxChars: 42, minSeconds: 0.8, maxSeconds: 7, gapSeconds: 0.02, nameDistance: 1 });

/** Words a line never ends on: the sentence's glue, which makes a caption read cut off. */
export const WEAK_END = /^(the|a|an|and|but|or|of|to|in|on|at|by|for|from|with|as|is|was|were|are|be|been|it|its|this|that|these|those|his|her|their|our|your|my|he|she|they|we|you|i|not|no|so|if|then|than|when|while|into|over|under|about|after|before|up|down|out|off)$/i;

/** @param {string} a @param {string} b */
function distance(a, b) {
  const x = a.toLowerCase(), y = b.toLowerCase();
  if (x === y) return 0;
  if (Math.abs(x.length - y.length) > 1) return 2;
  const m = x.length, n = y.length;
  /** @type {number[]} */
  let prev = Array.from({ length: n + 1 }, (_, j) => j);
  for (let i = 1; i <= m; i += 1) {
    /** @type {number[]} */
    const row = [i];
    for (let j = 1; j <= n; j += 1) row[j] = Math.min(prev[j] + 1, row[j - 1] + 1, prev[j - 1] + (x[i - 1] === y[j - 1] ? 0 : 1));
    prev = row;
  }
  return prev[n];
}

/**
 * The names the script spells: a capitalised word, or two capitalised words in a row.
 * @param {string} script
 */
export function scriptNames(script) {
  const words = String(script ?? "").split(/\s+/).map((w) => w.replace(/^[^\p{L}]+|[^\p{L}.']+$/gu, "")).filter(Boolean);
  /** @type {Map<string, string>} */
  const names = new Map();
  for (let i = 0; i < words.length; i += 1) {
    const w = words[i];
    if (!/^\p{Lu}/u.test(w) || w.length < 3) continue;
    names.set(w.toLowerCase(), w);
    const next = words[i + 1];
    if (next && /^\p{Lu}/u.test(next) && next.length >= 3) names.set(`${w.toLowerCase()} ${next.toLowerCase()}`, `${w} ${next}`);
  }
  return names;
}

/**
 * The words with the script's spelling: a misheard name (one letter off) takes the script's own spelling.
 * @param {{ text: string, start: number, end: number }[]} words @param {string} script
 */
export function respellFromScript(words, script) {
  const names = scriptNames(script);
  if (!names.size) return { words, fixed: [] };
  /** @type {string[]} */
  const fixed = [];
  const out = words.map((w) => {
    const bare = String(w.text ?? "").replace(/^[^\p{L}]+|[^\p{L}]+$/gu, "");
    if (!bare || bare.length < 3) return w;
    const exact = names.get(bare.toLowerCase());
    if (exact) return w;
    for (const [key, name] of names) {
      if (key.includes(" ")) continue;
      if (distance(bare, key) <= SUB.nameDistance) {
        fixed.push(`${bare} -> ${name}`);
        return { ...w, text: String(w.text).replace(bare, name) };
      }
    }
    return w;
  });
  return { words: out, fixed };
}

/**
 * Break words into at most two lines of at most 42 characters, never ending a line on a weak word.
 * @param {{ text: string }[]} words
 */
export function captionLines(words) {
  return wrapLines(words).slice(0, SUB.maxLines);
}

/**
 * Every line the words wrap to, not cut at two: the cue grouping must see a third line to end the cue before it,
 * or the words of that third line were silently dropped from the subtitles.
 * @param {{ text: string }[]} words
 */
function wrapLines(words) {
  /** @type {string[]} */
  const lines = [];
  let line = "";
  for (let i = 0; i < words.length; i += 1) {
    const w = String(words[i].text ?? "").trim();
    if (!w) continue;
    const next = line ? `${line} ${w}` : w;
    if (next.length <= SUB.maxChars) line = next;
    else if (!line) { lines.push(w.slice(0, SUB.maxChars)); line = ""; }
    else {
      // A line never ends on a weak word ("of", "the", "and"): the weak word starts the next line instead, even when
      // that line is then full. The cue grouping sees the extra line and ends the cue one word earlier (every Teton
      // film failed this check: 17 of 68 cues ended a full first line on "And", "The", "as").
      // "out of the": every weak word at the end moves down, not only the last one.
      const parts = line.split(" ");
      /** @type {string[]} */ const moved = [];
      while (parts.length > 1 && WEAK_END.test(parts[parts.length - 1] ?? "")) moved.unshift(/** @type {string} */ (parts.pop()));
      lines.push(parts.join(" "));
      line = [...moved, w].join(" ");
    }
  }
  if (line) lines.push(line);
  // A line never ends on a weak word: the word moves down when the next line has room for it.
  for (let k = 0; k < lines.length - 1; k += 1) {
    const parts = lines[k].split(" ");
    const lastWord = parts[parts.length - 1] ?? "";
    if (parts.length > 1 && WEAK_END.test(lastWord) && lines[k + 1].length + 1 + lastWord.length <= SUB.maxChars) {
      parts.pop();
      lines[k] = parts.join(" ");
      lines[k + 1] = `${lastWord} ${lines[k + 1]}`;
    }
  }
  return lines;
}

/**
 * The cues: words grouped by the real timings, each cue inside 0.8-7 s, never overlapping, and the
 * text within two lines of 42 characters.
 * @param {{ text: string, start: number, end: number }[]} words
 * @param {{ script?: string, maxChars?: number, maxLines?: number }} [o]
 */
export function srtCues(words, o = {}) {
  const maxChars = Number(o.maxChars) || SUB.maxChars;
  const maxLines = Number(o.maxLines) || SUB.maxLines;
  const respelled = o.script ? respellFromScript(words, o.script) : { words, fixed: [] };
  const list = respelled.words.filter((w) => String(w.text ?? "").trim() && Number.isFinite(w.start) && Number.isFinite(w.end));
  /** @type {{ start: number, end: number, lines: string[], text: string, words: number }[]} */
  const cues = [];
  /** @type {typeof list} */
  let group = [];
  let chars = 0;
  const flush = () => {
    if (!group.length) return;
    const start = Math.max(0, group[0].start);
    let end = Math.max(group[group.length - 1].end, start + SUB.minSeconds);
    if (cues.length) end = Math.min(end, start + SUB.maxSeconds) || end;
    end = Math.min(end, start + SUB.maxSeconds);
    const lines = captionLines(group).slice(0, maxLines).map((l) => l.slice(0, maxChars));
    cues.push({ start, end: Math.max(end, start + SUB.minSeconds), lines, text: lines.join("\n"), words: group.length });
    group = [];
    chars = 0;
  };
  for (let i = 0; i < list.length; i += 1) {
    const w = list[i];
    const text = String(w.text).trim();
    const added = chars + (chars ? 1 : 0) + text.length;
    const span = group.length ? w.end - group[0].start : 0;
    const linesIfAdded = group.length ? wrapLines([...group, w]) : [text];
    const tooLong = linesIfAdded.length > maxLines || linesIfAdded.some((l) => l.length > maxChars);
    if (group.length && (added > maxLines * maxChars || span > SUB.maxSeconds || tooLong)) flush();
    group.push(w);
    chars += (chars ? 1 : 0) + text.length;
  }
  flush();
  // Cues never overlap: a cue that would run into the next one stops where the next one starts.
  for (let k = 1; k < cues.length; k += 1) {
    const limit = cues[k].start - SUB.gapSeconds;
    if (cues[k - 1].end > limit) cues[k - 1].end = Math.max(cues[k - 1].start + 0.4, limit);
  }
  const checks = [];

  const longLines = cues.flatMap((c) => c.lines.filter((l) => l.length > maxChars));
  checks.push({ code: "line-length", ok: longLines.length === 0, detail: longLines.length ? `${longLines.length} line(s) over ${maxChars} characters` : `${cues.length} cues inside ${maxChars} characters` });
  const manyLines = cues.filter((c) => c.lines.length > maxLines);
  checks.push({ code: "lines-max", ok: manyLines.length === 0, detail: `${maxLines} lines at most` });
  const weak = cues.flatMap((c) => c.lines.slice(0, -1).filter((l) => WEAK_END.test(l.split(" ").slice(-1)[0] ?? "")));
  checks.push({ code: "no-weak-line-end", ok: weak.length === 0, detail: weak.length ? `${weak.length} line(s) end on a weak word` : "no line ends on a weak word" });
  const slow = cues.filter((c) => c.end - c.start > SUB.maxSeconds + 0.01);
  const fast = cues.filter((c) => c.end - c.start < SUB.minSeconds - 0.01);
  checks.push({ code: "cue-duration", ok: slow.length === 0 && fast.length === 0, detail: `${SUB.minSeconds}-${SUB.maxSeconds} s a cue` });
  const unreadable = cues.filter((c) => !/\p{L}/u.test(c.text));
  checks.push({ code: "text-present", ok: unreadable.length === 0, detail: `${cues.length} cues` });
  return { cues, checks, namesFixed: respelled.fixed };
}

/** HH:MM:SS,mmm as .srt writes it. @param {number} t */
export function srtTime(t) {
  const ms = Math.max(0, Math.round(Number(t) * 1000));
  const h = Math.floor(ms / 3600000), m = Math.floor((ms % 3600000) / 60000), s = Math.floor((ms % 60000) / 1000), x = ms % 1000;
  return `${String(h).padStart(2, "0")}:${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")},${String(x).padStart(3, "0")}`;
}

/**
 * The whole .srt: cues numbered from 1, each its times and its text.
 * @param {{ start: number, end: number, lines: string[] }[]} cues
 */
export function srtText(cues) {
  return cues.map((c, k) => `${k + 1}\n${srtTime(c.start)} --> ${srtTime(c.end)}\n${c.lines.join("\n")}`).join("\n\n") + (cues.length ? "\n" : "");
}

/**
 * The subtitles of a film, for the upload kit and the film artifact: the cues, the .srt and its checks.
 * @param {{ text: string, start: number, end: number }[]} words
 * @param {{ script?: string }} [o]
 */
export function subtitlesFor(words, o = {}) {
  const r = srtCues(words, o);
  return { ...r, srt: srtText(r.cues), ok: r.checks.every((c) => c.ok) };
}

/** Exported so a caller can reuse the caption formatter on a cue's own text. */
export { formatCaptionText };
