/**
 * The visual recipe of a documentary (round 3, BIG-6 part 1): how the niche's best films actually look,
 * measured from free, public data only.
 *
 * A film is measured from two free sources:
 *   - YouTube's public storyboard sprites (the frame grid the player draws for seek previews): one frame
 *     every few seconds, so the cuts and the picture classes can be counted;
 *   - the public caption track, where one exists: the words per minute and the first number on screen.
 *
 * What it measures, per film: shotSeconds (a cut every N seconds), the share of each picture class
 * (real event archive, map, diagram/animation, text/number card, document, face, generic stock), the
 * graphics share, the archive share, the stock share, firstNumberAtSec, disasterShownAtSec and wordsPerMinute.
 *
 * Everything here is pure (no disk, no network, no brain): the fetching and decoding live in
 * `tools/research/measure-visuals.mjs`, the ledger merge in `engine/src/craft-ledger.mjs`. A measure the
 * sources do not carry is null, never guessed.
 */

/** The picture classes the top films mix (BIG-6 part 1). `unknown` is counted, never quietly dropped. */
export const VISUAL_CLASSES = Object.freeze(["event-archive", "map", "diagram", "text-card", "document", "face", "stock", "unknown"]);

/** The classes that count as a designed graphic on screen (the film's own drawings, not photographs). */
export const GRAPHIC_CLASSES = Object.freeze(["map", "diagram", "text-card", "document"]);

/** The classes that count as real history (an archive's own photograph or film of the event). */
export const ARCHIVE_CLASSES = Object.freeze(["event-archive", "document", "face"]);

/** Words an eyes' answer uses for each class, checked in order (the first match wins).
 * @type {readonly [string, RegExp][]}
 */
export const CLASS_WORDS = Object.freeze([
  ["map", /\b(map|globe|satellite|aerial view|chart of the world|country outline)\b/i],
  ["diagram", /\b(diagram|drawing|schematic|cross[- ]?section|blueprint|illustration of|cutaway|graph|infographic)\b/i],
  ["text-card", /\b(text|words|title card|caption|number|quote|lettering|logo|poster text)\b/i],
  ["document", /\b(document|newspaper|letter|page|report|form|contract|memo|headline|archive sheet)\b/i],
  ["face", /\b(face|portrait|interview|man|woman|person|crowd|people|worker|engineer|official)\b/i],
  ["event-archive", /\b(old|black and white|sepia|historic|archive|ruin|wreck|damaged|fire|smoke|flood)\b/i],
  ["stock", /\b(stock|scenery|landscape|sunset|city skyline|generic|drone|trees|ocean)\b/i],
]);

/**
 * A picture class from the local eyes' four-word answer ("newspaper page", "map of the valley").
 * A kind that names nothing in CLASS_WORDS is `unknown`, which is counted as unknown, not as stock.
 * @param {string} kind
 * @param {{ source?: string }} [o] a stock host can be known before the eyes answer
 * @returns {string}
 */
export function classOfKind(kind, o = {}) {
  const text = String(kind ?? "").trim();
  for (const [name, re] of CLASS_WORDS) if (re.test(text)) return name;
  if (o.source && /\b(stock|pexels|pixabay|mixkit|coverr|videvo)\b/i.test(String(o.source))) return "stock";
  return "unknown";
}

/**
 * A YouTube storyboard spec, parsed (the `playerStoryboardSpecRenderer.spec` string):
 *
 *   <sheet url with $L for the level and $N for the sheet>|w#h#frames#cols#rows#intervalMs#name#sigh[#w#h#...]
 *
 * The base URL is before the first `|`; after it, every level is eight `#`-separated fields. An interval in
 * seconds (a small number) is taken as seconds; a large one is milliseconds. A malformed level is dropped,
 * never guessed.
 * @param {string} text
 * @returns {{ url: string, index: number, width: number, height: number, frames: number, cols: number, rows: number, intervalSeconds: number }[]}
 */
export function storyboardSpec(text) {
  const raw = String(text ?? "").trim();
  const bar = raw.indexOf("|");
  if (bar <= 0) return [];
  const url = raw.slice(0, bar);
  const fields = raw.slice(bar + 1).split("#");
  /** @type {any[]} */
  const levels = [];
  for (let i = 0; i + 6 < fields.length; i += 8) {
    const [width, height, frames, cols, rows, interval] = fields.slice(i, i + 6).map(Number);
    if (!(width > 0 && height > 0 && frames > 0 && cols > 0 && rows > 0 && interval > 0)) continue;
    levels.push({ url, index: levels.length, width, height, frames, cols, rows, intervalSeconds: interval >= 1000 ? interval / 1000 : interval });
  }
  return levels;
}

/**
 * Every frame of one storyboard level: which sheet it sits on, its cell, and its second in the film.
 * @param {{ url: string, index: number, width: number, height: number, frames: number, cols: number, rows: number, intervalSeconds: number }} level
 * @param {{ from?: number, to?: number }} [o] a time window (seconds), so a measurement can sample a film's opening
 * @returns {{ index: number, at: number, sheet: number, sheetUrl: string, x: number, y: number, w: number, h: number }[]}
 */
export function storyboardFrames(level, o = {}) {
  const per = Math.max(1, level.cols * level.rows);
  /** @type {{ index: number, at: number, sheet: number, sheetUrl: string, x: number, y: number, w: number, h: number }[]} */
  const out = [];
  for (let i = 0; i < level.frames; i += 1) {
    const at = i * level.intervalSeconds;
    if (o.from !== undefined && at < o.from) continue;
    if (o.to !== undefined && at > o.to) continue;
    const sheet = Math.floor(i / per) + 1;
    out.push({
      index: i,
      at: Math.round(at * 100) / 100,
      sheet,
      sheetUrl: level.url.replace(/\$L/g, String(level.index)).replace(/\$N/g, String(sheet)),
      x: (i % level.cols) * level.width,
      y: Math.floor((i % per) / level.cols) * level.height,
      w: level.width,
      h: level.height,
    });
  }
  return out;
}

/** @param {number[]} xs */
export function medianOf(xs) {
  const s = xs.filter((v) => Number.isFinite(v)).sort((a, b) => a - b);
  if (!s.length) return null;
  const m = Math.floor(s.length / 2);
  return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2;
}

/** @param {string} text @returns {{ start: number, end: number, text: string }[]} */
export function cuesFromVtt(text) {
  /** @type {{ start: number, end: number, text: string }[]} */
  const cues = [];
  const stamp = (/** @type {string} */ s) => {
    const m = /^(?:(\d+):)?(\d{1,2}):(\d{2})[.,](\d{1,3})$/.exec(s.trim());
    if (!m) return null;
    return Number(m[1] ?? 0) * 3600 + Number(m[2]) * 60 + Number(m[3]) + Number(m[4].padEnd(3, "0")) / 1000;
  };
  const lines = String(text ?? "").replace(/\r/g, "").split("\n");
  for (let i = 0; i < lines.length; i += 1) {
    const m = /^\s*([\d:.,]+)\s*-->\s*([\d:.,]+)/.exec(lines[i]);
    if (!m) continue;
    const start = stamp(m[1]), end = stamp(m[2]);
    if (start === null || end === null) continue;
    const body = [];
    for (let j = i + 1; j < lines.length && lines[j].trim() && !/-->/.test(lines[j]); j += 1) {
      if (!/^(NOTE|STYLE|REGION)\b/.test(lines[j])) body.push(lines[j].replace(/<[^>]+>/g, "").trim());
    }
    const words = body.join(" ").replace(/\s+/g, " ").trim();
    if (words) cues.push({ start, end, text: words });
  }
  return cues;
}

/**
 * The first second a number is on screen: a cue that says a figure (a year, a length, a count, money).
 * A cue that only says a bare year in the first ten seconds still counts (the film's own date).
 * @param {{ start: number, text: string }[]} cues
 * @returns {number | null}
 */
export function firstNumberAt(cues) {
  for (const c of cues ?? []) if (/\d/.test(String(c.text ?? ""))) return Math.round(Number(c.start) * 10) / 10;
  return null;
}

/**
 * Words a minute over the cues (the film's own speaking pace). An empty track is null, never 0.
 * @param {{ start: number, end: number, text: string }[]} cues
 * @returns {number | null}
 */
export function wordsPerMinuteOf(cues) {
  const list = (cues ?? []).filter((c) => Number.isFinite(Number(c.start)) && Number.isFinite(Number(c.end)));
  if (!list.length) return null;
  const span = Math.max(...list.map((c) => Number(c.end))) - Math.min(...list.map((c) => Number(c.start)));
  const words = list.reduce((n, c) => n + String(c.text ?? "").trim().split(/\s+/).filter(Boolean).length, 0);
  if (!(span > 5) || !words) return null;
  return Math.round((words / span) * 60 * 10) / 10;
}

/**
 * Where the film cuts, from the frame-to-frame luma difference of its storyboard frames: an index is a cut
 * when its jump is at least `min` and at least `times` the film's own median jump (a slow pan is not a cut).
 * @param {number[]} diffs mean absolute luma difference between frame i and i+1
 * @param {{ min?: number, times?: number }} [o]
 * @returns {number[]} the indices after which the picture changes
 */
export function cutsFromDiffs(diffs, o = {}) {
  const min = o.min ?? 10;
  const times = o.times ?? 3;
  const med = medianOf(diffs) ?? 0;
  const threshold = Math.max(min, med * times);
  /** @type {number[]} */
  const out = [];
  (diffs ?? []).forEach((d, i) => { if (Number.isFinite(d) && d >= threshold) out.push(i + 1); });
  return out;
}

/**
 * The recipe of one film, from what was measured. Every measure is null when its input is missing.
 * @param {{ frames?: number, durationSeconds?: number | null, cuts?: number[] | null, classes?: string[] | null, cues?: any[] | null, disasterAt?: number | null }} o
 */
export function recipeOf(o) {
  const frames = Number(o.frames) || 0;
  const duration = Number(o.durationSeconds) || 0;
  const cuts = Array.isArray(o.cuts) ? o.cuts.length : null;
  const shotSeconds = duration > 0 && cuts !== null ? Math.round((duration / (cuts + 1)) * 10) / 10 : null;
  /** @type {Record<string, number>} */
  const counts = Object.fromEntries(VISUAL_CLASSES.map((c) => [c, 0]));
  const classes = Array.isArray(o.classes) ? o.classes.filter((c) => VISUAL_CLASSES.includes(c)) : [];
  for (const c of classes) counts[c] += 1;
  const total = classes.length;
  /** @param {(c: string) => boolean} test */
  const shareOf = (test) => (total ? Math.round((classes.filter(test).length / total) * 100) / 100 : null);
  const cues = Array.isArray(o.cues) ? o.cues : null;
  return {
    frames,
    classes: total ? Object.fromEntries(Object.entries(counts).map(([k, n]) => [k, Math.round((n / total) * 100) / 100])) : null,
    shotSeconds,
    graphicsShare: shareOf((c) => GRAPHIC_CLASSES.includes(c)),
    archiveShare: shareOf((c) => ARCHIVE_CLASSES.includes(c)),
    stockShare: shareOf((c) => c === "stock"),
    firstNumberAtSec: cues ? firstNumberAt(cues) : null,
    disasterShownAtSec: Number.isFinite(Number(o.disasterAt)) ? Math.round(Number(o.disasterAt) * 10) / 10 : null,
    wordsPerMinute: cues ? wordsPerMinuteOf(cues) : null,
  };
}

/** The measures a recipe carries (the keys the craft ledger stores per film). */
export const RECIPE_KEYS = Object.freeze(["shotSeconds", "graphicsShare", "archiveShare", "stockShare", "firstNumberAtSec", "disasterShownAtSec", "wordsPerMinute"]);

/**
 * The film's own disaster moment: the first sampled frame whose eyes' kind names the disaster
 * ("collapsed bridge", "burning rig"). Null when no frame names it, never a guess.
 * @param {{ at: number, kind?: string, subject?: string }[]} samples
 * @param {RegExp} disaster a word pattern of the film's own disaster
 */
export function disasterShownAt(samples, disaster) {
  const re = disaster instanceof RegExp ? disaster : /\b(collaps|fell|failed|burning|flood|wreck|ruin|crash)\w*/i;
  for (const s of samples ?? []) if (s && re.test(String(s.kind ?? s.subject ?? ""))) return Number(s.at);
  return null;
}
