/**
 * The viral pattern library: what the niche's top films do, one list per scorecard dimension (16 Dec 2026).
 *
 * Nothing here is a new study and no number is typed in by hand. The platform already measured the winners in four
 * places, each with its own honesty note; this module is the one view of them that the quality loop and the agents read:
 *   - engine/src/film-recipe.mjs `filmRecipe()`: shot length, graphics share, first number, first stake, chapter gap,
 *     reveal positions and the first minute's beats, measured in the watched films (docs/research/YOUTUBE_WATCH_MEASURED.md),
 *     or the house floor where too few were measured (the recipe tags which).
 *   - engine/src/craft-targets.mjs `CRAFT_TARGETS`: title length and formula shares, chapters, length and cold open of
 *     the 30 top films of the craft ledger (built weekly from 2,734 reference videos, docs/research/CRAFT_LEDGER.md).
 *   - engine/src/reference-prior.mjs `titleFormulas()`: the formula a title uses (same regexes the ledger counted with).
 *   - engine/src/frame-judge.mjs `HOUSE`, engine/src/packaging.mjs (title and thumbnail words), engine/src/film-score.mjs:
 *     the house rules the judges already score with.
 * The spoken first 30 s and real retention curves are not visible from outside (reference-prior honesty note); where
 * a pattern rests on the house floor instead of a measurement, its `source` says so.
 */
import { CRAFT_LEDGER_AT, CRAFT_TARGETS } from "./craft-targets.mjs";
import { filmRecipe } from "./film-recipe.mjs";
import { HOUSE } from "./frame-judge.mjs";
import { TITLE_MAX, THUMB_WORDS, scoreTitle } from "./packaging.mjs";
import { titleFormulas } from "./reference-prior.mjs";

/** @typedef {{ id: string, rule: string, value: number | string | boolean | number[] | null, source: string }} Pattern */

/**
 * The platform the owner named to beat (kutly.io, read from its public page on 16 Dec 2026; no account, its sample
 * clips could not be fetched from the cloud session, so this is what it says it does, not what was watched). Each line is
 * where its own page leaves a gap our films must fill; the loop shows it beside the winners for that dimension.
 */
export const RIVAL = Object.freeze({
  name: "kutly.io",
  read: "2026-12-16",
  beat: Object.freeze({
    pictures: "its page names only \"curated footage and generated visuals\": ours must show real archive of the event itself, each picture naming its line",
    animation: "three template motion styles (maps, timelines, typography): ours must animate the failure's mechanism, not decorate",
    sound: "no sound effects named at all: ours must land hits on cuts and reveals",
    script: "generic formats (narrative, explainer, top 10, countdown) for any niche: ours must build the engineering cause to a late reveal",
    thumbnail: "12 template styles: ours must be a true picture of the subject with one stake",
    retention: "8 to 30 minutes: ours must hold 23 to 45 minutes with a re-hook every chapter",
  }),
});

const LEDGER = `craft ledger, ${CRAFT_TARGETS.films} top films (${CRAFT_LEDGER_AT})`;

/**
 * Every pattern, by scorecard dimension (engine/src/film-score.mjs SCORECARD_DIMENSIONS).
 * @param {ReturnType<typeof filmRecipe>} [recipe]
 * @returns {Record<string, Pattern[]>}
 */
export function viralPatterns(recipe = filmRecipe()) {
  const t = CRAFT_TARGETS;
  const h = recipe.hook;
  const top = Object.entries(t.formulas ?? {}).filter(([k]) => k !== "plain-statement").sort((a, b) => b[1] - a[1]).slice(0, 4);
  /** @type {(id: string, rule: string, value: Pattern["value"], source: string) => Pattern} */
  const p = (id, rule, value, source) => ({ id, rule, value, source });
  /** @type {Record<string, Pattern[]>} */
  const out = {
    thumbnail: [
      p("thumb.words", "2 to 4 words on the picture, readable on a phone", [THUMB_WORDS.min, THUMB_WORDS.max], "house rule (packaging.mjs, thumbnail market study 15 Dec)"),
      p("thumb.truePicture", "a true photograph or film frame of the subject, one stake, no fake image", true, "house rule (thumbnail-style.json)"),
      p("thumb.variants", "three different thumbnails from three different pictures", 3, "house rule (frame judge)"),
    ],
    title: [
      p("title.chars", "about this many characters, never over the limit", t.titleChars ?? null, LEDGER),
      p("title.max", "hard limit in characters", TITLE_MAX, "house rule (packaging.mjs)"),
      p("title.number", "share of top titles with a number or money", t.titleNumberShare ?? null, LEDGER),
      p("title.formulas", "the formulas the top titles use most", top.map(([k, v]) => `${k} ${Math.round(v * 100)}%`).join(", "), LEDGER),
      p("title.gap", "a stake and a curiosity gap (how, why, what, or a question), no clickbait", true, "house rule (packaging.mjs scoreTitle)"),
    ],
    hook: [
      p("hook.cuts30", "cuts in the first 30 s (low, middle, high)", [h.cutsFirst30.lo, h.cutsFirst30.median, h.cutsFirst30.hi], h.cutsFirst30.source),
      p("hook.firstNumber", "first hard number said by this second", recipe.firstNumberBySec.value, recipe.firstNumberBySec.source),
      p("hook.promise", "the title's promise is paid (said or shown) by this second", h.promisePaidBySec.value, h.promisePaidBySec.source),
      p("hook.rehook", "a second hook by this second", h.rehookBySec.value, h.rehookBySec.source),
      p("hook.music", "music starts by this second", h.musicBySec.value, h.musicBySec.source),
      p("hook.coldOpen", "the cold open shows the climax first", h.coldOpenClimax.value, h.coldOpenClimax.source),
      p("hook.coldOpenSeconds", "the cold open before the title runs about this long", t.coldOpenSeconds ?? null, LEDGER),
    ],
    retention: [
      p("ret.shot", "seconds per shot (middle half of the winners)", [recipe.shot.lo, recipe.shot.median, recipe.shot.hi], recipe.shot.source),
      p("ret.chapterGap", "a chapter turn (a re-hook) at least this often, seconds", recipe.chapterGapSeconds.value, recipe.chapterGapSeconds.source),
      p("ret.chapters", "chapters in a film of this length", t.chapters ?? null, LEDGER),
      p("ret.noFlat", "no 15 s without a change on screen or in sound", 15, "house rule (retention-proxy)"),
    ],
    script: [
      p("script.stake", "the human stake is said by this second", recipe.firstStakeBySec.value, recipe.firstStakeBySec.source),
      p("script.firstReveal", "the first reveal sits at this share of the film", recipe.reveal.first.value, recipe.reveal.first.source),
      p("script.lastReveal", "the last (cause) reveal sits at this share of the film", recipe.reveal.last.value, recipe.reveal.last.source),
      p("script.minutes", "film length in minutes", t.minutes ?? null, LEDGER),
      p("script.chapterQuestion", "share of chapter titles that ask a question", t.chapterQuestionShare ?? null, LEDGER),
    ],
    pictures: [
      p("pic.relevance", "pictures that name their line, mean relevance at least", HOUSE.relevance, "house rule (frame judge)"),
      p("pic.archive", "share of real archive of the event", HOUSE.archiveShare, "house rule (frame judge)"),
      p("pic.reuse", "one source shown at most this many times", HOUSE.maxSourceUses, "house rule (frame judge)"),
    ],
    animation: [
      p("anim.graphics", "share of the film that is maps, diagrams and animation (low, middle, high)", [recipe.graphics.lo, recipe.graphics.median, recipe.graphics.hi], recipe.graphics.source),
      p("anim.textCards", "plain text cards at most this share of the film", HOUSE.textShare, "house rule (frame judge)"),
    ],
    motion: [p("motion.share", "share of the film that moves", HOUSE.movingShare, "house rule (frame judge)")],
    grade: [p("grade.clean", "every picture graded, no exposure jump, no blocking finish finding", true, "house rule (finish-report)")],
    sound: [
      p("sound.hits", "sound hits a minute (low, high)", HOUSE.sfxPerMinute, "house rule (frame judge)"),
      p("sound.sfx", "the first sound effect by this second", h.sfxBySec.value, h.sfxBySec.source),
    ],
    sync: [p("sync.share", "cuts and cards within 0.3 s of their word", 0.95, "house rule (sync-audit)")],
    safety: [p("safety.facts", "no invented quote, every claim sourced or hedged, advertiser-safe", true, "house rule (film-safety)")],
    packaging: [
      p("pack.chapters", "chapters in the description, at least", 3, "house rule (upload kit)"),
      p("pack.description", "description characters, at least", 200, "house rule (upload kit)"),
    ],
  };
  for (const [dim, gap] of Object.entries(RIVAL.beat)) out[dim]?.push(p(`rival.${dim}`, `beat ${RIVAL.name}: ${gap}`, true, `${RIVAL.name} public page (${RIVAL.read})`));
  return out;
}

/**
 * How much a title looks like the top titles: the winners' share of every formula it uses (plain statement counts 0),
 * so a title with a number and a how/why opener outranks a plain one. Used only to break a tie the house title rules leave.
 * @param {string} title
 */
export function titleFit(title) {
  const shares = /** @type {Record<string, number>} */ (CRAFT_TARGETS.formulas ?? {});
  return Math.round(titleFormulas(title).filter((f) => f !== "plain-statement").reduce((s, f) => s + (shares[f] ?? 0), 0) * 100) / 100;
}

/**
 * The best of the titles a film already has: the house rules first (packaging.mjs scoreTitle, the same score the frame
 * judge gives), then the fit to the top titles. Never writes a new title: it only chooses among the film's own.
 * @param {string[]} titles
 * @param {{ narration?: string }} [ctx]
 */
export function bestTitle(titles, ctx = {}) {
  const seen = new Set();
  const ranked = titles
    .map((x) => String(x ?? "").trim())
    .filter((x) => x && !seen.has(x) && seen.add(x))
    .map((title, i) => ({ title, i, house: scoreTitle(title, ctx).score, fit: titleFit(title) }))
    .sort((a, b) => b.house - a.house || b.fit - a.fit || a.i - b.i);
  return { best: ranked[0] ?? null, ranked };
}

/** Narration speed used to turn the patterns' seconds into words (the bar's 140-160 words a minute). */
export const SCRIPT_WPM = 150;

/** @param {Record<string, Pattern[]>} p @param {string} dim @param {string} id */
const patternValue = (p, dim, id) => p[dim]?.find((x) => x.id === id)?.value;

/**
 * The script writer's share of the library, as prompt lines: only what the reference bar (barBrief) does
 * not already say, turned from seconds into words. Advisory: never a reason to invent a fact.
 * @param {ReturnType<typeof filmRecipe>} [recipe]
 */
export function scriptBrief(recipe = filmRecipe()) {
  const p = viralPatterns(recipe);
  const w = (/** @type {number} */ s) => Math.round((s * SCRIPT_WPM) / 60);
  const first = Number(patternValue(p, "hook", "hook.firstNumber")) || 12.5;
  const rehook = Number(patternValue(p, "hook", "hook.rehook")) || 30;
  const stake = Number(patternValue(p, "script", "script.stake")) || 43.5;
  const reveal1 = Number(patternValue(p, "script", "script.firstReveal")) || 0.23;
  const reveal2 = Number(patternValue(p, "script", "script.lastReveal")) || 0.7;
  return [
    "PATTERNS FROM THE FILMS THAT WIN THIS NICHE (measured; follow them with facts from the SOURCE only):",
    `- The first hard number or date from the SOURCE is spoken within the first ${w(first)} words.`,
    `- A second hook (a new question or a sharp turn) comes by word ${w(rehook)}; the human stake (who could die, lose or pay) is plain by word ${w(stake)}.`,
    `- Hold the cause back: a first reveal near ${Math.round(reveal1 * 100)}% of the film, the engineering cause near ${Math.round(reveal2 * 100)}%, built step by step so the late reveal pays off.`,
    "- Each part opens on a turn or a question that pulls the viewer into it; no part opens on background.",
  ].join("\n");
}

/** Spoken or written numbers a listener hears as a hard figure. */
const NUMBER_WORD = /\b(\d[\d,.]*|one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve|thirteen|fourteen|fifteen|sixteen|seventeen|eighteen|nineteen|twenty|thirty|forty|fifty|sixty|seventy|eighty|ninety|hundred|thousand|million|billion|dozens?)\b/i;

/**
 * The pre-voice check of the opening against the hook patterns. Returns findings (empty: the opening holds).
 * @param {string} text the first part's narration
 * @param {ReturnType<typeof filmRecipe>} [recipe]
 * @returns {{ id: string, rule: string, at: number | null, by: number }[]}
 */
export function openingCheck(text, recipe = filmRecipe()) {
  const p = viralPatterns(recipe);
  const words = String(text ?? "").split(/\s+/).filter(Boolean);
  const by = (/** @type {number} */ s) => Math.round((s * SCRIPT_WPM) / 60);
  const firstBy = by(Number(patternValue(p, "hook", "hook.firstNumber")) || 12.5);
  const hookBy = by(Number(patternValue(p, "hook", "hook.rehook")) || 30);
  const numberAt = words.findIndex((w) => NUMBER_WORD.test(w));
  const turnAt = words.findIndex((w, i) => i > 0 && (/\?$/.test(w) || /^(but|until|then|yet)\b/i.test(w)));
  /** @type {{ id: string, rule: string, at: number | null, by: number }[]} */
  const out = [];
  if (numberAt < 0 || numberAt >= firstBy) out.push({ id: "hook.firstNumber", rule: `a hard number or date within the first ${firstBy} words`, at: numberAt < 0 ? null : numberAt + 1, by: firstBy });
  if (turnAt < 0 || turnAt >= hookBy) out.push({ id: "hook.rehook", rule: `a question or a turn within the first ${hookBy} words`, at: turnAt < 0 ? null : turnAt + 1, by: hookBy });
  return out;
}
