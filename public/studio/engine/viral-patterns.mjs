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
import { TITLE_MAX, THUMB_WORDS, scoreTitle, titleMarket } from "./packaging.mjs";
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

/**
 * Where the niche's winners leave room (docs/research/WINNING_EDGES.md, 20 Dec 2026): the other half of the library.
 * Each line is something the measured winners rarely do, ranked by how likely it moves views; `evidence` says whether it
 * rests on our measurement, a public source, or judgement. The loop shows the first edge of a weak dimension beside the
 * winners, so a fixer aims past the winners, not just at them.
 */
export const EDGES = Object.freeze({
  read: "2026-12-20",
  doc: "docs/research/WINNING_EDGES.md",
  /** @type {ReadonlyArray<{ id: string, dims: string[], rule: string, evidence: string }>} */
  list: Object.freeze([
    { id: "proof", dims: ["safety", "pictures", "script"], rule: "show the source of every key claim on screen (report page zoomed, line highlighted) and credit borrowed footage", evidence: "YouTube inauthentic-content rule (16 Jul 2026) and specialist backlash on AI docs [fact]; archive only 8% of winners' footage [measured]" },
    { id: "different", dims: ["packaging", "thumbnail", "title"], rule: "no two films share opening shot kind, music bed, title formula and thumbnail layout; 3 of 5 repeats blocks", evidence: "repetitive or template-based uploads are not monetised [fact]" },
    { id: "mechanism", dims: ["animation", "script"], rule: "one animated failure replay of the exact mechanism at the cause reveal, the failing part lit red, teased earlier", evidence: "3D diagrams 4% of winners' running time [measured, 8 films]" },
    { id: "thenNow", dims: ["pictures", "grade"], rule: "restore and colour the archive (labelled colourised), match-cut to the same place today", evidence: "colourised archive 0%, black-and-white 1% in winners [measured, 8 films]" },
    { id: "climaxOpen", dims: ["hook", "sound"], rule: "open on the failure itself with its real sound, a held silence, then the title", evidence: "only 31% of winners open on the climax; first sound effect in only 52% [measured, 48 hooks]" },
    { id: "clock", dims: ["retention", "animation"], rule: "an on-screen countdown to the failure that returns at every chapter turn", evidence: "accident investigation is the largest rise pattern, 45 of 200 [measured]; clock as open loop [estimate]" },
    { id: "people", dims: ["script", "hook"], rule: "a named person and the human cost by 15 s; close on where they are now", evidence: "first stake at 43.5 s median [measured]; named cost recurs in top rows [measured]" },
    { id: "today", dims: ["script", "title"], rule: "tie the cause to a structure the viewer lives with now, sourced", evidence: "hidden-system, it-is-broken and mystery angles rise 3x channel median [measured, top 200]" },
    { id: "bursts", dims: ["motion", "sound", "retention"], rule: "three trailer-style bursts (cold open, midpoint, the failure): speed ramp, match cut, J-cut, sub-bass hit, 0.6-1 s drop-out before the reveal; 4-6 s rhythm elsewhere", evidence: "winners cut every 4.5 s [measured]; sound floor and hits lifted our retention 7 to 7.5 [measured, one film]" },
    { id: "globe", dims: ["pictures", "animation"], rule: "globe fly-in to the exact place on its first mention (existing geomap fly)", evidence: "maps and globe 4% of winners' running time [measured]" },
    { id: "splitThumb", dims: ["thumbnail"], rule: "a then/now or intact/failed split of the same place with one number", evidence: "DAY 1 vs DAY 4,745 thumbnail 2.18x its channel median [measured, market study]" },
    { id: "terms", dims: ["script", "sync"], rule: "niche terms checked and pronounced right before the voice (marine, aviation, civil)", evidence: "specialists mock wrong terminology [fact, forum]" },
  ]),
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
  for (const e of EDGES.list) for (const dim of e.dims) out[dim]?.push(p(`edge.${e.id}`, `beyond the winners: ${e.rule}`, true, `${EDGES.doc} (${EDGES.read}): ${e.evidence}`));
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
    .map((title, i) => ({ title, i, house: scoreTitle(title, ctx).score, fit: titleFit(title), market: titleMarket(title) }))
    .sort((a, b) => b.house - a.house || b.market - a.market || b.fit - a.fit || a.i - b.i);
  return { best: ranked[0] ?? null, ranked };
}
