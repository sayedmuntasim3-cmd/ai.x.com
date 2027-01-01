// D1: a voiceover with no topic pack still gets a picture bank. The bank seed (what scripts/build-bank.mjs
// harvests) is made from the script's own named entities: the structure, the place, the year, the people and the
// company. Pure: text in, seed out. Never invents a fact, only names that the narration itself says.

import { focusSubject } from "./picture-ladder.mjs";
import { inDigits } from "./spoken-digits.mjs";

const STRUCTURE = "Bridge|Dam|Tower|Towers|Hotel|Walkway|Tunnel|Plant|Station|Refinery|Rig|Platform|Canal|Building|Mine|Reservoir|Stadium|Airport|Skyscraper|Shuttle|Reactor|Pipeline|Levee|Viaduct|Ship|Tanker|Train|Aqueduct|Highway|Mall|Arena|Roof|Spillway";
const COMMON = new Set("The A An And But In On At Of For It He She They We This That These Those Then When While After Before His Her Their Its As If So Now One Two Three Four Five Six What Who How Why There Here By With From To Not No Yes You I My Our Your Some Many Most All Each Every Only Just Even Still Also Once Yet Or Nor Both Either Neither Because Since Until Although Though However Meanwhile Finally Today Yesterday".split(" "));

/**
 * The KIND of thing a film is about, as plain engineering-picture searches. A subject with few free photos (Jeddah Tower: a bank of 16, Commons gave
 * ~55 and the topic wall refused 131 of 150) still has a whole kind: supertall construction, tower cranes, pile foundations, concrete cores. Each
 * kind is asked when the narration says one of its words at least twice; the kind's own words join `mustSay` so these pictures pass the wall (they
 * name no other place or event). Data, not code: add a kind by adding a line.
 */
/** @type {readonly { id: string, own?: boolean, instead?: string[], say: RegExp, must: string[], queries: string[] }[]} */
export const KINDS = Object.freeze([
  { id: "cooling-tower", own: true, instead: ["tower"], say: /\bcooling towers?\b/gi, must: ["cooling tower"], queries: ["cooling tower construction", "hyperboloid cooling tower power plant", "cooling tower concrete shell"] },
  { id: "waste-dam", own: true, instead: ["dam"], say: /\b(?:tailings?|slurry|sludge|coal[- ]waste|waste (?:bank|pile|dam)s?|gob piles?|slag heaps?|impoundments?)\b/gi, must: ["tailings", "coal waste", "slurry", "coal preparation", "coal tipple", "coal mine", "coal camp"], queries: ["coal slurry impoundment", "coal tipple", "coal preparation plant", "coal company town", "tailings dam"] },
  { id: "tower", say: /\b(skyscrapers?|supertall|towers?|high-rise)\b/gi, must: ["skyscraper", "supertall", "tower crane", "high-rise", "pile foundation", "concrete core"], queries: ["supertall skyscraper construction", "tower crane skyscraper", "pile foundation construction", "concrete core wall skyscraper", "skyscraper steel frame construction", "slipform concrete core"] },
  { id: "bridge", say: /\b(bridges?|suspension|viaduct)\b/gi, must: ["suspension bridge", "bridge construction", "bridge cable", "bridge pier", "caisson"], queries: ["suspension bridge cable spinning", "bridge construction steel truss", "bridge pier caisson foundation", "bridge anchorage concrete", "bridge deck construction"] },
  { id: "dam", say: /\b(dams?|spillway|reservoir|hydroelectric)\b/gi, must: ["dam construction", "spillway", "hydroelectric", "penstock", "concrete dam"], queries: ["concrete dam construction", "dam spillway flood", "hydroelectric powerhouse turbine", "dam construction cableway", "penstock pipeline"] },
  { id: "tunnel", say: /\b(tunnels?|tunnelling|boring)\b/gi, must: ["tunnel boring", "tunnel construction", "tunnel lining", "cut and cover"], queries: ["tunnel boring machine", "tunnel construction lining", "subway tunnel construction", "tunnel excavation miners"] },
  { id: "rail", say: /\b(railroads?|railways?|locomotives?|derail\w*)\b/gi, must: ["railroad", "railway", "locomotive", "derailment", "train wreck"], queries: ["railroad construction track laying", "locomotive steam railroad", "train derailment wreck", "railroad bridge trestle"] },
  { id: "offshore", say: /\b(offshore|oil rig|drilling|platform|tanker)\b/gi, must: ["offshore", "oil rig", "drilling", "oil platform", "tanker"], queries: ["offshore oil platform", "oil rig drilling", "oil tanker ship", "blowout preventer drilling"] },
  { id: "nuclear", say: /\b(reactors?|nuclear)\b/gi, must: ["nuclear reactor", "reactor", "cooling tower", "nuclear power plant"], queries: ["nuclear power plant", "reactor control room", "cooling tower power plant"] },
  { id: "ship", say: /\b(ships?|liner|steamship|shipwreck|hull)\b/gi, must: ["ocean liner", "ship hull", "shipyard", "shipwreck"], queries: ["ocean liner shipyard construction", "ship hull launching", "shipwreck underwater", "steamship deck"] },
]);

/** One special sort of the kind: shown only when the narration says it. A coal-waste dam has no penstock, a cooling tower no suspension cable. */
const SPECIAL = ["suspension", "caisson", "hydroelectric", "penstock", "concrete dam", "spillway", "slipform", "ocean liner", "steamship", "shipwreck", "underwater", "subway", "blowout preventer", "cut and cover"];

/** @param {string} t the narration @returns {{ queries: string[], must: string[] }} */
export function kindSearches(t) {
  /** @type {string[]} */ const queries = [];
  /** @type {string[]} */ const must = [];
  // A cooling tower is no skyscraper, and a pile of waste no masonry dam: the two-word name is read first and not counted again.
  let rest = t;
  /** @type {Set<string>} */ const replaced = new Set();
  for (const k of KINDS) {
    if (replaced.has(k.id)) continue;
    const hits = (rest.match(k.say) ?? []).length;
    if (k.own && hits) rest = rest.replace(k.say, " ");
    if (hits < 2) continue;
    for (const id of k.instead ?? []) replaced.add(id);
    queries.push(...k.queries); must.push(...k.must);
  }
  const low = t.toLowerCase();
  const unsaid = (/** @type {string} */ q) => SPECIAL.some((w) => q.includes(w) && !low.includes(w));
  return { queries: queries.filter((q) => !unsaid(q)), must: must.filter((m) => !unsaid(m)) };
}

const MONTHS = "January|February|March|April|May|June|July|August|September|October|November|December";
export const STATES = Object.freeze("Alabama|Alaska|Arizona|Arkansas|California|Colorado|Connecticut|Delaware|Florida|Georgia|Hawaii|Idaho|Illinois|Indiana|Iowa|Kansas|Kentucky|Louisiana|Maine|Maryland|Massachusetts|Michigan|Minnesota|Mississippi|Missouri|Montana|Nebraska|Nevada|New Hampshire|New Jersey|New Mexico|New York|North Carolina|North Dakota|Ohio|Oklahoma|Oregon|Pennsylvania|Rhode Island|South Carolina|South Dakota|Tennessee|Texas|Utah|Vermont|West Virginia|Virginia|Washington|Wisconsin|Wyoming".split("|"));
/** The state a narration is set in: the one it says most, the first on a tie. "Ohio River" is a river. @param {string} t */
function stateOf(t) {
  /** @type {Map<string, number>} */ const c = new Map();
  for (const m of t.matchAll(new RegExp(`\\b(${STATES.join("|")})\\b(?!\\s+(?:River|State|Avenue|Street|Steel|Department))`, "g"))) c.set(m[1], (c.get(m[1]) ?? 0) + 1);
  return [...c].sort((a, b) => b[1] - a[1])[0]?.[0] ?? "";
}

/** What happened, not where: the topic without these words is the name other things may share ("Buffalo Creek", "Willow Island"). */
const HAPPENED = /\b(?:the|disaster|collapses?|failures?|accident|explosion|fire|floods?|spill|crash|tragedy|incident|crisis|burst|breach|1[6-9]\d\d|20\d\d)\b/gi;
/** Words of a day, a start of a sentence or an office: never a search by themselves. */
const OFFICE = /\b(?:Bureau|Survey|Board|Administration|Department|Commission|Institute|Agency|Number|River|County|Law|Act)\b/;
const NO_SEARCH = /^(?:(?:Mon|Tues|Wednes|Thurs|Fri|Satur|Sun)day|Some|Number|Board|Investigators?|Standards|Federal|State|National|Company|Congress|American|Act|Report|Engineers?|Concrete)\b(?:\s+of)?$/;

/**
 * The film's own copy of a script-made seed: the names that are the story's, without the words for its kind of thing ("cooling tower"),
 * so that a record is trusted for naming this story and never for showing another one of its kind. Pure. @param {any} seed
 */
export function ownSeed(seed) {
  const generic = new Set(KINDS.flatMap((k) => k.must));
  return { id: seed.id, title: seed.title, aliases: seed.aliases ?? [], year: seed.year ?? "", place: seed.place ?? "", mustSay: (seed.mustSay ?? []).filter((/** @type {string} */ m) => !generic.has(m)), ...(seed.sharedName ? { sharedName: seed.sharedName } : {}) };
}

/** @param {string} s */
const slug = (s) => String(s).toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 60);

/**
 * The year of the event: one typed in the topic, else one said with a month (the day it happened), else the most said, else the first.
 * @param {string} t the narration with its numbers in digits @param {string} topic @param {string[]} said years, most said first
 */
function eventYear(t, topic, said) {
  const typed = /\b(1[89]\d\d|20[0-3]\d)\b/.exec(topic)?.[1];
  if (typed) return typed;
  const dated = [...t.matchAll(new RegExp(`\\b(?:${MONTHS})\\b[^.?!]{0,24}?\\b(1[89]\\d\\d|20[0-3]\\d)\\b`, "g"))].map((m) => m[1]);
  return dated[0] ?? said[0] ?? "";
}

/**
 * @param {string} text the narration @param {string} [topic] the creator's own words about the film, if any
 * @returns {{ id: string, title: string, aliases: string[], year: string, place: string, things: string[], mustSay: string[], sharedName?: { name: string, with: string[] }, auto: true, commonsCategories: string[], commonsQueries: string[], nasaQueries: string[], locQueries: string[], footageQueries: string[], entities: Record<string, string[]> } | null}
 */
export function autoBankSeed(text, topic = "") {
  // A script written for the voice says its numbers in words: "nineteen seventy-eight" gave a seed with no year, so no report was ever looked for.
  const t = inDigits(String(text ?? "")).replace(/\s+/g, " ").replace(/\b(1[89]|20),(\d\d)\b(?!,)/g, "$1$2");
  if (t.length < 80 && !topic) return null;
  /** @param {string[]} list */
  const top = (/** @type {string[]} */ list, /** @type {number} */ n) => { const c = new Map(); for (const x of list) c.set(x, (c.get(x) ?? 0) + 1); return [...c].sort((a, b) => b[1] - a[1] || b[0].length - a[0].length).slice(0, n).map((x) => x[0]); };
  const years = top((t.match(/\b(1[89]\d\d|20[0-3]\d)\b/g) ?? []), 3);
  const month = new RegExp(`^(?:${MONTHS})\\b`);
  // A name never runs over the end of its sentence ("West Virginia. The"); a dot inside one stays only after an initial or a title ("St. Francis").
  const WORD = "(?:(?:St|Ft|Mt|Dr|[A-Z])\\.|[A-Z][a-zA-Z'-]+)";
  const phrases = (t.match(new RegExp(`\\b${WORD}(?:\\s+(?:(?:of|de|the)\\s+)?${WORD}){0,4}`, "g")) ?? [])
    .map((p) => p.replace(/^(?:The|A|An|Above|Below|Near|Inside|Outside|Under|Over)\s+/, "").trim()).filter((p) => p && !COMMON.has(p) && !COMMON.has(p.split(" ")[0]) && !NO_SEARCH.test(p) && !month.test(p) && p.length > 3);
  const structRe = new RegExp(`\\b[A-Z][\\w'-]*(?:\\s+[A-Z][\\w'-]*){0,2}\\s+(?:${STRUCTURE})\\b|\\b(?:${STRUCTURE})\\s+of\\s+[A-Z][\\w'-]+(?:\\s+[A-Z][\\w'-]+)?`, "g");
  const structures = top((t.match(structRe) ?? []).map((x) => x.replace(/^(?:The|A|An)\s+/, "")).filter((x) => x.includes(" ")), 4);
  const company = top((t.match(/\b[A-Z][\w&-]*(?:\s+[A-Z][\w&-]*){0,2}\s+(?:Inc|Corp|Corporation|Company|Co|Engineers|Engineering|Associates|Construction|Steel|Authority|Department)\b\.?/g) ?? []), 3);
  const places = top([...t.matchAll(/\b(?:in|near|at|outside|across|above|of)\s+([A-Z][a-z]+(?:\s+[A-Z][a-z]+)?(?:,\s+[A-Z][a-z]+(?:\s+[A-Z][a-z]+)?)?)/g)].map((m) => m[1]).filter((p) => !COMMON.has(p.split(" ")[0]) && !month.test(p) && !NO_SEARCH.test(p) && !/^(?:Public|National|United)\b/.test(p)), 3);
  const people = top((t.match(/\b(?:Dr|Mr|Mrs|Engineer|Professor|Inspector|Captain|Governor|Mayor)\.?\s+[A-Z][a-z]+(?:\s+[A-Z][a-z]+)?/g) ?? []), 3);
  const named = top(phrases.filter((p) => !structures.includes(p)), 6);
  const title = String(topic || focusSubject(text) || structures[0] || named[0] || "").replace(/\s+/g, " ").trim();
  if (!title) return null;
  const id = slug(title);
  if (id.length < 3) return null;
  const aliases = [...new Set([title, ...structures, ...company, ...(topic ? [] : named.slice(0, 2))].map((a) => a.toLowerCase().replace(/[.,]+$/, "")).filter((a) => a.length > 3))].slice(0, 8);
  const state = stateOf(t);
  const spot = places.find((p) => p.includes(",")) ?? places.find((p) => p !== state) ?? places[0] ?? "";
  const place = !state || spot.includes(state) ? spot || state : spot && !spot.includes(",") ? `${spot}, ${state}` : state;
  const year = eventYear(t, topic, years);
  const kinds = kindSearches(t);
  // "Buffalo Creek" and "Willow Island" are also other places: such a name counts only beside the state, the year, the kind of structure
  // or another name the narration says. Worked out from the script, so a story nobody prepared refuses its namesakes too.
  const core = title.split(",")[0].replace(HAPPENED, " ").replace(/\s+/g, " ").trim();
  const length = core.split(" ").length, cut = core.toLowerCase() !== title.toLowerCase();
  const shared = length === 2 && cut && !new RegExp(`\\b(?:${STRUCTURE})$`, "i").test(core) ? core : "";
  // "Sunshine Skyway Bridge", "Teton Dam": a structure's whole name is its own, without the word for what happened.
  const whole = length > 1 && cut && !shared ? core.toLowerCase() : "";
  const beside = shared ? [...new Set([state, year, ...structures, ...company, ...places.flatMap((p) => p.split(/,\s*/)), ...kinds.must]
    .map((x) => x.toLowerCase()).filter((x) => x.length > 3 && !shared.toLowerCase().includes(x) && !x.includes(shared.toLowerCase())))].slice(0, 24) : [];
  const happened = (title.match(HAPPENED) ?? []).map((w) => w.toLowerCase()).find((w) => w !== "the" && !/\d/.test(w)) ?? "";
  const q = [title, ...(whole ? [core] : []), ...(shared ? [shared, `${shared} ${state}`, `${shared} ${year}`, ...kinds.must.slice(0, 1).map((m) => `${shared} ${m}`), ...(happened ? [`${shared} ${happened}`] : [])] : [...(place ? [`${title} ${place.split(",")[0]}`] : []), ...(year ? [`${title} ${year}`] : [])]),
    ...structures, ...company, ...people, ...named.filter((n) => n.includes(" ") && !STATES.includes(n) && !OFFICE.test(n)).slice(0, 3)];
  // The subject's own searches first (14 at most), then the kind-of-thing searches: a subject with few free photos still fills its bank.
  const commonsQueries = [...new Set([...q.map((x) => x.trim()).filter(Boolean).slice(0, 14), ...kinds.queries.slice(0, 14)])];
  return {
    id, title, aliases, year, place, auto: true,
    things: [...new Set([...structures, ...named.slice(0, 4)])].slice(0, 10),
    mustSay: [...new Set([...(whole ? [whole] : []), ...aliases.slice(0, 4), ...kinds.must])],
    ...(shared ? { sharedName: { name: shared.toLowerCase(), with: beside } } : {}),
    commonsCategories: [],
    commonsQueries,
    nasaQueries: [],
    locQueries: [...new Set([...(shared && state ? [`${shared} ${state}`] : []), title, ...(place ? [`${title} ${place.split(",")[0]}`] : [])])].slice(0, 3),
    footageQueries: structures.slice(0, 2).map((s) => `${s} archive`),
    entities: { structures, places, years, company, people, named },
  };
}
