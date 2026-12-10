/**
 * The archive researcher (W11, 10 Dec 2026): looks for STILL photographs and documents the way a documentary
 * archive producer does, and says what it found.
 *
 * Before: a shot searched with its own few words, any archive answer with those words counted, a generic
 * stock photo and an eyewitness photo ranked alike, and near-identical copies of one photograph filled
 * five shots. Nobody counted how many REAL event photographs a film had.
 *
 * After (pure code, no network, no cost; niche and topic are data):
 *  1. archiveQueries    - event + year + place + synonyms + period words + document words, strongest first.
 *  2. evidenceOf/rank   - real event photo > topical archive picture > generic; stock that names the event is refused.
 *  3. dedupeNearIdentical - one photograph and its crops/edits/numbered copies count once.
 *  4. researchReport    - "real event photos found" (distinct) and "entities with zero pictures".
 *  5. commonsCategory*  - Wikimedia Commons files are filed by category: the category of the event holds what no title says.
 *
 * Nothing here is niche-specific: the synonym table is data and a film may bring its own.
 */
import { entitiesOf, yearsOf } from "./research-queries.mjs";

/** Archive sources whose pictures are what they say they are (a stock site's are not evidence). */
export const EVIDENCE_ARCHIVES = Object.freeze(["wikimedia", "loc", "nasa", "smithsonian", "met", "artic", "internet-archive", "open-archives", "openverse", "topic-bank", "nara", "flickr"]);
/** Stock sites: pictures with no event behind them. */
export const STOCK_SOURCES = Object.freeze(["pexels", "pixabay", "mixkit", "coverr", "videvo", "stock", "unsplash"]);

/**
 * Period wording and synonyms: the words archives, newspapers and reports used for the same thing.
 * Data, not logic: a film for another niche passes its own table in `synonyms`.
 */
export const DEFAULT_SYNONYMS = Object.freeze({
  walkway: ["skywalk", "walkways", "suspended walkway", "atrium"],
  skywalk: ["walkway", "atrium"],
  collapse: ["disaster", "wreckage", "rescue", "aftermath"],
  bridge: ["span", "suspension bridge"],
  dam: ["reservoir", "spillway"],
  tunnel: ["bore", "excavation"],
  explosion: ["blast", "fire", "wreckage"],
  fire: ["blaze", "burning"],
  crash: ["wreckage", "accident"],
  sinking: ["shipwreck", "capsized"],
  skyscraper: ["tower", "high-rise"],
  building: ["structure", "construction"],
});

/** Words that make a document or report the thing an investigation leaves behind. */
export const DOCUMENT_WORDS = Object.freeze(["investigation report", "NIST report", "NTSB report", "inquiry", "court", "blueprint", "drawing"]);

/** @param {unknown} s */
const norm = (s) => String(s ?? "").toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/[^\p{L}\p{N}\s]/gu, " ").replace(/\s+/g, " ").trim();
const STOP = new Set("the a an and or of in on at to for from with by as is was were be are it its this that these those their his her a an new old"
  .split(" "));
/** @param {string} s */
const words = (s) => norm(s).split(" ").filter((w) => w.length > 2 && !STOP.has(w));

/**
 * What the film is about, as searchable parts.
 * @param {{ topic?: string, names?: string[], world?: { city?: string, country?: string, era?: string }, people?: string[], outlets?: string[], synonyms?: Record<string, string[]> }} o
 */
export function eventProfile(o = {}) {
  const e = entitiesOf({ topic: o.topic, names: o.names, world: o.world });
  const name = e.name || String(o.topic ?? "").split(",")[0].trim();
  const nameWords = [...new Set(words(name))];
  const placeWords = [...new Set(words(e.place))];
  return {
    name, nameWords, years: e.years, place: e.place, placeWords,
    people: [...new Set((o.people ?? []).map((p) => String(p).trim()).filter(Boolean))],
    outlets: [...new Set((o.outlets ?? []).map((p) => String(p).trim()).filter(Boolean))],
    synonyms: { ...DEFAULT_SYNONYMS, ...(o.synonyms ?? {}) },
  };
}

/** @typedef {ReturnType<typeof eventProfile>} EventProfile */

/** @param {string} q @param {number} n */
const cap = (q, n = 8) => q.split(/\s+/).filter(Boolean).slice(0, n).join(" ");

/**
 * Precise searches for the film's event, strongest first. At most `limit` (a search costs time).
 * Event + year + place; the event with each period synonym; named people; the document kinds an inquiry leaves.
 * @param {EventProfile} p
 * @param {{ limit?: number, sentence?: string }} [o]
 * @returns {string[]}
 */
export function archiveQueries(p, o = {}) {
  // A topic with no year and no place is not an event an archive can be asked about by name: the shot's own words stay in charge.
  if (!p.name || (!p.years.length && !p.place)) return [];
  const y = p.years[0] ?? "";
  const city = p.place.split(",")[0]?.trim() ?? "";
  const out = new Set();
  const add = (/** @type {string} */ q) => { const c = cap(q.replace(/\s+/g, " ").trim()); if (c.split(" ").length >= 2) out.add(c); };
  add([p.name, y, city].filter(Boolean).join(" "));
  add([p.name, y].filter(Boolean).join(" "));
  for (const o2 of p.outlets) add([p.name, y, o2].filter(Boolean).join(" "));
  for (const who of p.people) add([who, p.name].join(" "));
  for (const d of DOCUMENT_WORDS.slice(0, 3)) add([p.name, d].join(" "));
  // The sentence's own filmable thing, tied to the event ("rescue" -> "<event> rescue").
  const said = new Set(words(o.sentence ?? ""));
  for (const [word, alts] of Object.entries(p.synonyms)) {
    if (!said.has(word) && !p.nameWords.includes(word)) continue;
    for (const alt of alts.slice(0, 1)) add([city || p.nameWords.slice(0, 2).join(" "), alt, y].filter(Boolean).join(" "));
  }
  for (const w of [...said].filter((x) => x.length > 4 && !p.nameWords.includes(x) && !p.placeWords.includes(x)).slice(0, 2)) add([p.name, w].join(" "));
  return [...out].slice(0, o.limit ?? 6);
}

/**
 * How much a candidate is evidence of THE EVENT, from what the archive recorded about it.
 * tier 3 real-event photo: an archive picture that names the event (most of its name words, or its year and place);
 * tier 2 topical: an archive picture that names the place/period or part of the name;
 * tier 1 generic: anything else; tier 0 stock-pretend: a stock picture whose text names the event (refused).
 * @param {{ source?: string, title?: string, description?: string, tags?: string[], creator?: string | null, mediaType?: string, kind?: string }} c
 * @param {EventProfile} p
 * @returns {{ tier: 0 | 1 | 2 | 3, why: string }}
 */
export function evidenceOf(c, p) {
  const source = String(c?.source ?? "");
  const text = norm([c?.title, c?.description, ...(c?.tags ?? [])].filter(Boolean).join(" "));
  const has = (/** @type {string[]} */ ws) => ws.filter((w) => new RegExp(`\\b${w}`).test(text)).length;
  const nameHit = p.nameWords.length ? has(p.nameWords) / p.nameWords.length : 0;
  const yearHit = p.years.some((y) => text.includes(y));
  const placeHit = p.placeWords.length ? has(p.placeWords) > 0 : false;
  if (STOCK_SOURCES.includes(source)) {
    // Stock cannot show a specific event: if its words claim the event, the claim is the lie.
    return p.nameWords.length >= 2 && nameHit >= 0.6 ? { tier: 0, why: "stock picture that names the event (a stock photo is never the event)" } : { tier: 1, why: "stock" };
  }
  const archive = EVIDENCE_ARCHIVES.includes(source);
  if (archive && (nameHit >= 0.6 || (nameHit >= 0.34 && yearHit && placeHit) || (nameHit > 0 && p.nameWords.length <= 1 && (yearHit || placeHit)))) return { tier: 3, why: "archive picture that names the event" };
  if (archive && (nameHit > 0 || (yearHit && placeHit))) return { tier: 2, why: "archive picture of the same event family, place or year" };
  return { tier: 1, why: "generic" };
}

/** The stem of a picture's title: the same photograph's crops, edits and numbered copies share it. @param {string} title */
export function titleStem(title) {
  return norm(String(title ?? "").replace(/\.[a-z0-9]{3,4}$/i, ""))
    .replace(/\b(crop(ped)?|edit(ed)?|enhanced|restored|cleaned|version|copy|retouched|scan|small|large|thumb|thumbnail|hq|hd|jpg|jpeg|png|tif|tiff|cut|detail|v\d+)\b/g, " ")
    .replace(/\b\d{1,3}\b/g, " ").replace(/\s+/g, " ").trim();
}

/**
 * One photograph is one picture: crops, edits, numbered copies and the same file from two pages count once.
 * Keeps the first (the strongest, when ranked first); returns what remains in order.
 * @template {{ id?: string, title?: string, creator?: string | null, sourcePageUrl?: string, width?: number | null, height?: number | null }} T
 * @param {T[]} list @returns {T[]}
 */
export function dedupeNearIdentical(list) {
  /** @type {T[]} */
  const kept = [];
  const stems = new Set();
  const pages = new Set();
  for (const c of list) {
    const stem = titleStem(c.title ?? "");
    const page = String(c.sourcePageUrl ?? "").replace(/[?#].*$/, "").toLowerCase();
    const sameWords = (/** @type {string} */ a, /** @type {string} */ b) => { const x = new Set(a.split(" ")), y = new Set(b.split(" ")); const n = [...x].filter((w) => y.has(w)).length; return n / Math.max(x.size, y.size, 1); };
    const dup = (page && pages.has(page)) || (stem.length >= 8 && (stems.has(stem) || kept.some((k) => stem.split(" ").length >= 3 && sameWords(stem, titleStem(k.title ?? "")) >= 0.85 && String(k.creator ?? "") === String(c.creator ?? ""))));
    if (dup) continue;
    kept.push(c);
    if (stem.length >= 8) stems.add(stem);
    if (page) pages.add(page);
  }
  return kept;
}

/**
 * Candidates of a shot, ready to pick from: stock that pretends to be the event removed, copies removed,
 * real event photos first. Stable: the order among equals is the search's own.
 * @template {{ source?: string, title?: string, description?: string, tags?: string[], creator?: string | null, sourcePageUrl?: string }} T
 * @param {T[]} list @param {EventProfile} p
 * @returns {{ kept: T[], refused: { id?: string, why: string }[] }}
 */
export function rankByEvidence(list, p) {
  /** @type {{ id?: string, why: string }[]} */
  const refused = [];
  /** @type {{ c: T, i: number, tier: number }[]} */
  const scored = [];
  list.forEach((c, i) => {
    const e = evidenceOf(c, p);
    if (e.tier === 0) refused.push({ id: /** @type {any} */ (c).id, why: e.why });
    else scored.push({ c, i, tier: e.tier });
  });
  scored.sort((a, b) => b.tier - a.tier || a.i - b.i);
  return { kept: dedupeNearIdentical(scored.map((s) => s.c)), refused };
}

/**
 * The per-film report: how many distinct REAL event photographs the pictures hold, and which of the film's
 * entities (event, place, people) no picture mentions at all.
 * @param {{ pick?: { id?: string, source?: string, title?: string, kind?: string } | null, status?: string }[]} shots
 * @param {EventProfile} p @param {{ entities?: string[] }} [o]
 */
export function researchReport(shots, p, o = {}) {
  /** @type {Map<string, string>} */
  const real = new Map();
  /** @type {Set<string>} */
  const texts = new Set();
  let stills = 0;
  for (const s of shots ?? []) {
    const k = s?.pick;
    if (!k) continue;
    texts.add(norm(k.title));
    const e = evidenceOf(/** @type {any} */ (k), p);
    if (e.tier === 3 && (k.kind ?? "image") === "image") real.set(titleStem(k.title ?? "") || String(k.id), String(k.id));
    if ((k.kind ?? "image") === "image") stills += 1;
  }
  const all = [...texts].join(" | ");
  const entities = [...new Set([p.name, p.place.split(",")[0]?.trim() ?? "", ...p.people, ...(o.entities ?? [])].filter(Boolean))];
  const zero = entities.filter((en) => { const ws = words(en); return ws.length > 0 && !ws.some((w) => new RegExp(`\\b${w}`).test(all)); });
  return { realEventPhotos: real.size, realEventIds: [...real.values()], stills, entitiesWithZeroPictures: zero, entitiesChecked: entities.length };
}

/** One line for the run log. @param {ReturnType<typeof researchReport>} r */
export function reportLine(r) {
  return `archive research: ${r.realEventPhotos} real event photo(s), ${r.stills} still(s); ${r.entitiesWithZeroPictures.length ? `no picture for: ${r.entitiesWithZeroPictures.join(", ")}` : "every entity has a picture"}`;
}

// ---- Wikimedia Commons categories -------------------------------------------------------------

/** The API address that finds Commons CATEGORIES for a query (namespace 14). @param {string} query */
export function commonsCategorySearchUrl(query) {
  return `https://commons.wikimedia.org/w/api.php?${new URLSearchParams({ action: "query", format: "json", formatversion: "2", list: "search", srnamespace: "14", srlimit: "5", srsearch: query.replace(/\b(19|20)\d\d\b/g, " ").replace(/\s+/g, " ").trim().slice(0, 150) })}`;
}

/**
 * The categories worth listing: titles that carry most of the event's name words (a category of "Kansas City"
 * would list the whole city), best first, at most `n`.
 * @param {any} data a commonsCategorySearchUrl answer @param {EventProfile | string} p @param {number} [n]
 * @returns {string[]}
 */
export function pickCategories(data, p, n = 2) {
  const ws = typeof p === "string" ? [...new Set(words(p))] : p.nameWords;
  if (!ws.length) return [];
  /** @type {any[]} */
  const rows = Array.isArray(data?.query?.search) ? data.query.search : [];
  return rows.map((/** @type {any} */ r) => String(r?.title ?? "")).filter((/** @type {string} */ t) => /^Category:/i.test(t))
    .map((/** @type {string} */ t) => ({ t, hit: ws.filter((w) => new RegExp(`\\b${w}`).test(norm(t))).length / ws.length }))
    .filter((/** @type {{ hit: number }} */ x) => x.hit >= (ws.length <= 2 ? 1 : 0.6)).sort((/** @type {any} */ a, /** @type {any} */ b) => b.hit - a.hit).slice(0, n).map((/** @type {{ t: string }} */ x) => x.t);
}

/** The API address that lists a category's picture files, with the same rights fields the search uses. @param {string} category @param {number} [perPage] */
export function commonsCategoryFilesUrl(category, perPage = 30) {
  return `https://commons.wikimedia.org/w/api.php?${new URLSearchParams({
    action: "query", format: "json", formatversion: "2", generator: "categorymembers", gcmtitle: category, gcmtype: "file", gcmlimit: String(perPage),
    prop: "imageinfo", iiprop: "url|size|mime|extmetadata", iiurlwidth: "1920",
    iiextmetadatafilter: "LicenseShortName|License|LicenseUrl|Artist|Credit|AttributionRequired|Restrictions|ImageDescription|ObjectName|Categories",
  })}`;
}

export { yearsOf };
