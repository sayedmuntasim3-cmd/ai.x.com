/**
 * W16: the ONE winning recipe. Every number a film is planned to and judged against, read from one place:
 * `watch-measured.mjs` (what Gemini measured by watching the winners, rewritten daily). The shot planner
 * (pacing.mjs, attention.mjs, local/voice-film.mjs), the judge (film-judge.mjs) and the studio's recipe table all call
 * `filmRecipe()`; nobody keeps a private copy of "how long a shot is" or "when the first number comes".
 *
 * Every number says where it comes from: `measured in N films` or `house floor` (our own opinion, used until enough
 * films are measured). A house number is never dressed up as a measurement. Pure: no network, no disk.
 */
import { WATCH_MEASURED } from "./watch-measured.mjs";
import { MIN_HOOKS_FOR_TARGETS } from "./youtube-watch.mjs";

const isNum = (/** @type {unknown} */ v) => typeof v === "number" && Number.isFinite(v);
const r1 = (/** @type {number} */ v) => Math.round(v * 10) / 10;
const r2 = (/** @type {number} */ v) => Math.round(v * 100) / 100;

/** The house floor for the hook (the craft ledger's rules in attention.mjs): a cut every 2-3 s for 30 s, the number by 20 s. */
export const HOUSE_HOOK = Object.freeze({ cutsFirst30: { lo: 10, median: 12, hi: 15 }, numberBySec: 20, promisePaidBySec: 30, rehookBySec: 45, musicBySec: 5, sfxBySec: 15, mapBySec: 45, coldOpenClimax: true });

/**
 * @typedef {{ lo: number, median: number, hi: number, source: string }} Range
 * @typedef {{ value: number, source: string }} One
 * @typedef {{ from: number, to: number, visual: string | null, source: string }} HookWindow
 */

/**
 * The recipe. `measured` is WATCH_MEASURED (or a test double).
 * @param {{ n?: number, summary?: any, hook?: { n?: number, targets?: any } | null } | null | undefined} measured
 */
export function filmRecipe(measured = WATCH_MEASURED) {
  const m = measured ?? {};
  const s = m.summary ?? {};
  const films = isNum(m.n) ? Number(m.n) : 0;
  // A measured number is used as soon as it exists; the tag tells how much to trust it (the judge has always read it so).
  const film = films >= 5 ? `measured in ${films} films` : "our craft floor (too few films measured)";
  const hookFilms = isNum(m.hook?.n) ? Number(m.hook?.n) : 0;
  const ht = hookFilms >= MIN_HOOKS_FOR_TARGETS ? (m.hook?.targets ?? {}) : {};
  const hook = hookFilms >= MIN_HOOKS_FOR_TARGETS ? `measured in ${hookFilms} first minutes` : "house floor (too few first minutes measured)";
  /** A measured middle is always used; a missing edge falls back to the house edge, never crossing the middle. @param {any} lo @param {any} med @param {any} hi @param {[number, number, number]} house @param {string} tag @returns {Range} */
  const range = (lo, med, hi, house, tag) => (isNum(med)
    ? { lo: isNum(lo) && lo <= med ? lo : Math.min(house[0], med), median: med, hi: isNum(hi) && hi >= med ? hi : Math.max(house[2], med), source: tag }
    : { lo: house[0], median: house[1], hi: house[2], source: "house floor" });
  /** @param {any} v @param {number} house @param {string} tag @returns {One} */
  const one = (v, house, tag) => (isNum(v) ? { value: v, source: tag } : { value: house, source: "house floor" });
  const cuts = ht.cutsFirst30;
  /** @type {HookWindow[]} */
  const windows = [[0, 5], [5, 15], [15, 30], [30, 60]].map(([from, to], i) => {
    const w = (ht.windows ?? [])[i];
    return { from, to, visual: typeof w?.visual === "string" ? w.visual : null, source: typeof w?.visual === "string" ? hook : "not measured yet" };
  });
  return {
    films,
    hookFilms,
    /** Seconds per shot: the middle half of the winners. */
    shot: range(s.shotSeconds?.p25, s.shotSeconds?.median, s.shotSeconds?.p75, [3, 5, 7], film),
    /** Share of the film that is maps, diagrams and animation. */
    graphics: range(s.graphicsShare?.p25, s.graphicsShare?.median, s.graphicsShare?.p75, [0.1, 0.2, 0.3], film),
    firstNumberBySec: one(isNum(s.firstNumberAtSec) ? Math.min(30, s.firstNumberAtSec) : null, HOUSE_HOOK.numberBySec, film),
    firstStakeBySec: one(isNum(s.firstStakeAtSec) ? Math.min(60, s.firstStakeAtSec) : null, 45, film),
    chapterGapSeconds: one(isNum(s.chapterGapSeconds) ? Math.min(300, s.chapterGapSeconds) : null, 240, film),
    /** Where the reveals sit, as a share of the film. */
    reveal: { first: one(s.firstRevealAtFraction, 0.35, film), last: one(s.lastRevealAtFraction, 0.72, film) },
    hook: {
      cutsFirst30: range(cuts?.lo, cuts?.median, cuts?.hi, [HOUSE_HOOK.cutsFirst30.lo, HOUSE_HOOK.cutsFirst30.median, HOUSE_HOOK.cutsFirst30.hi], hook),
      musicBySec: one(ht.musicBySec, HOUSE_HOOK.musicBySec, hook),
      sfxBySec: one(ht.sfxBySec, HOUSE_HOOK.sfxBySec, hook),
      mapBySec: one(ht.mapBySec, HOUSE_HOOK.mapBySec, hook),
      promisePaidBySec: one(ht.promisePaidBySec, HOUSE_HOOK.promisePaidBySec, hook),
      rehookBySec: one(ht.rehookBySec, HOUSE_HOOK.rehookBySec, hook),
      coldOpenClimax: { value: isNum(ht.coldOpenClimaxShare) ? ht.coldOpenClimaxShare >= 0.5 : HOUSE_HOOK.coldOpenClimax, source: isNum(ht.coldOpenClimaxShare) ? hook : "house floor" },
      windows,
    },
  };
}

/** The longest a picture may hold in the first 30 s, from the recipe's cut count (never outside 2 to 3.6 s). @param {ReturnType<typeof filmRecipe>} [recipe] */
export function hookShotCeiling(recipe = filmRecipe()) {
  const c = recipe.hook.cutsFirst30;
  return c.source === "house floor" ? null : Math.min(3.6, Math.max(2, r1(30 / Math.max(1, c.median))));
}

// One clock for a timeline, independent of the number of editorial cuts.
// A moment can also be mirrored in .graphic. Its local visibility wins.
// This is timeline coverage, not a claim that the pixels passed inspection.
const textTemplate = /^(?:kinetic(?:-type)?|lowerThird|title|chapter|quote|document|datestamp|onPicture|stat)$/i;
const drawnType = /^(?:diagram|mechanism|timeline|map|chart|counter|animation|graph|3d)$/i;

/** @param {any} v @returns {[number,number]|null} */
export function drawingInterval(v) {
  if (!v || v.type === "black") return null;
  const start = Number(v.start), end = Number(v.end);
  if (!Number.isFinite(start) || !Number.isFinite(end) || end <= start) return null;
  const whole = v.map || v.chart || v.counter;
  if (whole) return [start, end];
  const m = v.moment;
  if (m && (!v.graphic || v.graphic.template === m.template)) {
    if (m.failed || !m.template || textTemplate.test(m.template)) return null;
    const at = Number(m.at ?? start), until = at + Number(m.seconds);
    return Number.isFinite(at) && Number.isFinite(until) && Math.min(end, until) > Math.max(start, at)
      ? [Math.max(start, at), Math.min(end, until)] : null;
  }
  if (v.graphic?.failed || textTemplate.test(v.graphic?.template)) return null;
  return v.graphic?.template || drawnType.test(v.shotType) || drawnType.test(v.type) ? [start, end] : null;
}

/** @param {any[]} items @param {number} duration */
export function drawingTime(items, duration) {
  const ranges = items.flatMap(v => {
    const interval = drawingInterval(v);
    return interval ? [interval] : [];
  }).sort((a,b) => a[0] - b[0]);
  let cursor = 0, seconds = 0;
  /** @type {number|null} */
  let first = null;
  for (const [a,b] of ranges) {
    const from = Math.max(a,cursor), to = Math.min(duration,b);
    if (!(to > from)) continue;
    first ??= from;
    seconds += to - from;
    cursor = to;
  }
  return { seconds, share: duration > 0 ? seconds / duration : 0, first };
}

/**
 * A planned film (or a finished timeline) measured the way the recipe is stated. Anything the plan cannot show stays out
 * (it reads "unknown", never "ok").
 * @param {{ video?: any[], shots?: any[], narration?: any[], captions?: any[], durationSeconds?: number, sfx?: { start: number }[], musicStartsAt?: number | null, reveals?: number[], openLoops?: number[] }} plan
 */
export function recipeMeasures(plan) {
  const items = (plan.video ?? plan.shots ?? []).filter((/** @type {any} */ v) => v && v.type !== "black");
  const starts = items.map((/** @type {any} */ v) => Number(v.start));
  const ends = items.map((/** @type {any} */ v, /** @type {number} */ i) => Number(v.end ?? starts[i]));
  const duration = Number(plan.durationSeconds) || (ends.length ? Math.max(...ends) : 0);
  const words = (plan.narration ?? plan.captions ?? []).map((/** @type {any} */ n) => ({ start: Number(n.start), text: String(n.text ?? "").replace(/\[[^\]]*\]/g, "") })).filter((/** @type {any} */ n) => n.text.trim() && Number.isFinite(n.start));
  /** @type {Record<string, number>} */ const out = {};
  if (items.length && duration > 0) {
    out.shotSeconds = r1(duration / items.length);
    const gfx = drawingTime(items, duration);
    out.graphicsShare = r2(gfx.share);
    if (gfx.first != null) out.firstMapAt = r1(gfx.first);
    out.cutsFirst30 = starts.filter((t) => t > 0 && t < 30).length;
  }
  const num = /\b(\d[\d,.]*|hundred|thousand|million|billion|(?:twenty|thirty|forty|fifty|sixty|seventy|eighty|ninety)(?:-\w+)?)\b/i;
  const firstNum = words.find((/** @type {any} */ n) => num.test(n.text));
  if (firstNum) out.firstNumberAt = r1(firstNum.start);
  // The first re-hook: a question in the narration or an open loop the plan schedules, after the opening seconds.
  const q = words.find((/** @type {any} */ n) => n.text.includes("?") && n.start >= 5);
  const loops = (plan.openLoops ?? []).filter((t) => isNum(t) && t >= 5);
  const rehooks = [...(q ? [q.start] : []), ...loops];
  if (rehooks.length) out.firstRehookAt = r1(Math.min(...rehooks));
  if (isNum(plan.musicStartsAt)) out.musicStartsAt = r1(Number(plan.musicStartsAt));
  if (plan.sfx?.length) out.firstSfxAt = r1(Math.min(...plan.sfx.map((e) => Number(e.start))));
  if (plan.reveals?.length && duration > 0) { out.firstRevealFraction = r2(Math.min(...plan.reveals) / duration); out.lastRevealFraction = r2(Math.max(...plan.reveals) / duration); }
  return out;
}

/**
 * The plan against the recipe: one row per measure, `status` ok / low / high / unknown, `by` how far outside.
 * @param {Record<string, number>} measures from recipeMeasures
 * @param {ReturnType<typeof filmRecipe>} [recipe]
 */
export function recipeDeviations(measures, recipe = filmRecipe()) {
  /** @param {string} id @param {number | undefined} v @param {number | null} lo @param {number | null} hi @param {string} source @param {string} unit */
  const row = (id, v, lo, hi, source, unit) => {
    const value = isNum(v) ? Number(v) : null;
    const status = value === null ? "unknown" : lo !== null && value < lo ? "low" : hi !== null && value > hi ? "high" : "ok";
    const by = value === null || status === "ok" || status === "unknown" ? 0 : r2(status === "low" ? /** @type {number} */ (lo) - value : value - /** @type {number} */ (hi));
    // A film that cuts faster than the middle half of the winners is a style choice, not a fault: it is shown, not sent to the Boss round.
    return { id, value, lo, hi, status, by, unit, source, route: status === "high" || (status === "low" && id !== "shotSeconds") };
  };
  const h = recipe.hook;
  const rows = [
    row("shotSeconds", measures.shotSeconds, recipe.shot.lo, recipe.shot.hi, recipe.shot.source, "s"),
    row("graphicsShare", measures.graphicsShare, recipe.graphics.lo, recipe.graphics.hi, recipe.graphics.source, "share"),
    row("firstNumberAt", measures.firstNumberAt, null, recipe.firstNumberBySec.value, recipe.firstNumberBySec.source, "s"),
    row("cutsFirst30", measures.cutsFirst30, h.cutsFirst30.lo, null, h.cutsFirst30.source, "cuts"),
    row("firstMapAt", measures.firstMapAt, null, h.mapBySec.value, h.mapBySec.source, "s"),
    row("firstRehookAt", measures.firstRehookAt, null, h.rehookBySec.value, h.rehookBySec.source, "s"),
    row("musicStartsAt", measures.musicStartsAt, null, h.musicBySec.value, h.musicBySec.source, "s"),
    row("firstSfxAt", measures.firstSfxAt, null, h.sfxBySec.value, h.sfxBySec.source, "s"),
    row("firstRevealFraction", measures.firstRevealFraction, recipe.reveal.first.value - 0.1, null, recipe.reveal.first.source, "share"),
    row("lastRevealFraction", measures.lastRevealFraction, null, recipe.reveal.last.value + 0.1, recipe.reveal.last.source, "share"),
  ];
  const known = rows.filter((r) => r.status !== "unknown");
  return { rows, known: known.length, off: known.filter((r) => r.status !== "ok").length };
}

/**
 * The recipe as table rows for the studio (en + bn in messages.mjs under `recipe.*`).
 * @param {ReturnType<typeof filmRecipe>} [recipe]
 * @returns {{ id: string, value: string, source: string, measured: boolean }[]}
 */
export function recipeRows(recipe = filmRecipe()) {
  const h = recipe.hook;
  const pct = (/** @type {number} */ v) => `${Math.round(v * 100)}%`;
  const rows = [
    { id: "shot", value: `${recipe.shot.lo}–${recipe.shot.hi} s (${recipe.shot.median})`, source: recipe.shot.source },
    { id: "graphics", value: `${pct(recipe.graphics.lo)}–${pct(recipe.graphics.hi)}`, source: recipe.graphics.source },
    { id: "number", value: `≤ ${recipe.firstNumberBySec.value} s`, source: recipe.firstNumberBySec.source },
    { id: "stake", value: `≤ ${recipe.firstStakeBySec.value} s`, source: recipe.firstStakeBySec.source },
    { id: "cuts", value: `${h.cutsFirst30.lo}–${h.cutsFirst30.hi} / 30 s`, source: h.cutsFirst30.source },
    { id: "promise", value: `≤ ${h.promisePaidBySec.value} s`, source: h.promisePaidBySec.source },
    { id: "rehook", value: `≤ ${h.rehookBySec.value} s`, source: h.rehookBySec.source },
    { id: "music", value: `≤ ${h.musicBySec.value} s`, source: h.musicBySec.source },
    { id: "reveal", value: `${pct(recipe.reveal.first.value)}–${pct(recipe.reveal.last.value)}`, source: recipe.reveal.first.source },
  ];
  return rows.map((r) => ({ ...r, measured: !/floor|not measured/.test(r.source) }));
}
