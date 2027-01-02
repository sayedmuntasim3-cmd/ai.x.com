#!/usr/bin/env node
/**
 * The eyes of the asset engine (mission M3; roster: Exact Asset Finder, Scene-to-Footage Matchmaker,
 * Release & Property Risk Reviewer). After the picture plan, every stock shot of a voiceover film is
 * searched again in the film's world (beats.json: country, city, era, money, people), 50-200 free
 * candidates per shot are gathered, OpenCLIP looks at every thumbnail (rank.py, CPU, cached), and the
 * best on-topic pick is chosen in film order. Off-world pictures (another country's money or people,
 * abstract backgrounds, film strips, another continent) are pushed down; watermarks, duplicates,
 * portrait frames and anything under 1080p (video) or 1600 px (stills) are refused outright.
 *
 *   node render/asset-rank/rerank.mjs --run <run folder> [--python <python with open_clip>] [--sheet]
 *
 * Reads run/media-C1.json (the plan's picks), run/beats.json (M2's Director pass, optional) and
 * run/understanding.json (topic words). Writes media-C1.json in place (the old one is kept as
 * media-C1.before.json) with a `why` on every pick, and rank-C1.json (scores, counts, minutes).
 * Pixabay is searched with PIXABAY_API_KEY, or through ZUPONA_STOCK_RELAY (the Worker's own key).
 * Without Python or the model the old picks stay and the reason is printed: the film never stops here.
 */
import { offItsLine } from "../../engine/src/after-event.mjs";
import { offItsTime, storyTimes } from "../../engine/src/story-time.mjs";
import { scriptOfRun } from "../story-time.mjs";
import { execFile, spawn } from "node:child_process";
import { appendFile, copyFile, mkdir, mkdtemp, readdir, readFile, rm, writeFile } from "node:fs/promises";
import { existsSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, relative } from "node:path";
import { promisify } from "node:util";
import { fitAdjust, planFit } from "../../engine/src/shot-fit.mjs";
import { namesLine } from "../../engine/src/picture-engine.mjs";
import { scoreShot, shotsToRedraw, summariseMatch } from "../../engine/src/match-score.mjs";
import { claimsFact } from "../../engine/src/photo-poor.mjs";
import { inDigits } from "../../engine/src/spoken-digits.mjs";
import { SOFT_PENALTY, VISIBLE_SOFT_GAP, sharpScore, softPenalties } from "../../engine/src/sharpness.mjs";
import { MIN_FILLED, NEAR_COPY_BITS, contentBox, logoSource } from "../picture-taste.mjs";
import { FREE_LICENCES, REPEAT_WINDOW_SECONDS, internetArchiveProvider, mediaProviders, nasaProvider, pixabayProvider, pexelsProvider, toPick, verifyArchiveItem, wikimediaProvider } from "../../engine/src/film-media.mjs";
import { createRateLimiter, fetchShotMedia, minWidthFor } from "../../engine/src/documentary-media-fetch.mjs";
import { BANK_ALL, BANK_TOPICS, bankTrusted, otherEventOf, recordTrusted, isHandClip, topicForQuery } from "../../engine/src/topic-banks.mjs";
import { eventBeforeItsTime, strangerRecord } from "../../engine/src/topic-lock.mjs";
import { centredScores } from "../../engine/src/bank-lines.mjs";
import { chooseByWords, judgePicture } from "../critic.mjs";
import { BUILT_THING, filmThing as thingOfFilm, namedQueries, subjectOf } from "../../engine/src/picture-ladder.mjs";
import { archiveKeys } from "../../engine/src/open-archives.mjs";
import { REPEAT_RULE } from "../../engine/src/footage-variety.mjs";
import { mainTerms } from "../../engine/src/archive-guard.mjs";
import { groqLook, groqModel } from "../../worker/groq.mjs";
import { VISION_MIN_SCORE, createVisionCache, scorePictures } from "../../engine/src/vision-picker.mjs";
import { PICTURE_TYPES as PICTURE_SHOT_TYPES, chapterOfScene, filmEvidence, shotEvidence } from "../../engine/src/media-evidence.mjs";
import { eyesPool } from "../eyes-pool.mjs";
import { timedCachedFetch } from "../search-cache.mjs";
import { ownBrainFromEnv, withOwnBrain } from "../../local/own-brain.mjs";
import { OWN_EYES, ownVisionUrl } from "./own-eyes.mjs";
import { RELEVANCE_FLOOR } from "../../engine/src/frame-judge.mjs";
import { anchorQueries } from "../../engine/src/research-queries.mjs";
import { generalFits } from "../../engine/src/bank-lines.mjs";
import { elsewhereFits, elsewhereOf, otherOfTopic, topicGate } from "../../engine/src/topic-gate.mjs";
import { eyesGate, eyesLine, runLocalEyes } from "./eyes.mjs";
import { fillSizes } from "./size-probe.mjs";
import { applyLessons, goodBonus, normalizeMemory, refuseKnownBad, remember, soundTargetFor } from "../picture-memory.mjs";
import { wrongPlace } from "../../engine/src/place-guard.mjs";
import { ARCHIVE_HOSTS } from "../../engine/src/frame-judge.mjs";
import { providersForNow, searchPhaseMs } from "../search-deadline.mjs";
import { canonicalQuery, laneSearch } from "./search-lanes.mjs";
import { earlySearch } from "./early-search.mjs";
import { harvestIds, harvestLine, harvestsDone, startHarvest } from "../../engine/src/archive-harvest.mjs";
import { ENOUGH_CANDIDATES, SEARCH_TIMEOUT_MS, SEARCH_WORKERS, picturesPaceLine, runSearchBudget } from "../search-budget.mjs";
import { ILLUSTRATION_CAP, ILLUSTRATION_LABEL, drawingQuestion, drawnRecord, scenePrompt, sceneIllustrator, workerIllustrator } from "../../engine/src/illustration.mjs";
import { isReplacement, ownNames, replacedStory } from "../../engine/src/replaced-thing.mjs";
import { samePictureRecord } from "../../engine/src/picture-identity.mjs";

const run = promisify(execFile);

/** @typedef {{ country?: string, city?: string, demonym?: string, currency?: string, era?: string, ownRecord?: (c: any) => boolean }} World */
/** @typedef {{ start: number, end: number, words?: string, place?: string, era?: string, people?: string, visual?: string }} Beat */

/** Where a country sits, so "a photo taken somewhere else" can be named. */
const REGION_OF = /** @type {Record<string, string>} */ ({
  India: "South Asia", Bangladesh: "South Asia", Pakistan: "South Asia", "Sri Lanka": "South Asia", Nepal: "South Asia",
  "United States": "North America", Canada: "North America", "United Kingdom": "Europe", France: "Europe", Germany: "Europe",
  "United Arab Emirates": "the Middle East", "Saudi Arabia": "the Middle East", Brazil: "South America", Nigeria: "Africa", Kenya: "Africa",
  China: "East Asia", Japan: "East Asia",
});
const REGIONS = Object.freeze({
  "South Asia": "a photo taken in South Asia", "North America": "a photo taken in the United States", Europe: "a photo taken in a European city",
  "South America": "a photo taken in South America, the Amazon rainforest", Africa: "a photo taken in Africa", "the Middle East": "a photo taken in the Arabian desert",
  "East Asia": "a photo taken in China or Japan",
});
/** Banknotes the film's money is not. */
const MONEY = Object.freeze({ dollars: "US dollar banknotes", euros: "euro banknotes", pounds: "British pound banknotes", rupees: "Indian rupee banknotes", taka: "Bangladeshi taka banknotes", dirhams: "UAE dirham banknotes", reais: "Brazilian real banknotes" });
/** Pictures that say nothing in any documentary (owner's judgement of film 993f09ea, 21 Nov 2026). */
const GENERIC_OFF = Object.freeze(["an abstract background", "an old film strip", "a computer animation of particles and light", "planets and stars in outer space", "a cartoon illustration", "a waterfall in a tropical jungle", "a person in front of a green screen", "a flat vector cartoon of people"]);
const QUALITY = Object.freeze(["a sharp, well lit, professional photograph", "a blurry, dark, low quality amateur photo"]);
const WATERMARK = Object.freeze(["a photo with a large watermark or logo text printed across it", "a clean photo with no text on it"]);
const ERA = Object.freeze(["an old black and white historical photograph", "a modern colour photo taken recently"]);

/** Countries and peoples a stock tag can name; a tag naming one the film is not set in refuses the picture. */
const COUNTRY_TAGS = Object.freeze({
  India: ["india", "indian", "bengaluru", "bangalore", "karnataka", "delhi", "mumbai"], Bangladesh: ["bangladesh", "bangladeshi", "dhaka"], Pakistan: ["pakistan", "pakistani", "karachi", "lahore"],
  "Sri Lanka": ["sri lanka", "colombo"], Nepal: ["nepal", "nepali", "kathmandu"], "United States": ["usa", "america", "american", "new york", "united states"],
  "United Kingdom": ["england", "british", "london", "uk"], Vietnam: ["vietnam", "vietnamese", "hanoi", "saigon"], Thailand: ["thailand", "thai", "bangkok"],
  Indonesia: ["indonesia", "bali", "jakarta"], China: ["china", "chinese", "beijing", "shanghai"], Japan: ["japan", "japanese", "tokyo"], Iran: ["iran", "iranian", "tehran"],
  Brazil: ["brazil", "brazilian", "amazon", "rio"], Mexico: ["mexico", "mexican"], "United Arab Emirates": ["dubai", "uae", "emirates", "abu dhabi"], Egypt: ["egypt", "egyptian", "cairo"],
  Turkey: ["turkey", "turkish", "istanbul"], Russia: ["russia", "russian", "moscow"], France: ["france", "french", "paris"], Italy: ["italy", "italian", "venice", "rome"],
  // Measured on film 993f09ea (26 Nov 2026): Australian notes for "rupees", a Bogotá street for Bengaluru traffic.
  Australia: ["australia", "australian", "sydney", "melbourne"], Colombia: ["colombia", "colombian", "bogot", "bogota", "medellin"], Canada: ["canada", "canadian", "toronto"],
  Spain: ["spain", "spanish", "madrid", "barcelona"], "South Korea": ["korea", "korean", "seoul"], Philippines: ["philippines", "filipino", "manila"], Malaysia: ["malaysia", "kuala lumpur"],
  Singapore: ["singapore"], "Hong Kong": ["hong kong"], Taiwan: ["taiwan", "taipei"], Peru: ["peru", "lima"], Morocco: ["morocco", "marrakech"], Kenya: ["kenya", "nairobi"], Nigeria: ["nigeria", "lagos"], "South Africa": ["south africa", "cape town"],
  // Measured on the Teton film (23 Dec 2026): Dutch dykes, Tenerife, a Greek harbour and Chernobyl over a dam in Idaho.
  Netherlands: ["netherlands", "holland", "lelystad", "markermeer", "ijsselmeer", "amsterdam", "rotterdam"], Germany: ["germany", "deutschland", "ostfriesland", "edersee", "berlin", "hamburg", "bavaria"],
  Greece: ["greece", "cyclades", "tinos", "athens greece", "santorini"], Switzerland: ["switzerland", "graub nden", "ticino", "swiss alps", "zurich"], Austria: ["austria", "tyrol"], Portugal: ["portugal", "lisbon", "madeira"],
  "Canary Islands": ["canary islands", "tenerife", "gran canaria", "lanzarote"], Norway: ["norway", "oslo"], Iceland: ["iceland", "reykjavik"], Ukraine: ["ukraine", "chernobyl", "kyiv"], Poland: ["poland", "warsaw"], Croatia: ["croatia", "dubrovnik"],
});

/**
 * Does a picture's title or tags name a country the film is not set in? ("haircut, barber shop, vietnam"
 * for a Bengaluru film; "money, rupees, pakistan" for Indian rupees.) Returns that country or "".
 * @param {string | null | undefined} title @param {World} world
 */
export function namesOtherCountry(title, world) {
  if (!world.country) return "";
  const words = ` ${String(title ?? "").toLowerCase().replace(/[^a-z]+/g, " ")} `;
  const own = new Set(COUNTRY_TAGS[/** @type {keyof typeof COUNTRY_TAGS} */ (world.country)] ?? []);
  for (const [country, tags] of Object.entries(COUNTRY_TAGS)) {
    if (country === world.country) continue;
    if (tags.some((t) => !own.has(t) && words.includes(` ${t} `))) return country;
  }
  return "";
}

/** Video width, still width (mission M3 hard filters) and the narrowest frame that fills 16:9 well. */
export const MIN_VIDEO_WIDTH = 1920;
export const MIN_STILL_WIDTH = 1600;
export const MIN_ASPECT = 1.3;
/** Two thumbnails this close (64-bit perceptual hash, Hamming distance) are the same picture. */
export const DUPLICATE_BITS = 8;
/** Footage first (mission M3 gate: >= 70 % video): a clip beats a still unless the still fits clearly better. */
export const VIDEO_EDGE = 0.5;
/** Above this, CLIP reads a watermark or logo across the picture: refused. */
export const WATERMARK_LIMIT = 0.8;
/** How far an off-world prompt may beat the shot's own before the picture is refused (CLIP similarity). */
export const OFF_WORLD_LIMIT = 0;

/** Is an era string historical (before 2000)? "1990s", "1880s–1890s", "1947". @param {string | undefined} era */
export function historicEra(era) {
  const years = [...String(era ?? "").matchAll(/\b(1[5-9]\d\d)s?\b/g)].map((m) => Number(m[1]));
  return years.length > 0 && Math.max(...years) < 2000;
}

/**
 * Whether words tell of the past without a year ("in the nineteenth century", "two thousand years", "ancient", "the 1800s"):
 * the self-test film (18 Dec, run 50334643934) had no year, so 16 of 18 shots never asked an archive and found only stock. Pure.
 * @param {string} text
 */
export function pastWords(text) {
  return /\b(?:ancient|medieval|antiquity|centur(?:y|ies) ago|(?:\d{1,2}(?:st|nd|rd|th)|first|second|third|fourth|fifth|sixth|seventh|eighth|ninth|tenth|eleventh|twelfth|\w+teenth|twentieth) century|(?:hundreds|thousands) of years|\w+ (?:hundred|thousand) years|1[5-9]\d0s|(?:in|by|from) 1[5-9]\d\d)\b/i.test(String(text ?? ""));
}

/** The beat a shot sits in (largest time overlap), or null. @param {Beat[]} beats @param {number} start @param {number} end */
export function beatAt(beats, start, end) {
  let best = null, most = 0;
  for (const b of beats) {
    const o = Math.min(end, b.end) - Math.max(start, b.start);
    if (o > most) { most = o; best = b; }
  }
  return best;
}

/** "Bengaluru, India" from the beat, else the world. @param {Beat | null} beat @param {World} world */
export function placeOf(beat, world) {
  return beat?.place || [world.city, world.country].filter(Boolean).join(", ");
}

/**
 * What the shot should look like, as CLIP reads text: the subject in its place and era, and the words
 * the viewer hears over it. @param {{ query?: string | null, queries?: string[], description?: string }} shot @param {Beat | null} beat @param {World} world
 */
export function shotPrompts(shot, beat, world) {
  const subject = shot.query || shot.queries?.[0] || String(shot.description ?? "").replace(/^R\d\s*/, "");
  const place = placeOf(beat, world);
  const era = beat?.era || world.era || "";
  const where = [place, historicEra(era) ? era : ""].filter(Boolean).join(", ");
  const out = [`a photo of ${subject}${where ? ` in ${where}` : ""}`];
  // The words heard over this one shot when known (its own sentence); else the beat's words.
  const heard = /** @type {any} */ (shot).sentence || beat?.words;
  if (heard) out.push(`${place ? place + ": " : ""}${heard}`.slice(0, 300));
  return out;
}

/** A generic off-world prompt is no refusal for a shot whose own words are about that very thing. */
const OFF_ALLOWED_BY = Object.freeze({
  "planets and stars in outer space": /\b(stars?|planets?|space|galax\w*|orbit\w*|night sky|moon|astronom\w*|telescope)\b/i,
  "a computer animation of particles and light": /\b(light|beams?|glow\w*|lamp|lens\w*|laser|rays?|flash\w*|particles?|spark\w*|electric\w*)\b/i,
  "a waterfall in a tropical jungle": /\b(waterfalls?|jungle|rain ?forest|cascade|falls)\b/i,
  "a cartoon illustration": /\b(drawings?|diagrams?|illustrat\w*|engravings?|sketch\w*|blueprints?|plans?|designs?|patents?|cross.?sections?|cutaway)\b/i,
});

/**
 * The film's off-world prompts minus those the shot's own words are about: a lighthouse beam is not
 * "particles and light", and a line about the inventor's drawings may show one. @param {{ text: string }[]} off @param {string} words
 */
export function offForShot(off, words) {
  return off.filter((x) => !(OFF_ALLOWED_BY[x.text]?.test(words)));
}

/** Off-world prompts a real archive answers by being what it is: a period engraving looks like "a cartoon illustration" to
 * OpenCLIP, and scanned archive film like "an old film strip". Self-test 19 (lighthouse, 18 Dec) refused 55 candidates as
 * a cartoon and 32 as a film strip, with archive at 18% of picture time. Stock keeps both refusals. */
export const ARCHIVE_LOOKS = Object.freeze(["a cartoon illustration", "an old film strip"]);
/** @param {{ text: string }[]} off */
export function offForArchive(off) {
  return off.filter((x) => !ARCHIVE_LOOKS.includes(x.text));
}

/**
 * Pictures that are off this film's world, with the reason a person reads. Nothing country-specific is
 * added when the world names no country. @param {World} world
 * @returns {{ text: string, why: string }[]}
 */
export function offPrompts(world) {
  const out = GENERIC_OFF.map((text) => ({ text, why: "generic" }));
  if (world.currency) for (const [cur, text] of Object.entries(MONEY)) if (cur !== world.currency) out.push({ text, why: `money: not ${world.currency}` });
  const region = world.country ? REGION_OF[world.country] : undefined;
  if (region) {
    for (const [r, text] of Object.entries(REGIONS)) if (r !== region) out.push({ text, why: `place: not ${world.country}` });
    if (!["North America", "Europe"].includes(region)) out.push({ text: "a blonde white European person", why: `people: not ${world.demonym || world.country}` });
  }
  return out;
}

/** The region prompts for the place check: the film's own country first. @param {World} world */
export function placePrompts(world) {
  const region = world.country ? REGION_OF[world.country] : undefined;
  if (!world.country) return [];
  return [`a photo taken in ${world.country}`, ...Object.entries(REGIONS).filter(([r]) => r !== region).map(([, t]) => t)];
}

/**
 * The two prompts of the city check: the film's own city against its own country. A picture of the
 * country in another city answers the country prompt, so it does not prove the city. Empty when the
 * film names no city: its place check stays the country one, and nothing is invented.
 * @param {World} world
 */
export function cityPrompts(world) {
  if (!world.city || !world.country) return [];
  return [`a photo taken in ${world.city}`, `a photo taken in ${world.country}`];
}

/** Searches for one shot: its own words in the film's country, then bare. @param {{ query?: string | null, queries?: string[] }} shot @param {World} world */
export function shotQueries(shot, world) {
  const base = [...new Set([shot.query, ...(shot.queries ?? [])].filter((q) => typeof q === "string" && q.trim().length > 1))].slice(0, 3);
  const out = [];
  for (const q of base) {
    if (world.country && !q.toLowerCase().includes(world.country.toLowerCase())) out.push(`${q} ${world.country}`);
    out.push(q);
  }
  return [...new Set(out)];
}

/** Searches every shot may draw from: the film's place and its topic words in that place. @param {World} world @param {string[]} topicWords */
export function worldQueries(world, topicWords) {
  if (!world.country) return [];
  const out = [world.city, `${world.city || world.country} street`, `${world.country} city`, `${world.country} people`].filter(Boolean);
  for (const w of topicWords.slice(0, 8)) out.push(`${w} ${world.country}`);
  return [...new Set(/** @type {string[]} */ (out))];
}

/** Picture types that are footage or a photograph (the designed cards are drawn, not searched).
 * The list lives in engine/src/media-evidence.mjs, so the picker and the evidence check cannot disagree. */
export const PICTURE_TYPES = PICTURE_SHOT_TYPES;

/**
 * The words heard over a shot, and the whole sentence they belong to (a shot that holds a fragment is
 * judged by its sentence). @param {{ text: string, start: number, end: number }[]} words @param {number} start @param {number} end
 */
export function shotSentence(words, start, end) {
  const inside = [];
  for (let i = 0; i < words.length; i += 1) {
    const w = words[i];
    const mid = (w.start + w.end) / 2;
    if (mid >= start && mid < end) inside.push(i);
  }
  if (!inside.length) return { heard: "", sentence: "" };
  const stop = (/** @type {number} */ i) => /[.?!]["')\]]?$/.test(words[i]?.text ?? "");
  let a = inside[0], b = inside[inside.length - 1];
  while (a > 0 && !stop(a - 1) && inside[0] - a < 25) a -= 1;
  while (b < words.length - 1 && !stop(b) && b - inside[inside.length - 1] < 25) b += 1;
  const text = (/** @type {number} */ x, /** @type {number} */ y) => words.slice(x, y + 1).map((w) => w.text).join(" ").replace(/\s+-/g, "-").replace(/\s+/g, " ").trim();
  return { heard: text(inside[0], inside[inside.length - 1]), sentence: text(a, b) };
}

/** Verbs, adverbs and abstract words a line is full of that a stock library cannot show on their own (with UNFILMABLE). */
const NOT_SEEN = /^(?:store|stores|stretch|stretched|want|wanted|wants|went|go|goes|going|stop|stopped|remember|remembered|word|words|last|everyone|everybody|someone|nobody|something|nothing|anything|behind|up|down|out|off|into|onto|upon|through|across|around|toward|towards|miles?|feet|foot|percent|million|billion|thousand|hundred|dozen|questioned|asked|told|tell|knew|know|known|think|thought|believed|seemed|became|become|began|begin|made|make|makes|took|take|taken|came|come|comes|called|call|look|looked|looks|found|find|felt|left|let|got|get|gets|put|set|use|used|need|needed|even|ever|never|always|already|yet|very|too|much|many|more|less|few|other|another|same|such|because|while|though|although|until|since|whole|part|end|start|story|answer|question|reason|problem|truth|fact|idea|moment|point|place|people|person|january|february|march|april|june|july|august|september|october|november|december|monday|tuesday|wednesday|thursday|friday|saturday|sunday|first|second|third|fourth|fifth|sixth|seventh|eighth|ninth|tenth|twelfth|twenty|thirty|forty|fifty|sixty|seventy|eighty|ninety|nineteen|eleven|twelve|three|four|five|seven|eight|nine)$/i;
/** Words that name nothing a camera can film. */
const UNFILMABLE = /^(?:the|a|an|and|or|but|so|of|to|in|on|at|by|for|with|from|as|is|was|were|be|been|are|has|have|had|he|she|it|its|his|her|they|them|their|we|our|this|that|these|those|what|who|how|when|where|which|one|most|some|any|no|not|still|only|then|now|also|just|said|says|say|accounts?|reports?|latest|first|after|before|again|about|over|under|there|here|nearly|almost|every|each|all|being|does|did|do|done|would|could|should|may|might|can|will|years?|old|new|own|way|thing|things|record|time|film|neither|none|none|hold|kept|keeps?|gives?|gave|agree|depends?|understood|happened|next)$/i;

/**
 * Searches written in code from the shot's own words, when no brain wrote them: the filmable words of
 * the line heard over it, two and one at a time. @param {string} heard @param {{ country?: string }} world
 */
export function sentenceQueries(heard, world = {}) {
  const words = String(heard).replace(/[^\p{L}\p{N}\s'-]/gu, " ").split(/\s+/).filter((w) => w.length > 2 && !UNFILMABLE.test(w) && !NOT_SEEN.test(w) && !/^\d+$/.test(w));
  const out = [];
  // 19 Dec (selftest=teton, 202 of 319 shots searched their own words when the free brain's day was used up): the old rule took the
  // LAST two words ("dry summers", "down valley", "court stop"). The line's things come first, in its own order, verbs and
  // adverbs left out: "spring snowmelt irrigation", "environmental groups court", "brown water valley".
  const things = words.filter((w) => !/(?:ly|ing|ed)$/i.test(w) || /^(?:building|buildings|ceiling|spring|string|ring|wing|king|morning|evening|lightning|clothing|piping|tubing|bedding|bed|shed|sled|seed|reed|weed|feed|steed|red|supply|family|assembly)$/i.test(w));
  const pick = things.length ? things : words;
  if (pick.length >= 2) out.push(pick.slice(0, 3).join(" ").toLowerCase());
  if (pick.length >= 3) out.push(`${pick[pick.length - 2]} ${pick[pick.length - 1]}`.toLowerCase());
  const longest = [...pick].sort((a, b) => b.length - a.length)[0];
  if (longest) out.push(longest.toLowerCase());
  if (!out.length && world.country) out.push(`${world.city || world.country} street`);
  return [...new Set(out)].slice(0, 3);
}

/** The picture researcher's brief: concrete, filmable searches in the film's world, one line per shot. */
export const QUERY_SYSTEM = [
  "You are the picture researcher of a documentary. For every shot you get the words the narrator says over it.",
  "Write three searches for a free stock VIDEO library (Pixabay) that would find footage showing exactly what those words say.",
  "Rules: 2 to 4 plain words each; things a camera can film (objects, places, actions, hands, streets); the film's country, city, era and money where they matter (\"rupee notes\", \"Indian street traffic\");",
  "an abstract line becomes a concrete image of its meaning (\"no filing backs that up\" -> \"hands searching files\"; \"years passed\" -> \"old clock ticking\");",
  "never a private person's name, never a word that means something else in stock libraries (\"bill\" -> \"tax bill paper\" or \"rupee notes\");",
  "a person is shown by hands, tools or from behind unless the line is about a crowd. The first search is the best one.",
  "Reply with exactly one line per shot and nothing else: ID | search one ; search two ; search three",
].join("\n");

/**
 * Read the researcher's lines into {id: [queries]}. @param {string} text
 * @returns {Map<string, string[]>}
 */
export function parseQueryLines(text) {
  const out = new Map();
  for (const line of String(text ?? "").split("\n")) {
    const m = /^\s*[*-]?\s*`?(SC\d{4,5}-\d+)`?\s*[|:]\s*(.+)$/.exec(line);
    if (!m) continue;
    const qs = m[2].split(/\s*;\s*/).map((q) => q.replace(/["`*]/g, "").trim().toLowerCase()).filter((q) => q.length > 1 && q.split(/\s+/).length <= 6);
    if (qs.length) out.set(m[1], [...new Set(qs)].slice(0, 3));
  }
  return out;
}

/**
 * The searches for every shot: the free brain writes them from each shot's own sentence and the film's
 * world (batches of 20), and code writes them from the words for any shot the brain did not answer.
 * @param {{ brain?: { call: (req: any) => Promise<{ text?: string }> } | null, shots: { id: string, heard: string, sentence: string }[], world: World, topic?: string, log?: (s: string) => void, onBatch?: (done: { shot: any, queries: string[], by: "brain" | "words" }[]) => void }} o onBatch: called as each batch is written, with its finished searches
 */
export async function writeQueries(o) {
  /** @type {Map<string, string[]>} */
  const got = new Map();
  let calls = 0, answered = 0;
  const where = [o.world.city, o.world.country].filter(Boolean).join(", ");
  const brief = `Film: ${o.topic || "a documentary"}. World: ${where || "not given"}${o.world.era ? `, ${o.world.era}` : ""}${o.world.currency ? `, money in ${o.world.currency}` : ""}.`;
  /** One shot's searches from what is known now: the brain's lines, else its own words. @param {any} s @returns {{ queries: string[], by: "brain" | "words" }} */
  const finished = (s) => {
    const brain = got.get(s.id);
    const base = brain ?? sentenceQueries(s.heard || s.sentence, o.world);
    // A2: the film's own name leads the searches (event, structure, year, place) crossed with the line's mechanism words.
    return { queries: anchorQueries(base, { sentence: s.sentence || s.heard, topic: o.topic, world: o.world }), by: brain ? "brain" : "words" };
  };
  if (o.brain) {
    // P2: batches run in parallel (they are independent brain calls). Concurrency capped at 4 to stay
    // inside the free tier's per-minute token bucket (8,000 tokens/min on Groq). Previously sequential,
    // which added 62 s of gap per batch.
    const batchConcurrency = Math.max(1, Math.min(4, Number(process.env.ZUPONA_QUERY_CONCURRENCY) || 4));
    const batches = [];
    for (let i = 0; i < o.shots.length; i += 20) batches.push(o.shots.slice(i, i + 20));
    const queue = [...batches];
    await Promise.all(Array.from({ length: Math.min(batchConcurrency, Math.max(1, batches.length)) }, async () => {
      for (let batch = queue.shift(); batch; batch = queue.shift()) {
        calls += 1;
        try {
          const text = batch.map((s) => `${s.id} | heard: "${s.heard}"${s.sentence !== s.heard ? ` | sentence: "${s.sentence}"` : ""}`).join("\n");
          const reply = await o.brain.call({ stage: "V4", system: [{ text: QUERY_SYSTEM }], messages: [{ role: "user", content: [{ text: `${brief}\n\n${text}` }] }], maxTokens: 2400, effort: "low" });
          const lines = parseQueryLines(reply.text ?? "");
          for (const s of batch) if (lines.has(s.id)) { got.set(s.id, /** @type {string[]} */ (lines.get(s.id))); answered += 1; }
          o.onBatch?.(batch.map((s) => ({ shot: s, ...finished(s) })));
        } catch (e) {
          o.log?.(`Searches: the free brain did not answer a batch (${String(/** @type {any} */ (e)?.message ?? e).slice(0, 120)}); those shots search their own words.`);
        }
      }
    }));
  }
  /** @type {Map<string, { queries: string[], by: "brain" | "words" }>} */
  const out = new Map(o.shots.map((s) => [s.id, finished(s)]));
  return { queries: out, calls, answered };
}

/**
 * The media shots of the final shot plan (shots.json), so every pick lands on the shot the renderer
 * draws (scene and shot number as in s5-C1.md), each with the words heard over it. `within` keeps only
 * one chapter's scenes: a film-wide shot plan must not pour every chapter into one media file.
 * @param {{ shots: { id: string, scene: string, start: number, end: number, type: string, rung?: string, subject?: string }[] }} plan
 * @param {{ text: string, start: number, end: number }[]} words
 * @param {{ chapter?: string, firstScene?: string, lastScene?: string } | null} [within]
 */
export function planMediaShots(plan, words, within = null) {
  const first = within?.firstScene ? Number(String(within.firstScene).replace(/^SC/, "")) : null;
  const last = within?.lastScene ? Number(String(within.lastScene).replace(/^SC/, "")) : null;
  const mine = (/** @type {string} */ scene) => {
    if (first === null || last === null) return true;
    const n = Number(String(scene).replace(/^SC/, ""));
    return Number.isFinite(n) && n >= first && n <= last;
  };
  return plan.shots.filter((s) => PICTURE_TYPES.includes(s.type) && mine(s.scene)).map((s) => {
    const { heard, sentence } = shotSentence(words, Number(s.start), Number(s.end));
    return { scene: s.scene, shot: Number(String(s.id).split("-").pop()), id: s.id, start: Number(s.start), end: Number(s.end), type: s.type, rung: s.rung ?? "R3", description: s.subject ?? "", heard, sentence, query: /** @type {string | null} */ (null), queries: /** @type {string[]} */ ([]), status: "planned", alternates: [], trace: [] };
  });
}

/**
 * How many of the shot's own search words a candidate's tags name (Pixabay tags are what a person
 * wrote about the clip): each one is worth TAG_BONUS, up to three. @param {string | null | undefined} title @param {string[]} queries
 */
export function tagHits(title, queries) {
  const tags = ` ${String(title ?? "").toLowerCase().replace(/[^\p{L}\p{N}]+/gu, " ")} `;
  const words = new Set(queries.flatMap((q) => q.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, " ").split(" ")).filter((w) => w.length > 2 && !UNFILMABLE.test(w)));
  let n = 0;
  for (const w of words) if (tags.includes(` ${w} `) || tags.includes(` ${w}s `) || (w.endsWith("s") && tags.includes(` ${w.slice(0, -1)} `))) n += 1;
  return Math.min(3, n);
}
export const TAG_BONUS = 0.4;
/** A shot about a named thing: a relevant archive picture gains, generic stock loses (CLIP similarities sit near 0.15-0.35, so 10·relevance moves about 1.5). */
export const ARCHIVE_NAMED_EDGE = 2;
export const STOCK_NAMED_COST = 3;
/**
 * A shot that names nothing, in a historic film: an on-topic real archive picture (it passed the topic gate) gains this much
 * over stock. Test film 13 (Fresnel, 18 Dec): 9 of 14 shots were stock video, archive was 14% of picture time against a 35%
 * floor; the frame judge counts archive by these same hosts (engine/src/frame-judge.mjs ARCHIVE_HOSTS).
 */
export const ARCHIVE_EDGE = 2;
/** Is this candidate a real archive record (by the frame judge's hosts)? @param {{ sourcePageUrl?: string, pageUrl?: string, previewUrl?: string, url?: string }} c */
export function realArchive(c) {
  return ARCHIVE_HOSTS.test(String(c?.sourcePageUrl ?? c?.pageUrl ?? "")) || ARCHIVE_HOSTS.test(String(c?.previewUrl ?? c?.url ?? ""));
}
/** The sources that are real archives, not stock. */
export const STOCK_SOURCES = Object.freeze(["pixabay", "pexels"]);

/**
 * For a shot that names something: is this candidate about it? An archive record must hold the name in its title;
 * a stock clip must carry one of the name words in its tags (a mining truck is not Apollo 11).
 * @param {{ source?: string, title?: string | null }} c @param {string[]} names
 */
export function aboutNames(c, names) {
  const title = String(c.title ?? "");
  // Archives write the same name with and without its diacritics ("Bogotá" / "Bogota", "Zürich" /
  // "Zurich"); folding them keeps a real place from losing every record that spells it the other way.
  const fold = (/** @type {string} */ s) => s.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
  // The whole name as one word, so a file name written solid ("GoldenGateBridge-01.jpg") still names it.
  const solid = (/** @type {string} */ s) => fold(s).replace(/[^\p{L}\p{N}]+/gu, "");
  const titleSolid = solid(title);
  const words = new Set(fold(title).split(/[^\p{L}\p{N}]+/u));
  const has = (/** @type {string} */ t) => words.has(t) || words.has(`${t}s`) || (t.endsWith("s") && words.has(t.slice(0, -1)));
  if (!names.some((n) => mainTerms(n).length)) return true;
  for (const name of names) {
    const terms = mainTerms(name).map(fold);
    if (!terms.length) continue;
    // The name, whole: the shared head noun alone is not the name. A picture of the Aswan Dam does not name
    // the Hoover Dam, and London Bridge does not name the Golden Gate, however alike the two look to CLIP.
    if (name.trim() && titleSolid.includes(solid(name))) return true;
    // The same name in another order ("The Golden Gate Bridge, seen from Marin"): every term present.
    if (terms.every(has)) return true;
  }
  return false;
}

/**
 * What kind of record a pick is (owner's rule, 26 Nov 2026): A authentic historical, B authentic present-day,
 * C reconstruction, D CGI, E AI. Only A and B may stand as evidence; C-E are illustration and must be shown as such.
 * @param {{ source?: string, title?: string | null }} c @param {boolean} historic
 * @returns {"A" | "B" | "C" | "D" | "E"}
 */
export function recordClass(c, historic) {
  const tags = String(c.title ?? "").toLowerCase();
  if (/\b(ai[- ]generated|generative ai|midjourney|stable diffusion|dall-?e)\b/.test(tags) || /^(ai|fal|generated)$/.test(String(c.source ?? ""))) return "E";
  if (/\b(3d|render(ing)?|cgi|animation|animated|computer graphics|motion graphics)\b/.test(tags)) return "D";
  if (/\b(reenactment|re-enactment|reconstruction|costume|actor|staged)\b/.test(tags)) return "C";
  return historic && ["wikimedia", "nasa", "internet-archive", "loc", "smithsonian", "met", "artic"].includes(String(c.source ?? "")) ? "A" : "B";
}

/** A card's words: the line heard, cut to what one card can hold. @param {string} text */
export function cardText(text) {
  const t = String(text).replace(/\s+/g, " ").replace(/^[,;:\s]+|[,;:\s]+$/g, "").trim();
  return t.length <= 70 ? t : `${t.slice(0, 67).replace(/\s+\S*$/, "")}…`;
}

/**
 * Turn the named shots of a scene plan (s5-C1.md) into kinetic-type cards: the shot's text, its TYPE entry,
 * and the scene's FX. Other shots and fields are left exactly as they were.
 * @param {string} markdown @param {{ scene: string, shot: number, text: string }[]} gaps
 */
export function markGaps(markdown, gaps) {
  return markdown.split("\n").map((line) => {
    const sc = /^\W*(SC\d{4,5})\b/.exec(line)?.[1];
    const mine = gaps.filter((g) => g.scene === sc);
    if (!mine.length) return line;
    let out = line;
    for (const g of mine) {
      const card = `R1 kinetic-type card "${cardText(g.text).replace(/"/g, "'")}"`;
      out = out.replace(new RegExp(`(\\(${g.shot}\\)\\s+(?:\\d+:\\d\\d:\\d\\d(?:\\.\\d+)?-\\d+:\\d\\d:\\d\\d(?:\\.\\d+)?\\s+)?)(.*?)(?=\\s\\(${g.shot + 1}\\)\\s|\\s\\|\\s)`), (_m, head) => head + card);
      out = out.replace(/(\|\s*TYPE:\s*)([^|]*?)(\s*(?:\||$))/, (_m, a, types, z) => {
        const list = types.split(/;\s*/);
        if (list.length >= g.shot) list[g.shot - 1] = "kinetic-type";
        return a + list.join("; ") + z;
      });
    }
    if (/\|\s*FX:/.test(out)) { if (!/FX-KINETIC/.test(out)) out = out.replace(/(\|\s*FX:\s*)/, "$1FX-KINETIC "); }
    else out = out.replace(/(\|\s*TYPE:[^|]*)/, "$1 | FX: FX-KINETIC");
    return out;
  }).join("\n");
}

/** A line about the film's own person or family (postmortem P0: an unknown face shown as the real man). */
const ABOUT_SUBJECT = /\b(he|him|his|she|her|name|named|father|mother|son|wife|family|buyer|owner)\b/i;
/** Tags that show one person's face or figure (hands and tools are fine). */
const A_PERSON = /\b(man|woman|person|portrait|face|boy|girl|businessman|businesswoman|male|female|guy|lady|model|selfie|thinking|thoughtful)\b/i;

/** "stranger as the subject" when the line is about the film's person and the tags show a person who is not him. @param {string} heard @param {string | null | undefined} title */
export function strangerAsSubject(heard, title) {
  return ABOUT_SUBJECT.test(heard) && A_PERSON.test(String(title ?? "")) && !/\b(crowd|people|street|market|traffic)\b/i.test(String(title ?? "")) ? "stranger as the subject" : "";
}

/** Stock that is not documentary footage, by its tags (film 993f09ea: green-screen scissors and money). */
// Generic patriotic, sky and political stock too, unless the shot's own searches ask for it: the Deepwater film
// (run 47253377273) showed waving and upside-down US flags, a bald eagle, sunset seas and a present-day
// president in the Oval Office over lines about the rig.
const NOT_FOOTAGE = /\b(green ?screen|greenscreen|chroma ?key|alpha channel|cartoon|clip ?art|vector|illustration|wedding|bride|groom|flags?|bald eagle|sunset|sunrise|patriotic|fireworks|oval office|white house|president|trump|biden|obama|election|campaign rally)\b/i;

/** Screen-saver art and garden close-ups: never the picture of a disaster line that did not ask for them. */
const LOOP_ART = /\b(abstract|vj|fractals?|nebula|galaxy|cosmic|cosmos|hyperspace|time travel|sci ?fi|science fiction|futuristic|spacecraft|starship|alien|bokeh|techno|spiritual|beautiful wallpaper|digital grid|cyber\w*|neon|kaleidoscop\w*|motion graphics?|tulips?|ranunculus|buttercup|blossoms?|petals?|bouquet|lettuce|hydroponics?|grapevine|vineyard)\b/i;

/** What stock is full of and a narration would have said: the seaside, and pets. */
const UNSAID = [/\b(ocean|sea|seawater|seaside|beach|surf|lighthouse|sailboat|coastline|coastal|coast)\b/i, /\b(rabbit|bunny|kitten|cat|puppy|pet|pets)\b/i];
const SAID = [/\b(ocean|sea|seas|seabed|beach|surf|lighthouse|sail\w*|coast\w*|harbou?r|bay|gulf|offshore|ship\w*|port|island|strait)\b/i, /\b(rabbit|cat|kitten|dog|puppy|pet)s?\b/i];

/** "never said" when a stock clip shows the sea or a pet and the whole narration speaks of none. @param {string | null | undefined} title @param {string} film */
export function neverSaid(title, film) {
  return UNSAID.some((re, i) => re.test(String(title ?? "").replace(/[-_]+/g, " ")) && !SAID[i].test(film)) ? "never said" : "";
}

/** "not footage" when the tags say green screen, cartoon or a wedding the shot's own searches did not ask for. @param {string | null | undefined} title @param {string[]} queries */
export function notFootage(title, queries, archive = false) {
  // A tunnel can be the real failure site. Only refuse synthetic loop metadata.
  const tags = String(title ?? "").replace(/[-_]+/g, " ");
  if (/\btunnels?\b/i.test(tags) && /\b(?:neon|abstract|loop|vj|wallpaper|fractal[s]?|animation|hyperspace)\b/i.test(tags)) return "not footage";
  if (/\b(?:kaleidoscop\w*|wormholes?|neon tunnels?|abstract (?:loops?|backgrounds?|tunnels?|particles?|animation)|seamless loop|vj loop|motion graphics)\b/i.test(tags)) return "not footage";
  // Screen-saver art under any other name ("cosmic tunnel, nebula", "tunnel, beautiful wallpaper"): six minutes of the batch 4
  // Teton film (51131939625). A film whose own searches ask for a galaxy or a futuristic thing still gets it.
  const art = archive ? null : LOOP_ART.exec(tags);
  if (art && !queries.some((q) => new RegExp(`\\b${art[1].slice(0, 6)}`, "i").test(q))) return "not footage";
  const m = NOT_FOOTAGE.exec(String(title ?? ""));
  if (!m) return "";
  // An archive's engraving or drawing ("illustration in Harper's Weekly", the Pharos of Alexandria) IS the period's picture.
  if (archive && /^(illustration|vector)$/i.test(m[1])) return "";
  return queries.some((q) => q.toLowerCase().includes(m[1].toLowerCase().split(" ")[0])) ? "" : "not footage";
}
/** What the critic's "this candidate shows the line" is worth: more than any CLIP difference between two candidates. */
export const FIT_BONUS = 5;
/** A still that fits still loses to a clip that fits (the film should move): half a clear CLIP difference. */
export const STILL_FIT_COST = 1;
/** Candidates the critic reads per shot and round (by their tags: about 25 tokens each). */
export const OFFER = 10;

/**
 * The most candidates one shot may offer the eyes. Measured on the 38 s Apollo film (run 46093217850):
 * 2193 candidates over 12 shots (199-253 per shot) and 270 s of looking. A shot needs the few dozen that
 * pass the gates, not every result a search returned; the rest are refused anyway (licence, size, frame,
 * another country's tags, a green screen). 40 keeps the same top pick as looking at all of them on the
 * 40-shot fixture (40/40 at 40, 30 and 25; 39/40 at 20: render/asset-rank/rerank.test.mjs), and takes
 * the download and embedding from 225 candidates a shot to 40.
 */
export const CANDIDATE_CAP = 40;
/** Even a thin search keeps this many, so the critic still has somewhere to send a pick back to. */
export const CANDIDATE_FLOOR = 12;

/**
 * A candidate as the shot's own words see it, before any picture: the tags that name the search, then
 * footage before stills, then the bigger frame. Pure; used to order and to cap the pool.
 * @param {{ title?: string | null, mediaType?: string, width?: number | null, height?: number | null }} c @param {string[]} queries
 */
export function textRank(c, queries) {
  return [tagHits(c.title, queries), c.mediaType === "video" ? 1 : 0, Number(c.width) || 0, Number(c.height) || 0];
}

/** @param {number[]} a @param {number[]} b */
function descending(a, b) {
  for (let i = 0; i < a.length; i += 1) if (a[i] !== b[i]) return b[i] - a[i];
  return 0;
}

/**
 * The candidates worth a thumbnail, chosen without one: what a download could never fix is dropped first
 * (licence, unknown or small size, portrait frame, another country's tags, green screen, wedding, a stranger
 * as the subject of a line about the film's own man, off-subject stock for a named shot), then the rest are
 * ordered by the shot's own words in their tags, video before stills, bigger before smaller, and only `cap`
 * are kept. A cap of 0 or less turns capping off (the old behaviour: look at everything). `refuseRecord` is what the
 * record's own words refuse for this shot later: asked here too, so a picture that cannot stand takes no place.
 * @param {any[]} list @param {any} shot @param {World} world @param {number} [cap]
 */
/** A candidate already kept by this many earlier shots goes behind the shot's fresh ones (spread the film over more pictures). */
export const CROWD = 3;
/** Thumbnail hosts that refuse the runners (403 from www.artic.edu on every film since 18 Dec). */
export const UNFETCHED_THUMBS = /^https?:\/\/(?:www\.)?artic\.edu\//i;
export function capCandidates(list, shot, world = {}, cap = CANDIDATE_CAP, why = null, crowd = null, refuseRecord = null) {
  const queries = shot?.queries ?? (shot?.query ? [shot.query] : []);
  const heard = `${shot?.heard ?? ""} ${shot?.sentence ?? ""}`;
  const named = Boolean(shot?.named);
  /** @type {{ c: any, key: number[] }[]} */
  const kept = [];
  const seen = new Set();
  for (const c of Array.isArray(list) ? list : []) {
    if (!c?.id || !c.previewUrl || seen.has(c.id)) continue;
    // Why each one left is counted (why: reason -> count), so a film's log shows which gate empties the shots.
    const out = (/** @type {string} */ r) => { if (why) why[r] = (why[r] ?? 0) + 1; };
    // Nothing a thumbnail could fix: the same gates the pick passes later, before the download.
    const r = refusal(c, null, world);
    if (r !== "thumbnail not seen") { out(r); continue; }
    if (notFootage(c.title, queries, realArchive(c))) { out("not footage"); continue; }
    if (strangerAsSubject(heard, c.title)) { out("a stranger as subject"); continue; }
    // An own-word line (namedQueries ownLine) takes stock of its own words: no name to be about.
    if (named && !shot?.ownLine && STOCK_SOURCES.includes(String(c.source)) && !aboutNames(c, shot?.names ?? [])) { out("stock, not about the name"); continue; }
    const word = refuseRecord?.(c);
    if (word) { out(word); continue; }
    seen.add(c.id);
    // An own-word line ranks by its own words only: with "Teton Dam" in the ranking, every shot's 40 places went to the same
    // bank photographs (selftest=teton, 19 Dec: 214 of 319 shots ran out of unused candidates and were filled from the film pool).
    // 19 Dec (selftest=teton): 318 shots x 40 places held only ~920 different pictures, so the film repeated (distinct 0.44).
    // A picture three earlier shots already hold goes behind this shot's fresh ones.
    const fresh = crowd && (crowd.get(String(c.id)) ?? 0) >= CROWD ? 0 : 1;
    // A host whose thumbnails the runners cannot fetch takes no place the eyes could use (selftest=teton test 6:
    // www.artic.edu answered 403 to 1651 thumbnails, so those shots were judged on fewer pictures).
    const fetchable = UNFETCHED_THUMBS.test(String(c.previewUrl ?? "")) ? 0 : 1;
    kept.push({ c, key: [fetchable, fresh, ...textRank(c, shot?.ownLine && shot.stockQueries?.length ? shot.stockQueries : queries)] });
  }
  kept.sort((a, b) => descending(a.key, b.key));
  const keep = Number.isFinite(cap) && cap > 0 ? Math.max(CANDIDATE_FLOOR, cap) : kept.length;
  return kept.slice(0, keep).map((x) => x.c);
}

/**
 * What kind of thing a search subject names, for a small model that judges kinds, not identities: the plain words of
 * the search ("Fresnel lens" -> "lens"), else its head noun ("South Fork Dam" -> "dam"). Pure.
 * @param {string} query
 */
export function eyeKind(query) {
  const words = String(query ?? "").replace(/^R\d\s+/, "").replace(/["“”]/g, "").split(/\s+/).filter(Boolean);
  if (!words.length) return "";
  const plain = words.filter((w) => !/^\p{Lu}/u.test(w) && !/^\d+$/.test(w));
  if (plain.length && plain.some((w) => w.length > 2)) return plain.join(" ").slice(0, 80);
  const head = words.filter((w) => !/^\d+$/.test(w)).pop() ?? "";
  return head.length > 2 ? head.toLowerCase() : "";
}

/** Whether a phrase names a kind of thing (a plain word: "tower", "stone lighthouse"), not only a name ("Alexandria"). Pure. @param {string} q */
export function kindWords(q) {
  return String(q ?? "").replace(/^R\d\s+/, "").replace(/["“”]/g, "").split(/\s+/).some((w) => w.length > 2 && !/^\p{Lu}/u.test(w) && !/^\d+$/.test(w));
}

/**
 * What the small eyes are asked to see in a shot with no beat visual: the KIND of its first search. A search that is only a
 * name ("Alexandria") is no kind: the 2.2B model saw "Tower." and was asked "alexandria" (test film 6, 17 Dec), so the
 * shot's stock name (namedQueries: "lighthouse") or its first search with plain words stands in. Pure.
 * A shot with no stock name of its own takes the film's own thing (`film`, the head noun of the topic's subject: "lighthouse"
 * for "Fresnel lens and the lighthouse"): test film 9 (17 Dec) still asked a bare "night" where the shot had no name.
 * @param {{ query?: string | null, queries?: string[], names?: string[] }} s
 * @param {string} [film]
 */
export function eyeSubject(s, film = "") {
  // An own-word line is judged by its own words: the eyes asked "dam" for "spring snowmelt for irrigation".
  const own = /** @type {any} */ (s)?.ownLine ? String(/** @type {any} */ (s).stockQueries?.[0] ?? "").trim() : "";
  if (own && kindWords(own)) return eyeKind(own);
  const queries = [s?.query, ...(s?.queries ?? [])].map((q) => String(q ?? "").trim()).filter(Boolean);
  const plain = kindWords;
  const stock = (s?.names ?? []).find((n) => /^[a-z]/.test(String(n))) || String(film ?? "").trim();
  // A one-word mood ("night", "keepers", "clockwork") alone made the eyes refuse the right lighthouse (test film 8, 17 Dec):
  // the film's own stock subject travels with it ("lighthouse night"), so a picture of the subject answers yes.
  if (queries.length && plain(queries[0])) {
    const kind = eyeKind(queries[0]);
    return stock && !kind.toLowerCase().includes(String(stock).toLowerCase()) ? `${stock} ${kind}` : kind;
  }
  if (stock) return String(stock);
  const other = queries.find(plain);
  return other ? eyeKind(other) : eyeKind(queries[0] ?? "");
}

/**
 * A short subject (one or two words: "night", "ships") with the film's own thing in front ("lighthouse night"), unless it
 * already names it; a longer phrase ("collapsed steel walkway") stands as it is. Pure.
 * @param {string} subject @param {string} [thing]
 */
export function withThing(subject, thing = "") {
  const t = String(thing ?? "").trim().toLowerCase(), s = String(subject ?? "").trim();
  if (!t || !s || s.toLowerCase().includes(t) || s.split(/\s+/).length > 2) return s;
  return `${t} ${s}`;
}

/** Refusals that say nothing against what a picture shows, only against its shape on screen. */
const SHAPE_ONLY = new Set(["too small", "not landscape", "size unknown"]);

/**
 * The best real still of the shot's subject that cannot be shown itself (too small or not wide enough): a drawing may
 * follow it so it keeps the real thing's shape. Same text gates as the cap; a named shot's reference must be about the name.
 * @param {any[]} list @param {any} shot @param {World} [world] @returns {string | null} its preview URL
 */
export function referenceFor(list, shot, world = {}) {
  const queries = shot?.queries ?? (shot?.query ? [shot.query] : []);
  const heard = `${shot?.heard ?? ""} ${shot?.sentence ?? ""}`;
  let best = null, bestKey = null;
  for (const c of Array.isArray(list) ? list : []) {
    if (!c?.previewUrl || c.mediaType !== "image" || !/^https:\/\//.test(String(c.previewUrl))) continue;
    if (!c.rights?.allowed || !SHAPE_ONLY.has(refusal(c, null, world))) continue;
    if (notFootage(c.title, queries) || strangerAsSubject(heard, c.title)) continue;
    if (shot?.named && !aboutNames(c, shot?.names ?? [])) continue;
    const key = textRank(c, queries);
    if (!key[0]) continue;
    if (!bestKey || descending(key, bestKey) < 0) { best = c; bestKey = key; }
  }
  return best ? String(best.previewUrl) : null;
}

/** Three of the shot's own search words in a clip's tags is a clear statement of what it shows. */
export const TEXT_DECISIVE_TAGS = 3;

/**
 * When one clip carries all three of the shot's words and no other candidate comes close, the eyes have
 * nothing to add: the pick is the text match, and it is not downloaded or embedded. Deliberately narrow:
 * it must be the only candidate at that tag count, it must be footage at full HD, and a named shot's pick
 * must still be about the name. Returns the shortlist (best first, at most three) or null.
 * @param {any[]} capped @param {any} shot @param {World} world
 * @returns {{ pick: any, tags: number, shortlist: any[] } | null}
 */
export function decisiveByText(capped, shot, world = {}) {
  if (!Array.isArray(capped) || capped.length < 2) return null;
  const queries = shot?.queries ?? (shot?.query ? [shot.query] : []);
  const ranked = capped.map((c) => ({ c, key: textRank(c, queries) })).sort((a, b) => descending(a.key, b.key));
  const best = ranked[0];
  const tags = best.key[0];
  if (tags < TEXT_DECISIVE_TAGS) return null;
  if (ranked[1].key[0] >= tags) return null; // a second clip names the words as well: let the eyes decide
  if (best.c.mediaType !== "video" || (Number(best.c.width) || 0) < MIN_VIDEO_WIDTH) return null;
  if (shot?.named && !aboutNames(best.c, shot?.names ?? [])) return null;
  if (namesOtherCountry(best.c.title, world)) return null;
  return { pick: best.c, tags, shortlist: ranked.slice(0, 3).map((x) => x.c) };
}

/**
 * Every search one chapter needs, each query once: the shots of a chapter that ask the same thing share
 * one answer, and nothing is asked twice. Pure (no network), so a test can hold the whole plan.
 * @param {any[]} shots @param {World} world @param {Map<any, boolean> | ((s: any) => boolean)} historicOf
 * @returns {{ query: string, kind: "video" | "image", group: "stock" | "archives" }[]}
 */
export function planChapterSearches(shots, world, historicOf) {
  const historic = typeof historicOf === "function" ? historicOf : (/** @type {any} */ s) => Boolean(historicOf?.get?.(s));
  /** @type {Map<string, { query: string, kind: "video" | "image", group: "stock" | "archives" }>} */
  const out = new Map();
  const add = (query, kind, group) => {
    const q = String(query ?? "").trim();
    if (q.length < 2) return;
    const k = `${kind}|${group}|${q}`;
    if (!out.has(k)) out.set(k, { query: q, kind, group });
  };
  for (const s of shots) {
    for (const x of shotSearches(s, world, historic(s))) add(x.query, x.kind, x.group);
  }
  return [...out.values()];
}

/**
 * What a named shot asks the stock library: the line's own words, bare ("cracked rock water flow"), four for an own-word line and two
 * for a line the archives serve. "Teton dam cracked rock" finds nothing there, yet such searches used up the library's 80 a minute:
 * run 51227907365 left 823 searches unasked, the bare ones among them. Null when the shot has no bare words (the old way).
 * @param {any} s @returns {string[] | null}
 */
export function stockAsks(s) {
  if (s?.ownLine && s.stockQueries?.length) return s.stockQueries.slice(0, 4);
  return s?.moods?.length ? s.moods.slice(0, 2) : null;
}

/**
 * The searches one shot asks for, in order and without the results: the shot's own words on stock video
 * (and on the archives when the scene is historical), stills from its best search, and for a named shot the
 * names on the archives first. The pool fallback needs the results, so it stays with the caller.
 * @param {any} s @param {World} world @param {boolean} historic
 * @returns {{ query: string, kind: "video" | "image", group: "stock" | "archives" }[]}
 */
export function shotSearches(s, world, historic) {
  const qs = s.named ? (s.queries ?? []).slice(0, 14) : shotQueries(s, world);
  /** @type {{ query: string, kind: "video" | "image", group: "stock" | "archives" }[]} */
  const out = [];
  if (s.named) {
    for (const q of qs.slice(0, Math.min(8, s.nameCount || 8))) {
      out.push({ query: q, kind: "video", group: "archives" });
      out.push({ query: q, kind: "image", group: "archives" });
    }
    for (const q of stockAsks(s) ?? qs.slice(Math.min(8, s.nameCount || 8))) out.push({ query: q, kind: "video", group: "stock" });
    if (qs[0]) out.push({ query: qs[0], kind: "image", group: "stock" });
    // The shot's own first mood ("keeper cleaning lens lighthouse") asks the archives too: they hold the keepers, not only the names.
    const mood = qs[Math.min(8, s.nameCount || 8)];
    if (mood) out.push({ query: mood, kind: "image", group: "archives" });
  } else {
    for (const q of qs) {
      out.push({ query: q, kind: "video", group: "stock" });
      if (historic) {
        out.push({ query: q, kind: "video", group: "archives" });
        out.push({ query: q, kind: "image", group: "archives" });
      }
    }
    if (qs[0]) out.push({ query: qs[0], kind: "image", group: "stock" });
    // Archives hold today's towers and dams too (Wikimedia, Library of Congress): every shot asks them once.
    if (qs[0] && !historic) out.push({ query: qs[0], kind: "image", group: "archives" });
  }
  return out;
}

/**
 * A small copy of a picture for the critic's eyes (320 px wide JPEG, as a data URL): a tenth of the
 * image tokens of the stock preview. Without ffmpeg or the file, the URL itself.
 * @param {string} url @returns {Promise<string>}
 */
export async function shrinkImage(url) {
  try {
    const res = await fetch(url, { signal: AbortSignal.timeout(20_000) });
    if (!res.ok) return url;
    const bytes = Buffer.from(await res.arrayBuffer());
    const jpg = await new Promise((resolve, reject) => {
      const p = spawn("ffmpeg", ["-v", "error", "-i", "pipe:0", "-vf", "scale=320:-2", "-frames:v", "1", "-q:v", "5", "-f", "mjpeg", "pipe:1"]);
      /** @type {Buffer[]} */
      const out = [];
      p.stdout.on("data", (d) => out.push(d));
      p.on("error", reject);
      p.on("close", (code) => (code === 0 && out.length ? resolve(Buffer.concat(out)) : reject(new Error(`ffmpeg ${code}`))));
      p.stdin.on("error", () => {});
      p.stdin.end(bytes);
    });
    return `data:image/jpeg;base64,${/** @type {Buffer} */ (jpg).toString("base64")}`;
  } catch {
    return url;
  }
}

/** @param {number[]} xs */
const softmax = (xs) => { const m = Math.max(...xs); const e = xs.map((x) => Math.exp(100 * (x - m))); const s = e.reduce((a, b) => a + b, 0); return e.map((x) => x / s); };

/** Under RELEVANCE_FLOOR but still near the line: many true lines ("they questioned the economics") name nothing a picture can score. */
export const NEAR_FLOOR = 0.17;
/** Stock must come nearer: under this the Teton replay showed a scrapyard for "the filters" and a buffalo for "farm animals". */
export const NEAR_STOCK_FLOOR = 0.2;
/** What a real record of this very event is worth, in similarity, against another on-topic picture. */
export const EVENT_EDGE = 0.04;

/**
 * The shots no picture fitted take the nearest picture that passed every gate (topic, place, quality, junk) and only missed the
 * line floor (`near` rows; `fit` is its measured similarity, plus EVENT_EDGE for the event's own record). Each goes where it fits
 * best over the whole film, not to the first shot that asks, and is used once. Without this step 205 of the Teton film's 320
 * picture shots became cards of words (replay of run 51131939625).
 * @param {any[]} plan @param {any[]} chosen
 */
export function nearChoice(plan, chosen) {
  const out = chosen.slice();
  const used = out.filter(Boolean), gone = new Set(used.map((x) => String(x.c.id)));
  let borrowed = used.filter((x) => isBorrowed(x.c)).length;
  const offers = plan.flatMap((p, i) => (out[i] ? [] : (p.near ?? []).map((/** @type {any} */ x) => ({ i, x })))).sort((a, b) => b.x.fit - a.x.fit || a.i - b.i);
  for (const { i, x } of offers) {
    const id = String(x.c.id);
    if (out[i] || gone.has(id)) continue;
    gone.add(id);
    if ((isBorrowed(x.c) && borrowed >= BORROWED.max) || used.some((u) => sameVisual(u, x))) continue;
    out[i] = x; used.push(x);
    if (isBorrowed(x.c)) borrowed += 1;
  }
  return out;
}

/** Does the line say one of the film's names by its own word ("Teton"), not only by its kind ("the dam")? @param {string} line @param {string[]} names */
export function saysName(line, names) {
  const said = new Set(line.toLowerCase().split(/[^\p{L}\p{N}]+/u));
  return names.some((n) => n.toLowerCase().split(/\s+/).filter((w) => w.length > 2 && !BUILT_THING.test(w)).some((w) => said.has(w)));
}

/** @param {number[]} sim @param {number[]} pos */
function lineSimilarity(sim, pos) {
  return pos.reduce((a, r) => a + sim[r], 0) / pos.length;
}

/** Keep local metadata and refusal accounting. Cross-shot offers need a measured
 * match to the receiving line, then pass all the same gates as local results.
 * @param {any[]} own @param {any[]} pool @param {Record<string,number[]>} sim @param {number[]} pos */
export function lineCandidates(own, pool, sim, pos, floor = RELEVANCE_FLOOR) {
  const ids = new Set(own.map(c => c.id));
  return own.concat(pool.filter(c => !ids.has(c.id) && sim[c.id] && lineSimilarity(sim[c.id], pos) >= floor));
}

/** What lineFit weighs in a candidate's total (in deviations; 10 × relevance is about 1 per deviation). */
export const LINE_FIT = 1.5;

/**
 * How well each picture fits each whole sentence, the bank's way (engine/src/bank-lines.mjs) for every candidate: half what it shows,
 * half what its archive title and caption say, each less that picture's mean over all sentences, so a picture near to everything
 * (a clean-up crew, a satellite slick) stops winning every line. Replayed on the candidates of runs 51534959760 and 51360071052,
 * sides hidden, one judge, 40 lines: better on 19, worse on 2, no difference on 19.
 * @param {{ lines: { key: number, vector: number[] }[], pictures: { id: string, shown?: number[] | null, told: number[] }[] }} v
 * @returns {Map<number, Map<string, number>>} per line, picture id -> deviations (a picture not seen is judged by its words alone)
 */
export function lineFit(v) {
  const lines = v.lines.map((l) => l.vector), out = new Map();
  if (lines.length < 2) return out;
  const shown = centredScores(lines, v.pictures.map((p) => p.shown)), told = centredScores(lines, v.pictures.map((p) => p.told));
  v.lines.forEach((l, i) => out.set(l.key, new Map(v.pictures.map((p, k) => [p.id, Number.isFinite(shown[i][k]) ? (shown[i][k] + told[i][k]) / 2 : told[i][k]]))));
  return out;
}

/**
 * One candidate's scores from its CLIP similarities. `at` maps each prompt group to its rows in the
 * text list. total = 10·relevance + place + 0.5·quality + 0.3·era − 10·(how far an off prompt beats
 * the shot's own) + VIDEO_EDGE for video. CLIP similarities sit near 0.15-0.35, so 0.05 of relevance is 0.5.
 * @param {number[]} sim @param {{ pos: number[], off: { row: number, why: string, text: string }[], place: number[], city?: number[], quality: number[], watermark: number[], era: number[] }} at @param {{ kind: string, historic: boolean }} o
 */
export function scoreOf(sim, at, o) {
  const relevance = lineSimilarity(sim, at.pos);
  let off = -1, offWhy = "", offText = "";
  for (const x of at.off) if (sim[x.row] > off) { off = sim[x.row]; offWhy = x.why; offText = x.text; }
  const place = at.place.length ? softmax(at.place.map((r) => sim[r]))[0] : 0.5;
  // City against country: 0.5 is a tie (the picture fits both prompts equally), above 0.5 means the
  // picture is closer to the film's own city than to its country alone.
  const city = at.city?.length ? softmax(at.city.map((r) => sim[r]))[0] : null;
  const quality = softmax(at.quality.map((r) => sim[r]))[0];
  const watermark = softmax(at.watermark.map((r) => sim[r]))[0];
  const eraP = softmax(at.era.map((r) => sim[r]));
  const era = o.historic ? eraP[0] : eraP[1];
  const offBy = at.off.length ? off - relevance : -1;
  const total = 10 * relevance + place + 0.5 * quality + 0.3 * era - 10 * Math.max(0, offBy + 0.03) + (o.kind === "video" ? VIDEO_EDGE : 0);
  const r = (/** @type {number} */ n) => Math.round(n * 1000) / 1000;
  return { total: r(total), relevance: r(relevance), place: r(place), city: city === null ? null : r(city), quality: r(quality), era: r(era), watermark: r(watermark), offBy: r(offBy), offWhy: offBy > 0 ? `${offWhy} (${offText})` : "" };
}

/** Hamming distance of two 16-hex-digit hashes. @param {string} a @param {string} b */
export function hamming(a, b) {
  let x = BigInt("0x" + a) ^ BigInt("0x" + b), n = 0;
  while (x) { n += Number(x & 1n); x >>= 1n; }
  return n;
}

/**
 * A bank's hand-picked footage of the event is a few seconds of soft picture: it takes only a shot it can fill, so it is never
 * on screen longer than its cut and never starts again inside one shot.
 * @param {any} c @param {number} seconds the shot's length
 */
export const shortHandClip = (c, seconds) => (c?.mediaType === "video" && isHandClip(c.id) && Number(c.durationSeconds) > 0 && seconds > Number(c.durationSeconds) + 0.5 ? "shorter than the shot" : "");

/**
 * Hard filters: free licence, size, landscape frame, watermark. Returns the reason a candidate is
 * refused, or "" when it may be chosen.
 * @param {{ mediaType: string, width: number | null, height: number | null, title?: string | null, rights: { allowed: boolean, licenseId: string } }} c @param {{ watermark: number } | null} score @param {World} [world]
 */
export function refusal(c, score, world = {}) {
  if (!c.rights?.allowed || !FREE_LICENCES.includes(c.rights.licenseId)) return "licence";
  // A broadcaster's footage carries the station's logo in a corner (the first two shots of film e0b87efb): never shown.
  if (logoSource(/** @type {any} */ (c))) return "broadcast logo";
  if (!c.width || !c.height) return "size unknown";
  if (c.width < minWidthFor(c, c.mediaType === "video" ? "video" : "image")) return "too small";
  // A tall still (a lighthouse, a tower, a dam face: most archive photos of tall things) is shown by a slow pan down its
  // full width (render/picture-taste.mjs framePlan "pan-down"), so only a clip must be landscape (test film 5, 17 Dec:
  // 356 candidates refused as "not landscape", the film then had 0% real archive).
  if (c.width / c.height < MIN_ASPECT && c.mediaType === "video") return "not landscape";
  if (namesOtherCountry(c.title, world)) return "another country";
  if (!score) return "thumbnail not seen";
  if (score.watermark > WATERMARK_LIMIT) return "watermark";
  // OpenCLIP sees another world's money, place or people (or a cartoon, a green screen) more than the line:
  // refused outright, so no critic's yes on the tags can bring it back (film 993f09ea: dollars for rupees).
  // Except the event's own record against a guess about the place or the background: the official report's photographs of the
  // broken coal dam were refused as "the Arabian desert", "China or Japan" and "an abstract background" (1 Jan 2027).
  if (/** @type {any} */ (score).offBy > OFF_WORLD_LIMIT && !(world.ownRecord?.(c) && /^(place:|generic \(an abstract)/.test(/** @type {any} */ (score).offWhy ?? ""))) return "off-world";
  return "";
}

/**
 * What the candidate's own frame shows before it is chosen (the 64x36 gray tile rank.py keeps): a black or empty frame, or a
 * picture that sits small inside a black or white border. The same tests the critic runs on the finished film (picture-taste.mjs:
 * the clean box under MIN_FILLED), so a shot is not chosen to fail the gate later. Empty text = fine, or no tile to look at.
 * @param {{ gray?: string | null } | null | undefined} img @param {{ own?: boolean }} [o]
 */
export function frameFault(img, o = {}) {
  if (!img?.gray) return "";
  const gray = new Uint8Array(Buffer.from(img.gray, "base64"));
  const w = 64, h = 36;
  if (gray.length !== w * h) return "";
  let sum = 0, sq = 0;
  for (const g of gray) { sum += g; sq += g * g; }
  const mean = sum / gray.length, sd = Math.sqrt(Math.max(0, sq / gray.length - mean * mean));
  if (mean < 14 && sd < 12) return "frame: black";
  if (sd < 3 && (mean < 30 || mean > 235)) return "frame: empty";
  const box = contentBox(gray, w, h, { floor: 0.15 });
  // The film's own checked picture is never refused for its borders: the render crops them or frames it.
  if (!o.own && box.trimmed && box.w * box.h < MIN_FILLED) return `frame: fills ${Math.round(box.w * box.h * 100)}%`;
  return "";
}

/**
 * The scale of a shot, as a picture reads it: a wide establishing frame, a medium frame with one subject,
 * or a close detail. Three CLIP prompts, one argmax; no second pass over the pictures.
 */
export const SCALES = Object.freeze(["wide", "medium", "close"]);
export const SCALE_PROMPTS = Object.freeze([
  "a wide establishing shot of a landscape, a city skyline or a large building",
  "a medium shot of one person or one object in its surroundings",
  "a close-up detail of hands, a face or a small object",
]);

/**
 * How different two pictures look, 0 (the same colour and light) to 1. Hue is weighted by how much
 * colour the two have, so two grey pictures differ only by their light.
 * @param {number[] | null | undefined} a [hue 0-360, chroma 0-1, light 0-1] @param {number[] | null | undefined} b
 */
export function colourDistance(a, b) {
  if (!a || !b || a.length < 3 || b.length < 3) return 0.5;
  const [h1, c1, l1] = a, [h2, c2, l2] = b;
  const dh = (Math.min(Math.abs(h1 - h2), 360 - Math.abs(h1 - h2)) / 180) * Math.min(1, c1 + c2);
  return Math.min(1, Math.max(0, 0.5 * dh + 0.4 * Math.abs(l1 - l2) + 0.1 * Math.abs(c1 - c2)));
}

/** The scale a picture reads as (the highest of the three rows). @param {number[] | undefined} sim @param {number[]} rows */
export function scaleOf(sim, rows) {
  if (!sim || !rows?.length) return "";
  let best = -Infinity, at = "";
  rows.forEach((r, i) => { if (sim[r] > best) { best = sim[r]; at = SCALES[i]; } });
  return at;
}

/** How much the cut gains or loses by this picture following the last one (same weight in the tests). */
export const SEQUENCE = Object.freeze({ colour: 0.35, scaleSame: 0.18, scaleOther: 0.12, eraMismatch: 0.6 });

/**
 * Continuity of colour, variety of scale and agreement of era, as a small addition to a pick's score:
 * a picture close in colour to the one before it gains, two wide frames in a row lose, a modern colour
 * picture inside a historical scene loses. Small on purpose: relevance is 10x the clip similarity and
 * stays the first rule.
 * @param {{ col?: number[] | null, scale?: string } | null} prev @param {{ col?: number[] | null, scale?: string, era?: number }} x @param {boolean} historic
 */
export function sequenceBonus(prev, x, historic) {
  const out = { colour: 0, scale: 0, era: 0 };
  if (prev?.col && x.col) out.colour = SEQUENCE.colour * (1 - colourDistance(prev.col, x.col));
  if (prev?.scale && x.scale) out.scale = prev.scale === x.scale ? -SEQUENCE.scaleSame : SEQUENCE.scaleOther;
  if (historic && typeof x.era === "number" && x.era < 0.45) out.era = -SEQUENCE.eraMismatch;
  return out;
}

/**
 * Crops and near copies of one stitched panorama are one picture: both titles say panorama / mosaic and open with the same two words.
 * @param {string | null | undefined} a @param {string | null | undefined} b
 */
export function sameMosaic(a, b) {
  const MOSAIC = /\b(?:panorama|panoramic|mosaic|stitched|pan)\b/i;
  if (!a || !b || !MOSAIC.test(a) || !MOSAIC.test(b)) return false;
  const head = (/** @type {string} */ t) => t.toLowerCase().replace(/[^a-z ]+/g, " ").split(/\s+/).filter(Boolean).slice(0, 2).join(" ");
  return head(a) === head(b);
}

/** Shared by the first pass and repeat accounting, including bank aliases.
 * @param {any} a @param {any} b */
function sameVisual(a, b) {
  return a.c.id === b.c.id ||
    (a.phash && b.phash && hamming(a.phash, b.phash) <= Math.max(DUPLICATE_BITS, NEAR_COPY_BITS)) ||
    sameMosaic(a.c.title, b.c.title) || samePictureRecord(a.c, b.c);
}

/** The reasons whose refused pictures are kept for a person to judge: a run's counts alone said nothing about them. */
export const SAMPLED_REFUSALS = Object.freeze(["low relevance", "off-world", "off-subject", "watermark"]);
/**
 * Up to `most` refused pictures of each such reason, one a shot and never one picture twice: its title, its picture's
 * address and the line it was refused for. @param {number} [most]
 */
export function refusalSampler(most = 40) {
  /** @type {{ why: string, shot: string, line: string, title: string, picture: string, page: string }[]} */
  const rows = [];
  return {
    rows,
    /** @param {string} why @param {any} s the shot @param {any} c the candidate */
    add(why, s, c) {
      if (!SAMPLED_REFUSALS.includes(why)) return;
      const picture = String(c.previewUrl ?? c.mediaUrl ?? c.url ?? ""), same = rows.filter((r) => r.why === why);
      if (same.length >= most || same.some((r) => r.shot === s.id || r.picture === picture)) return;
      rows.push({ why, shot: s.id, line: String(s.sentence || s.heard || ""), title: String(c.title ?? ""), picture, page: String(c.sourcePageUrl ?? c.pageUrl ?? "") });
    },
  };
}

/** Seconds after which one of the event's own pictures may stand a second time where a page would stand. */
export const RETURN_AFTER = 90;
/** A page or figure of a report: words and lines on paper. @param {{ title?: string | null }} c */
export const isPage = (c) => /(^|:\s*)(report )?figure\b|\bpage \d+\b/i.test(String(c?.title ?? ""));

/**
 * Choose in film order (a picture is used at most once in the whole film, whatever the window): the best-scoring candidate not used, and not a near copy of a pick, within the
 * repeat window; colour, scale and era of the shot before it settle the near-ties. @template {{ id: string }} C
 * @param {{ start: number, historic?: boolean, ranked: { c: C, total: number, phash?: string, col?: number[] | null, scale?: string, era?: number }[] }[]} shots @param {number} [windowSeconds]
 * @returns {({ c: C, total: number, phash?: string, sequence?: { colour: number, scale: number, era: number, total: number, colourDistance: number | null, at: string } } | null)[]}
 */
export function chooseSequence(shots, windowSeconds = Infinity) {
  /** @type {{ id: string, at: number, phash?: string, title?: string, c?: any }[]} */
  const used = [];
  /** @type {{ col?: number[] | null, scale?: string } | null} */
  let prev = null;
  const r3 = (/** @type {number} */ n) => Math.round(n * 1000) / 1000;
  // Protect a later line's only surviving match when this line has alternatives.
  // Finite windows retain chronological behaviour for short edits.
  const reserved = new Map();
  if (windowSeconds === Infinity) for (const s of shots) {
    if (s.ranked.length === 1) reserved.set(s.ranked[0].c.id, s);
  }
  return shots.map((s) => {
    const near = used.filter((u) => Math.abs(u.at - s.start) < windowSeconds);
    /** @type {typeof s.ranked[number] | null} */
    let pick = null;
    let best = -Infinity;
    let note = { colour: 0, scale: 0, era: 0 };
    const borrowedFull = used.filter((u) => isBorrowed(u.c)).length >= BORROWED.max;
    const options = s.ranked.map(x => {
      const extra = sequenceBonus(prev, x, Boolean(s.historic));
      const total = x.total + extra.colour + extra.scale + extra.era;
      return { x, extra, total, reserved: s.ranked.length > 1 && reserved.has(x.c.id) };
    });
    // Check expensive visual duplicates only until the best available match.
    options.sort((a, b) => Number(a.reserved) - Number(b.reserved) || b.total - a.total);
    for (const { x, extra, total } of options) {
      if (borrowedFull && isBorrowed(x.c)) continue;
      if (near.some(u => sameVisual(u, x))) continue;
      best = total; pick = x; note = extra;
      break;
    }
    // A true picture of the event may come back once, RETURN_AFTER seconds on, rather than give the line to a report's
    // page (Hyatt film 52329050440: 23 lines lost their right photograph to the 600 s window).
    if (pick && isPage(pick.c)) {
      const back = options.find(({ x }) => {
        const own = /** @type {any} */ (x.c);
        if (isPage(own) || own.ai || own.aiGenerated || isBorrowed(x.c) || !(own.source === "topic-bank" || realArchive(own))) return false;
        const uses = used.filter((u) => sameVisual(u, x));
        return uses.length === 1 && Math.abs(uses[0].at - s.start) >= RETURN_AFTER && x.total > /** @type {any} */ (pick).total;
      });
      if (back) { pick = back.x; best = back.total; note = back.extra; }
    }
    if (pick) {
      const previous = prev;
      used.push({ id: pick.c.id, at: s.start, phash: pick.phash, title: /** @type {any} */ (pick.c).title, c: pick.c });
      const chosen = pick;
      prev = chosen;
      return { ...chosen, sequence: { ...note, total: r3(best), colourDistance: previous ? r3(colourDistance(previous.col, chosen.col)) : null, at: chosen.scale ?? "" } };
    }
    return null;
  });
}

const STORY_STOP = new Set("about after again also before being between both could during each every first from have into just more most much only other over same some such than that their them then there these they this those through under very were what when where which while will with would your".split(" "));
/**
 * One log line: the moving clips among the final picks, by source, and the parts of long real archive films (ids "...@SEC",
 * engine/src/film-media.mjs filmParts). Pure. @param {{ after?: string | null, kind?: string | null }[]} report
 */
export function clipLine(report) {
  const clips = report.filter((r) => r.after && r.kind === "video");
  /** @type {Record<string, number>} */
  const by = {};
  for (const r of clips) { const src = String(r.after).split(":")[0]; by[src] = (by[src] ?? 0) + 1; }
  const parts = clips.filter((r) => /@\d+$/.test(String(r.after))).length;
  const picked = report.filter((r) => r.after).length;
  return `Clips: ${clips.length} of ${picked} picks move (${Object.entries(by).sort((a, b) => b[1] - a[1]).map(([k, n]) => `${k} ${n}`).join(", ") || "none"}); ${parts} part(s) of long archive films.`;
}

/** @param {string} t */
const storyWords = (t) => String(t ?? "").toLowerCase().replace(/[^a-z ]+/g, " ").split(/\s+/).filter((w) => w.length >= 4 && !STORY_STOP.has(w)).map((w) => w.replace(/(?:ing|ed|es|s)$/, ""));
/** A word a picture's title says that the film says more often than this is everywhere in it (the dam, the river): never out of place. */
const STORY_EVERYWHERE = 0.2;
export const STORY_COST = 1.5;
/**
 * Borrowed pictures (a news photo with no licence, source "news-photo", licence QUOTED): the owner's rule of 21 Dec is a
 * last resort, for a moment no free picture of good quality fits, and only a few a film. So a borrowed picture pays
 * `cost` at the pick (a free one of about the same fit goes first), and no film takes more than `max`.
 */
export const BORROWED = Object.freeze({ max: 4, cost: 1 });
/** @param {any} c */
export const isBorrowed = (c) => c?.source === "news-photo" || c?.rights?.licenseId === "QUOTED" || c?.licence?.licenseId === "QUOTED";
/** Average chroma (rank.py colour(), 0-1) under which a picture reads as black and white. */
export const GREY_CHROMA = 0.04;
/**
 * What a black-and-white picture pays at the pick (20 Dec): the owner asked for vivid, present-day-looking pictures, and the
 * top disaster films measured on 19 Dec are 1% black-and-white archive (docs/research/YOUTUBE_VISUAL_MIX.md). A grey picture
 * still wins when it is clearly the better match; a colour one of about the same fit goes first.
 */
export const GREY_COST = 0.8;
/** @param {number[] | null | undefined} col rank.py colour(): [hue, chroma, lightness] */
export function isGrey(col) { return Array.isArray(col) && col.length >= 2 && Number.isFinite(Number(col[1])) && Number(col[1]) < GREY_CHROMA; }
/**
 * The words of a picture's title that the film says only far from this shot (more than `far` s) and not near it (`near` s):
 * a flood photograph on the lines about the dam's planning (selftest=teton: 47 shots "belong to another part of the story",
 * render/film-agents.mjs storyPlace, found only after the render). The same test at the pick, so such a picture pays
 * STORY_COST. Pure.
 * @param {string} title @param {{ start: number, end: number }} shot @param {{ start: number, end: number, words: Set<string> }[]} spoken
 * @param {{ far?: number, near?: number }} [o]
 * @returns {string[]}
 */
export function storyAway(title, shot, spoken, o = {}) {
  const far = o.far ?? 60, near = o.near ?? 20;
  const mine = [...new Set(storyWords(title))];
  if (!mine.length || !spoken.length) return [];
  const here = new Set(spoken.filter((l) => l.end > shot.start - near && l.start < shot.end + near).flatMap((l) => [...l.words]));
  if (mine.some((w) => here.has(w))) return [];
  return mine.filter((w) => {
    const said = spoken.filter((l) => l.words.has(w));
    return said.length > 0 && said.length <= Math.max(6, spoken.length * STORY_EVERYWHERE) && said.every((l) => l.end < shot.start - far || l.start > shot.end + far);
  });
}

/**
 * A second choice for the shots the first pass left empty because every one of their candidates was already on screen
 * somewhere (chooseSequence never reuses a picture): each takes its OWN best-scored candidate again, when that picture is
 * not on screen within `floorSeconds` and has been used fewer than `limit` times. Without it those shots went to the held
 * ladder, which filled them by word overlap from the whole film's pool or with any unused bank photograph
 * (selftest=teton, 19 Dec: 206 of 319 shots). Pure; returns a new array.
 * @template {{ c: { id: string }, total: number }} R
 * @param {{ s: { start: number }, ranked: R[] }[]} plan @param {(R | null | undefined)[]} chosen
 * @param {{ floorSeconds?: number, limit?: number }} [o]
 * @returns {(R | null | undefined)[]}
 */
export function secondChoice(plan, chosen, o = {}) {
  const floor = o.floorSeconds ?? 60, limit = o.limit ?? 3;
  const out = chosen.slice();
  let borrowed = out.filter(x => isBorrowed(x?.c)).length;
  plan.forEach((p, i) => {
    if (out[i]) return;
    const best = [...p.ranked].sort((a, b) => b.total - a.total).find((x) => {
      if (isBorrowed(x.c) && borrowed >= BORROWED.max) return false;
      let uses = 0;
      for (const [j, y] of out.entries()) {
        if (!y || !sameVisual(x, y)) continue;
        if (++uses >= limit || Math.abs(plan[j].s.start - p.s.start) < floor) return false;
      }
      return true;
    });
    if (!best) return;
    out[i] = best;
    if (isBorrowed(best.c)) borrowed++;
  });
  return out;
}

/**
 * How long the critic may read and look: 10 s a shot, never under the old 12 minutes. A look takes 4.3 s (Old River run
 * 51360071052) and the reading by words before it about 4 s a shot: on Deepwater run 53238680121 the words used 20 minutes of a
 * budget of 6 s a shot and left 211 of 311 shots unjudged by time.
 * That flat 12 left 266 of its 535 shots unjudged while the step still had 38 minutes. The caller also stops at the step's end.
 * @param {number} shots @param {Record<string, string | undefined>} [env]
 */
export const lookBudgetMs = (shots, env = {}) => Number(env.ZUPONA_LOOK_BUDGET_MS) || Math.max(12 * 60_000, shots * 10_000);

/**
 * The small pictures the eyes read, each fetched once and a few ahead of the model, so it never waits on a slow archive.
 * @param {(url: string) => Promise<string>} shrink @param {number} [lanes]
 */
export function pictureAhead(shrink, lanes = 4) {
  /** @type {Map<string, Promise<string>>} */
  const got = new Map();
  const of = (/** @type {any} */ c) => { let p = got.get(c.id); if (!p) got.set(c.id, p = shrink(c.previewUrl)); return p; };
  /** @param {any[]} list @param {() => boolean} over */
  const fetchAhead = (list, over) => {
    let next = 0;
    return Promise.all(Array.from({ length: lanes }, async () => { while (next < list.length && !over()) await of(list[next++]).catch(() => ""); }));
  };
  return { of, fetchAhead };
}

/**
 * The eyes on the pictures the fill put in. The critic looks at the cut before the fill, so these went on screen unseen: 138 of
 * the 141 "unjudged" shots of Teton run 51286365009, with 8 of the eyes' 12 minutes unspent. A refused picture gives way only to
 * another of the shot's own that the eyes accept; with none it stays, recorded as a miss, so no shot becomes a card here.
 * @param {any[]} plan @param {any[]} chosen
 * @param {{ judge: (p: any, pick: any) => Promise<{ fits: boolean | null } | null>, over: () => boolean, floorSeconds?: number, limit?: number }} o judge: null when already looked at
 * @returns {Promise<{ chosen: any[], looked: number, refused: number, swapped: number, left: number }>}
 */
export async function lookAtFills(plan, chosen, o) {
  const out = chosen.slice(), r = { looked: 0, refused: 0, swapped: 0, left: 0 };
  const rule = { floorSeconds: o.floorSeconds, limit: o.limit };
  for (const [i, p] of plan.entries()) {
    if (!out[i] || !p.s.sentence) continue;
    if (o.over()) { r.left += 1; continue; }
    const v = await o.judge(p, out[i]);
    if (!v) continue;
    r.looked += 1;
    if (v.fits !== false) continue;
    r.refused += 1;
    if (o.over()) continue;
    const no = String(out[i].c.id), others = (/** @type {any[]} */ list) => (list ?? []).filter((x) => String(x.c.id) !== no);
    const one = plan.map((q, j) => (j === i ? { ...q, ranked: others(q.ranked), near: others(q.near) } : { ...q, near: [] }));
    const hole = out.map((x, j) => (j === i ? null : x));
    const other = nearChoice(one, hole)[i] ?? secondChoice(one, hole, rule)[i] ?? secondChoice(one.map((q) => ({ ...q, ranked: q.near })), hole, rule)[i];
    if (!other) continue;
    const w = await o.judge(p, other);
    if (w) r.looked += 1;
    if (w?.fits === true) { out[i] = other; r.swapped += 1; }
  }
  return { chosen: out, ...r };
}

/**
 * D2: the free eyes score a shot's top candidates before the cut is chosen. The batched question lives in
 * engine/src/vision-picker.mjs; this adapter hands it the free per-picture look the film already uses
 * (the critic's own eyes), keeps a verdict cache per (picture, sentence), and never scores a picture
 * twice. A candidate the model could not read comes back null (unknown), never 0.
 * @param {{ id?: string, sentence?: string, heard?: string }} shot
 * @param {any[]} candidates
 * @param {(question: string, imageUrl: string) => Promise<string>} look
 * @param {Map<string, any>} cache
 * @param {number} [pool]
 * @returns {Promise<{ scores: Map<string, { score: number | null, reason: string }>, best: number | null, scored: number }>}
 */
export async function visionScoreShot(shot, candidates, look, cache, pool = 3) {
  const sentence = String(shot?.sentence || shot?.heard || "");
  const res = await scorePictures(null, [{ key: String(shot?.id ?? "shot"), sentence, candidates }], { look, cache, pool, minScore: VISION_MIN_SCORE });
  const r = res[0] ?? { scores: [], bestScore: null, scored: 0 };
  /** @type {Map<string, { score: number | null, reason: string }>} */
  const scores = new Map();
  for (const s of r.scores ?? []) {
    const id = String(/** @type {any} */ (s.candidate)?.id ?? s.candidate ?? "");
    if (id) scores.set(id, { score: s.score ?? null, reason: String(s.reason ?? "").slice(0, 160) });
  }
  return { scores, best: r.bestScore ?? null, scored: r.scored ?? 0 };
}

/** The bytes of a data: URL, or null. @param {string} url */
function dataUrlBytes(url) {
  const m = /^data:[^;,]+;base64,([\s\S]+)$/.exec(String(url ?? ""));
  if (!m) return null;
  try { return Buffer.from(m[1], "base64"); } catch { return null; }
}

/** Fonts a label can use, first found. */
const LABEL_FONTS = [
  "/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf",
  "/usr/share/fonts/truetype/liberation/LiberationSans-Bold.ttf",
  "/usr/share/fonts/truetype/freefont/FreeSansBold.ttf",
  "/System/Library/Fonts/Helvetica.ttc",
];

/**
 * D3: draw the "Illustration" label into the picture itself, bottom right, so no illustration can ever
 * appear on screen without it whatever the renderer does. Null when the label cannot be drawn: the
 * caller then refuses the illustration instead of showing an unlabelled one.
 * @param {Buffer} bytes @param {string} file @param {string} label @param {string} [ffmpeg]
 * @returns {Promise<string | null>}
 */
export async function labelIllustration(bytes, file, label = ILLUSTRATION_LABEL, ffmpeg = "ffmpeg") {
  const raw = file.replace(/\.jpg$/i, ".raw.jpg");
  await writeFile(raw, bytes);
  const font = LABEL_FONTS.find((f) => existsSync(f));
  const text = String(label).replace(/[':\\]/g, " ");
  const draw = `drawtext=text='${text}':x=w-tw-40:y=h-th-40:fontsize=36:fontcolor=white@0.92:box=1:boxcolor=black@0.35:boxborderw=12${font ? `:fontfile='${font}'` : ""}`;
  try {
    await run(ffmpeg, ["-v", "error", "-y", "-i", raw, "-vf", draw, "-frames:v", "1", "-update", "1", file], { timeout: 120_000 });
    await rm(raw, { force: true });
    return existsSync(file) ? file : null;
  } catch {
    await rm(raw, { force: true });
    await rm(file, { force: true });
    return null;
  }
}

/** @param {string} p */
const readJson = async (p) => JSON.parse(await readFile(p, "utf8"));
/** @param {string} p */
const readJsonOr = async (p, fallback = null) => (existsSync(p) ? readJson(p) : fallback);

/**
 * Pixabay through the studio's Worker relay (the same rule as local/voice-film.mjs stockRelayFetch).
 * @param {string | undefined} relay @returns {typeof fetch | undefined}
 */
function relayFetch(relay) {
  if (!relay) return undefined;
  return /** @type {typeof fetch} */ ((input, init) => {
    const u = new URL(String(input));
    if (u.host !== "pixabay.com" || !u.pathname.startsWith("/api/")) return fetch(input, init);
    const to = new URL(relay);
    to.searchParams.set("kind", u.pathname.startsWith("/api/videos") ? "video" : "image");
    for (const [k, v] of u.searchParams) if (k !== "key") to.searchParams.set(k, v);
    return fetch(to, init);
  });
}

/**
 * The pictures to download: every shot's first candidate, then every shot's second, and so on. When the download time runs out
 * (run 51285631230 left 943 stock clips unseen) each shot has lost its last choices, instead of the last shots losing all of theirs.
 * @param {{ id: any, previewUrl?: any }[][]} lists one list of candidates per shot @returns {{ id: any, url: any }[]}
 */
export function previewOrder(lists) {
  const seen = new Set();
  const out = [];
  const longest = lists.reduce((n, l) => Math.max(n, l.length), 0);
  for (let i = 0; i < longest; i += 1) {
    for (const l of lists) {
      const c = l[i];
      if (c && !seen.has(c.id)) { seen.add(c.id); out.push({ id: c.id, url: c.previewUrl }); }
    }
  }
  return out;
}

/** The note a run keeps when its pictures were never ranked; the scorecard and the release gate read it. */
const NOT_RANKED = "rank-failed.json";
/**
 * The ranking stopped: the film may go on with the plan's picks, but never as if nothing happened (1 Jan 2027: five films were made
 * and scored without ranking, and only one line deep in a log said so). @param {string} dir @param {any} e @param {(s: string) => void} [log]
 */
export async function rankFailed(dir, e, log = console.log) {
  const why = String(e?.message ?? e).slice(0, 700);
  log(`::error::THE PICTURES WERE NOT RANKED (${why.replace(/\s+/g, " ")}); the plan's picks stay and this film cannot be Ready.`);
  await writeFile(join(dir, NOT_RANKED), JSON.stringify({ why }, null, 1)).catch(() => {});
  if (process.env.GITHUB_STEP_SUMMARY) await appendFile(process.env.GITHUB_STEP_SUMMARY, `\n**The pictures of this film were NOT ranked:** ${why}\n`).catch(() => {});
}

/**
 * The whole pass over one run folder. With the final shot plan (shots.json) and the words (words.json),
 * every picture shot is searched from its own sentence (the free brain writes the searches, else code),
 * video first; archives only in a historical scene. After OpenCLIP chooses, the critic's eyes (`look`)
 * check every pick against its sentence; a miss is re-picked from the next candidates, at most twice.
 * @param {{ run: string, sources?: { stock: any[], archives: any[] }, searchOnly?: boolean, chapter?: string, python?: string, ffmpeg?: string, env?: Record<string, string | undefined>, log?: (s: string) => void, sheet?: boolean, brain?: { call: (req: any) => Promise<{ text?: string }> } | null, bankAll?: any, look?: ((question: string, imageUrl: string) => Promise<string>) | null, eyes?: { describe?: () => string, status?: () => any } | null, illustrate?: ((sentence: string, options?: Record<string, any>) => Promise<any>) | null, draw?: ((req: { prompt: string, reference?: string | null }) => Promise<{ image: string, model: string, referenced?: boolean }>) | null, topic?: string }} o
 */
/** The picture step's time kept back from the look, for the drawings and the steps after the ranking (bank lines 11 min,
 * moments 15 min). */
const DRAW_RESERVE_MS = 15 * 60_000;
/** Drawings, which come after the look, stop this long before the step budget's end (the hard limit is 10 min after it). */
const DRAW_STOP_MS = 8 * 60_000;

export async function rerankRun(o) {
  if (!o.searchOnly) await rm(join(o.run, NOT_RANKED), { force: true });
  // P2: shard support — run only a subset of shots so the picture step can be split across N runners.
  // o.shard is "i/N" (1-based i). When set, only shots whose index (in media.shots order) falls in this
  // shard are processed; the rest keep their plan picks. Results are merged by the caller.
  const shard = typeof o.shard === "string" ? o.shard : (typeof o.shard === "number" ? String(o.shard) : null);
  const t0 = Date.now();
  const env = o.env ?? process.env;
  const log = o.log ?? ((s) => console.log(s));
  const chapter = typeof o.chapter === "string" && /^C\d+$/.test(o.chapter) ? o.chapter : "C1";
  const mediaPath = join(o.run, `media-${chapter}.json`);
  const media = await readJsonOr(mediaPath, { chapter, providers: [], repeatWindowSeconds: REPEAT_WINDOW_SECONDS, shots: [] });
  const beatsFile = await readJsonOr(join(o.run, "beats.json"), { world: {}, beats: [] });
  /** The film's own event: a candidate titled with another event (Key Bridge 2024 in a Hyatt 1981 film) is refused. */
  let filmTopic = String(o.topic ?? beatsFile.topic ?? "");
  /** @type {World} */
  // ownRecord: the event's own picture by its record (see refusal). filmTopic is set below, before any picture is judged.
  const world = { ...(beatsFile.world ?? {}), ownRecord: (/** @type {any} */ c) => !c.borrowed && (bankTrusted(c, filmTopic) || recordTrusted(c, filmTopic)) };
  /** @type {Beat[]} */
  const beats = beatsFile.beats ?? [];
  const understanding = await readJsonOr(join(o.run, "understanding.json"), {});
  // Picture memory (render/picture-memory.mjs): what earlier films on this topic learned. Loaded first; known-bad urls are
  // refused before any download, known-good ones sort a little higher. No threshold moves.
  const memory = normalizeMemory(await readJsonOr(join(o.run, "picture-memory.json"), null), String(o.topic ?? beatsFile.topic ?? ""));
  const memoryStats = { refused: 0, loaded: Object.keys(memory.pictures).length };
  const topicWords = (understanding?.structure?.topicWords ?? []).map((/** @type {any} */ t) => t.word).filter((/** @type {string} */ w) => w.length > 2);
  // The final shot plan: the picks land on the shots the renderer draws, each searched from its own sentence.
  const shotPlan = await readJsonOr(join(o.run, "shots.json"), null);
  const wordsFile = await readJsonOr(join(o.run, "words.json"), null);
  const words = wordsFile?.words ?? [];
  // No topic typed (the owner's films): the film's own subject from its words ("lighthouse"), not "". An empty topic is
  // place-bound, so test film 18 refused 131 real lighthouse archive pictures as "another place" (Maine, Portland...).
  if (!filmTopic.trim()) filmTopic = subjectOf("", words.map((/** @type {any} */ x) => x.text).join(" "));
  // Answers kept between runs, as in the first search pass (local/voice-film.mjs): this pass asked every archive again in every
  // film, and films running at once ran the archives' limits out (docs/CAPACITY.md). On in the workflow (ZUPONA_SEARCH_DISK=on).
  const kept = String(env.ZUPONA_SEARCH_DISK ?? "").toLowerCase() === "on" ? timedCachedFetch(relayFetch(env.ZUPONA_STOCK_RELAY)) : null;
  const get = kept ? kept.fetch : relayFetch(env.ZUPONA_STOCK_RELAY);
  const pixKey = env.PIXABAY_API_KEY || (env.ZUPONA_STOCK_RELAY ? "relay" : "");
  // `sources`: ready providers in place of the live ones, so a recorded film can be searched again (tools/research/early-search-replay.mjs).
  const stock = o.sources?.stock ?? [
    ...(pixKey ? [pixabayProvider({ apiKey: pixKey, fetch: get, perPage: 50 })] : []),
    ...(env.PEXELS_API_KEY ? [pexelsProvider({ apiKey: env.PEXELS_API_KEY, perPage: 40 })] : []),
  ];
  // Real records of the named thing (R2): Commons and NASA report width, licence and restrictions with the
  // search; the Internet Archive adds century footage (mission M3 item 1), read of the public-domain collections only.
  const archives = o.sources?.archives ?? [wikimediaProvider({ perPage: 30 }), nasaProvider({ perPage: 20 }), internetArchiveProvider()];
  // The topic's own bank (hundreds of checked, on-subject pictures) goes first. It was left out here (`bank: false`),
  // so Deepwater run 47291657798 ranked 1,621 candidates with 0 from the bank's 400 and used 63 pictures for 264 shots.
  // The film's topic picks the bank when a shot's search does not name the event (engine/src/topic-banks.mjs filmText).
  /** @type {any} */
  let wholeBank = o.bankAll ?? null;
  if (!o.sources && String(env.ZUPONA_BANK ?? "on").toLowerCase() !== "off") {
    const bank = mediaProviders({ bank: { filmText: String(o.topic ?? beatsFile.topic ?? "") }, archives: false, fetch: get }).find((p) => p.id === "topic-bank");
    if (bank) { archives.unshift(bank); wholeBank = bank; }
  }
  // More free sources, the ones the plan step already knows (Library of Congress, the Met, the Art Institute, Smithsonian with its key, DVIDS / Europeana / NARA with theirs):
  // a film of a hundred shots needs more distinct pictures than three archives hold (film dee52fd7 named 19). Openverse stays out (20 requests a minute would stall the pass).
  // ZUPONA_MORE_ARCHIVES=off keeps the three.
  if (!o.sources && String(env.ZUPONA_MORE_ARCHIVES ?? "on").toLowerCase() !== "off") {
    const known = new Set(archives.map((p) => p.id));
    for (const p of mediaProviders({ bank: false, smithsonianKey: env.SMITHSONIAN_API_KEY || undefined, archiveEnv: archiveKeys(env), fetch: get })) if (!known.has(p.id) && p.id !== "openverse" && p.layer === 1) archives.push(p);
  }
  // F2: the picture step's budget (render/search-budget.mjs): a limit on every search, 4 at a time, and a shot stops
  // searching once it holds 3 candidates. Was: every planned search awaited before a shot could rank anything.
  const searchBudget = {
    concurrency: Math.max(1, Number(env.ZUPONA_SEARCH_WORKERS) || SEARCH_WORKERS),
    timeoutMs: Math.max(1000, Number(env.ZUPONA_SEARCH_TIMEOUT_MS) || SEARCH_TIMEOUT_MS),
    enough: Math.max(1, Number(env.ZUPONA_SEARCH_ENOUGH) || ENOUGH_CANDIDATES),
  };
  const limiter = createRateLimiter();
  /** @type {Map<string, Promise<any[]>>} */
  const searched = new Map();
  // P2: disk cache for search results so re-runs skip already-searched queries.
  const cachePath = join(o.run, "search-cache.json");
  /** @type {Record<string, any[]>} */
  let diskCache = {};
  try { if (existsSync(cachePath)) diskCache = JSON.parse(await readFile(cachePath, "utf8")) || {}; } catch { diskCache = {}; }
  /** @type {ReturnType<typeof earlySearch> | null} */
  let early = null;
  /** @type {{ calls: number, answered: number, by: Record<string, number> } | null} */
  let written = null;
  if (shotPlan?.shots?.length && wordsFile?.words?.length) {
    const chaptersFile = await readJsonOr(join(o.run, "s3-chapters.json"), []);
    const within = Array.isArray(chaptersFile) ? chaptersFile.find((/** @type {any} */ c) => c.id === chapter) ?? null : null;
    media.shots = planMediaShots(shotPlan, wordsFile.words, within);
    // Named things first, in code, after the brain: the film's subject plus the names of the shot's own sentence; the brain's moods follow.
    const transcript = words.map((/** @type {any} */ x) => x.text).join(" ");
    const subject = subjectOf(o.topic ?? beatsFile.topic ?? "", transcript);
    const giveSearches = (/** @type {any} */ m, /** @type {any} */ q) => {
      m.queries = q.queries; m.query = q.queries[0] ?? null; m.queriesBy = q.by;
      const n = namedQueries({ sentence: m.sentence || m.heard, subject, queries: m.queries, transcript });
      if (n.queries.length) { m.queries = n.queries; m.query = n.queries[0]; }
      m.named = n.named; m.names = n.names; m.nameCount = n.nameCount; m.ownLine = n.ownLine; m.stockQueries = n.stockQueries; m.moods = n.moods;
      return m;
    };
    // Each batch's searches are asked while the next ones are written (early-search.mjs). Copies: the shots themselves are filled below, as before.
    const past = pastWords(media.shots.map((/** @type {any} */ s) => `${s.sentence || s.heard || ""}`).join(" "));
    const historic = (/** @type {any} */ s) => historicEra(beatAt(beats, s.start, s.end)?.era || world.era) || past;
    const lanes = String(env.ZUPONA_SEARCH_LANES ?? "on").toLowerCase() !== "off";
    if (o.brain && lanes && !shard && !Object.keys(diskCache).length && String(env.ZUPONA_EARLY_SEARCH ?? "on").toLowerCase() !== "off") early = earlySearch({ stock, archives, limiter, harvested: harvestIds(env) });
    const w = await writeQueries({ brain: o.brain ?? null, shots: media.shots, world, topic: o.topic ?? beatsFile.topic, log,
      onBatch: early ? (done) => early?.ask(planChapterSearches(done.map((d) => giveSearches({ ...d.shot }, d)), world, historic)) : undefined });
    for (const m of media.shots) giveSearches(m, w.queries.get(m.id));
    written = { calls: w.calls, answered: w.answered, by: { brain: media.shots.filter((/** @type {any} */ m) => m.queriesBy === "brain").length, words: media.shots.filter((/** @type {any} */ m) => m.queriesBy === "words").length } };
    log(`Searches: ${media.shots.length} picture shots, each from its own sentence; ${written.by.brain} written by the free brain, ${written.by.words} from the words.`);
  }

  /** @param {string} query @param {"video" | "image"} kind @param {any[]} providers */
  // W20d: every provider has its own lane, a slow one (Pexels: one slot per 18 s after its burst) is asked only when the fast lanes found
  // too little, and queries that say the same thing (same stems after stop-words) share one search. ZUPONA_SEARCH_LANES=off is the old way.
  const lanesOn = String(env.ZUPONA_SEARCH_LANES ?? "on").toLowerCase() !== "off";
  /** @type {Map<string, Promise<any[]>>} */
  const aliases = new Map();
  const laneStats = { searches: 0, aliased: 0, fromCache: 0, retried: 0, retryLeft: 0 };
  // W20f: runs 49080082278, 49056456068 and 48997217797 spent about 2000 s on 420-540 searches (50 s each) with lanes on: nothing a
  // 9 s search can explain, so queries waited in the limiter behind a blocked or slow provider (a 429 closes it for a minute and
  // every query queues up to 15 min). A lane now waits at most ZUPONA_LANE_WAIT_MS (30 s) and a closed provider is skipped at once; what
  // was skipped is searched again after the pass, with the long wait, for at most ZUPONA_RETRY_BUDGET_MS (6 min). Per provider the log says
  // how many searches were asked, skipped, and how many seconds they took.
  const laneWaitMs = Math.max(1000, Number(env.ZUPONA_LANE_WAIT_MS) || 30_000);
  /** @type {Record<string, { asked: number, skipped: number, limited: number, seconds: number }>} */
  const perProvider = {};
  const tally = (/** @type {string} */ id) => (perProvider[id] ??= { asked: 0, skipped: 0, limited: 0, seconds: 0 });
  /** @type {Map<string, { query: string, kind: "video" | "image", providers: any[] }>} */
  const shortOf = new Map();
  /** @param {string} k @param {string} query @param {"video" | "image"} kind @param {any[]} providers @param {boolean} patient */
  const laneAsk = (k, query, kind, providers, patient) => laneSearch(providers, async (ps, wait) => {
    const id = ps.length === 1 ? ps[0].id : ps.map((x) => x.id).join("+");
    const t = tally(id);
    if (!patient && ps.length === 1 && limiter.blockedFor(ps[0].id) > 0) { t.skipped += 1; shortOf.set(k, { query, kind, providers }); return { candidates: [] }; }
    const began = Date.now();
    const r = await fetchShotMedia({ shotId: k, query, kind }, { providers: ps, limiter, verifyItem: verifyArchiveItem, minCandidates: 999, maxWaitMs: patient ? wait : Math.min(wait, laneWaitMs), cache: early?.cacheFor(ps) ?? null });
    t.asked += 1; t.seconds += (Date.now() - began) / 1000;
    for (const x of r.trace ?? []) {
      if (x.outcome === "skipped_busy") { t.skipped += 1; if (!patient) shortOf.set(k, { query, kind, providers }); }
      if (x.outcome === "rate_limited") { t.limited += 1; if (!patient) shortOf.set(k, { query, kind, providers }); }
    }
    return r;
  }, { enough: Math.max(2, Number(env.ZUPONA_LANE_ENOUGH) || 4), slowWaitMs: Math.max(1000, Number(env.ZUPONA_SLOW_WAIT_MS) || 20_000), fastWaitMs: patient ? 900_000 : laneWaitMs });
  /** @param {string} query @param {"video" | "image"} kind @param {any[]} providers */
  const search = (query, kind, providers) => {
    const k = `${kind}|${providers.map((p) => p.id).join(",")}|${query}`;
    const canon = canonicalQuery(query);
    const ck = canon ? `${kind}|${providers.map((p) => p.id).join(",")}|~${canon}` : "";
    if (!searched.has(k)) {
      if (Array.isArray(diskCache[k])) {
        laneStats.fromCache += 1;
        searched.set(k, Promise.resolve(diskCache[k]));
      } else if (lanesOn && ck && aliases.has(ck)) {
        laneStats.aliased += 1;
        searched.set(k, /** @type {Promise<any[]>} */ (aliases.get(ck)));
      } else {
        laneStats.searches += 1;
        const ask = lanesOn
          ? laneAsk(k, query, kind, providers, false)
          : fetchShotMedia({ shotId: k, query, kind }, { providers, limiter, verifyItem: verifyArchiveItem, minCandidates: 999, maxWaitMs: 900_000 }).then((r) => r.candidates);
        const p = ask.then((c) => { if (!shortOf.has(k)) diskCache[k] = c; return c; }).catch(() => []);
        searched.set(k, p);
        if (ck) aliases.set(ck, p);
      }
    }
    return /** @type {Promise<any[]>} */ (searched.get(k));
  };
  /** The searches a short lane skipped, asked again with the long wait, for a bounded time. */
  const retryShort = async () => {
    const todo = [...shortOf.entries()];
    const until = Date.now() + Math.max(1000, Number(env.ZUPONA_RETRY_BUDGET_MS) || 6 * 60_000);
    const queue = [...todo];
    await Promise.all(Array.from({ length: Math.min(4, Math.max(1, queue.length)) }, async () => {
      for (let e = queue.shift(); e; e = queue.shift()) {
        if (Date.now() > until) { laneStats.retryLeft += 1; continue; }
        const [k, v] = e;
        const had = await /** @type {Promise<any[]>} */ (searched.get(k));
        const more = await laneAsk(k, v.query, v.kind, v.providers, true).catch(() => []);
        const seen = new Set((had ?? []).map((c) => c?.id));
        const merged = [...(had ?? []), ...more.filter((c) => c?.id && !seen.has(c.id))];
        diskCache[k] = merged;
        searched.set(k, Promise.resolve(merged));
        laneStats.retried += 1;
      }
    }));
  };

  // F3: read what earlier films on this topic taught before any search: a shot whose line once fell to a text card must
  // find a picture (the card's own words join its queries), and the weak / off-topic pictures are refused below.
  const lessons = applyLessons(memory, media);
  if (lessons.mustPicture.length) log(`Memory: ${lessons.mustPicture.length} shot(s) must have a picture (a text card stood there in an earlier film); ${lessons.extraQueries} extra search(es) added.`);
  const soundTarget = soundTargetFor(memory);
  if (soundTarget) {
    log(`Memory: the sound scored ${soundTarget.was}/10 on this topic; this film is asked for ${soundTarget.lufs} LUFS and no silence over ${soundTarget.maxSilenceSeconds} s.`);
    try { await writeFile(join(o.run, "sound-targets.json"), JSON.stringify(soundTarget, null, 1)); } catch { /* a record, never a stoppage */ }
  }
  const shots = media.shots.filter((/** @type {any} */ s) => s.status !== "no-query" || s.queries?.length);
  // A bridge that fell is not photographed afterwards: its later pictures are its replacement (engine/src/replaced-thing.mjs).
  const replaced = replacedStory(media.shots.map((/** @type {any} */ s) => ({ text: String(s.heard || s.sentence || ""), start: Number(s.start) })));
  const replacedNames = ownNames(filmTopic);
  if (replaced) log(`The thing of ${replaced.year} was built again: its later pictures only ${replaced.nowFrom < Infinity ? `from ${Math.round(replaced.nowFrom)} s on, where the voice speaks of today` : "never, the voice does not speak of today"}.`);
  // P2: shard — keep only this shard's shots. The rest are left with their plan picks (not re-ranked).
  if (shard) {
    const m = /^(\d+)\/(\d+)$/.exec(shard);
    if (m) {
      const i = Number(m[1]) - 1, n = Number(m[2]);
      const kept = shots.filter((/** @type {any} */ _s, idx) => idx % n === i);
      log(`Shard ${shard}: ${kept.length} of ${shots.length} shots.`);
      // Replace shots in place so the rest of the pipeline only sees this shard's shots.
      shots.length = 0;
      shots.push(...kept);
    }
  }
  const pool = worldQueries(world, topicWords);
  /** @type {Map<any, boolean>} */
  // A film whose words tell of the past is a history film in every shot: its archives are asked, not only stock.
  const filmPast = pastWords(shots.map((/** @type {any} */ s) => `${s.sentence || s.heard || ""}`).join(" "));
  const historicOf = new Map(shots.map((/** @type {any} */ s) => [s, historicEra(beatAt(beats, s.start, s.end)?.era || world.era) || filmPast]));
  /** @type {Map<any, any[]>} */
  const candidatesOf = new Map();
  /** @param {any} s */
  const searchShot = async (s) => {
    const beat = beatAt(beats, s.start, s.end);
    const historic = Boolean(historicOf.get(s));
    const qs = s.named ? s.queries.slice(0, 14) : shotQueries(s, world);
    const lists = [];
    if (s.named) {
      // A named shot: the real archives first (video, then stills) on the names; stock only for the brain's mood queries,
      // and for the names too when the archives hold fewer than three relevant records.
      const names = qs.slice(0, Math.min(8, s.nameCount || 8));
      const firstMood = qs[Math.min(8, s.nameCount || 8)];
      const arch = (await runSearchBudget([...names.flatMap((q) => [() => search(q, "video", archives), () => search(q, "image", archives)]), ...(firstMood ? [() => search(firstMood, "image", archives)] : [])], searchBudget)).results.flat();
      const relevant = arch.filter((c) => c && aboutNames(c, s.names ?? []));
      // A broadcaster's footage carries the station's logo and is refused later (logoSource): count only
      // logo-free records when deciding whether the archives already hold enough to skip stock name searches,
      // so a named shot whose archives are all broadcaster footage still fetches logo-free alternatives.
      const logoFree = relevant.filter((c) => !logoSource(/** @type {any} */ (c)));
      lists.push(() => Promise.resolve(arch));
      const mood = qs.slice(Math.min(8, s.nameCount || 8));
      // An own-word line searches stock video with its bare moods first ("snowmelt irrigation"), not "Teton Dam snowmelt".
      for (const q of stockAsks(s) ?? (logoFree.length >= 3 ? mood : qs)) lists.push(() => search(q, "video", stock));
      if (logoFree.length < 3 && qs[0]) lists.push(() => search(qs[0], "image", stock));
    } else {
    // Video first: every search on stock video; stills only from the best search; archives only for real history.
    for (const q of qs) {
      lists.push(() => search(q, "video", stock));
      if (historic) {
        lists.push(() => search(q, "video", archives));
        lists.push(() => search(q, "image", archives));
      }
    }
    if (qs[0]) lists.push(() => search(qs[0], "image", stock));
    }
    // F2: the searches run under the budget — each with its own limit, four at a time, and the rest of the shot's list
    // is never searched once it already holds enough candidates (a slow source can no longer hold a shot hostage).
    let all = (await runSearchBudget(lists, searchBudget)).results.flat();
    // The film's place pool only when the shot's own searches found little: a generic street must not outbid the sentence.
    if (!s.named && new Set(all.map((c) => c?.id)).size < 40) all = all.concat((await runSearchBudget(pool.map((q) => () => search(q, "video", stock)), searchBudget)).results.flat());
    // A named shot keeps its plan pick only when that pick is about the name.
    if (s.pick && (!s.named || aboutNames({ source: s.pick.source, title: s.pick.title }, s.names ?? []))) all.push({ ...s.pick, mediaType: s.pick.kind, rights: { allowed: true, licenseId: s.pick.licence?.licenseId } });
    /** @type {Map<string, any>} */
    const byId = new Map();
    for (const c of all) if (c?.id && c.previewUrl && !byId.has(c.id)) byId.set(c.id, c);
    // The film's own bank picture named as the event is never refused by an earlier small model's "no" (bankTrusted).
    // W10d: a picture whose own words name another city or state than the film's is refused, even from the film's own bank,
    // and kept in picture memory as known-bad for this topic (the Hyatt in Columbus opened the Hyatt film).
    for (const [id, c] of [...byId]) {
      const wp = wrongPlace({ title: c.title, caption: c.caption, description: c.description, tags: c.tags, sourcePageUrl: c.sourcePageUrl ?? c.pageUrl ?? c.page }, filmTopic);
      if (!wp.wrong) continue;
      byId.delete(id);
      remember(memory, { url: String(c.previewUrl ?? c.url ?? id), topic: filmTopic, yes: false, reason: `wrong place: ${wp.other.join(", ")}` });
    }
    const ownBank = [...byId.values()].filter((c) => bankTrusted(c, filmTopic) || recordTrusted(c, filmTopic));
    const memoryKept = refuseKnownBad(memory, [...byId.values()].filter((c) => !ownBank.includes(c)));
    memoryStats.refused += memoryKept.refused;
    candidatesOf.set(s, [...ownBank, ...memoryKept.kept]);
  };
  // One chapter's searches are planned once and asked in parallel: a query two shots share is searched
  // once (the memo below is keyed by query and providers), and the rate limiter stays the only brake.
  const searchConcurrency = Math.max(1, Number(env.ZUPONA_SEARCH_CONCURRENCY) || 12);
  const planned = planChapterSearches(shots, world, historicOf);
  // Archive harvest (engine/src/archive-harvest.mjs): the slow archives (Internet Archive 30 a minute, LoC's gate, the open archives, NASA)
  // are asked ~80 questions about the film's subject ONCE, in parallel with each other, and every shot's search is then answered from the
  // pool at once. Runs 49996811846 and 50233509756 asked each of them ~450 searches and skipped 400 of them. ZUPONA_HARVEST=off keeps the old way.
  const { plan: harvestQuestions, harvesters } = startHarvest(archives, { topic: String(o.topic ?? beatsFile.topic ?? ""), queries: planned.filter((p) => p.group === "archives").map((p) => p.query), env });
  if (harvesters.length) log(`Archive harvest: ${harvestQuestions.length} questions about the film's subject, asked once to ${harvesters.map((h) => h.id).join(", ")}; every shot's search is answered from what comes back.`);
  if (early) {
    // With the other answers in hand this pass runs in seconds, and a harvested archive answers from what its pool holds so far (it
    // makes a search wait 110 s at most, a harvest took up to 239 s). So the pools are filled first; the early searches go on meanwhile.
    await harvestsDone(harvesters);
    const e = await early.stop();
    log(`Early searches: ${Object.entries(e.asked).map(([id, n]) => `${id} ${n}`).join(", ") || "none"} asked while the searches were being written; ${e.kept} answers kept for the pass.`);
  }
  const queue = [...planned];
  await Promise.all(Array.from({ length: Math.min(searchConcurrency, Math.max(1, planned.length)) }, async () => {
    for (let p = queue.shift(); p; p = queue.shift()) await search(p.query, p.kind, p.group === "archives" ? archives : stock);
  }));
  const firstPassSeconds = (Date.now() - t0) / 1000;
  if (lanesOn && shortOf.size) await retryShort();
  const preSearchSeconds = (Date.now() - t0) / 1000;
  if (kept) { const k = kept.summary(); log(`Archive answers: ${k.cached} of ${k.calls} calls came from earlier films' searches.`); }
  log(`Search lanes ${lanesOn ? "on" : "off"}: ${planned.length} planned, ${laneStats.searches} asked, ${laneStats.aliased} shared with a same-meaning query, ${laneStats.fromCache} from the cache, first pass ${Math.round(firstPassSeconds)} s, ${laneStats.retried} skipped ones asked again (${laneStats.retryLeft} left), ${Math.round(preSearchSeconds)} s.`);
  for (const h of harvesters) log(`Archive harvest: ${harvestLine(h.stats())}`);
  log(`Search per provider: ${Object.entries(perProvider).map(([id, t]) => `${id} ${t.asked} asked / ${t.skipped} skipped / ${t.limited} limited / ${Math.round(t.seconds)} s`).join("; ") || "none"}`);
  // Shots are gathered several at a time (their searches are already in hand): one after another took an hour on 463 shots.
  const todoShots = [...shots];
  await Promise.all(Array.from({ length: Math.max(1, Number(env.ZUPONA_SEARCH_CONCURRENCY) || 8) }, async () => { for (let s = todoShots.shift(); s; s = todoShots.shift()) await searchShot(s); }));
  const searchSeconds = (Date.now() - t0) / 1000;
  if (shots.length) log(picturesPaceLine({ shots: shots.length, seconds: searchSeconds }));
  // P2: persist the search cache so re-runs skip already-searched queries.
  try { await writeFile(cachePath, JSON.stringify(diskCache)); } catch { /* best effort */ }
  // A replay of a recorded film stops here: what each shot may choose from, before any picture is downloaded.
  if (o.searchOnly) return { shots: shots.map((/** @type {any} */ s) => ({ id: s.id, queries: s.queries, candidates: (candidatesOf.get(s) ?? []).map((/** @type {any} */ c) => c.id) })), searchSeconds, left: laneStats.retryLeft };
  const empty = shots.filter((/** @type {any} */ s) => !(candidatesOf.get(s) ?? []).length).length;
  if (empty) log(`Searches: ${empty} shot(s) found no candidate at all (a provider refused or timed out); their plan pick stays.`);
  // Cap before any download: the eyes look at the shot's best candidates, not at every result a search
  // returned (measured: 199-253 per shot, 2193 in a 38 s film). ZUPONA_CANDIDATE_CAP=0 looks at all of them.
  // Phase 2: the archives that state no pixel size (NASA, Smithsonian, The Met, most open archives) were all refused as
  // "size unknown" before a look (Fresnel film, Dec 16: 1660 found, 0 chosen). The first bytes of each shot's best ones
  // are read for their real size, so the size gate judges the true picture. ZUPONA_SIZE_PROBE=0 turns it off.
  if (env.ZUPONA_SIZE_PROBE !== "0" && shots.length) {
    // Test film 18 (18 Dec): 8 per shot read 30 pictures in 7 s of the 120 s budget, and 495 archive pictures were still
    // refused as "size unknown". 30 per shot reads the archives the eyes would look at; the budget still bounds it.
    const sizePath = join(o.run, "size-probe.json");
    let sizeCache = {};
    try { if (existsSync(sizePath)) sizeCache = JSON.parse(await readFile(sizePath, "utf8")) || {}; } catch { sizeCache = {}; }
    const t1 = Date.now();
    const sp = await fillSizes(shots.map((s) => candidatesOf.get(s) ?? []), {
      cache: sizeCache, perShot: Number(env.ZUPONA_SIZE_PROBE_PER_SHOT) || 30, concurrency: Number(env.ZUPONA_SIZE_PROBE_CONCURRENCY) || 12, budgetMs: Number(env.ZUPONA_SIZE_PROBE_MS) || 120_000,
      rank: (list, i) => { const s = shots[i]; const q = s?.queries ?? (s?.query ? [s.query] : []); return list.map((c) => ({ c, key: textRank(c, q) })).sort((a, b) => descending(a.key, b.key)).map((x) => x.c); },
    });
    try { await writeFile(sizePath, JSON.stringify(sizeCache)); } catch { /* best effort */ }
    if (sp.asked) log(`Size probe: ${sp.asked} picture(s) with no stated size, ${sp.read} read (${sp.big} at 1600 px or more), ${sp.fromCache} from memory, ${sp.unreadable} unreadable, ${Math.round((Date.now() - t1) / 1000)} s.`);
  }
  /** The whole narration, for the place check: a place the film names anywhere is its own place. */
  const filmText = shots.map((/** @type {any} */ s) => `${s.sentence || s.heard || ""}`).join(" ");
  // A topic whose names many things share ("Old River", "Deepwater") has `mustSay` in its bank: other archive records are checked harder.
  const namesake = /** @type {any} */ (topicForQuery(BANK_TOPICS, filmTopic));
  const namesakeTopic = Boolean(namesake?.mustSay?.length);
  /** The film's own structure by the names its bank gives it: a record that says one is never a stranger. @type {string[]} */
  const homeNames = namesake ? [namesake.title, ...(namesake.aliases ?? [])].filter(Boolean).map(String) : [];
  // The film's own subject by name ("Teton Dam"): a picture of another named landmark stands only under the line that names it.
  const filmHome = `${filmTopic} ${subjectOf(filmTopic, words.map((/** @type {any} */ x) => x.text).join(" "))}`.trim();
  // Where the story turns: no picture from after it stands before it (engine/src/story-time.mjs).
  const times = storyTimes(shots.map((/** @type {any} */ x) => ({ start: Number(x.start), end: Number(x.end), text: String(x.sentence || x.heard || "") })).filter((/** @type {any} */ c, /** @type {number} */ i, /** @type {any[]} */ a) => c.text && c.text !== a[i - 1]?.text), scriptOfRun(env));
  /**
   * What a record's own words refuse under this shot's line, before or after the download: the same answer both times.
   * @param {any} c @param {any} s the shot @returns {string}
   */
  const recordRefusal = (c, s) => {
    const line = `${s.heard ?? ""} ${s.sentence ?? ""}`;
    const stock = STOCK_SOURCES.includes(String(c.source));
    const trusted = bankTrusted(c, filmTopic) || recordTrusted(c, filmTopic);
    return (stock ? neverSaid(c.title, filmText) : "") || (otherEventOf(c.title, filmTopic) ? "another event" : "") || (eventBeforeItsTime(c, line, filmTopic) ? "before the event" : "") || offItsTime(c, line, Number(s.start), times) || (namesakeTopic && !stock && c.source !== "topic-bank" && !trusted && strangerRecord(c, filmText, homeNames) ? "another subject" : "") || (trusted ? "" : topicGate(c, { topic: filmTopic, sentence: line, queries: s.queries ?? [s.query ?? ""], names: s.names ?? [], film: filmText, home: filmHome })) || (elsewhereFits(otherOfTopic([c.title, c.caption].filter(Boolean).join(". "), filmHome), line) ? "" : "another place");
  };
  const cap = Number(env.ZUPONA_CANDIDATE_CAP ?? CANDIDATE_CAP);
  let offered = 0, cappedAway = 0;
  /** @type {Record<string, number>} */
  const why = {};
  /** A real picture of the shot's subject that cannot be shown (too small, not wide): a drawing may follow it. @type {Map<any, string>} */
  const refOf = new Map();
  /** How many shots already hold each candidate, so the cap spreads the film over more pictures. @type {Map<string, number>} */
  const crowd = new Map();
  for (const s of shots) {
    const all = candidatesOf.get(s) ?? [];
    // ZUPONA_CAP_RECORD=on asks the record's own refusals before the cap, so a refused record takes no place. Off: the Old
    // River replay with it on showed fewer lines and more cards than without it (d5.md).
    const kept = capCandidates(all, s, world, cap, why, crowd, env.ZUPONA_CAP_RECORD === "on" ? (/** @type {any} */ c) => recordRefusal(c, s) : null);
    for (const c of kept) crowd.set(String(c.id), (crowd.get(String(c.id)) ?? 0) + 1);
    const ref = referenceFor(all, s, world);
    if (ref) refOf.set(s, ref);
    offered += all.length;
    cappedAway += all.length - kept.length;
    candidatesOf.set(s, kept);
  }
  if (cappedAway) log(`Candidates: ${offered} found, ${offered - cappedAway} kept for the eyes (${cappedAway} refused before a download: licence, size, frame, another country, green screen; the rest beyond the cap of ${cap > 0 ? Math.max(CANDIDATE_FLOOR, cap) : "off"}).`);
  const whyLine = Object.entries(why).sort((a, b) => b[1] - a[1]).map(([r, n]) => `${r} ${n}`).join(", ");
  if (whyLine) log(`Refused before a download, by reason: ${whyLine}.`);

  // One text list for the whole film; each shot's own prompts are appended.
  const texts = [];
  const row = (/** @type {string} */ t) => { const i = texts.indexOf(t); if (i >= 0) return i; texts.push(t); return texts.length - 1; };
  const off = offPrompts(world).map((x) => ({ ...x, row: row(x.text) }));
  const shared = { off, place: placePrompts(world).map(row), city: cityPrompts(world).map(row), quality: QUALITY.map(row), watermark: WATERMARK.map(row), era: ERA.map(row), scale: SCALE_PROMPTS.map(row) };
  const atOf = new Map(shots.map((/** @type {any} */ s) => [s, { ...shared, off: offForShot(off, [s.heard, s.sentence, s.query, ...(s.queries ?? [])].filter(Boolean).join(" ")), pos: shotPrompts(s, beatAt(beats, s.start, s.end), world).map(row) }]));
  // Every still of the film's own bank, beside the searched ones. A search names at most a few of a bank's pictures and the
  // cap keeps 40 a shot, so Deepwater run 53017194281 showed 281 pictures over 396 shots, 115 of them "a second use", while
  // 424 real photographs of its bank were never on screen. Each still passes every gate below like any other candidate.
  /** @type {any[]} */
  let bankStills = [];
  if (wholeBank && String(env.ZUPONA_BANK_ALL ?? "on").toLowerCase() !== "off") {
    const all = await fetchShotMedia({ shotId: "bank-all", query: BANK_ALL, kind: "image" }, { providers: [wholeBank], limiter, verifyItem: verifyArchiveItem, minCandidates: 999, maxWaitMs: 60_000 }).then((r) => r.candidates).catch(() => []);
    const placed = all.filter((/** @type {any} */ c) => c?.id && c.previewUrl && !wrongPlace({ title: c.title, caption: c.caption, description: c.description, tags: c.tags, sourcePageUrl: c.sourcePageUrl }, filmTopic).wrong);
    bankStills = refuseKnownBad(memory, placed).kept;
    log(`Bank: ${bankStills.length} still(s) of the film's own bank offered to every line.`);
  }

  // Exact text matches remain diagnostic. Even those thumbnails need a relevance measurement.
  /** @type {Map<any, { pick: any, tags: number, shortlist: any[] }>} */
  const textPicks = new Map();
  if (String(env.ZUPONA_TEXT_DECISIVE ?? "on").toLowerCase() !== "off") {
    for (const s of shots) { const d = decisiveByText(candidatesOf.get(s) ?? [], s, world); if (d) textPicks.set(s, d); }
  }
  const images = previewOrder([...candidatesOf.values(), bankStills]);
  // The whole sentence of every shot, and what each candidate's own title and caption say (lineFit).
  const lineRow = new Map(shots.map((/** @type {any} */ s) => [s, String(s.sentence || s.heard || "").slice(0, 300)]).filter(([, t]) => t).map(([s, t]) => [s, row(t)]));
  const toldOf = [...new Map([...candidatesOf.values(), bankStills].flat().map((/** @type {any} */ c) => [c.id, c])).values()];
  const lineWeight = env.ZUPONA_LINE_FIT === undefined || env.ZUPONA_LINE_FIT === "" ? LINE_FIT : Math.max(0, Number(env.ZUPONA_LINE_FIT) || 0);

  const python = o.python ?? env.ZUPONA_RANK_PYTHON ?? env.ZUPONA_PYTHON ?? "python3";
  const dir = await mkdtemp(join(tmpdir(), "asset-rank-"));
  const budget = Math.max(60, Number(env.ZUPONA_RANK_BUDGET) || 1500);
  await writeFile(join(dir, "req.json"), JSON.stringify({
    texts, images, cache: env.ZUPONA_RANK_CACHE || undefined, budget_seconds: budget,
    ...(lineWeight ? { vectors: true, told: toldOf.map((/** @type {any} */ c) => `${c.title ?? ""}. ${c.caption ?? ""}`.slice(0, 240)) } : {}),
    // Parallel thumbnail downloads with their own time limit, and the embedding batch size.
    fetch_workers: Math.max(1, Number(env.ZUPONA_FETCH_WORKERS) || 24),
    // 300 s was too short once every line's own words are asked: run 51244825434 left 1022 of 3554 pictures unseen, most of them stock clips.
    fetch_budget_seconds: Math.max(30, Number(env.ZUPONA_FETCH_BUDGET) || Math.min(600, Math.round(budget * 0.4))),
    embed_batch: Math.max(8, Number(env.ZUPONA_EMBED_BATCH) || 64),
  }));
  const script = new URL("./rank.py", import.meta.url).pathname;
  const t1 = Date.now();
  try {
    await run(python, [script, "score", join(dir, "req.json"), join(dir, "ans.json")], { maxBuffer: 1 << 26, timeout: (budget + 900) * 1000 });
  } catch (/** @type {any} */ e) {
    // The first lines of a failed run are only Hugging Face notices; the cause is at the end (film ccd86532 lost it to a 200-character cut).
    const err = String(e?.stderr ?? "").trim().split("\n").filter((l) => !/unauthenticated|HF_TOKEN|huggingface/i.test(l)).slice(-6).join(" | ");
    throw new Error(`rank.py ${e?.killed ? `was stopped after ${Math.round((Date.now() - t1) / 1000)} s (${e?.signal ?? "timeout"})` : `exited with code ${e?.code ?? "?"}`}: ${err || "no error text"}`);
  }
  const ans = await readJson(join(dir, "ans.json"));
  const seeSeconds = (Date.now() - t1) / 1000;

  // The shot's own sentence first, in story order (engine/src/shot-fit.mjs): launch lines get launch pictures, the Moon only when the words reach it.
  const fitOf = planFit(shots);
  /** Box 12: how many candidates had a measured sharpness, how many were set back as softer than a same-subject picture, and how many shots changed their best pick because of it. */
  // keptSoft: chosen pictures visibly softer (VISIBLE_SOFT_GAP) than a same-subject picture that was offered and lost.
  // That is the proof's "soft pictures kept"; penalised counts every demoted candidate, most of which were never shown.
  const sharpStats = { measured: 0, penalised: 0, replaced: 0, keptSoft: 0 };
  /** The film's lines with their times, for the story-place cost of each candidate. */
  const spokenLines = shots.map((/** @type {any} */ s) => ({ start: Number(s.start) || 0, end: Number(s.end) || 0, words: new Set(storyWords(`${s.sentence || s.heard || ""}`)) }));
  /** Which off-world prompt beat the shot's own, counted for the log. @type {Record<string, number>} */
  const offWinners = {};
  /** What the rules no one can judge from a count refused, kept to be looked at. */
  const refusedSample = refusalSampler();
  // rank.py already compared each downloaded picture to every line. Share the
  // candidates before the eyes and critic, never their verdicts or scores.
  /** @param {any} c @param {any} pick */
  const markElsewhere = (c, pick) => { const e = elsewhereOf([c.title, c.caption].filter(Boolean).join(". "), filmHome); if (e) pick.elsewhere = e; return pick; };
  const filmPool = [...new Map([...bankStills, ...candidatesOf.values()].flat().map(c => [c.id, c])).values()];
  // A bank still no search asked for is there for variety only: never a picture of the days after (a protest, a clean-up)
  // under a line about something else, not even as a near choice (replay of run 53017194281).
  const searchedIds = new Set([...candidatesOf.values()].flat().map((c) => c.id));
  const bankOnly = new Set(bankStills.filter((c) => !searchedIds.has(c.id)).map((c) => c.id));
  const plan = shots.map((/** @type {any} */ s) => {
    const beat = beatAt(beats, s.start, s.end);
    const historic = historicOf.get(s) ?? historicEra(beat?.era || world.era);
    const refused = /** @type {Record<string, number>} */ ({});
    const ranked = [];
    /** @type {any[]} */
    const near = [];
    const atS = atOf.get(s);
    const archiveAt = { ...atS, off: offForArchive(atS.off) };
    const own = candidatesOf.get(s) ?? [];
    const candidates = lineCandidates(own, filmPool, ans.sim, atS.pos, NEAR_FLOOR);
    for (const c of candidates) {
      const sim = ans.sim[c.id];
      const score = sim ? scoreOf(sim, realArchive(c) ? archiveAt : atS, { kind: c.mediaType, historic }) : null;
      const stock = STOCK_SOURCES.includes(String(c.source));
      // An own-word line (namedQueries ownLine): its stock need not name the subject, and pays no named-stock cost.
      const aboutIt = !s.named || aboutNames(c, s.names ?? []);
      // A picture of the days after (a protest, a clean-up) under a line on something else is a last choice: only for a shot nothing fits.
      const low = Boolean(sim) && (!(lineSimilarity(sim, atS.pos) >= RELEVANCE_FLOOR) || Boolean(offItsLine({ title: c.title, caption: c.caption }, `${s.heard ?? ""} ${s.sentence ?? ""}`)));
      // Stock without the event's name under a line that never says it ("the dam gave way") may stand in when it fits the line
      // fully, behind every real record; under a line that names the event it would pass for the event itself and stays out.
      const strange = Boolean(s.named && !s.ownLine && !aboutIt && stock);
      if (c.borrowed && !generalFits(c, `${s.heard ?? ""} ${s.sentence ?? ""}`)) continue;
      if (bankOnly.has(c.id) && offItsLine({ title: c.title, caption: c.caption }, `${s.heard ?? ""} ${s.sentence ?? ""}`)) continue;
      const why = (strange && (low || saysName(`${s.heard ?? ""} ${s.sentence ?? ""}`, s.names ?? [])) ? "off-subject" : "") || refusal(c, score, world) || (isReplacement(c, replaced, Number(s.start), replacedNames) ? "what was built afterwards" : "") || shortHandClip(c, Number(s.end) - Number(s.start)) || frameFault(ans.images?.[c.id], { own: c.source === "topic-bank" }) || notFootage(c.title, s.queries ?? [s.query ?? ""], realArchive(c)) || strangerAsSubject(`${s.heard ?? ""} ${s.sentence ?? ""}`, c.title) || recordRefusal(c, s) || (low ? "low relevance" : "");
      if (why === "off-world") { const k = /** @type {any} */ (score)?.offWhy || "?"; offWinners[k] = (offWinners[k] ?? 0) + 1; }
      // It passed every gate and only misses the line floor: kept apart, for a shot nothing fits (nearChoice).
      const close = why === "low relevance" && lineSimilarity(sim, atS.pos) >= (stock ? NEAR_STOCK_FLOOR : NEAR_FLOOR);
      if (why) refused[why] = (refused[why] ?? 0) + 1;
      if (why) refusedSample.add(why, s, c);
      if (why && !close) continue;
      const tags = tagHits(c.title, s.queries ?? [s.query ?? ""]);
      const away = storyAway(String(c.title ?? ""), { start: Number(s.start) || 0, end: Number(s.end) || 0 }, spokenLines);
      const fit = fitAdjust(/** @type {any} */ (fitOf.get(s)), `${c.title ?? ""} ${(c.tags ?? []).join?.(" ") ?? ""}`);
      const row = { c, total: (/** @type {any} */ (score)?.total ?? 0) - (away.length ? STORY_COST : 0) - (isGrey(ans.images?.[c.id]?.col) ? GREY_COST : 0) - (isBorrowed(c) ? BORROWED.cost : 0) + TAG_BONUS * tags + fit + goodBonus(memory, c, String(s.sentence ?? s.heard ?? "")) + (s.named ? (stock ? (s.ownLine ? 0 : -STOCK_NAMED_COST) : aboutIt && !s.ownLine ? ARCHIVE_NAMED_EDGE : 0) : historic && !stock && realArchive(c) ? ARCHIVE_EDGE : 0), score: { .../** @type {any} */ (score), tags, fit, stage: fitOf.get(s)?.stage ?? null }, phash: ans.images[c.id]?.phash, col: ans.images[c.id]?.col ?? null, scale: scaleOf(sim, atOf.get(s).scale), era: /** @type {any} */ (score)?.era };
      if (close || (strange && !why)) near.push({ ...row, fit: (strange ? -EVENT_EDGE : 0) + lineSimilarity(sim, atS.pos) + (!stock && (bankTrusted(c, filmTopic) || recordTrusted(c, filmTopic)) ? EVENT_EDGE : 0) });
      else ranked.push(row);
    }
    // Box 12 (BIG-7 Part 1): a soft picture loses to a sharp one of the same subject (sharpness measured in rank.py).
    const softened = softPenalties(ranked.map((x) => ({ id: String(x.c.id), relevance: Number.isFinite(Number(/** @type {any} */ (x.score)?.relevance)) ? Number(/** @type {any} */ (x.score).relevance) : null, sharp: sharpScore(ans.images?.[x.c.id]?.sharp) })));
    const topBefore = ranked.length ? ranked.reduce((a, b) => (b.total > a.total ? b : a)) : null;
    for (const x of ranked) { if (sharpScore(ans.images?.[x.c.id]?.sharp) !== null) sharpStats.measured += 1; const pen = softened.get(String(x.c.id)); if (pen) { x.total -= pen; /** @type {any} */ (x).soft = pen; sharpStats.penalised += 1; } }
    if (topBefore && softened.size && ranked.reduce((a, b) => (b.total > a.total ? b : a)) !== topBefore) sharpStats.replaced += 1;
    ranked.sort((a, b) => b.total - a.total);
    return { s, beat, start: s.start, historic, ranked, near, refused, seen: candidates.length };
  });
  if (lineWeight && ans.textVectors && ans.toldVectors) {
    const fit = lineFit({ lines: [...new Set(lineRow.values())].map((r) => ({ key: r, vector: ans.textVectors[r] })), pictures: toldOf.map((/** @type {any} */ c, /** @type {number} */ i) => ({ id: String(c.id), shown: ans.vectors?.[c.id], told: ans.toldVectors[i] })) });
    for (const p of plan) {
      const of = fit.get(/** @type {number} */ (lineRow.get(p.s)));
      if (!of) continue;
      for (const x of p.ranked) x.total += lineWeight * (of.get(String(x.c.id)) ?? 0);
      p.ranked.sort((a, b) => b.total - a.total);
    }
  }
  // After the download, what each candidate was refused for, summed over the film: run 49848015321 kept 269
  // candidates for 20 shots and chose none, and no line said why.
  {
    /** @type {Record<string, number>} */
    const after = {};
    for (const p of plan) for (const [r, n] of Object.entries(p.refused)) { const k = r.startsWith("frame:") ? "frame" : r; after[k] = (after[k] ?? 0) + n; }
    const line = Object.entries(after).sort((a, b) => b[1] - a[1]).map(([r, n]) => `${r} ${n}`).join(", ");
    const empty = plan.filter((p) => !p.ranked.length).length;
    if (line) log(`Refused after the download, by reason: ${line}; ${empty} of ${plan.length} shot(s) left with no candidate.`);
    const offLine = Object.entries(offWinners).sort((a, b) => b[1] - a[1]).slice(0, 5).map(([r, n]) => `${r} ${n}`).join(", ");
    if (offLine) log(`Off-world, by the prompt that beat the shot: ${offLine}.`);
  }
  // D2 (phone 2, after B1): every candidate picture is scored by free eyes before it is chosen, and a
  // candidate under 7 is never placed. The eyes read the shot's top candidates against the sentence heard
  // over it; the verdicts are cached per (picture, sentence) so a retry and a re-pick cost nothing. When
  // the free model runs out, the rest is left unscored (unknown), never refused on a guess.
  /** @type {Map<string, { score: number | null, reason: string }>} */
  const vision = new Map();
  // One vision provider going quiet (a used-up day, a retired model id) is a fact the summary states in
  // the provider's own words: run 46346019218 hid it behind one generic sentence and nobody could fix it.
  const visionStats = { scored: 0, banned: 0, shots: 0, stopped: "", served: /** @type {string | null} */ (null), errors: /** @type {{ provider: string, model: string | null, status: number | null, message: string }[]} */ ([]) };
  // Eyes that never run out: the small vision model on the runner's own CPU checks the top candidates of every shot
  // (render/asset-rank/eyes.mjs). The remote eyes are then only the second opinion (the hook), never the film's
  // dependency. When the local model cannot run, the remote pool below does the whole job as before.
  /** @type {{ stats: any, verdicts: any[] } | null} */
  let localEyes = null;
  // The step's own end (W20: 50 of its 60 minutes): every look below stops before it, so a long film never times the step
  // out (a 740-shot film spent 29 minutes searching, the local eyes ran into their 25-minute kill, and the step died, Dec 17).
  const stepEnd = t0 + (Number(env.ZUPONA_STEP_BUDGET_MS) || 50 * 60_000);
  const eyesSeconds = Math.min(Math.max(300, Number(env.ZUPONA_LOCAL_EYES_BUDGET) || 1500), Math.floor((stepEnd - 10 * 60_000 - Date.now()) / 1000));
  if (String(env.ZUPONA_LOCAL_EYES ?? "on").toLowerCase() !== "off" && eyesSeconds < 90) log(`Local eyes skipped: ${Math.max(0, eyesSeconds)} s left before the step's end; OpenCLIP's on-topic order stands.`);
  else if (String(env.ZUPONA_LOCAL_EYES ?? "on").toLowerCase() !== "off") {
    const tEyes = Date.now();
    const said = words.map((x) => x.text).join(" ");
    const topicSubject = subjectOf(String(o.topic ?? beatsFile.topic ?? ""), said);
    // The kind the film's words come back to ("lighthouse"), not the subject's last word ("later", "alexandria").
    const filmThing = thingOfFilm(topicSubject, said) || (eyeKind(topicSubject).split(" ").pop() ?? "");
    const subjectOfShot = (/** @type {any} */ s) => {
      const beat = beatAt(beats, s.start, s.end);
      const visual = String(beat?.visual ?? "").trim() || "";
      const line = String(s.sentence || s.heard || "").trim().slice(0, 140);
      // The small model judges only the KIND: send the beat's visual noun phrase ("steel box beam", "hotel atrium",
      // "collapsed walkway", "rescue workers"), never the event name. Identity stays with provenance (bankTrusted),
      // and the event name still travels through the searches above.
      // Phase 2 (Dec 16): with no beat (every voice film without a shot script) the subject was the whole sentence, and the
      // 500M model answered No to 16 of 19 real pictures ("Does this image show: Sailors far out at sea could see its glow
      // at night...?"). The shot's own search subject, as a kind (eyeKind), is what the picture was searched for.
      // A beat visual that is only a name ("Alexandria") is no kind either (test film 7, 17 Dec: still asked "Alexandria").
      // A one- or two-word beat visual ("night", "ships") is a mood, not a thing: the film's thing travels with it, as in
      // eyeSubject (test film 10, 18 Dec: still asked "night" and refused real lighthouses, because the beat said "night").
      if (visual && kindWords(visual)) return withThing(visual, filmThing);
      return eyeSubject(s, filmThing) || visual || line;
    };
    try {
      localEyes = await eyesGate(plan, {
        subjectOf: subjectOfShot, memory, topic: String(o.topic ?? beatsFile.topic ?? ""), trusted: (c) => bankTrusted(c, String(o.topic ?? beatsFile.topic ?? "")) || recordTrusted(c, String(o.topic ?? beatsFile.topic ?? "")), pool: Math.max(1, Number(env.ZUPONA_LOCAL_EYES_POOL) || 3), log,
        budgetSeconds: eyesSeconds,
        look: (items, seconds) => runLocalEyes(items, { python, env: { HF_HOME: env.HF_HOME }, model: env.ZUPONA_LOCAL_EYES_MODEL || undefined, batch: Number(env.ZUPONA_LOCAL_EYES_BATCH) || 4, timeoutSeconds: Math.min(eyesSeconds, seconds ?? eyesSeconds) }),
        second: /** @type {any} */ (o.eyes?.outsideLook ?? o.look) ?? null, secondMax: Number(env.ZUPONA_REMOTE_SECOND_MAX) || 40,
      });
      if (!localEyes.stats.checked) { log(`Local eyes gave no verdict; the remote pool reads the pictures instead.`); localEyes = null; }
      else log(`${eyesLine(localEyes.stats, { refused: memoryStats.refused })} (${Math.round((Date.now() - tEyes) / 1000)} s)`);
      const no = (localEyes?.verdicts ?? []).filter((/** @type {any} */ v) => v.ok === false).slice(0, 6);
      if (no.length) log(`Eyes said no, for example: ${no.map((/** @type {any} */ v) => `${v.shot} asked "${String(v.subject ?? "").slice(0, 50)}", saw "${String(v.kind ?? "").slice(0, 40)}"`).join("; ")}.`);
    } catch (e) {
      log(`::warning::Local eyes could not run (${String(/** @type {any} */ (e)?.message ?? e).slice(0, 300)}); the remote pool reads the pictures instead.`);
    }
    if (localEyes) {
      memory.updatedAt = new Date().toISOString();
      await writeFile(join(o.run, "picture-memory.json"), JSON.stringify(memory));
      await writeFile(join(o.run, "eyes-verdicts.json"), JSON.stringify({ model: env.ZUPONA_LOCAL_EYES_MODEL || (ownVisionUrl(env) ? OWN_EYES : "HuggingFaceTB/SmolVLM-Instruct"), stats: localEyes.stats, memory: memoryStats, verdicts: localEyes.verdicts }, null, 1));
    }
  }
  if (o.look && !localEyes) {
    const pool = Math.max(1, Number(env.ZUPONA_VISION_POOL) || 3);
    const visionCache = createVisionCache();
    let silent = 0;
    // Few requests, many pictures: the free Gemini day is 20 requests a model, so the eyes read several shots'
    // pictures in ONE request (the batched path of vision-picker) and fall back to one-picture looks only for
    // shots nobody could read. ZUPONA_VISION_BATCH shots per request (default 6; 1 = one picture at a time).
    const batchShots = Number(env.ZUPONA_VISION_BATCH ?? 6);
    const batchModel = typeof (/** @type {any} */ (o).eyes?.model) === "function" ? /** @type {any} */ (o).eyes.model : null;
    /** @type {Map<any, any>} */
    const batched = new Map();
    if (batchModel && batchShots > 1) {
      const eligible = plan.filter((p) => p.s.sentence && p.ranked.length);
      let quiet = 0;
      for (let i = 0; i < eligible.length && quiet < 2 && Date.now() < stepEnd - 12 * 60_000; i += batchShots) {
        const group = eligible.slice(i, i + batchShots);
        let rs;
        try { rs = await scorePictures(batchModel, group.map((p) => ({ key: String(p.s.id ?? "shot"), sentence: String(p.s.sentence || p.s.heard || ""), candidates: p.ranked.slice(0, pool).map((x) => x.c) })), { cache: visionCache, pool, batch: batchShots, minScore: VISION_MIN_SCORE }); }
        catch { rs = []; }
        const got = rs.reduce((/** @type {number} */ n, /** @type {any} */ r) => n + (r.scored ?? 0), 0);
        quiet = got ? 0 : quiet + 1;
        group.forEach((p, gi) => { if (rs[gi]?.scored) batched.set(p, rs[gi]); });
      }
    }
    for (const p of plan) {
      if (!p.s.sentence || !p.ranked.length) continue;
      if (!batched.has(p) && Date.now() > stepEnd - 12 * 60_000) { visionStats.stopped = "time budget for the eyes used up; the rest keep OpenCLIP's order"; break; }
      let r;
      const hit = batched.get(p);
      if (hit) {
        /** @type {Map<string, { score: number | null, reason: string }>} */
        const scores = new Map();
        for (const sc of hit.scores ?? []) { const cid = String(sc.candidate?.id ?? sc.candidate ?? ""); if (cid) scores.set(cid, { score: sc.score ?? null, reason: String(sc.reason ?? "").slice(0, 160) }); }
        r = { scores, best: hit.bestScore ?? null, scored: hit.scored ?? 0 };
      } else {
        try { r = await visionScoreShot(p.s, p.ranked.slice(0, pool).map((x) => x.c), /** @type {any} */ (o.look), visionCache, pool); }
        catch (e) { visionStats.stopped = String(/** @type {any} */ (e)?.message ?? e).slice(0, 400); break; }
      }
      visionStats.scored += r.scored;
      visionStats.shots += 1;
      silent = r.scored ? 0 : silent + 1;
      for (const [id, v] of r.scores) vision.set(`${p.s.id}|${id}`, v);
      /** @type {any} */ (p.s).vision = { best: r.best, scored: r.scored, pool };
      const before = p.ranked.length;
      p.ranked = p.ranked.filter((x) => {
        const v = vision.get(`${p.s.id}|${/** @type {any} */ (x.c).id}`);
        return !v || v.score === null || v.score >= VISION_MIN_SCORE;
      });
      visionStats.banned += before - p.ranked.length;
      // Three shots in a row with no verdict: the eyes are not answering. Say why, in their own words.
      if (silent >= 3) { visionStats.stopped = /** @type {any} */ (o).eyes?.describe?.() ?? "three shots in a row got no verdict from the free eyes"; break; }
    }
    const eyeState = /** @type {any} */ (o).eyes?.status?.();
    if (eyeState) { visionStats.served = eyeState.serving ?? null; visionStats.errors = eyeState.errors ?? []; }
    if (visionStats.shots) log(`Vision: ${visionStats.scored} candidate picture(s) scored with the sentence they play over; ${visionStats.banned} under ${VISION_MIN_SCORE}/10 refused before the cut${visionStats.stopped ? `; scoring stopped (${visionStats.stopped.slice(0, 300)})` : ""}.`);
  }

  // The critic, before the cut is chosen: the free brain reads each shot's best candidates by their tags
  // against the line heard over it. A candidate that does not show the line is banned for that shot; one
  // that does moves up. When none of a shot's ten fit, the next ten are offered (at most two re-picks).
  /** @type {Map<string, { fits: boolean | null, sees: string, why: string, by: string }>} */
  const verdicts = new Map();
  /** @type {Map<any, number>} */
  const repicks = new Map();
  const vkey = (/** @type {any} */ p, /** @type {any} */ x) => `${p.s.id}|${x.c.id}`;
  let asked = 0, looks = 0;
  const t2 = Date.now();
  // W20: the eyes never run past the step's own end (ten minutes before its limit): past that what is chosen stays chosen and the
  // film goes on. Up to there they have the time the film's length needs, so every shot is looked at (T9).
  // The look ends early enough for the drawings and the steps after the ranking (run 52239949489: the look ran to the
  // step budget, drawings went on, and the step's hard limit lost the film).
  const lookDeadline = Math.min(t2 + lookBudgetMs(plan.length, env), stepEnd - DRAW_RESERVE_MS);
  const overLook = () => Date.now() > lookDeadline;
  if (o.brain) {
    for (let round = 0; round < 3 && !overLook(); round += 1) {
      // Judged on the cut as it would be chosen now: a shot whose pick is not a confirmed fit is asked again,
      // and is offered only candidates no other shot has taken (no repeats, so a fit taken elsewhere is no help).
      const now = chooseSequence(plan);
      const taken = new Set(now.filter(Boolean).map((x) => /** @type {any} */ (x).c.id));
      const need = plan.filter((p, i) => p.s.sentence && p.ranked.length && (!now[i] || verdicts.get(vkey(p, now[i]))?.fits !== true));
      if (!need.length) break;
      // Video first: ten clips; a still only fills the ten when the shot has too few clips left.
      const offer = new Map(need.map((p) => {
        const mine = now[plan.indexOf(p)]?.c.id;
        const open = p.ranked.filter((x) => !verdicts.has(vkey(p, x)) && (x.c.id === mine || !taken.has(x.c.id)));
        const clips = open.filter((x) => x.c.mediaType === "video").slice(0, OFFER);
        return [p, clips.length >= OFFER ? clips : [...clips, ...open.filter((x) => x.c.mediaType !== "video").slice(0, OFFER - clips.length)]];
      }));
      const ask = need.filter((p) => /** @type {any[]} */ (offer.get(p)).length);
      if (!ask.length) break;
      const answers = await chooseByWords({ brain: o.brain, world, log, shots: ask.map((p) => ({ id: p.s.id, heard: p.s.heard, sentence: p.s.sentence, options: /** @type {any[]} */ (offer.get(p)).map((x) => String(x.c.title ?? "")) })) });
      asked += answers.size;
      for (const p of ask) {
        const nums = answers.get(p.s.id);
        if (!nums) continue;
        const opts = /** @type {any[]} */ (offer.get(p));
        opts.forEach((x, k) => {
          const rank = nums.indexOf(k + 1);
          verdicts.set(vkey(p, x), { fits: rank >= 0, sees: String(x.c.title ?? "").slice(0, 80), why: rank >= 0 ? `tags fit (choice ${rank + 1})` : "tags do not show the line", by: "words" });
          // The critic's own order among the ones that fit settles near-ties.
          if (rank >= 0) x.total += FIT_BONUS - 0.2 * rank - (x.c.mediaType === "video" ? 0 : STILL_FIT_COST);
        });
        // A re-pick: the shot's pick in the cut was refused, or a further ten offered (rounds two and three).
        const mine = now[plan.indexOf(p)]?.c.id;
        if (round > 0 || verdicts.get(`${p.s.id}|${mine}`)?.fits === false) repicks.set(p, (repicks.get(p) ?? 0) + 1);
        p.ranked = p.ranked.filter((x) => verdicts.get(vkey(p, x))?.fits !== false);
        p.ranked.sort((x, y) => y.total - x.total);
      }
    }
  }
  let chosen = chooseSequence(plan);

  // The critic's eyes on the cut itself (a model that sees, at 320 px): a pick it says does not show its
  // line is banned and the cut chosen again, at most twice. A used-up day leaves the rest unjudged by eye.
  const small = pictureAhead(shrinkImage);
  if (o.look) {
    let stopped = "";
    for (let round = 0; round < 3 && !stopped; round += 1) {
      const ask = plan.map((p, i) => ({ p, pick: chosen[i] })).filter(({ p, pick }) => pick && p.s.sentence && verdicts.get(vkey(p, pick))?.by !== "eyes");
      let again = false;
      void small.fetchAhead(ask.map((x) => /** @type {any} */ (x.pick).c), () => Boolean(stopped) || overLook());
      for (const { p, pick } of ask) {
        if (!stopped && overLook()) stopped = "time budget for the eyes used up";
        if (stopped) break;
        const c = /** @type {any} */ (pick).c;
        looks += 1;
        const v = await judgePicture(/** @type {any} */ (o.look), { heard: p.s.heard, sentence: p.s.sentence, imageUrl: await small.of(c), world });
        if (v.fits === null) { if (/429|per day|TPD/i.test(v.why)) stopped = v.why; continue; }
        verdicts.set(vkey(p, pick), { ...v, by: "eyes" });
        if (v.fits === false && (repicks.get(p) ?? 0) < 2) {
          p.ranked = p.ranked.filter((x) => x.c.id !== c.id);
          repicks.set(p, (repicks.get(p) ?? 0) + 1);
          again = true;
        }
      }
      if (stopped) log(`Critic: the free eyes stopped (${stopped.slice(0, 120)}); the rest is judged by words only.`);
      if (!again) break;
      chosen = chooseSequence(plan);
    }
  }
  const lookSeconds = (Date.now() - t2) / 1000;

  // D3: a sentence no real picture fits (D2 refused every candidate, the words critic refused too) and no
  // designed moment covers gets an honest, labelled illustration from Workers AI, at most 15 % of the film.
  // The label is drawn into the picture itself; the prompt of each one is written to illustrations.json for
  // the rights report. With no studio URL or token, no illustration is made and the film keeps its cards.
  /** @type {{ shot: string, sentence: string, prompt: string, file: string, label: string }[]} */
  const illustrations = [];
  const illustrationStats = { cap: 0, made: 0, failed: 0 };
  /**
   * The address of a drawn illustration: the run folder's own relative path when the file is inside it
   * (run/illustrations/SC0012-1.jpg), so the render parts, which hold the same run folder at ./run on another
   * machine, read the picture instead of turning the shot into a text card. Absolute file:// only when the file
   * sits outside the working folder.
   * @param {string} file @returns {string}
   */
  const illustrationUrl = (file) => {
    const rel = relative(process.cwd(), file);
    return rel.startsWith("..") ? `file://${file}` : rel;
  };
  if (o.draw) {
    // Phase 2 (Dec 16): a shot no free archive could fill gets a drawn picture of what it is meant to SHOW (its subject,
    // place and era), following a real but unusable archive picture of it when there is one. It is used only when the
    // free eyes say it shows that with no drawing errors; with no eyes, none is used (the Dec 4 Hyatt film showed
    // unlooked-at drawings). Labelled, at most 15 % of the film, every prompt in illustrations.json.
    illustrationStats.cap = Math.floor(plan.length * ILLUSTRATION_CAP);
    const dir = join(o.run, "illustrations");
    const vetted = { refused: 0, unread: 0, referenced: 0 };
    // Eyes for the drawings: the film's own, or the drawing Worker's own look (o.draw.checks, the self-test's route).
    const canCheck = Boolean(o.look) || Boolean(/** @type {any} */ (o.draw).checks);
    if (illustrationStats.cap > 0 && canCheck) await mkdir(dir, { recursive: true });
    // The empty shots first, then the real pictures that show something else than their line, worst first.
    const weak = shotsToRedraw(plan.flatMap((/** @type {any} */ p, i) => {
      const x = /** @type {any} */ (chosen[i]);
      if (!x) return [];
      const line = String(p.s.sentence || p.s.heard || "");
      const m = scoreShot({ pick: { ...x.c, kind: x.c.mediaType }, held: false, similarity: Number.isFinite(Number(x.score?.relevance)) ? Number(x.score.relevance) : null, namesLine: namesLine(x.c, line), trusted: bankTrusted(x.c, filmTopic) || recordTrusted(x.c, filmTopic) });
      return [{ index: i, line, shows: m.shows, similarity: m.similarity, fact: claimsFact(inDigits(line), p.s.names ?? []) }];
    }), plan.length);
    let redrawn = 0;
    // A shot whose candidates the eyes all refused is as empty as one with none (run 50096589092: 16 of 18 shots became cards).
    const empty = [...plan.keys()].filter((i) => !chosen[i]);
    for (const i of canCheck ? [...empty, ...weak] : []) {
      if (illustrationStats.made >= illustrationStats.cap) break;
      // Drawings stop with time for the steps after this one (bank lines, moments): the first full self-test (run 52239949489,
      // 28 Dec) drew one by one past the picture step's 89 minutes and the whole film was lost.
      if (Date.now() > stepEnd - DRAW_STOP_MS) { log(`Drawings: stopped at the picture step's time budget (${illustrationStats.made} made).`); break; }
      const p = plan[i];
      const over = Boolean(chosen[i]);
      const subject = String(p.s.query || p.s.queries?.[0] || "").trim();
      const prompt = scenePrompt({ subject, place: placeOf(p.beat ?? null, world), era: p.beat?.era || world.era || "", historic: p.historic });
      if (!prompt) continue;
      const line = String(p.s.sentence || p.s.heard || "");
      let ill = null;
      const question = drawingQuestion(line, subject);
      try { ill = await o.draw({ prompt, reference: refOf.get(p.s) ?? null, check: /** @type {any} */ (o.draw).checks ? question : undefined }); } catch (e) { illustrationStats.failed += 1; log(`Drawing: ${p.s.id} not drawn (${String(/** @type {any} */ (e)?.message ?? e).slice(0, 160)}).`); if (illustrationStats.failed >= 3 && !illustrationStats.made) break; continue; }
      const bytes = dataUrlBytes(ill?.image ?? "");
      if (!bytes) { illustrationStats.failed += 1; continue; }
      let answer = "";
      if (o.look) { try { answer = String(await o.look(question, String(ill.image)) ?? ""); } catch { answer = ""; } }
      // The film's eyes could not look (a used-up free quota): the drawing Worker's own look answers instead.
      if (!answer) answer = String(/** @type {any} */ (ill)?.answer ?? "");
      if (!/^\W*yes\b/i.test(answer)) {
        if (answer) vetted.refused += 1; else vetted.unread += 1;
        log(`Drawing: ${p.s.id} not used, the eyes ${answer ? `said: ${answer.slice(0, 80)}` : "could not look at it"}.`);
        continue;
      }
      const file = join(dir, `${p.s.id}.jpg`);
      const labelled = await labelIllustration(bytes, file, ILLUSTRATION_LABEL, o.ffmpeg ?? env.ZUPONA_FFMPEG ?? "ffmpeg");
      if (!labelled) { illustrationStats.failed += 1; continue; }
      if (ill.referenced) vetted.referenced += 1;
      chosen[i] = /** @type {any} */ ({
        c: { id: `illustration:${p.s.id}`, title: `${ILLUSTRATION_LABEL} — ${subject.slice(0, 80)}`, mediaType: "image", source: "illustration", mediaUrl: illustrationUrl(labelled), previewUrl: illustrationUrl(labelled), licence: drawnRecord(ill.model).licence, illustration: true, prompt, label: ILLUSTRATION_LABEL },
        total: 0, score: {}, phash: null, col: null, scale: null, sequence: null,
      });
      if (over) redrawn += 1;
      illustrationStats.made += 1;
      illustrations.push({ shot: String(p.s.id), sentence: line, subject, prompt, model: ill.model, reference: refOf.get(p.s) ?? null, eyes: answer.slice(0, 80), file: labelled, label: ILLUSTRATION_LABEL });
    }
    if (!canCheck) log("Drawings: none, because no eyes are connected to check them first.");
    else log(`Drawings: ${illustrationStats.made} labelled drawing(s) for shots no free archive could fill (${vetted.referenced} following a real archive picture), ${redrawn} of them in place of a real picture of something else; the eyes refused ${vetted.refused}, could not look at ${vetted.unread}; ${illustrationStats.failed} not drawn; cap ${illustrationStats.cap} of ${plan.length} shots.`);
    await writeFile(join(o.run, "illustrations.json"), JSON.stringify({ style: ILLUSTRATION_LABEL, cap: illustrationStats.cap, shots: plan.length, made: illustrationStats.made, failed: illustrationStats.failed, ...vetted, illustrations }, null, 1));
  } else if (o.illustrate) {
    illustrationStats.cap = Math.floor(plan.length * ILLUSTRATION_CAP);
    const dir = join(o.run, "illustrations");
    if (illustrationStats.cap > 0) await mkdir(dir, { recursive: true });
    for (let i = 0; i < plan.length && illustrationStats.made < illustrationStats.cap; i += 1) {
      if (Date.now() > stepEnd - DRAW_STOP_MS) { log(`Illustrations: stopped at the picture step's time budget (${illustrationStats.made} made).`); break; }
      const p = plan[i];
      const sentence = String(p.s.sentence || p.s.heard || "");
      if (chosen[i] || p.ranked.length || !sentence) continue;
      let ill = null;
      try { ill = await /** @type {any} */ (o.illustrate)(sentence, { subject: sentence }); } catch (e) { illustrationStats.failed += 1; log(`Illustration: ${p.s.id} not drawn (${String(/** @type {any} */ (e)?.message ?? e).slice(0, 120)}).`); continue; }
      const bytes = dataUrlBytes(ill?.image ?? "");
      if (!bytes) { illustrationStats.failed += 1; continue; }
      const file = join(dir, `${p.s.id}.jpg`);
      const labelled = await labelIllustration(bytes, file, ILLUSTRATION_LABEL, o.ffmpeg ?? env.ZUPONA_FFMPEG ?? "ffmpeg");
      if (!labelled) {
        illustrationStats.failed += 1;
        log(`Illustration: ${p.s.id} was drawn but the "${ILLUSTRATION_LABEL}" label could not be written into it, so it is not used.`);
        continue;
      }
      // A synthetic pick in the cut's own shape: the report writes it like any other pick.
      chosen[i] = /** @type {any} */ ({
        c: { id: `illustration:${p.s.id}`, title: `${ILLUSTRATION_LABEL} — ${sentence.slice(0, 80)}`, mediaType: "image", source: "illustration", mediaUrl: illustrationUrl(labelled), previewUrl: illustrationUrl(labelled), licence: drawnRecord(ill.model).licence, illustration: true, prompt: ill.prompt, label: ILLUSTRATION_LABEL },
        total: 0, score: {}, phash: null, col: null, scale: null, sequence: null,
      });
      illustrationStats.made += 1;
      illustrations.push({ shot: String(p.s.id), sentence, prompt: String(ill.prompt ?? ""), file: labelled, label: ILLUSTRATION_LABEL });
    }
    if (illustrationStats.made || illustrationStats.failed) log(`Illustrations: ${illustrationStats.made} labelled illustration(s) where no real picture scored ${VISION_MIN_SCORE} (the cap is ${illustrationStats.cap} of ${plan.length} shots, 15 %); ${illustrationStats.failed} could not be made.`);
    await writeFile(join(o.run, "illustrations.json"), JSON.stringify({ style: ILLUSTRATION_LABEL, cap: illustrationStats.cap, shots: plan.length, made: illustrationStats.made, failed: illustrationStats.failed, illustrations }, null, 1));
  }

  // The other candidates, kept (render/autofix.mjs): a film blocked on a shot's own picture is re-picked from
  // these in the same rank order, without searching again and without a lower relevance floor.
  // Bank, plan and cross-shot offers all entered the ranking above. A shot left empty takes, in this order: the nearest
  // unused on-topic picture, then a fitting one again outside the repeat window, then a near one again. Never an unchecked one.
  const firstPass = chosen;
  const nearOnce = nearChoice(plan, chosen);
  // A picture may stand in a film twice at most here (it was 3): Deepwater 794 had 93 second uses and 123 same-picture pairs
  // (28 Dec audit). Once is the critic's rule; going straight to once could leave up to those 93 shots for word cards, so twice holds until the bigger pool (share-alike, restored banks) is measured. ZUPONA_PICTURE_USES sets it.
  const uses = Math.max(1, Number(process.env.ZUPONA_PICTURE_USES) || 2);
  chosen = secondChoice(plan, nearOnce, { floorSeconds: REPEAT_RULE.windowSeconds, limit: Math.min(uses, REPEAT_RULE.limit) });
  chosen = secondChoice(plan.map((p) => ({ ...p, ranked: p.near })), chosen, { floorSeconds: REPEAT_RULE.windowSeconds, limit: Math.min(uses, REPEAT_RULE.limit) });
  log(`Fill: ${firstPass.filter(Boolean).length} shot(s) by fit, ${nearOnce.filter((x, i) => x && !firstPass[i]).length} by the nearest unused on-topic picture, ${chosen.filter((x, i) => x && !nearOnce[i]).length} a second use, ${chosen.filter((x) => !x).length} left for a card.`);
  if (o.look) {
    let stopped = "";
    void small.fetchAhead(plan.flatMap((p, i) => (chosen[i] && p.s.sentence && chosen[i].c.source !== "illustration" && verdicts.get(vkey(p, chosen[i]))?.by !== "eyes" ? [chosen[i].c] : [])), () => Boolean(stopped) || overLook());
    const seen = await lookAtFills(plan, chosen, {
      floorSeconds: REPEAT_RULE.windowSeconds, limit: Math.min(uses, REPEAT_RULE.limit), over: () => Boolean(stopped) || overLook(),
      judge: async (p, pick) => {
        const old = verdicts.get(vkey(p, pick));
        if (old?.by === "eyes" || pick.c.source === "illustration") return null;
        looks += 1;
        const v = await judgePicture(/** @type {any} */ (o.look), { heard: p.s.heard, sentence: p.s.sentence, imageUrl: await small.of(pick.c), world });
        if (v.fits === null) { if (/429|per day|TPD/i.test(v.why)) stopped = v.why; } else verdicts.set(vkey(p, pick), { ...v, by: "eyes" });
        return v;
      },
    });
    chosen = seen.chosen;
    log(`Critic: ${seen.looked} look(s) at the filled pictures; ${seen.refused} do not show their line, ${seen.swapped} changed for one that does${seen.left ? `; ${seen.left} shot(s) not reached (${stopped.slice(0, 120) || "time budget for the eyes used up"})` : ""}.`);
  }
  const candidateShots = plan.map((p) => ({
    id: p.s.id,
    ranked: p.ranked.slice(0, 8).map((x) => {
      const c = /** @type {any} */ (x.c);
      const pick = c.licence ? { ...c, kind: c.mediaType } : toPick(c);
      delete pick.rights; delete pick.mediaType; delete pick.layer;
      markElsewhere(c, pick);
      return { id: String(c.id), title: String(c.title ?? "").slice(0, 120), total: Math.round(x.total * 1000) / 1000, relevance: Number.isFinite(Number(x.score?.relevance)) ? Number(x.score.relevance) : null, pick };
    }),
  }));
  await writeFile(join(o.run, "candidates-C1.json"), JSON.stringify({ chapter: media.chapter ?? "C1", at: new Date().toISOString(), shots: candidateShots }, null, 1));
  await copyFile(mediaPath, join(o.run, "media-C1.before.json"));
  const report = [];
  plan.forEach((p, i) => {
    const pick = chosen[i];
    const s = p.s;
    const before = s.pick?.id ?? null;
    // A silent shot must not retain a rejected pre-ranking pick either.
    if (!pick) {
      delete s.pick;
      delete s.why;
      s.held = false;
      s.review = "held-none";
      s.status = "missing";
    }
    if (pick) {
      const c = pick.c;
      if (/** @type {any} */ (pick).soft >= SOFT_PENALTY * VISIBLE_SOFT_GAP) {
        sharpStats.keptSoft += 1;
        // Which picture stayed soft, and where it came from: an archive print can be soft by nature, a stock clip should not be.
        log(`  soft pick ${s.id}: "${String(c.title ?? "").slice(0, 50)}" (${c.source}), set back ${/** @type {any} */ (pick).soft}`);
      }
      s.pick = c.licence ? { ...c, kind: c.mediaType } : toPick(c);
      // The identity of the very bytes that were looked at (rank.py hashes each downloaded thumbnail), so
      // the evidence record can name the picture, not only its URL. Null when it came from an older cache.
      s.pick.checksum = ans.images?.[c.id]?.sha256 ?? null;
      delete s.pick.rights; delete s.pick.mediaType; delete s.pick.layer;
      markElsewhere(c, s.pick);
      s.status = "found";
      s.held = false;
      s.review = firstPass[i] ? "eyes" : nearOnce[i] ? "near" : "second-choice";
      s.alternates = p.ranked.filter((x) => x.c.id !== c.id).slice(0, 3).map((x) => x.c.id);
      const critic = verdicts.get(`${s.id}|${c.id}`) ?? null;
      s.why = { by: /** @type {any} */ (c).illustration ? "illustration" : `OpenCLIP ${ans.model}`, ...pick.score, scale: pick.scale ?? null, provider: c.source, licence: s.pick.licence?.licenseId ?? null, candidates: p.seen, passed: p.ranked.length, refused: p.refused, sequence: pick.sequence ?? null, before, critic, repicks: repicks.get(p) ?? 0, record: recordClass(c, p.historic), textMatch: textPicks.get(p.s)?.pick.id === c.id, placeLevel: world.city ? "city" : "country", placeName: world.city || world.country || null, vision: /** @type {any} */ (c).illustration ? { best: null, by: "illustration" } : (vision.get(`${s.id}|${c.id}`) ?? null), ...(/** @type {any} */ (c).illustration ? { label: ILLUSTRATION_LABEL, prompt: /** @type {any} */ (c).prompt } : {}) };
      if (critic?.fits === false) s.review = "critic-miss";
      if (/** @type {any} */ (c).illustration) { s.status = "illustration"; s.review = "illustration"; }
    }
    report.push({ scene: s.scene, shot: s.shot, start: s.start, sentence: s.sentence ?? null, queries: s.queries ?? [], before, after: s.pick?.id ?? null, kind: s.pick?.kind ?? null, scale: pick?.scale ?? null, sequence: pick?.sequence ?? null, why: s.why ?? null, // The candidates keep their own picture and licence: "My films" offers them as swaps, and only a
      // free-licence clip with a picture may be offered (engine/src/edit-pack.mjs checks it again).
      top: p.ranked.slice(0, 5).map((x) => ({ id: x.c.id, title: String(x.c.title ?? "").slice(0, 60), previewUrl: x.c.previewUrl ?? null, mediaUrl: x.c.mediaUrl ?? null, source: x.c.source ?? null, sourcePageUrl: x.c.sourcePageUrl ?? null, kind: x.c.mediaType ?? x.c.kind ?? null, licence: x.c.rights?.licenseId ?? x.c.licence?.licenseId ?? (typeof x.c.licence === "string" ? x.c.licence : null), ...x.score })) });
  });
  const picks = report.filter((r) => r.after);
  // Continuity across the chosen picks (M3 item 5), measured on the same pass: no extra requests or passes.
  /** @type {any[]} */
  const seqPicks = chosen.filter(Boolean);
  const seqDists = seqPicks.slice(1).map((p, i) => colourDistance(seqPicks[i].col, p.col));
  const seqColour = seqDists.reduce((a, b) => a + b, 0);
  const seqColourCount = seqDists.length;
  const seqPairs = seqPicks.slice(1).map((/** @type {any} */ p, /** @type {number} */ i) => [seqPicks[i], p]).filter((/** @type {any[]} */ pair) => pair[0].scale && pair[1].scale);
  const seqVariety = seqPairs.filter((/** @type {any[]} */ pair) => pair[0].scale !== pair[1].scale).length;
  const seqVarietyCount = seqPairs.length;
  const summary = {
    model: ans.model, world, shots: report.length, picked: picks.length,
    video: picks.filter((r) => r.kind === "video").length,
    flaggedOff: picks.filter((r) => r.why?.offWhy).length,
    records: Object.fromEntries(["A", "B", "C", "D", "E"].map((k) => [k, picks.filter((r) => r.why?.record === k).length])),
    candidates: { found: offered, total: images.length, perShotMin: Math.min(...plan.map((p) => p.seen)), perShotMax: Math.max(...plan.map((p) => p.seen)), cap: cap > 0 ? Math.max(CANDIDATE_FLOOR, cap) : null, dropped: cappedAway },
    images: { computed: ans.computed, cached: ans.cached, unseen: ans.unseen ?? 0, unseenHosts: ans.unseen_hosts ?? {} },
    // The shots whose pick needed no look, and the searches: how many one chapter asked, and how many were
    // distinct (a query two shots share is one search).
    textDecided: 0,
    byFit: picks.filter(r => Number.isFinite(r.why?.relevance)).length,
    reused: chosen.filter((x, i) => x && !firstPass[i]).length,
    eyes: localEyes ? { ...localEyes.stats, memory: memoryStats, line: eyesLine(localEyes.stats, { refused: memoryStats.refused }) } : { off: true, memory: memoryStats },
    vision: {
      ...visionStats,
      min: VISION_MIN_SCORE,
      unknown: picks.filter((r) => !r.why?.vision).length,
      belowSeven: picks.filter((r) => typeof r.why?.vision?.score === "number" && r.why.vision.score < VISION_MIN_SCORE).length,
      // The whole chain as it actually ran: which provider read the pictures, and every real error it kept.
      ...(/** @type {any} */ (o).eyes?.status?.() ? { chain: /** @type {any} */ (o).eyes.status() } : {}),
    },
    illustrations: { ...illustrationStats },
    searchPlan: { planned: planned.length },
    seconds: {
      search: Math.round(searchSeconds), presearch: Math.round(preSearchSeconds), see: Math.round(seeSeconds), look: Math.round(lookSeconds),
      fetch: ans.timings?.fetch ?? null, embed: ans.timings?.embed ?? null, total: Math.round((Date.now() - t0) / 1000),
    },
    searches: written,
    // The critic's numbers: how many picks it looked at, how many it sent back, and what is still a miss.
    critic: o.brain || o.look ? {
      shotsAsked: asked,
      looked: looks,
      firstRoundMisses: [...repicks.values()].filter((n) => n >= 1).length,
      repicked: [...repicks.values()].reduce((a, b) => a + b, 0),
      fits: picks.filter((r) => r.why?.critic?.fits === true).length,
      misses: picks.filter((r) => r.why?.critic?.fits === false).length,
      unknown: picks.filter((r) => !r.why?.critic || r.why.critic.fits === null).length,
    } : null,
    // The cut's own continuity (M3 item 5): mean colour change between neighbours, how often the scale
    // changes, and how many picks broke a historical scene. Measured, so the critic can read it.
    sequence: {
      colourDistanceMean: seqColour ? Math.round((seqColour / seqColourCount) * 1000) / 1000 : null,
      scaleVariety: seqVarietyCount ? Math.round((seqVariety / seqVarietyCount) * 1000) / 1000 : null,
      eraMismatch: picks.filter((r) => (r.sequence?.era ?? 0) < 0).length,
    },
  };
  // A shot no right picture was found for becomes a designed line of its own words (owner's rule: a
  // marked gap or a card, never an unrelated photo). The plan files say so, so the renderer draws a card.
  const gaps = plan.filter((p, i) => !chosen[i] && p.s.heard && p.s.review !== "held").map((p) => ({ scene: p.s.scene, shot: p.s.shot, text: p.s.heard }));
  if (gaps.length) {
    const s5 = join(o.run, `s5-${chapter}.md`);
    if (existsSync(s5)) await writeFile(s5, markGaps(await readFile(s5, "utf8"), gaps));
    if (shotPlan?.shots) {
      for (const g of gaps) { const x = shotPlan.shots.find((/** @type {any} */ y) => y.id === `${g.scene}-${g.shot}`); if (x) { x.type = "kinetic-type"; x.subject = cardText(g.text); x.gap = "no picture showed the line"; } }
      await writeFile(join(o.run, "shots.json"), JSON.stringify(shotPlan, null, 1));
    }
    for (const g of gaps) { const m = media.shots.find((/** @type {any} */ y) => y.scene === g.scene && y.shot === g.shot); if (m) { m.status = "gap-card"; delete m.pick; } }
    log(`Gaps: ${gaps.length} shot(s) had no picture that shows the line; each is now a designed card of its own words (${gaps.map((g) => `${g.scene}-${g.shot}`).join(", ")}).`);
  }
  // BIG-13 Part 2: refusal reasons per shot, counted by reason, into run/eyes-refusals.json.
  const refusalByReason = {};
  const refusalByShot = plan.map((/** @type {any} */ p) => {
    const r = p.refused ?? {};
    for (const [k, v] of Object.entries(r)) refusalByReason[k] = (refusalByReason[k] ?? 0) + (/** @type {number} */ (v) || 0);
    return { shot: p.s.id, refused: r };
  });
  await writeFile(join(o.run, "sharpness.json"), JSON.stringify(sharpStats, null, 1));
  log(`sharpness: ${sharpStats.measured} candidates measured, ${sharpStats.penalised} softer than a same-subject picture, ${sharpStats.replaced} shot(s) changed their best pick for a sharper one, ${sharpStats.keptSoft} chosen picture(s) still soft`);
  await writeFile(join(o.run, "refused-sample.json"), JSON.stringify(refusedSample.rows, null, 1));
  await writeFile(join(o.run, "eyes-refusals.json"), JSON.stringify({ byReason: refusalByReason, byShot: refusalByShot }, null, 1));
  summary.gapCards = gaps.length;
  // BIG-13 Part 3: picture-to-voice match score, measured on every shot. OpenCLIP similarity (rank.py) plus
  // "names the event" (provenance/title) plus "kind matches". Written to run/match-score.json.
  const matchRows = report.map((/** @type {any} */ r) => {
    const pick = (media.shots ?? []).find((/** @type {any} */ m) => m.scene === r.scene && m.shot === r.shot)?.pick ?? null;
    const said = String(r.sentence ?? "");
    // What the local eyes saw in the chosen picture, asked with no subject ("Name the main thing shown", local-eyes.py
    // KIND_PROMPT), counts as the picture's own words: an archive engraving titled "Cape Hatteras Light Station" that the
    // eyes saw as "Lighthouse at night" shows a line about the lighthouse at night. Test film 20 (18 Dec): 6 of 19 shots
    // passed on titles alone. A verdict of no is never used.
    const saw = pick ? (localEyes?.verdicts ?? []).find((/** @type {any} */ v) => v.id === pick.id && v.ok !== false && v.kind) : null;
    const names = namesLine(saw ? { ...pick, seen: String(saw.kind) } : pick, said);
    // s.why spreads the pick's score (s.why = { by, ...pick.score, ... }), so its relevance sits at why.relevance. Read at
    // why.score.relevance it was always null (test film 23 log: "similarity ?" on every miss), so the 0.22 rule never applied.
    const sim = Number.isFinite(Number(r.why?.relevance)) ? Number(r.why.relevance) : (r.why?.score?.relevance ?? null);
    const held = Boolean((media.shots ?? []).find((/** @type {any} */ m) => m.scene === r.scene && m.shot === r.shot)?.held);
    const kindMatch = pick ? (r.kind === "video" ? "footage" : "still") : "none";
    // A drawing is only ever used after the eyes said yes to "does it show this line" (drawingQuestion), so it shows its words.
    const trusted = Boolean(pick) && (pick.illustration === true || bankTrusted(pick, filmTopic) || recordTrusted(pick, filmTopic));
    const m = scoreShot({ pick, held, similarity: sim, namesLine: names, wantKind: r.kind, trusted });
    const score = (typeof sim === "number" ? sim : 0) + (m.namesEvent ? 1 : 0);
    return { id: `${r.scene}-${r.shot}`, scene: r.scene, shot: r.shot, sentence: said.slice(0, 120), picture: String(pick?.title ?? pick?.id ?? "").slice(0, 120), source: pick?.source ?? null, seen: saw ? String(saw.kind).slice(0, 60) : null, namesLine: names, namesEvent: m.namesEvent, kindFit: m.kindFit, shows: m.shows, similarity: sim, held, kindMatch, score };
  });
  const sum = summariseMatch(matchRows);
  const { matched, held: heldCount, share: matchShare, worst5 } = sum;
  await writeFile(join(o.run, "match-score.json"), JSON.stringify({ shots: sum.shots, matched, held: heldCount, share: matchShare, floor: sum.floor, ok: sum.ok, worst5, rows: matchRows }, null, 1));
  log(`match: ${matched} of ${matchRows.length} shots show their words (${matchShare}%), ${heldCount} held, worst 5: ${worst5.join(", ")}`);
  // The misses themselves, so the next fix starts from the log and not from a downloaded artifact.
  for (const r of matchRows.filter((/** @type {any} */ x) => !x.shows).slice(0, 10)) {
    log(`  miss ${r.id}: said "${String(r.sentence).slice(0, 70)}" / shown "${String(r.picture).slice(0, 50)}" (${r.source ?? "?"})${r.seen ? `, eyes saw "${r.seen}"` : ""}, similarity ${typeof r.similarity === "number" ? r.similarity.toFixed(2) : "?"}${r.kindFit ? "" : ", wrong kind"}`);
  }
  // M3/M6 evidence, film-wide: every chapter's media file is read back and the whole film is judged
  // against its own plan (engine/src/media-evidence.mjs, filmEvidence). Rows are grouped into the
  // chapter their scene belongs to, so a film-wide shot plan cannot hide one chapter's pictures in
  // another's file. The file is rebuilt from every media-C*.json on disk in a fixed order: earlier
  // chapters are never overwritten, and building it twice gives the same answer.
  const historicOfShot = new Map(plan.map((/** @type {any} */ p) => [`${p.s.scene}-${p.s.shot}`, Boolean(p.historic)]));
  for (const m of media.shots ?? []) m.evidence = shotEvidence(m, { chapter: media.chapter ?? chapter, historic: historicOfShot.get(`${m.scene}-${m.shot}`) ?? false });
  const chaptersPlan = await readJsonOr(join(o.run, "s3-chapters.json"), []);
  const chapters = Array.isArray(chaptersPlan) ? chaptersPlan : [];
  const shotPlanForEvidence = await readJsonOr(join(o.run, "shots.json"), null);
  /** @type {Map<string, any>} */
  const mediaDocs = new Map();
  /** @type {string[]} */
  const fileConflicts = [];
  /** @type {string[]} */
  let mediaFilesOnDisk = [];
  try { mediaFilesOnDisk = (await readdir(o.run)).filter((f) => /^media-C\d+\.json$/.test(f)).sort(); } catch { mediaFilesOnDisk = []; }
  for (const f of mediaFilesOnDisk) {
    if (f === `media-${chapter}.json`) continue; // this chapter was just written in memory
    const doc = await readJsonOr(join(o.run, f), null);
    const claimed = String(doc?.chapter ?? f.replace(/^media-/, "").replace(/\.json$/, ""));
    if (!doc) { fileConflicts.push(`${f} cannot be read`); mediaDocs.set(claimed, null); continue; }
    if (mediaDocs.has(claimed) && mediaDocs.get(claimed) !== null && mediaDocs.get(claimed) !== doc) fileConflicts.push(`${f} and another file both claim ${claimed}`);
    mediaDocs.set(claimed, doc);
  }
  mediaDocs.set(chapter, media);
  /** @type {Record<string, any>} */
  const evidenceMedia = {};
  for (const [id, doc] of mediaDocs) {
    const rows = Array.isArray(doc?.shots) ? doc.shots : null;
    if (!(id in evidenceMedia)) evidenceMedia[id] = rows ? { chapter: id, shots: [] } : null;
    for (const row of rows ?? []) {
      const where = chapterOfScene(row?.scene, chapters) ?? id;
      if (!evidenceMedia[where]) evidenceMedia[where] = { chapter: where, shots: [] };
      evidenceMedia[where].shots.push(row);
    }
  }
  const proof = filmEvidence({ chapters, shotPlan: shotPlanForEvidence, media: evidenceMedia });
  for (const why of fileConflicts) proof.findings.push({ code: "evidence.fileConflict", cause: "incomplete", why });
  const blockedByFiles = fileConflicts.length > 0;
  const status = blockedByFiles && proof.status !== "FAIL" ? "BLOCKED" : blockedByFiles ? "BLOCKED" : proof.status;
  await writeFile(join(o.run, "media-evidence.json"), JSON.stringify({ at: new Date().toISOString(), film: String(o.topic ?? beatsFile.topic ?? ""), status, totals: proof.totals, byChapter: proof.byChapter, plan: proof.plan, findings: proof.findings, lines: proof.lines, shots: proof.shots }, null, 1));
  summary.evidence = { ...proof.totals, status };
  log(`Evidence: ${status}; ${proof.totals.verified} of ${proof.totals.placed} placed shot(s) verified across ${Object.keys(proof.byChapter).length} chapter(s); ${proof.totals.expected} required picture shot(s), ${proof.totals.missingRecords} with no record, ${proof.totals.duplicate} duplicated, ${proof.totals.unplanned} unplanned; ${proof.totals.unreviewed} unreviewed, ${proof.totals.rejected} refused by their own critic, ${proof.totals.notFree + proof.totals.rightsIncomplete} with an incomplete licence record, ${proof.totals.eraMismatch} era mismatch, ${proof.totals.eraUnknown} era not measured, ${proof.totals.placeUnknown} place not measured.`);
  await writeFile(mediaPath, JSON.stringify(media, null, 1));
  await writeFile(join(o.run, `rank-${chapter}.json`), JSON.stringify({ summary, shots: report }, null, 1));
  log(`Line fit: ${summary.byFit}/${summary.shots} measured picks, including ${summary.reused} repeat choices.`);
  log(`Eyes: ${summary.picked}/${summary.shots} shots chosen from ${summary.candidates.total} looked-at candidates (${summary.candidates.perShotMin}-${summary.candidates.perShotMax} per shot; ${summary.candidates.found} found, ${summary.candidates.dropped} refused before a download); ${summary.textDecided} decided by their own words without a look; video ${summary.video}/${summary.picked}; ${summary.flaggedOff} still look off-world; ${summary.images.unseen} thumbnails could not be fetched${Object.keys(summary.images.unseenHosts ?? {}).length ? ` (${Object.entries(summary.images.unseenHosts).sort((a, b) => b[1] - a[1]).slice(0, 5).map(([h, n]) => `${h} ${n}`).join(", ")})` : ""}; ${summary.seconds.total} s (search ${summary.seconds.search} s, download ${summary.seconds.fetch ?? "-"} s, embed ${summary.seconds.embed ?? "-"} s, seeing ${summary.seconds.see} s).`);
  // Pictures stage 4: which sources the moving clips come from, and how many are parts of a long real archive film.
  log(clipLine(report));
  if (summary.critic) log(`Critic: ${summary.critic.shotsAsked} shot questions by words, ${summary.critic.looked} looks by eye; ${summary.critic.firstRoundMisses} shots sent back (${summary.critic.repicked} re-picks); now ${summary.critic.fits} fit, ${summary.critic.misses} still miss, ${summary.critic.unknown} not judged (${summary.seconds.look} s).`);
  log(`Cut: colour change between neighbours ${summary.sequence.colourDistanceMean ?? "-"} (0 = one colour, 1 = a new world); scale changes on ${summary.sequence.scaleVariety ?? "-"} of neighbouring pairs; ${summary.sequence.eraMismatch} pick(s) broke a historical scene.`);
  if (o.sheet) {
    for (const [name, which] of /** @type {const} */ ([["sheet-before.jpg", "before"], ["sheet-after.jpg", "after"]])) {
      const before = which === "before" ? await readJson(join(o.run, "media-C1.before.json")) : media;
      const tiles = before.shots.map((/** @type {any} */ s) => ({ url: s.pick?.previewUrl ?? "", label: `${s.scene}.${s.shot} ${Math.round(s.start)}s ${s.pick?.kind ?? "-"} ${s.pick?.source ?? ""}\n${String(s.pick?.title ?? "").slice(0, 46)}`, mark: which === "after" && Boolean(s.why?.offWhy) }));
      await writeFile(join(dir, "sheet.json"), JSON.stringify({ title: `${which}: ${world.city || ""} ${world.country || ""} ${world.era || ""}`.trim(), tiles, cache: env.ZUPONA_RANK_CACHE || undefined }));
      await run(python, [script, "sheet", join(dir, "sheet.json"), join(o.run, name)], { timeout: 600_000 });
    }
  }
  return summary;
}

/** @param {string[]} argv */
function args(argv) {
  /** @type {Record<string, string | boolean>} */
  const a = {};
  for (let i = 0; i < argv.length; i += 1) {
    if (!argv[i].startsWith("--")) continue;
    const k = argv[i].slice(2);
    a[k] = argv[i + 1] && !argv[i + 1].startsWith("--") ? argv[++i] : true;
  }
  return a;
}

/**
 * Phase 2: the free drawing route for shots no archive could fill (the runner's own ticket route, set by voice-film.yml).
 * ZUPONA_ILLUSTRATE=off turns it off; no endpoint (a self-test) means no drawings.
 * @param {Record<string, string | undefined>} env
 */
export function drawFromEnv(env, doFetch = globalThis.fetch) {
  if (String(env.ZUPONA_ILLUSTRATE ?? "on").toLowerCase() === "off") return null;
  const endpoint = String(env.ZUPONA_ILLUSTRATE_ENDPOINT ?? "").trim();
  if (endpoint) return sceneIllustrator({ endpoint, checks: true });
  // The self-test has no voice ticket: it asks the Worker's /api/illustrate with GitHub's own identity token of this
  // job (audience zupona-illustrate, a fresh one per drawing, since one lasts minutes), and the Worker looks at each drawing.
  const site = String(env.ZUPONA_ILLUSTRATE_SITE ?? "").trim().replace(/\/+$/, "");
  const idUrl = String(env.ACTIONS_ID_TOKEN_REQUEST_URL ?? ""), idToken = String(env.ACTIONS_ID_TOKEN_REQUEST_TOKEN ?? "");
  if (!/^https:\/\//.test(site) || !idUrl || !idToken) return null;
  const token = async () => {
    const res = await doFetch(`${idUrl}&audience=zupona-illustrate`, { headers: { authorization: `bearer ${idToken}` } });
    const body = /** @type {any} */ (await res.json().catch(() => ({})));
    if (!res.ok || !body?.value) throw new Error(`GitHub gave no identity token (${res.status})`);
    return String(body.value);
  };
  return sceneIllustrator({ endpoint: `${site}/api/illustrate`, token, checks: true, fetch: doFetch });
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const a = args(process.argv.slice(2));
  if (typeof a.run !== "string") { console.error("Usage: node render/asset-rank/rerank.mjs --run <run folder> [--python <python>] [--sheet]"); process.exit(2); }
  // The free brain (Groq) writes the searches and its free eyes are the critic; without a key, code and OpenCLIP alone.
  const groq = process.env.GROQ_API_KEY && String(process.env.GROQ ?? "").toLowerCase() !== "off" ? String(process.env.GROQ_API_KEY) : "";
  // D3: illustrations come from the studio Worker's own Workers AI (FLUX.1 schnell) route, with the studio
  // token the workflow already holds. ZUPONA_ILLUSTRATE=off turns them off; without a URL or token, no
  // illustration is made and a shot with no picture stays a designed card, as before.
  const studioUrl = String(process.env.ZUPONA_STUDIO_URL ?? "").trim();
  const studioToken = String(process.env.STUDIO_TOKEN ?? "").trim();
  // The runner's own ticket route (the same ticket the stock relay uses) is the default in voice-film.yml.
  const endpoint = String(process.env.ZUPONA_ILLUSTRATE_ENDPOINT ?? "").trim();
  const illustrate = (endpoint || (studioUrl && studioToken)) && String(process.env.ZUPONA_ILLUSTRATE ?? "on").toLowerCase() !== "off"
    ? workerIllustrator({ ...(endpoint ? { endpoint } : { url: studioUrl }), token: studioToken })
    : null;
  // The eyes are the whole free pool (Groq -> Gemini -> GitHub Models -> Workers AI -> OpenRouter ->
  // Mistral), not one model on one key: see worker/vision-pool.mjs. Vision is on unless ZUPONA_VISION=off.
  const eyes = String(process.env.ZUPONA_VISION ?? "on").toLowerCase() !== "off" ? eyesPool(process.env, { log: (line) => console.log(`- ${line}`) }) : null;
  if (eyes) console.log(`- Eyes: ${eyes.order.join(" -> ")}`);
  rerankRun({ run: a.run, chapter: typeof a.chapter === "string" ? a.chapter : undefined, python: typeof a.python === "string" ? a.python : undefined, sheet: a.sheet === true, shard: typeof a.shard === "string" ? a.shard : undefined, brain: withOwnBrain(groq ? groqModel({ apiKey: groq }) : null, ownBrainFromEnv(process.env, { log: (line) => console.log(`- ${line}`) })), look: eyes ? eyes.look : groq ? groqLook({ apiKey: groq }) : null, eyes, topic: typeof a.topic === "string" ? a.topic : undefined, illustrate, draw: drawFromEnv(process.env) }).catch((e) => {
    // The plan's own picks stay: the film is never stopped by the eyes.
    return rankFailed(a.run, e);
  });
}
