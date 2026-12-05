/**
 * The craft ledger (round 3, BIG-2 part 1): the niche's best films measured from free, legal data only
 * (YouTube Data API metadata, chapter timings and the public description), written to
 * `engine/data/craft-ledger.json` by `tools/research/build-craft-ledger.mjs`, and read by the planner as
 * `CRAFT_TARGETS` (`engine/src/craft-targets.mjs`, generated).
 *
 * Every number carries the video it came from and the day it was measured. A measure the free data does not
 * carry (words per minute, the first number's second, shot lengths, the graphics share) is `null` here and
 * named in `unmeasured`: nothing is guessed, and a film is never judged against a number nobody measured.
 *
 * Pure: no disk, no network, no brain.
 */
import { msg } from "./messages.mjs";
import { titleFormulas } from "./reference-prior.mjs";
import { HOLD_RECIPE_KEYS } from "./visual-recipe.mjs";

export const CRAFT = Object.freeze({
  version: 1,
  /** A reference set worth learning from: the task's floor. */
  minFilms: 30,
  /** The niche's long-form band (minutes). */
  minMinutes: 15,
  maxMinutes: 60,
  /** At most this many films from one channel, so the set is a cross-section, not one channel. */
  perChannel: 3,
  /** The house chapter cadence (seconds): the winners' own median, from reference-prior.json (4.4 min). */
  houseChapterSeconds: 264,
});

/**
 * What the public metadata cannot say, with the reason a reader can check. Since BIG-6 part 1 the visual
 * recipe is measured from the public storyboard sprites and the caption track (`engine/src/visual-recipe.mjs`,
 * `tools/research/measure-visuals.mjs`), so a film that was measured carries these numbers and they leave
 * its `unmeasured` list; a film the runner could not read keeps the entries, and nothing is guessed.
 */
export const UNMEASURED = Object.freeze({
  wordsPerMinute: "no caption track in the free metadata; measured from the public timedtext track when one exists",
  firstNumberAtSec: "no caption track in the free metadata; measured from the public timedtext track when one exists",
  firstStakeAtSec: "no caption track in the free metadata; measured from the public timedtext track when one exists",
  shotSeconds: "not in the metadata; measured from the public storyboard frames' own cuts",
  graphicsShare: "not in the metadata; measured by the local eyes on the public storyboard frames",
  // BIG-8 part 1: how the top films hold a viewer, from the same stills and the same caption track.
  promiseKeptAtSec: "the free data has the title and the captions, not the thumbnail picture; measured from the words the caption track says",
  openLoopsPerMinute: "no caption track in the free metadata; the loop ledger reads the public timedtext track when one exists",
  loopPayoffSeconds: "no caption track in the free metadata; the loop ledger reads the public timedtext track when one exists",
  unpaidLoopShare: "no caption track in the free metadata; the loop ledger reads the public timedtext track when one exists",
  rehookSpacingSeconds: "measured from the big jumps between the public storyboard frames; sound hits and silence beats need the audio, which is not read",
  longestNoFactSeconds: "a new fact is counted from a caption that says a figure; a fact said in words alone is not counted",
  longestNoChangeSeconds: "measured from the public storyboard frames' own cuts",
  interruptsPerMinute: "cuts big enough to be a punch-in or a switch; sound hits and silence beats need the audio, which is not read",
  clockMarks: "on-screen clocks are not drawn in the free stills' metadata; counted from the words that count time",
  endingNewFactAtSec: "no caption track in the free metadata; measured from the public timedtext track when one exists",
  endingSeconds: "no caption track in the free metadata; measured from the public timedtext track when one exists",
});

/** The visual measures the ledger stores per film (BIG-6 part 1); a missing one stays null. */
export const VISUAL_MEASURES = Object.freeze(["shotSeconds", "graphicsShare", "archiveShare", "stockShare", "firstNumberAtSec", "disasterShownAtSec", "wordsPerMinute", ...HOLD_RECIPE_KEYS.filter((id) => id !== "chapterCardsPerMinute")]);

const num = (/** @type {unknown} */ v) => (typeof v === "number" && Number.isFinite(v) ? v : null);
const r1 = (/** @type {number} */ v) => Math.round(v * 10) / 10;
const r2 = (/** @type {number} */ v) => Math.round(v * 100) / 100;

/** @param {number[]} list */
export function median(list) {
  const xs = list.filter((v) => Number.isFinite(v)).sort((a, b) => a - b);
  if (!xs.length) return null;
  const mid = Math.floor(xs.length / 2);
  return xs.length % 2 ? xs[mid] : (xs[mid - 1] + xs[mid]) / 2;
}

/** The share of `list` that `test` accepts, or null for an empty list (never 0 for no data).
 * @param {unknown[]} list @param {(v: any) => boolean} test
 */
export function share(list, test) {
  const xs = /** @type {any[]} */ (list).filter((v) => v !== null && v !== undefined);
  if (!xs.length) return null;
  return r2(xs.filter(test).length / xs.length);
}

/** A title that is plainly English (the niche is an English/USA one; a foreign title is not a pattern to copy). */
const looksEnglish = (/** @type {string} */ t) => {
  const letters = [...String(t)].filter((c) => /\p{L}/u.test(c));
  return letters.length >= 8 && letters.filter((c) => /[A-Za-z]/.test(c)).length / letters.length >= 0.95;
};

/**
 * The chapter lengths in seconds, from the real chapter timings: the gaps between turns, and the last
 * chapter's own run to the end of the film. A list that starts after 0 gives the cold open (the house's
 * data never does that: see UNMEASURED.coldOpenSeconds).
 * @param {unknown} starts
 * @param {number | null} durationSeconds
 */
export function chapterGaps(starts, durationSeconds) {
  const at = Array.isArray(starts) ? starts.map(num).filter((/** @type {number | null} */ v) => v !== null).sort((a, b) => a - b) : [];
  const gaps = [];
  for (let i = 1; i < at.length; i += 1) {
    const gap = at[i] - at[i - 1];
    if (gap > 0) gaps.push(gap);
  }
  const last = durationSeconds !== null && at.length ? durationSeconds - at[at.length - 1] : null;
  if (last !== null && last > 0) gaps.push(last);
  // The cold open before the title: the list starts at 0 with its intro, so the first chapter's own length
  // is the stretch before the first turn (the same number reference-prior.json calls firstChapterAfterSeconds).
  const coldOpenSeconds = at.length >= 2 ? at[1] - at[0] : null;
  return { at, gaps, coldOpenSeconds: coldOpenSeconds !== null && coldOpenSeconds > 0 ? coldOpenSeconds : null };
}

/**
 * One reference film, measured. A missing measure is null and named in `unmeasured`, never filled in.
 * @param {any} v a row with id, title, channel, views, viewsPerDay, durationSeconds, chapterStarts, chapterTitles
 * @param {string} at the day it was measured (ISO)
 * @param {any} [visuals] the film's measured visual recipe (engine/src/visual-recipe.mjs recipeOf), if it was read
 */
export function measureReference(v, at, visuals = null) {
  const durationSeconds = num(v.durationSeconds) ?? (num(v.minutes) !== null ? /** @type {number} */ (num(v.minutes)) * 60 : null);
  const minutes = durationSeconds === null ? null : r1(durationSeconds / 60);
  const { at: chapterAt, gaps, coldOpenSeconds } = chapterGaps(v.chapterStarts, durationSeconds);
  const titles = Array.isArray(v.chapterTitles) ? v.chapterTitles.map((/** @type {any} */ t) => String(t ?? "")) : [];
  const shape = titleFormulas(String(v.title ?? ""));
  return {
    videoId: String(v.id ?? v.videoId ?? ""),
    at,
    channel: String(v.channel ?? v.channelTitle ?? ""),
    title: String(v.title ?? ""),
    minutes,
    views: num(v.views),
    viewsPerDay: num(v.viewsPerDay ?? v.perDay),
    titleWords: String(v.title ?? "").trim().split(/\s+/).filter(Boolean).length,
    titleChars: String(v.title ?? "").length,
    formulas: Array.isArray(shape) ? shape : [...(shape ?? [])],
    chapters: chapterAt.length,
    chapterSeconds: gaps.length ? Math.round(/** @type {number} */ (median(gaps))) : null,
    minutesPerChapter: chapterAt.length && minutes !== null ? r1(minutes / chapterAt.length) : null,
    coldOpenSeconds,
    chapterQuestionShare: titles.length ? share(titles, (/** @type {string} */ t) => /\?/.test(t)) : null,
    chapterNumberShare: titles.length ? share(titles, (/** @type {string} */ t) => /\d/.test(t)) : null,
    ...visualFields(visuals),
    unmeasured: [
      ...["wordsPerMinute", "firstNumberAtSec", "firstStakeAtSec", "shotSeconds", "graphicsShare"].filter((id) => !measuredVisual(visuals, id)),
      ...(coldOpenSeconds === null ? ["coldOpenSeconds"] : []),
    ],
  };
}

/** A visual measure is carried only when it is a real number (0 is a real number; null is not). */
function measuredVisual(/** @type {any} */ visuals, /** @type {string} */ id) {
  return Boolean(visuals) && typeof visuals[id] === "number" && Number.isFinite(visuals[id]);
}

/** The visual measures of one film, copied only where they were measured. @param {any} visuals */
export function visualFields(visuals) {
  /** @type {Record<string, number | null>} */
  const out = {};
  for (const id of VISUAL_MEASURES) out[id] = measuredVisual(visuals, id) ? r2(Number(visuals[id])) : null;
  return out;
}

/** Why a row cannot be a reference: named, so a reader sees the set was chosen, not picked by hand. */
function refusal(/** @type {any} */ v) {
  const durationSeconds = num(v.durationSeconds) ?? (num(v.minutes) !== null ? /** @type {number} */ (num(v.minutes)) * 60 : null);
  if (durationSeconds === null) return "no length";
  if (durationSeconds < CRAFT.minMinutes * 60 || durationSeconds > CRAFT.maxMinutes * 60) return `outside ${CRAFT.minMinutes}-${CRAFT.maxMinutes} min`;
  if (!num(v.viewsPerDay ?? v.perDay)) return "no views per day";
  if (!looksEnglish(String(v.title ?? ""))) return "not an English title";
  return null;
}

/**
 * The reference set and its targets: the highest views per day in the niche's 15-60 minute band, at most
 * `perChannel` per channel, measured. Fewer than `minFilms` rows is written down as `enough: false` — the
 * ledger never pretends to have a reference set it does not have.
 * @param {any[]} rows
 * @param {{ at?: string, source?: string, min?: number, visuals?: Record<string, any> }} [o] visuals: videoId → measured recipe
 *   (engine/src/visual-recipe.mjs), from `tools/research/measure-visuals.mjs`; a film without one keeps nulls
 */
export function buildLedger(rows, o = {}) {
  const at = o.at ?? new Date().toISOString().slice(0, 10);
  const min = Math.max(1, Math.round(o.min ?? CRAFT.minFilms));
  const seen = new Set();
  /** @type {Map<string, number>} */
  const perChannel = new Map();
  const chosen = [];
  const counted = { rows: rows.length, refused: 0, duplicate: 0, sameChannel: 0 };
  const ranked = [...rows].filter((v) => v && (v.id ?? v.videoId)).sort((a, b) => Number(b.viewsPerDay ?? b.perDay ?? 0) - Number(a.viewsPerDay ?? a.perDay ?? 0));
  const visuals = o.visuals ?? {};
  for (const v of ranked) {
    if (refusal(v)) { counted.refused += 1; continue; }
    const id = String(v.id ?? v.videoId);
    if (seen.has(id)) { counted.duplicate += 1; continue; }
    const channel = String(v.channel ?? v.channelTitle ?? id);
    const used = perChannel.get(channel) ?? 0;
    if (used >= CRAFT.perChannel) { counted.sameChannel += 1; continue; }
    seen.add(id);
    perChannel.set(channel, used + 1);
    chosen.push(measureReference(v, at, /** @type {any} */ (visuals)[id] ?? null));
    if (chosen.length >= min) break;
  }
  const before = [...rows.filter((v) => v && (v.id ?? v.videoId))].length;
  const targets = targetsOf(chosen);
  const ledger = {
    version: CRAFT.version,
    at,
    source: o.source ?? "docs/research/data/engineering-reference-videos.json",
    selected: { ...counted, candidates: before, films: chosen.length, enough: chosen.length >= CRAFT.minFilms, channels: new Set(chosen.map((f) => f.channel)).size, minFilmBandMinutes: [CRAFT.minMinutes, CRAFT.maxMinutes], perChannel: CRAFT.perChannel, visualsMeasured: chosen.filter((f) => /** @type {any} */ (f).shotSeconds !== null).length },
    targets,
    unmeasured: Object.entries(UNMEASURED).map(([id, why]) => ({ id, why })),
    films: chosen,
  };
      return { ledger, notes: chosen.length >= CRAFT.minFilms ? [] : [{ code: "craft.referenceShort", params: { needed: CRAFT.minFilms, films: chosen.length } }] };
}

/**
 * The targets the planner reads: one number per measure that the reference set really carries, each with the
 * number of films it came from. A measure no film carries is null (and the house standard applies).
 * @param {any[]} films
 */
export function targetsOf(films) {
  const list = films ?? [];
  const med = (/** @type {(f: any) => number | null} */ pick) => median(list.map(pick).filter((v) => v !== null));
  const sh = (/** @type {(f: any) => number | null} */ pick) => {
    const xs = list.map(pick).filter((v) => v !== null);
    return xs.length ? r2(/** @type {number[]} */ (xs).reduce((n, v) => n + /** @type {number} */ (v), 0) / xs.length) : null;
  };
  /** @type {Record<string, number>} */
  const formulas = {};
  const withFormulas = list.filter((f) => Array.isArray(f.formulas) && f.formulas.length);
  for (const f of withFormulas) for (const name of f.formulas) formulas[name] = (formulas[name] ?? 0) + 1;
  for (const name of Object.keys(formulas)) formulas[name] = r2(formulas[name] / Math.max(1, withFormulas.length));
  return {
    films: list.length,
    enough: list.length >= CRAFT.minFilms,
    titleWords: med((f) => num(f.titleWords)),
    titleChars: med((f) => num(f.titleChars)),
    titleNumberShare: sh((f) => (f.formulas ?? []).includes("number-or-money") || (f.formulas ?? []).includes("year") ? 1 : 0),
    titleQuestionShare: sh((f) => (f.formulas ?? []).includes("question") ? 1 : 0),
    formulas,
    chapterSeconds: med((f) => num(f.chapterSeconds)),
    // Only the films that carry a chapter list: a film without one has no cadence to report, not 0 chapters.
    chapters: median((list ?? []).filter((f) => num(f.chapterSeconds) !== null).map((f) => Number(f.chapters))),
    minutesPerChapter: med((f) => num(f.minutesPerChapter)),
    chapterQuestionShare: sh((f) => num(f.chapterQuestionShare)),
    minutes: r1(/** @type {number} */ (med((f) => num(f.minutes)) ?? 0)) || null,
    viewsPerDay: med((f) => num(f.viewsPerDay)),
    coldOpenSeconds: med((f) => num(f.coldOpenSeconds)),
    // The visual recipe (BIG-6 part 1): a median over the films that were read, null when none was.
    // `visualFilms` says how many films stand behind every visual number, so a target is never a guess.
    ...visualTargets(list),
    // BIG-8 part 1: chapter cards per minute, from the chapter list itself (no visual read needed).
    chapterCardsPerMinute: num(med((f) => num(f.minutes))) && num(med((f) => num(f.chapters))) ? r1(/** @type {number} */ (med((f) => num(f.chapters))) / /** @type {number} */ (med((f) => num(f.minutes)))) : null,
  };
}

/**
 * The visual targets: the median of each measure over the films the runner really read. A measure no film
 * carries is null, and the platform then falls back to the house standard rather than a made-up number.
 * @param {any[]} films
 */
export function visualTargets(films) {
  const list = films ?? [];
  const withVisuals = list.filter((f) => num(f.shotSeconds) !== null);
  const med = (/** @type {(f: any) => number | null} */ pick) => median(withVisuals.map(pick).filter((v) => v !== null));
  const avg = (/** @type {(f: any) => number | null} */ pick) => {
    const xs = withVisuals.map(pick).filter((v) => v !== null);
    return xs.length ? r2(/** @type {number[]} */ (xs).reduce((n, v) => n + /** @type {number} */ (v), 0) / xs.length) : null;
  };
  const first = withVisuals.map((f) => num(f.firstNumberAtSec)).filter((v) => v !== null);
  const shown = withVisuals.map((f) => num(f.disasterShownAtSec)).filter((v) => v !== null);
  return {
    visualFilms: withVisuals.length,
    shotSeconds: r1orNull(med((f) => num(f.shotSeconds))),
    graphicsShare: avg((f) => num(f.graphicsShare)),
    archiveShare: avg((f) => num(f.archiveShare)),
    stockShare: avg((f) => num(f.stockShare)),
    firstNumberAtSec: r1orNull(median(first)),
    disasterShownAtSec: r1orNull(median(shown)),
    wordsPerMinute: r1orNull(med((f) => num(f.wordsPerMinute))),
    // BIG-8 part 1: the holding targets, each a median over the films the runner really read.
    firstStakeAtSec: r1orNull(med((f) => num(f.firstStakeAtSec))),
    promiseKeptAtSec: r1orNull(med((f) => num(f.promiseKeptAtSec))),
    openLoopsPerMinute: r1orNull(med((f) => num(f.openLoopsPerMinute))),
    loopPayoffSeconds: r1orNull(med((f) => num(f.loopPayoffSeconds))),
    unpaidLoopShare: r1orNull(med((f) => num(f.unpaidLoopShare))),
    rehookSpacingSeconds: r1orNull(med((f) => num(f.rehookSpacingSeconds))),
    rehookMaxSeconds: r1orNull(med((f) => num(f.rehookMaxSeconds))),
    longestNoFactSeconds: r1orNull(med((f) => num(f.longestNoFactSeconds))),
    longestNoChangeSeconds: r1orNull(med((f) => num(f.longestNoChangeSeconds))),
    interruptsPerMinute: r1orNull(med((f) => num(f.interruptsPerMinute))),
    clockMarks: r1orNull(med((f) => num(f.clockMarks))),
    endingNewFactAtSec: r1orNull(med((f) => num(f.endingNewFactAtSec))),
    endingSeconds: r1orNull(med((f) => num(f.endingSeconds))),
  };
}

/** @param {number | null} v */
const r1orNull = (v) => (v === null ? null : r1(v));

/**
 * A ledger read from disk. Targets are recomputed from the films, so a hand-edited ledger can never carry a
 * target its own films do not support.
 * @param {string} text
 */
export function parseLedger(text) {
  /** @type {{ code: string, params?: Record<string, any> }[]} */
  const notes = [];
  let raw = null;
  try {
    raw = JSON.parse(String(text ?? ""));
  } catch {
    notes.push({ code: "craft.unreadable", params: {} });
  }
  const j = raw && typeof raw === "object" ? raw : {};
  const films = Array.isArray(j.films) ? j.films.filter((/** @type {any} */ f) => f && typeof f.videoId === "string" && typeof f.at === "string") : [];
  if (Array.isArray(j.films) && films.length !== j.films.length) notes.push({ code: "craft.droppedFilms", params: { films: j.films.length - films.length } });
  const targets = targetsOf(films);
  if (films.length < CRAFT.minFilms) notes.push({ code: "craft.referenceShort", params: { needed: CRAFT.minFilms, films: films.length } });
  return {
    ledger: { version: CRAFT.version, at: typeof j.at === "string" ? j.at : "", source: String(j.source ?? ""), selected: j.selected ?? null, targets, unmeasured: j.unmeasured ?? Object.entries(UNMEASURED).map(([id, why]) => ({ id, why })), films },
    notes,
  };
}

/** The ledger as a file: stable JSON, one film per record, written by the weekly job. @param {any} ledger */
export function ledgerJson(ledger) {
  return `${JSON.stringify(ledger, null, 2)}\n`;
}

/** The generated module the planner imports (the same shape as watch-measured.mjs). @param {any} ledger */
export function targetsModuleText(ledger) {
  return [
    "/** Written by tools/research/build-craft-ledger.mjs (weekly, youtube-watch.yml). Do not edit by hand. */",
    `export const CRAFT_TARGETS = Object.freeze(${JSON.stringify(ledger.targets, null, 2)});`,
    `export const CRAFT_LEDGER_AT = ${JSON.stringify(String(ledger.at ?? ""))};`,
    `export const CRAFT_LEDGER_FILMS = ${JSON.stringify(Array.isArray(ledger.films) ? ledger.films.length : 0)};`,
    "",
  ].join("\n");
}

/**
 * "Behind the best by X": our film's own measured numbers against the ledger's targets, worst first. A
 * measure we did not measure (null) is absent, never zero; a measure we beat is absent too (no praise).
 * @param {{ chapterSeconds?: number | null, titleWords?: number | null, minutes?: number | null }} ours
 * @param {any} targets
 * @returns {{ id: string, value: number, target: number, unit: string, by: number, text: { en: string, bn: string } }[]}
 */
export function behindTheBest(ours, targets) {
  /** @type {any[]} */
  const out = [];
  const add = (/** @type {string} */ id, /** @type {unknown} */ value, /** @type {unknown} */ target, /** @type {string} */ unit, /** @type {string} */ metric) => {
    const v = num(value), t = num(target);
    if (v === null || t === null) return;
    const by = r1(v - t);
    if (!(by > 0)) return;
    out.push({ id, value: r1(v), target: r1(t), unit, by, text: behindText(metric, v, t, by, unit) });
  };
  add("chapterSeconds", ours?.chapterSeconds, targets?.chapterSeconds, "s", "chapter");
  add("titleWords", ours?.titleWords, targets?.titleWords, "words", "title");
  add("minutes", ours?.minutes, targets?.minutes, "min", "minutes");
  out.sort((a, b) => b.by / Math.max(1, b.target) - a.by / Math.max(1, a.target));
  return out;
}

/** The line in both languages (the catalog's own messages, `craft.*`). */
function behindText(/** @type {string} */ metric, /** @type {number} */ value, /** @type {number} */ target, /** @type {number} */ by, /** @type {string} */ unit) {
  return msg("craft.behind", { metric, value: r1(value), target: r1(target), by: r1(by), unit });
}
