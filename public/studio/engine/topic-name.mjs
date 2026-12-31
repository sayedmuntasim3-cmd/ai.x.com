/**
 * The film's topic as a viewer reads it, once, at the source.
 *
 * Why (31 Dec 2026): the St. Francis film was uploaded as "zupona-f1-st-francis-dam-1928-full (2).mp3" with no topic typed, so its
 * topic was the file name. The upload kit then offered "What Caused the Zupona-F1-St-Francis-Dam--Full (2) of 1928?" (finish runs
 * 52900391215 and 52928834042): the old cleaner read only a single slug token, and the " (2)" copy mark made it two. Three cleaners
 * had grown apart (upload-kit cleanTopic, cold-open plateSubject, voice-thumbnails plainTopic); this is the one they all use now.
 *
 * A topic that looks like a file or slug name (an audio or text extension, a copy mark "(2)", one hyphen/underscore token, or
 * lower-case words with a file tag such as "zupona" or "f1") is read as its words: the extension and copy marks go, so do the
 * file tags (zupona, f1, v5, full, final, test, voice, take, draft, copy...), a leading track number goes, the year is taken out
 * and kept apart, the separators become spaces and the words are capitalised ("St. Francis Dam"). When a topic bank's own title
 * is the same name, the bank's spelling wins. A topic a person typed ("Hyatt Regency walkway collapse, Kansas City, 1981") is
 * never touched. Pure (browser + Node).
 */
import { BANK_TOPICS } from "./topic-banks.mjs";

/** The extension of a recording, a script or a caption file. */
const EXT = /\.(?:mp3|wav|m4a|ogg|oga|flac|aac|opus|wma|webm|mp4|mov|txt|json|srt|vtt|docx?)$/i;
/** A copy mark at the end: "(2)", "- Copy", "copy (3)". Two digits at most, so "Apollo 13 (1970)" keeps its year. */
const COPY = /(?:\s*[-_]?\s*\bcopy\b)?\s*\(\d{1,2}\)\s*$|\s*[-_]\s*copy\s*$/i;
/** Words a file name carries that no viewer should read. */
const TAG = /^(?:zupona|f\d{1,2}|v\d{1,2}|full|final|finale|test|voice|voiceover|narration|narrator|film|draft|take\d{0,2}|copy|edit|edited|master|mix|export|render|audio|mp3|wav|ver|version)$/i;
/** File tags that, in lower-case words, mark a file name even with spaces ("zupona f1 teton dam"). */
const STRONG_TAG = /^(?:zupona|f\d{1,2}|v\d{1,2}|take\d{0,2}|final|draft)$/i;
const YEAR = /^(1[6-9]\d\d|20[0-4]\d)$/;
const SMALL = /^(?:a|an|the|of|in|on|at|to|for|and|or|by|with|from)$/;
const ABBR = /** @type {Record<string, string>} */ ({ st: "St.", mt: "Mt.", ft: "Ft." });

/** Strip what a file system adds: extensions and copy marks, as often as they repeat ("x (2).mp3"). @param {string} t */
const bare = (t) => {
  let s = String(t ?? "").trim();
  for (let i = 0; i < 4; i += 1) { const next = s.replace(EXT, "").replace(COPY, "").trim(); if (next === s) break; s = next; }
  return s;
};

/**
 * Does this topic look like a file or slug name rather than a title someone typed?
 * @param {unknown} topic
 */
export function fileLikeTopic(topic) {
  const t = String(topic ?? "").trim();
  if (!t) return false;
  if (EXT.test(t) || /\(\d{1,2}\)\s*$/.test(t)) return true;
  const b = bare(t);
  // one token with separators is a file name or a slug; anything with spaces or commas was typed
  if (/^[\p{L}\p{N}][\p{L}\p{N}_.'-]*$/u.test(b) && /[-_]/.test(b)) return true;
  return b === b.toLowerCase() && b.split(/[\s_-]+/).some((w) => STRONG_TAG.test(w));
}

const norm = (/** @type {string} */ x) => String(x ?? "").toLowerCase().replace(/\bsaint\b/g, "st").replace(/[^\p{L}\p{N}]+/gu, " ").trim();

/**
 * The event's name and year from a topic. A typed topic comes back as typed (`fileLike: false`, `year: null`); a file or slug
 * name comes back as its words ("zupona-f1-st-francis-dam-1928-full (2)" -> { name: "St. Francis Dam", year: 1928 }). `name` is
 * "" when a file name holds no words of its own ("zupona-full-2.mp3"): then the film names its subject from what is said.
 * @param {unknown} topic @returns {{ name: string, year: number | null, fileLike: boolean }}
 */
export function topicName(topic) {
  const t = String(topic ?? "").trim();
  if (!fileLikeTopic(t)) return { name: t, year: null, fileLike: false };
  const tokens = bare(t).split(/[\s_]+|-+/).map((w) => w.replace(/^[.'()]+|[,'()]+$/g, "")).filter(Boolean);
  while (tokens.length > 1 && /^\d{1,3}$/.test(tokens[0])) tokens.shift(); // a track number: "07-champlain-towers-surfside"
  /** @type {number | null} */
  let year = null;
  /** @type {string[]} */
  const words = [];
  let afterTag = false;
  for (const w of tokens) {
    if (YEAR.test(w)) { year ??= Number(w); afterTag = false; continue; }
    if (TAG.test(w)) { afterTag = true; continue; }
    if (afterTag && /^\d{1,2}$/.test(w)) continue; // "full-2", "take-3"
    afterTag = false;
    words.push(w);
  }
  // "i-35w" is one name: a single letter before a number joins it ("I-35W").
  for (let i = 0; i < words.length - 1; i += 1) if (/^\p{L}$/u.test(words[i]) && /^\d+\p{L}?$/u.test(words[i + 1])) words.splice(i, 2, `${words[i]}-${words[i + 1]}`.toUpperCase());
  const cased = words.map((w, i) => {
    const low = w.toLowerCase().replace(/\.$/, "");
    if (ABBR[low] && words[i + 1]) return ABBR[low];
    if (w !== w.toLowerCase()) return w;
    if (i && SMALL.test(w)) return w;
    return w.charAt(0).toUpperCase() + w.slice(1);
  }).join(" ").trim();
  const bank = cased ? BANK_TOPICS.find((b) => norm(b.title) === norm(cased)) : undefined;
  return { name: bank ? String(bank.title) : cased, year, fileLike: true };
}

/**
 * The topic every step reads: a file or slug name becomes "<name>, <year>" (the year apart, after a comma, as a typed topic
 * gives it: "Hyatt Regency walkway collapse, Kansas City, 1981"), a typed topic is unchanged. "10-johnstown-flood" ->
 * "Johnstown Flood"; "zupona-f1-st-francis-dam-1928-full (2)" -> "St. Francis Dam, 1928". Idempotent.
 * @param {unknown} topic
 */
export function cleanTopic(topic) {
  const r = topicName(topic);
  if (!r.fileLike) return r.name;
  return r.name && r.year ? `${r.name}, ${r.year}` : r.name;
}

/** The bank's own title is a record's name; a viewer reads the shorter one. */
const VIEWER_NAME = /** @type {Record<string, string>} */ ({
  "Hyatt Regency walkway collapse": "Hyatt Regency Collapse", "I-35W Mississippi River bridge": "I-35W Bridge", "Great Boston Molasses Flood": "Boston Molasses Flood",
  "Oroville Dam spillways": "Oroville Dam", "Silver Bridge, Point Pleasant": "Silver Bridge", "Quebec Bridge collapse": "Quebec Bridge Collapse", "Big Dig ceiling collapse": "Big Dig Ceiling Collapse",
});
const EVENT_WORD = "(?:collapse|disaster|explosion|flood|fire|spill|crash|sinking|blowout|meltdown|failure|derailment|bridge|dam|tunnel|tower|towers|plant|mine|canal|stadium|hotel)";

/**
 * A topic typed in a hurry, read as the event's full name with the film's own words: "hyatt" -> "Hyatt Regency Collapse, 1981",
 * "challenger" -> "Space Shuttle Challenger, 1986". The kits of 31 Dec 2026 read "What Really Happened at Hyatt?" and "on the Boston
 * Molasses in 2016" (the year of a study). A bank topic counts only when the narration names it too; a topic nobody banked takes the
 * longer name that the narration itself says at least twice ("Halifax" -> "Halifax Explosion"). A full name is never changed. Pure.
 * @param {unknown} topic @param {string} narration @returns {string}
 */
export function fullTopic(topic, narration) {
  const clean = cleanTopic(topic), said = String(narration ?? "");
  const head = clean.split(/\s*[:|,]\s*/)[0].replace(/^the\s+/i, "").trim(), rest = clean.slice(clean.toLowerCase().indexOf(head.toLowerCase()) + head.length);
  const words = norm(head).split(" ").filter(Boolean);
  if (!words.length || words.length > 5 || !said) return clean;
  const text = ` ${norm(said)} `, typedYear = /\b(1[6-9]\d\d|20\d\d)\b/.exec(clean)?.[1];
  const has = (/** @type {string} */ name) => { const w = norm(name).split(" "); return words.every((x) => w.includes(x)); };
  const bank = BANK_TOPICS.find((b) => [b.title, ...(b.aliases ?? [])].some((a) => has(String(a)) || norm(String(a)) === words.join(" ")) && [b.title, ...(b.aliases ?? [])].some((a) => text.includes(` ${norm(String(a))} `)));
  if (bank) {
    const name = VIEWER_NAME[String(bank.title)] ?? String(bank.title);
    // A name as full as the bank's stays as it was typed; only a piece of it is completed.
    const fuller = norm(name).split(" ").length > words.length || (words.length === norm(name).split(" ").length && head === head.toLowerCase());
    if (!fuller) return typedYear || !bank.year ? clean : `${head}, ${bank.year}${rest}`;
    const year = typedYear ?? bank.year;
    return year ? `${name}, ${year}` : name;
  }
  // "i35w bridge collapse": a road's number is written the road's way.
  if (words.length > 2) return head === head.toLowerCase() ? `${head.split(" ").map((w, i) => (/^[a-z]-?\d+[a-z]?$/.test(w) ? `${w[0]}-${w.slice(1).replace("-", "")}`.toUpperCase() : i && SMALL.test(w) ? w : w.charAt(0).toUpperCase() + w.slice(1))).join(" ")}${rest}` : clean;
  const esc = head.replace(/[.*+?^${}()|[\]\\]/g, "\\$&").replace(/\s+/g, "\\s+").replace(/(?<!\\)\p{L}/gu, (c) => `[${c.toUpperCase()}${c.toLowerCase()}]`);
  /** @type {Map<string, number>} */
  const longer = new Map();
  for (const m of said.matchAll(new RegExp(`((?:\\b[A-Z][\\w'’-]+\\s+){0,2})\\b(${esc})\\b((?:\\s+[A-Z][\\w'’-]+){0,2})(\\s+${EVENT_WORD}\\b)?`, "g"))) {
    const caps = (/** @type {string} */ x) => (x ?? "").split(/\s+/).filter((w) => /^[A-Z]/.test(w) && !/^(?:The|This|That|In|On|At|By|A|An|And|But|When|After|Before|For|Of|So|It|Its|Then|If|As|To|From|With|Inside|Every|No|Not|Most|Even|While)$/.test(w));
    const tail = m[4]?.trim() ?? "";
    // "Halifax Explosion", "the Halifax explosion": one name.
    const parts = [...caps(m[1]), ...m[2].split(/\s+/).map((w) => w.charAt(0).toUpperCase() + w.slice(1)), ...caps(m[3]), ...(tail && !(m[3] ?? "").toLowerCase().includes(tail.toLowerCase()) ? [tail.charAt(0).toUpperCase() + tail.slice(1)] : [])];
    if (parts.length > words.length && parts.length <= 4) longer.set(parts.join(" "), (longer.get(parts.join(" ")) ?? 0) + 1);
  }
  const best = [...longer].sort((a, b) => b[1] - a[1] || a[0].length - b[0].length)[0];
  // Nothing longer is said twice: the typed words, with a name's capitals.
  if (!best || best[1] < 2) return head === head.toLowerCase() ? `${head.replace(/(^|[\s-])(\p{Ll})/gu, (_, a, b) => a + b.toUpperCase())}${rest}` : clean;
  return `${best[0]}${rest}`;
}
