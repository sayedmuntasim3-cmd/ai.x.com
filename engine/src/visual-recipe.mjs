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
import { identifyLoops } from "./open-loops.mjs";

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
 * The base URL is before the first `|`; after it, every level is eight `#`-separated fields. The interval is milliseconds; untimed preview grids are not evidence. A malformed level is dropped,
 * never guessed.
 * @param {string} text
 * @returns {{ url: string, index: number, width: number, height: number, frames: number, cols: number, rows: number, intervalSeconds: number, sheetName?: string }[]}
 */
export function storyboardSpec(text) {
  const raw = String(text ?? "").trim();
  const bar = raw.indexOf("|");
  if (bar <= 0) return [];
  const url = raw.slice(0, bar);
  // The public player serializes each resolution as its own pipe-delimited
  // row. Keep the original level index even when the zero-time preview row
  // is skipped; its level number is part of the actual image URL.
  const rows = raw.slice(bar + 1).split("|").flatMap((row) => {
    const fields = row.split("#");
    if (fields.length % 8 !== 0) return [[]];
    return Array.from({ length: fields.length / 8 }, (_, i) => fields.slice(i * 8, i * 8 + 8));
  });
  /** @type {{ url: string, index: number, width: number, height: number, frames: number, cols: number, rows: number, intervalSeconds: number, sheetName?: string }[]} */
  const levels = [];
  rows.forEach((fields, index) => {
    const [width, height, frames, cols, rows, interval] = fields.slice(0, 6).map(Number);
    const sheetName = fields[6], signature = fields[7];
    if (!(width > 0 && height > 0 && frames > 0 && cols > 0 && rows > 0 && interval > 0)
      || !sheetName || !signature || (frames > cols * rows && !sheetName.includes("$M"))) return;
    let signed;
    try {
      const base = new URL(url);
      base.searchParams.set("sigh", signature);
      signed = base.href;
    } catch { return; }
    levels.push({ url: signed, index, width, height, frames, cols, rows, intervalSeconds: interval / 1000, sheetName });
  });
  return levels;
}

/**
 * Every frame of one storyboard level: which sheet it sits on, its cell, and its second in the film.
 * @param {{ url: string, index: number, width: number, height: number, frames: number, cols: number, rows: number, intervalSeconds: number, sheetName?: string }} level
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
      sheetUrl: level.url.replace(/\$L/g, String(level.index)).replace(/\$N/g, () => (level.sheetName ?? "$M").replace(/\$M/g, String(sheet - 1))),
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
 * @param {{ frames?: number, durationSeconds?: number | null, cuts?: number[] | null, diffs?: number[] | null, classes?: string[] | null, cues?: any[] | null, disasterAt?: number | null, title?: string, chapterStarts?: number[] | null, chapterCards?: number }} o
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
    disasterShownAtSec: o.disasterAt != null && Number.isFinite(Number(o.disasterAt)) ? Math.round(Number(o.disasterAt) * 10) / 10 : null,
    wordsPerMinute: cues ? wordsPerMinuteOf(cues) : null,
    // BIG-8 part 1: the same film read for how it holds a viewer (the same stills, the same caption track).
    ...holdRecipeOf({ cuts: o.cuts ?? null, diffs: o.diffs ?? null, classes: o.classes ?? null, cues, durationSeconds: o.durationSeconds ?? null, title: o.title, chapterStarts: o.chapterStarts ?? null, chapterCards: o.chapterCards }),
  };
}

/* ---- BIG-8 part 1: how the top films hold a viewer, from the same two free sources ---- */

/**
 * The measures of holding (round 3, BIG-8 part 1). Added to the SAME recipe the BIG-6 part 1 tool writes,
 * from the same storyboard stills and the public caption track: no second measurement, no new download.
 */
export const HOLD_RECIPE_KEYS = Object.freeze([
  "firstStakeAtSec",
  "promiseKeptAtSec",
  "openLoopsPerMinute",
  "loopPayoffSeconds",
  "unpaidLoopShare",
  "rehookSpacingSeconds",
  "longestNoFactSeconds",
  "longestNoChangeSeconds",
  "interruptsPerMinute",
  "clockMarks",
  "chapterCardsPerMinute",
  "endingNewFactAtSec",
  "endingSeconds",
]);

/** What the caption track calls a stake: a death, an injury, money, a danger, the disaster's own verb. */
export const STAKE_TEXT = /\b(?:died|die|dies|dying|dead|death|killed|kill|injur\w*|victim\w*|missing|casualt\w*|cost|costs|paid|spent|dollars?|million|billion|thousand|danger\w*|warning|evacuat\w*|flood\w*|fire\w*|collapse\w*|sank|sinking|crashed|exploded|explosion|blew|failed|failure|broke|tore|split)\b|\$/i;

/** Words that only join a title together; they never carry its promise. */
const TITLE_STOP = new Set(["the", "and", "for", "that", "this", "with", "from", "into", "when", "what", "why", "how", "was", "were", "its", "his", "her", "their", "they", "you", "about", "after", "before", "over", "under", "inside", "who", "which", "had", "has", "have", "not", "but", "all", "one", "out", "now"]);

/** @param {number} v */
const r1 = (v) => Math.round(v * 10) / 10;

/**
 * The caption cues as scenes, so `open-loops.mjs` reads the public track the same way it reads a plan
 * (one loop ledger, never a second pattern list).
 * @param {{ start: number, end: number, text: string }[]} cues
 */
export function cuesAsScenes(cues) {
  return (cues ?? []).map((c, i) => ({ sc: `C${String(i + 1).padStart(4, "0")}`, start: Number(c.start), end: Number(c.end), narration: String(c.text ?? "") }));
}

/**
 * The first second the caption track names a stake (deaths, money, danger). Null when the track never does.
 * @param {{ start: number, text: string }[]} cues
 */
export function firstStakeAt(cues) {
  for (const c of cues ?? []) if (STAKE_TEXT.test(String(c.text ?? ""))) return r1(Number(c.start));
  return null;
}

/**
 * The first second the film keeps the thumbnail's promise: a caption that carries a word (or the number) of its
 * title. The free data has no thumbnail picture, so this measures the promise in the WORDS, and says so.
 * @param {{ start: number, text: string }[]} cues @param {string} title
 */
export function promiseKeptAt(cues, title) {
  const t = String(title ?? "");
  const words = [...new Set(t.toLowerCase().split(/[^a-z0-9$%,.]+/).filter((w) => w.length > 3 && !TITLE_STOP.has(w)))];
  const number = /\d[\d,.]*/.exec(t)?.[0] ?? null;
  if (!words.length && !number) return null;
  for (const c of cues ?? []) {
    const text = String(c.text ?? "");
    const low = text.toLowerCase();
    if (number && text.includes(number)) return r1(Number(c.start));
    if (words.some((w) => new RegExp(`\\b${w.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}\\b`).test(low))) return r1(Number(c.start));
  }
  return null;
}

/**
 * The cuts big enough to read as a pattern interrupt (a punch-in, a map move, an archive→animation switch):
 * the frame jump is at least `min` on its own. Sound hits and silence beats need the audio track, which this
 * free measurement does not read, so they are not counted.
 * @param {number[]} diffs @param {number[]} cuts the indices after which the picture changes @param {{ min?: number }} [o]
 */
export function bigCutsOf(diffs, cuts, o = {}) {
  const min = o.min ?? 30;
  return (cuts ?? []).filter((i) => Number(diffs?.[i - 1] ?? 0) >= min);
}

/**
 * The longest stretch between two events, counting the film's own start and end as events.
 * @param {number[]} times @param {number} duration
 * @returns {{ seconds: number | null, from: number, to: number }}
 */
export function longestGap(times, duration) {
  const d = Number(duration);
  if (!(d > 0)) return { seconds: null, from: 0, to: 0 };
  const at = [...new Set((times ?? []).map(Number).filter((t) => t > 0 && t < d))].sort((a, b) => a - b);
  const marks = [0, ...at, d];
  let best = { seconds: -1, from: 0, to: 0 };
  for (let i = 1; i < marks.length; i += 1) {
    const gap = marks[i] - marks[i - 1];
    if (gap > best.seconds) best = { seconds: gap, from: marks[i - 1], to: marks[i] };
  }
  return { seconds: best.seconds < 0 ? null : r1(best.seconds), from: r1(best.from), to: r1(best.to) };
}

/**
 * The longest stretch with no new fact: the gap between two captions that say a figure (a year, a count, money),
 * or from the start to the first one, or from the last one to the end. A number spoken is the free track's
 * marker for a new fact; a fact said without a number is not counted, and the doc says so.
 * @param {{ start: number, text: string }[]} cues @param { number } duration
 */
export function longestNoFact(cues, duration) {
  const facts = (cues ?? []).filter((c) => /\d/.test(String(c.text ?? ""))).map((c) => Number(c.start));
  return longestGap(facts, duration);
}

/**
 * The spacing of the biggest visual interruptions: the median and longest gap between them. Null with fewer
 * than two, never 0.
 * @param {number[]} bigCuts @param {number} duration
 */
export function rehookSpacingOf(bigCuts, duration) {
  const at = [...new Set((bigCuts ?? []).map(Number).filter((t) => t > 0))].sort((a, b) => a - b);
  if (!at.length) return { median: null, max: null };
  if (at.length === 1) return { median: null, max: longestGap(at, duration).seconds };
  const gaps = [];
  for (let i = 1; i < at.length; i += 1) gaps.push(at[i] - at[i - 1]);
  return { median: r1(medianOf(gaps) ?? 0), max: r1(longestGap(at, duration).seconds ?? 0) };
}

/**
 * The on-screen clocks the narration counts with ("4 hours before", "T-12", "at 5:30", "three days later").
 * The free measurement sees the words, not the drawn clock; this is what the film SAYS it counts.
 * @param {{ start: number, text: string }[]} cues
 */
export function clockMarksOf(cues) {
  const re = /\b(?:\d+|one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve)\s+(?:seconds?|minutes?|hours?|days?|weeks?|months?|years?)\s+(?:before|after|later|earlier|into|away)\b|\bT[- ]?\d+\b|\bat \d{1,2}:\d{2}\b/gi;
  /** @type {{ at: number, text: string }[]} */
  const out = [];
  for (const c of cues ?? []) {
    const m = re.exec(String(c.text ?? ""));
    re.lastIndex = 0;
    if (m) out.push({ at: r1(Number(c.start)), text: String(m[0]) });
  }
  return out;
}

/**
 * The ending: when the last new fact lands (the last caption with a figure), and how many seconds follow it.
 * @param {{ start: number, text: string }[]} cues @param {number} duration
 */
export function endingOf(cues, duration) {
  const facts = (cues ?? []).filter((c) => /\d/.test(String(c.text ?? ""))).map((c) => Number(c.start));
  const last = facts.length ? Math.max(...facts) : null;
  const d = Number(duration);
  return { endingNewFactAtSec: last === null ? null : r1(last), endingSeconds: last === null || !(d > 0) ? null : r1(Math.max(0, d - last)) };
}

/**
 * The holding recipe: the same film, read for how it holds a viewer (BIG-8 part 1). A measure its inputs do
 * not carry is null, never 0.
 * @param {{ cuts?: number[] | null, diffs?: number[] | null, classes?: string[] | null, cues?: any[] | null, durationSeconds?: number | null, title?: string, chapterStarts?: number[] | null, chapterCards?: number }} o
 */
export function holdRecipeOf(o) {
  const cues = Array.isArray(o.cues) ? o.cues : null;
  const duration = Number(o.durationSeconds) || 0;
  const cuts = Array.isArray(o.cuts) ? o.cuts : [];
  const minutes = duration > 0 ? duration / 60 : 0;
  const big = bigCutsOf(o.diffs ?? [], cuts);
  const spacing = rehookSpacingOf(big, duration);
  const loops = cues ? identifyLoops(cuesAsScenes(cues)) : [];
  const paid = loops.filter((l) => l.paid && l.paidAt !== null && Number.isFinite(Number(l.paidAt))).map((l) => Number(l.paidAt) - Number(l.openedAt));
  const chapters = Number(o.chapterCards ?? 0) || (Array.isArray(o.chapterStarts) ? o.chapterStarts.length : 0);
  const ending = endingOf(cues ?? [], duration);
  const interrupts = minutes > 0 && Array.isArray(o.cuts) && Array.isArray(o.diffs) ? big.length / minutes : null;
  return {
    firstStakeAtSec: cues ? firstStakeAt(cues) : null,
    promiseKeptAtSec: cues ? promiseKeptAt(cues, String(o.title ?? "")) : null,
    openLoopsPerMinute: cues && minutes > 0 ? r1(loops.length / minutes) : null,
    loopPayoffSeconds: paid.length ? r1(medianOf(paid) ?? 0) : null,
    unpaidLoopShare: loops.length ? Math.round((loops.filter((l) => !l.paid).length / loops.length) * 100) / 100 : null,
    rehookSpacingSeconds: spacing.median,
    rehookMaxSeconds: spacing.max,
    longestNoFactSeconds: cues ? longestNoFact(cues, duration).seconds : null,
    longestNoChangeSeconds: cuts.length ? longestGap(cuts, duration).seconds : null,
    interruptsPerMinute: interrupts === null ? null : r1(interrupts),
    clockMarks: cues ? clockMarksOf(cues).length : null,
    chapterCardsPerMinute: chapters && minutes > 0 ? r1(chapters / minutes) : null,
    endingNewFactAtSec: ending.endingNewFactAtSec,
    endingSeconds: ending.endingSeconds,
  };
}

/** The measures a recipe carries (the keys the craft ledger stores per film). */
export const RECIPE_KEYS = Object.freeze(["shotSeconds", "graphicsShare", "archiveShare", "stockShare", "firstNumberAtSec", "disasterShownAtSec", "wordsPerMinute", ...HOLD_RECIPE_KEYS]);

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
