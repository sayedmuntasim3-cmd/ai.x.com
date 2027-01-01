/**
 * A stock picture of a structure of the film's own kind may not stand under a line about the film's structure. Pure (browser + Node).
 *
 * Teton film (voice 727, 25 Dec 2026): concrete dams with gates and dry reservoirs, from a stock library, stood under lines about Teton
 * Dam, an earth dam. A viewer takes them for Teton. A stock record can never show the named structure (its words are tags), so such a
 * picture stays only where the line speaks of such structures in general or names another one. In its place: a true picture of the film's
 * own bank that fits the line, else a drawing or a map (the caller's `draw`), else a quiet true picture from the bank.
 */
import { offeredTo } from "./bank-lines.mjs";
import { NO_REPEAT_SECONDS, fillMove, spokenOver, topicWords } from "./blank-shots.mjs";
import { wearRecord } from "./credit-chips.mjs";
import { NAMES_LIMIT, quietRank, sentencesOf, showingsOf } from "./named-people.mjs";
import { namedStructure } from "./picture-ladder.mjs";
import { STOCK_LIBRARY } from "./topic-banks.mjs";

/**
 * Kinds of built thing: `word` as the voice says it, `record` how a stock record's tags give one away. A reservoir, a spillway or a
 * power station of another dam reads as this dam just as the dam itself does.
 */
const FAMILIES = Object.freeze([
  { kind: "dam", word: "dam", record: /\b(?:dams?|spillways?|reservoirs?|hydro[- ]?(?:electric|power)\w*|weirs?|floodgates?|sluice(?:[- ]gates?)?|flood barrage)\b/i },
  { kind: "bridge", word: "(?:bridge|viaduct)", record: /\b(?:bridges?|viaducts?)\b/i },
  { kind: "rig", word: "(?:rig|drilling unit|offshore platform)", record: /\b(?:oil ?rigs?|rigs?|oil ?platforms?|offshore platforms?|drill(?:ing)? ?(?:ships?|platforms?|rigs?)|offshore drilling)\b/i },
  { kind: "tower", word: "(?:tower|skyscraper)", record: /\b(?:towers?(?! cranes?)|skyscrapers?|high[- ]?rises?(?: buildings?)?)\b/i },
  { kind: "tunnel", word: "tunnel", record: /\btunnels?\b/i },
  { kind: "levee", word: "(?:levee|dike)", record: /\b(?:levees?|dikes?|embankments?)\b/i },
  { kind: "canal", word: "(?:canal|aqueduct)", record: /\b(?:canals?|aqueducts?)\b/i },
]);
const count = (/** @type {string} */ text, /** @type {string} */ word) => (text.match(new RegExp(`\\b${word}s?\\b`, "gi")) ?? []).length;

/** A kind said this often is what a film with no structure in its name is about ("the rig" of Deepwater Horizon). */
const SAID_ENOUGH = 8;

/**
 * The structure the film is about: its family, and its own name when the narration gives one. Null for a film about none.
 * @param {string} narration @returns {{ family: typeof FAMILIES[number], name: string } | null}
 */
export function filmStructure(narration) {
  const text = String(narration ?? "");
  const built = String(namedStructure(text) ?? "");
  const named = FAMILIES.find((f) => new RegExp(`\\b${f.word}s?$`, "i").test(built));
  if (named) return { family: named, name: built.replace(/\s+\S+$/, "") };
  const most = FAMILIES.map((f) => ({ f, n: count(text, f.word) })).sort((a, b) => b.n - a.n)[0];
  return most && most.n >= SAID_ENOUGH ? { family: most.f, name: "" } : null;
}

export { STOCK_LIBRARY };
/** A shot whose picture is a stock library's. @param {any} v */
export const isStock = (v) => [v?.url, v?.sourcePageUrl, v?.licence].some((u) => STOCK_LIBRARY.test(String(u ?? "")));

const MATERIAL = /\b(earth(?:en|[- ]?fill(?:ed)?)?|embankment|rock[- ]?fill(?:ed)?|clay|concrete|masonry|arch|gravity|steel|suspension|wooden|stone)\b/i;
const materialOf = (/** @type {string} */ word) => (/^(?:earth|embankment|rock|clay)/i.test(word) ? "earth" : /^(?:concrete|arch|gravity)/i.test(word) ? "concrete" : word.toLowerCase());

/**
 * Does the line speak of such structures in general, or name another one? "Dams fail", "no other dam", "an earth dam is only as
 * watertight as its ground" and "Fontenelle Dam" do; "the dam", "they built a dam that depended on" and the film's own name do not.
 * @param {string} line @param {{ family: typeof FAMILIES[number], name: string }} own @param {string[]} others names of other such structures
 */
export function speaksOfOthers(line, own, others = []) {
  const w = own.family.word, text = String(line ?? "");
  if (others.some((n) => new RegExp(`\\b${n.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}\\b`).test(text))) return true;
  if (own.name && new RegExp(`\\b${own.name.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}\\b`, "i").test(text)) return false;
  return new RegExp(`\\b${w}s\\b`, "i").test(text)
    || new RegExp(`\\b(?:any|every|each|most|another|other|no) (?:[a-z-]+ ){0,2}${w}\\b`, "i").test(text)
    || new RegExp(`\\ban? (?:[a-z-]+ ){0,2}${w}(?:'s|’s| (?:is|must|can|cannot|should|needs|does|has to))\\b`, "i").test(text);
}

/** Other structures of the family the narration names ("Fontenelle Dam" in a Teton film). @param {string} narration @param {{ family: typeof FAMILIES[number], name: string }} own */
export function otherNames(narration, own) {
  const mine = new Set(own.name.toLowerCase().split(/\s+/).filter(Boolean));
  const re = new RegExp(`\\b((?:\\p{Lu}[\\p{L}'’.-]+ ){1,3})(?:${own.family.word})\\b`, "giu");
  const out = new Set();
  for (const m of String(narration ?? "").matchAll(re)) {
    const words = m[1].trim().split(/\s+/).filter((x) => /^\p{Lu}/u.test(x) && !/^(?:the|a|an|but|and|if|when|then|this|that|at|so|after|before|its|his|their|one|each|every|no|earth|concrete|new|old)$/i.test(x));
    if (words.length && !words.some((x) => mine.has(x.toLowerCase()))) out.add(words.join(" "));
  }
  return [...out];
}

/** A picture of what the failure left. Under a line about the years before, it tells the viewer something false. */
const AFTERMATH = /\b(?:wreck(?:ed|age)?|ruins?|remains?|flood(?:ed|waters?)?(?! (?:control|gates?))|debris|smashed|damaged|searchers?|rescue|relief camp|survivors|broken (?:timber|dam|bridge|houses?|concrete|deck|pieces?|end|face)|fragments?|last standing|still standing|sheared|standing (?:block|section|cent(?:er|re))|washed out|torn|twisted|breach(?:ed)?|after (?:the |its )?(?:failure|collapse|disaster|flood)|(?:what was|what is) left|carried (?:down|away)|tombstone)\b/i;
const AFTER_LINE = /\b(?:flood\w*|wreck\w*|ruins?|collaps\w*|fail(?:ed|ure)|broke\w*|swept|carried|mud|buried|dead|died|bod(?:y|ies)|killed|victims?|search\w*|destr\w*|disaster|sweep|tore|gone|inquest|inquir\w*|investigat\w*|commission|jury|verdict|blame\w*)\b/i;
/** A line told before the failure that still speaks of it ("it would be the second deadliest dam failure"). */
const FORETOLD = /\b(?:flood(?:ed|waters?)|the flood|wreck\w*|ruins?|collaps\w*|failed|failure|disaster|swept|killed|died|deadliest|bod(?:y|ies)|destroy\w*|breach\w*)\b/i;
/** The sentence in which the thing goes. */
const GOES = /\b(?:dam|reservoir|bridge|span|rig|tower|levee|well|gas|wall|roof|building|tunnel)\b[^.?]{0,40}\b(?:failed|collapsed|gave way|let go|broke (?:through|apart|in two)|had broken|exploded|blew up|burst)\b/i;
const NOT_YET = /\b(?:if|would|could|might|may|never|not|until|before)\b/i;
/** The opening tells the end first; the story proper starts after it. */
const OPENING = 90;

/**
 * When the thing fails in the story itself, after the opening has told it once; null for a film in which nothing is said to go.
 * @param {any[]} captions @returns {number | null}
 */
export function failsAt(captions) {
  const s = sentencesOf(captions ?? []);
  const from = Math.max(OPENING, Number(s.at(-1)?.end ?? 0) * 0.15);
  return s.find((x) => x.start >= from && GOES.test(x.text) && !NOT_YET.test(x.text))?.start ?? null;
}

/**
 * The film's own pictures of the wreckage standing in the part of the story before the failure, under a line that does not speak of it
 * (film 750: the broken dam while it is still being filled; film 752: the flood under a court case three years earlier).
 * @param {any[]} video @param {any[]} captions @returns {{ v: any, line: string }[]}
 */
export function tooEarly(video, captions) {
  const fails = failsAt(captions);
  if (fails === null) return [];
  return video.filter((v) => v?.type === "clip" && v.url && !v.owner && !v.locked && !isStock(v) && Number(v.start) >= OPENING && Number(v.end) <= fails && AFTERMATH.test(String(v.sourceTitle ?? "")))
    .map((v) => ({ v, line: spokenOver(captions, Number(v.start), Number(v.end)) })).filter((x) => !FORETOLD.test(x.line));
}

/** The work after an oil spill or a blowout: cleaning, booms, the caps and the ships that closed the well, the hearings. */
const RESPONSE = /\b(?:boom(?:s|ing)?|skimm\w+|clean-?up|cleaning|washing down|decon\w*|tar ?balls?|tarball|oiled|oily|slick|sheen|spill(?:ed)?|dispersant|corexit|containment|top hat|capping|sealing cap|static kill|relief well|litigation|hearing|recover(?:y|ed)|protect(?:ive)? (?:suits?|dunes?|the)|dunes?|response team|volunteers?|assessment|shoreline|air monitoring|open[- ]water oil burn|controlled burn|flar(?:e|es|ing)|q4000|discoverer[- ]enterprise|august \d+)\b/i;
/** A line that speaks of the oil in the sea and of what was done about it. */
const RESPONSE_LINE = /\b(?:crude|spill\w*|slick|oil (?:was|kept|poured|reached|spread|flowed|gushed|washed)|leak\w*|pour\w*|gush\w*|eighty-seven days|87 days|barrels|coast\w*|beach\w*|shore\w*|clean\w*|boom|cap|capped|capping|relief well|wildlife|pelicans?|fishermen|investigat\w*|court|trial|judge|fines?|settle\w*|companies involved)\b/i;
/**
 * Pictures of the clean-up under the part of the story when the thing still worked, or in an opening line that does not speak of it (film
 * 751: washing boots under "most of the easy oil on land had been found", the sealing cap under what a day of drilling cost).
 * @param {any[]} video @param {any[]} captions @returns {{ v: any, line: string }[]}
 */
export function responseEarly(video, captions) {
  const fails = failsAt(captions);
  if (fails === null) return [];
  return video.filter((v) => v?.type === "clip" && v.url && !v.owner && !v.locked && !isStock(v) && Number(v.end) <= fails && RESPONSE.test(String(v.sourceTitle ?? "").replace(/[_-]+/g, " ")))
    .map((v) => ({ v, line: spokenOver(captions, Number(v.start), Number(v.end)) })).filter((x) => !RESPONSE_LINE.test(x.line));
}

/** A view from space: no such picture existed in the years of an old story. */
const SPACE_VIEW = /\b(?:satellite|landsat|sentinel-?\d?|modis|aster|from space|iss\d+|international space station|earth observ\w+)\b/i;
/**
 * Today's view from space under a line about an old story (film 750: Los Angeles by satellite under "in the eighteen seventies, a small,
 * dusty town"). @param {any[]} video @param {any[]} captions @returns {{ v: any, line: string }[]}
 */
export function viewsOfToday(video, captions) {
  const decade = storyDecade(sentencesOf(captions ?? []).map((x) => x.text).join(" "));
  if (decade === null || decade >= OLD_STORY) return [];
  return video.filter((v) => v?.type === "clip" && v.url && !v.owner && !v.locked && SPACE_VIEW.test(`${v.sourceTitle ?? ""} ${String(v.sourcePageUrl ?? "").replace(/[_+]|%20/g, " ")}`))
    .map((v) => ({ v, line: spokenOver(captions, Number(v.start), Number(v.end)) })).filter((x) => !TODAY.test(x.line));
}

/** May this picture stand under this line, as to before and after? @param {any} e @param {string} line */
export const inItsTime = (e, line) => !AFTERMATH.test(String(e?.title ?? "")) || AFTER_LINE.test(line) || FLOOD_LINE.test(line);
/** The flood and its days after, as a line tells it and as a picture is titled. */
const FLOOD_LINE = /\b(?:flood\w*|swept|debris|battering|smashed|flaming|wreck\w*|choked|evacuat\w*|survivors?|rescue\w*|died|killed|bod(?:y|ies))\b/i;
const FLOOD_PICTURE = /\b(?:flood(?:ed|ing)?|wreck(?:ed|age)?|debris|smashed|rescue|relief camp|survivors)\b(?! (?:control|gates?|map|path))/i;
/** A whole newspaper page says nothing at a glance. */
const NEWSPAPER_PAGE = /^Image \d+ of /i;

const urlOf = (/** @type {any} */ e) => String(e?.url ?? e?.mediaUrl ?? "");
/** A view of the place itself, by the picture's title: the structure, its water, its valley. */
const PLACE = /\b(?:aerial|view|panorama|rivers?|canyons?|valleys?|lake|sea|bay|gulf|downstream|upstream|embankment|abutment|site)\b/i;
/** Not the place, whatever else its title says: a home, an office, the days after. */
const NOT_PLACE = /\b(?:house|home|office|family|claims?|residents?|volunteers?|planting|clean[- ]?up|trailers?|store|church|school|yard|garden)\b/i;
/** 0 the structure's own view, 1 another view of the place, -1 neither. @param {any} e @param {RegExp} built */
const placeRank = (e, built) => {
  const t = String(e?.title ?? "");
  if (quietRank(e) < 0 && !built.test(t)) return -1;
  return NOT_PLACE.test(t) ? -1 : built.test(t) ? 0 : PLACE.test(t) ? 1 : -1;
};
/** A photograph is on screen this often and returns this far apart where the bank has enough true ones (docs/research/YOUTUBE-RULES.md 6). */
const BEST = Object.freeze({ showings: 3, apart: 300 });
/** Even a last choice waits this long after the same picture. */
const JUST_LEFT = 90;
export const DECOR = ["text", "kinetic", "graphic", "split", "highlight", "counter", "chart", "style", "designFill", "smallDocument", "speed", "frame", "focus", "crop", "colour", "colourised", "eyes", "relevance", "bankLine", "mechFill", "backdrop", "punchIns", "detail", "spares", "author", "sourceTitle", "beat", "beats"];

const CREATURE = /\b(?:animals?|wildlife|mammals?|insects?|ants?|spiders?|arachnids?|arthropods?|bears?|birds?|dogs?|cats?|horses?|cows?|cattle|sheep|deer|fish|butterfl(?:y|ies)|bees?|snakes?|lizards?|frogs?)\b/i;
/** What a viewer dates at a glance: a tower crane under a line about 1926 is a picture of today. */
const MODERN = /\b(?:tower[- ]?cranes?|cranes?|excavators?(?: buckets?)?|dump trucks?|bulldozers?|construction sites?|earthmoving|demolition|skyscrapers?|highways?|wind turbines?|solar panels?|power plants?|container ships?|cityscapes?|traffic|green space)\b/i;
/** The subjects a stock picture may stand on without the line naming them: ground, water, weather, building work. */
const PLAIN_SUBJECT = /\b(?:water|rivers?|streams?|creeks?|rapids?|floods?|flooding|high[- ]water|rain\w*|storms?|clouds?|sky|fog|mist|ice|snow|winter|mountains?|canyons?|cliffs?|valleys?|hills?|deserts?|prairie|grassland|landscape|nature|farmland|fields?|forests?|trees?|rocks?|stones?|boulders?|soil|sand|mud|clay|earth|cracked|drought|dry|concrete|cement|brick|masonry|steel|iron|welding|pipes?|pipelines?|valves?|gauges?|construction|industrial|industry|excavators?|cranes?|drilling|machinery|dams?|reservoirs?|lakes?|spillways?|hydroelectric|bridges?|tunnels?|levees?|canals?|roads?|electricity|power|smoke|fire|flames?|explosion|seas?|oceans?|waves?|coast\w*|aerial|drone|underwater|oil|ships?|vessels?)\b/i;
/** What the first tags say the picture is of, whatever else is in it. */
const ODD = /\b(?:toilet|aquariums?|kayak\w*|rowing|rowers?|surf\w*|skiing|skiers?|motorcycl\w*|jets?|textiles?|yarn|toys?|food|cooking|wedding|yoga|sports?|sculptures?|statues?|carved|fountains?|monuments?|climate change|ducks?|mallards?|high[- ]rises?|parking lot)\b/i;

/** Before this year such machines and streets are not the story's. */
const OLD_STORY = 1960;
const TODAY = /\b(?:today|nowadays|modern|these days|this day|twenty (?:oh|ten|eleven|twelve|thirteen|fourteen|fifteen|sixteen|seventeen|eighteen|nineteen|twenty)|20[0-2]\d)\b/i;
const DECADES = ["twenty", "thirty", "forty", "fifty", "sixty", "seventy", "eighty", "ninety"];

/** The decade the narration names most, as a year; null when it names none. @param {string} narration */
export function storyDecade(narration) {
  /** @type {Map<number, number>} */ const n = new Map();
  const add = (/** @type {number} */ d) => n.set(d, (n.get(d) ?? 0) + 1);
  for (const m of String(narration ?? "").matchAll(/\b(1[89]|20)(\d)\d\b/g)) add(Number(m[1]) * 100 + Number(m[2]) * 10);
  for (const m of String(narration ?? "").toLowerCase().matchAll(/\b(eighteen|nineteen|twenty)[ -](oh|ten|eleven|twelve|(?:thir|four|fif|six|seven|eigh|nine)teen|twenty|thirty|forty|fifty|sixty|seventy|eighty|ninety)\b/g)) {
    // "twenty nineteen" is a year, "twenty thirty" hardly ever.
    const century = m[1] === "eighteen" ? 1800 : m[1] === "nineteen" ? 1900 : 2000, i = DECADES.indexOf(m[2]);
    add(century + (i >= 0 ? (i + 2) * 10 : m[2] === "oh" ? 0 : 10));
  }
  return [...n].sort((a, b) => b[1] - a[1] || a[0] - b[0])[0]?.[0] ?? null;
}

const VESSEL = /\b(?:tankers?|cargo|container|cruise|yachts?|sail(?:boats?|ing)|ferr(?:y|ies)|barges?|tugboats?)\b/i;
const AFLOAT = /\b(?:ships?|tankers?|boats?|vessels?|barges?|ferr(?:y|ies)|sail\w*|cargo|freighters?|tugs?|navigat\w*|port|harbou?r|crude|fleet)\b/i;

/**
 * Stock that shows what the line does not speak of: an animal nobody mentions (a brown bear under "the water was muddy", ants under
 * "concrete cracks": St. Francis film, voice 750), a subject of its own (a racing motorcycle under "gasoline storage tanks", an aquarium, a
 * roll of toilet paper: Teton film, voice 752), or today's machines and streets in a story of before 1960.
 * @param {string} record the stock record's tags @param {string} line @param {number | null} decade
 */
export function strangerStock(record, line, decade) {
  // The first tags name what the picture is of; the later ones its surroundings.
  const lead = String(record ?? "").split(",").slice(0, 4).join(",");
  const animal = CREATURE.exec(lead)?.[0]?.toLowerCase().replace(/s$/, "");
  if (animal && !new RegExp(`\\b${animal}s?\\b|\\banimals?\\b|\\bwildlife\\b`, "i").test(line)) return "animal";
  const odd = ODD.exec(lead)?.[0]?.toLowerCase();
  // A tanker is not "the sea" (film 751: under "senior managers had flown out to the rig").
  if (VESSEL.test(String(record ?? "").split(",").slice(0, 2).join(",")) && !AFLOAT.test(line)) return "subject";
  const said = new Set(topicWords(line));
  const named = topicWords(String(record ?? "").split(",").slice(0, 2).join(" ")).some((w) => said.has(w) || said.has(`${w}s`) || said.has(w.replace(/s$/, "")));
  if (odd && !topicWords(odd).some((w) => said.has(w) || said.has(`${w}s`))) return "subject";
  if (lead.trim() && !named && !PLAIN_SUBJECT.test(String(record ?? "").split(",").slice(0, 2).join(","))) return "subject";
  return decade !== null && decade < OLD_STORY && MODERN.test(lead) && !TODAY.test(line) ? "modern" : null;
}

/**
 * The shots showing a stock structure under the film's own lines. @param {any[]} video @param {any[]} captions
 * @returns {{ v: any, line: string }[]}
 */
export function stockStructureShots(video, captions) {
  const sentences = sentencesOf(captions ?? []);
  const narration = sentences.map((s) => s.text).join(" ");
  const own = filmStructure(narration), decade = storyDecade(narration);
  const others = own ? otherNames(narration, own) : [];
  return video.filter((v) => v?.type === "clip" && v.url && !v.owner && !v.locked && isStock(v)).map((v) => {
    // A sentence counts when the shot hears at least 0.4 s of it (less is the cut).
    const line = sentences.filter((s) => Math.min(Number(v.end), s.end) - Math.max(Number(v.start), s.start) >= 0.4).map((s) => s.text).join(" ") || spokenOver(captions, Number(v.start), Number(v.end));
    // The free eyes looked at it for this line and said no.
    if (v.eyes?.fits === false) return { v, line, keep: false };
    if (strangerStock(String(v.sourceTitle ?? ""), line, decade)) return { v, line, keep: false };
    if (!own || !own.family.record.test(`${v.sourceTitle ?? ""} ${v.title ?? ""}`)) return { v, line, keep: true };
    const asked = MATERIAL.exec(line)?.[1], shown = MATERIAL.exec(String(v.sourceTitle ?? ""))?.[1];
    const otherStuff = Boolean(asked && shown && materialOf(asked) !== materialOf(shown));
    return { v, line, keep: speaksOfOthers(line, own, others) && !otherStuff };
  }).filter((x) => !x.keep).map(({ v, line }) => ({ v, line }));
}

/** Film used for commentary with no licence of its own. Known by its record, or by the page of a film the bank borrowed. */
const BORROWED_RECORD = /\bquoted\b|borrowed footage|one-saturday-morning-1976/i;
export const isBorrowedShot = (/** @type {any} */ v) => [v?.licence, v?.licence?.licenseId, v?.sourcePageUrl].some((x) => typeof x === "string" && BORROWED_RECORD.test(x));
/** The most borrowed shots in one film (the owner's rule of 21 Dec; render/asset-rank/rerank.mjs BORROWED.max). */
export const BORROWED_MOST = 4;

/**
 * The borrowed shots over the cap. The pick keeps the cap, but later passes (a spare, a fill, the auto-fix) did not count: film 752 had
 * eight. The best fitting stay. @param {any[]} video @param {any[]} captions @param {number} [most] @returns {{ v: any, line: string }[]}
 */
export function overBorrowed(video, captions, most = BORROWED_MOST) {
  const all = video.filter((v) => v?.type === "clip" && v.url && isBorrowedShot(v));
  const best = [...all].sort((a, b) => Number(b.eyes?.fits === true) - Number(a.eyes?.fits === true) || (Number(b.relevance) || 0) - (Number(a.relevance) || 0) || Number(a.start) - Number(b.start)).slice(0, most);
  return all.filter((v) => !best.includes(v)).map((v) => ({ v, line: spokenOver(captions, Number(v.start), Number(v.end)) }));
}

/**
 * Take them off. In place; `draw(ids)` puts drawings or maps on the shots it can and returns their ids.
 * @param {any[]} video
 * @param {{ bank?: any[], clips?: any[], lines?: { start: number, end: number, options: { url: string }[] }[], captions?: any[], bad?: Set<string>, refuse?: (url: string) => boolean, accept?: (e: any) => boolean, draw?: (ids: string[]) => string[], only?: "borrowed" }} [o]
 * `only: "borrowed"` takes just the borrowed shots, every one of them (licensedFirst).
 * @returns {{ found: number, changed: { id: string, from: string, to: string, by: "film" | "line" | "words" | "drawing" | "quiet" | "beside" }[], left: string[] }}
 */
export function keepStockOffOwn(video, o = {}) {
  const own = (o.bank ?? []).filter((e) => {
    const url = urlOf(e);
    return url && !isStock(e) && !isBorrowedShot(e) && !e.elsewhere && !NEWSPAPER_PAGE.test(String(e.title ?? "")) && e.still !== false && e.document !== true && e.aiGenerated !== true && e.origin !== "owner-library" && !o.bad?.has(url) && !o.refuse?.(url) && (!o.accept || o.accept(e));
  });
  // With no bank there is nothing true to put there, and the film is left as it was.
  if (!own.length) return { found: 0, changed: [], left: [] };
  const fails = failsAt(o.captions ?? []);
  const decade = storyDecade(sentencesOf(o.captions ?? []).map((x) => x.text).join(" ")), old = decade !== null && decade < OLD_STORY;
  /** Before the failure only a line that speaks of it may show what it left; later, a line on what came after. */
  const timely = (/** @type {any} */ v, /** @type {any} */ e, /** @type {string} */ line) => !(fails !== null && Number(v.end) <= fails && RESPONSE.test(String(e?.title ?? "").replace(/[_-]+/g, " ")) && !RESPONSE_LINE.test(line)) && (fails !== null && Number(v.start) >= OPENING && Number(v.end) <= fails ? !AFTERMATH.test(String(e?.title ?? "")) || FORETOLD.test(line) : inItsTime(e, line));
  const seen = new Set();
  const wrong = (o.only === "borrowed" ? overBorrowed(video, o.captions ?? [], 0) : [...stockStructureShots(video, o.captions ?? []), ...overBorrowed(video, o.captions ?? []), ...tooEarly(video, o.captions ?? []), ...viewsOfToday(video, o.captions ?? []), ...responseEarly(video, o.captions ?? [])]).filter((x) => !seen.has(x.v) && seen.add(x.v)).sort((a, b) => Number(a.v.start) - Number(b.v.start));
  const said = sentencesOf(o.captions ?? []).map((x) => x.text).join(" ");
  const built = filmStructure(said)?.family.record ?? /\bdam\b/i;
  const by = new Map(own.map((e) => [urlOf(e), e]));
  const moves = video.filter((v) => v?.move).map((v) => v.move);
  const near = (/** @type {any} */ v, /** @type {string} */ url, /** @type {number} */ window) => video.some((x) => x !== v && x.url === url && Number(x.start) < Number(v.end) + window && Number(x.end) > Number(v.start) - window);
  const uses = (/** @type {string} */ url) => showingsOf(video, url);
  // A true picture a fourth time, or a minute later, is still better than another dam; never more often or sooner than that.
  const free = (/** @type {any} */ v, /** @type {any} */ e, /** @type {string} */ line) => e && timely(v, e, line) && !(old && SPACE_VIEW.test(String(e.title ?? "")) && !TODAY.test(line)) && uses(urlOf(e)) < NAMES_LIMIT.showings && !near(v, urlOf(e), NO_REPEAT_SECONDS) && offeredTo(e, "");
  /** 0 within the aim, 1 allowed. */
  const late = (/** @type {any} */ v, /** @type {any} */ e) => Number(uses(urlOf(e)) >= BEST.showings || near(v, urlOf(e), BEST.apart));
  /** @type {{ id: string, from: string, to: string, by: any }[]} */ const changed = [];
  const put = (/** @type {any} */ v, /** @type {any} */ e, /** @type {string} */ how) => {
    const from = String(v.url);
    for (const f of DECOR) delete v[f];
    const film = e.still === false;
    Object.assign(v, { type: "clip", shotType: film ? "archival-video" : "archival-photo", url: urlOf(e), sourceIn: 0, still: !film, motion: film ? "none" : "push", held: how === "beside" });
    wearRecord(v, e);
    if (film) { delete v.still; delete v.move; delete v.held; } else if (!v.move) fillMove(v, moves);
    changed.push({ id: String(v.id), from, to: urlOf(e), by: how });
  };
  const moving = (o.clips ?? []).filter((e) => urlOf(e) && !isBorrowedShot(e) && !o.bad?.has(urlOf(e)) && !o.refuse?.(urlOf(e)) && (!o.accept || o.accept(e)));
  /** How many of the films say a word: one that a quarter of them say ("Los Angeles", "flood") picks none. */
  /** @type {Map<string, number>} */ const heard = new Map();
  for (const e of moving) for (const w of new Set(topicWords(`${e.title ?? ""}`))) heard.set(w, (heard.get(w) ?? 0) + 1);
  const telling = (/** @type {any} */ e, /** @type {Set<string>} */ need) => topicWords(String(e.title ?? "")).some((w) => need.has(w) && (heard.get(w) ?? 0) <= Math.max(3, moving.length / 4));
  const fitting = (/** @type {any} */ v, /** @type {string} */ line) => {
    const a = Number(v.start), b = Number(v.end), need = new Set(topicWords(line));
    // The event's own film first, where its words meet the line's and it runs as long as the shot. No more often than a photograph.
    const filmed = moving.filter((e) => Number(e.seconds) >= b - a && free(v, e, line) && !late(v, e)).map((e) => ({ e, n: topicWords(`${e.title ?? ""} ${e.caption ?? ""}`).filter((w) => need.has(w)).length })).filter((x) => x.n > 1 || telling(x.e, need)).sort((x, y) => uses(urlOf(x.e)) - uses(urlOf(y.e)) || y.n - x.n)[0];
    if (filmed) return { e: filmed.e, how: "film" };
    const looked = (o.lines ?? []).filter((l) => Math.min(b, l.end) - Math.max(a, l.start) >= (b - a) / 2).flatMap((l) => l.options.map((x) => by.get(String(x.url)))).filter((e) => free(v, e, line) && !late(v, e));
    if (looked.length) return { e: looked.find((e) => !uses(urlOf(e))) ?? looked[0], how: "line" };
    const worded = own.map((e) => ({ e, n: topicWords(`${e.title ?? ""} ${e.caption ?? ""}`).filter((w) => need.has(w)).length })).filter((x) => x.n > 1 && free(v, x.e, line) && !late(v, x.e)).sort((x, y) => uses(urlOf(x.e)) - uses(urlOf(y.e)) || y.n - x.n);
    return worded.length ? { e: worded[0].e, how: "words" } : null;
  };
  /** @type {{ v: any, line: string }[]} */ const rest = [];
  for (const w of wrong) {
    const f = fitting(w.v, w.line);
    if (f) put(w.v, f.e, f.how);
    else rest.push(w);
  }
  const drawn = new Set(rest.length ? (o.draw?.(rest.map((w) => String(w.v.id))) ?? []).map(String) : []);
  /** @type {string[]} */ const left = [];
  for (const { v, line } of rest) {
    // The drawer replaces the shot's object in `video`, so it is looked up again.
    const now = video.find((x) => String(x.id) === String(v.id));
    if (drawn.has(String(v.id))) { changed.push({ id: String(v.id), from: String(v.url), to: String(now?.graphic?.template ?? (now?.map ? "map" : "drawing")), by: "drawing" }); continue; }
    // Canals choked with house trailers are not shown by men building the dam: under a line about the flood its own pictures come first.
    const flooded = FLOOD_LINE.test(line);
    // A quiet view of the place: within the aim first, then the least shown, the structure's own before the land around it.
    const quiet = own.filter((e) => free(now, e, line)).map((e) => ({ e, rank: flooded && FLOOD_PICTURE.test(String(e.title ?? "")) ? -0.5 : placeRank(e, built), n: uses(urlOf(e)), late: late(now, e) })).filter((x) => x.rank >= -0.5).sort((a, b) => (flooded ? a.rank - b.rank : 0) || a.late - b.late || a.n - b.n || a.rank - b.rank)[0];
    if (quiet) { put(now, quiet.e, "quiet"); continue; }
    // Few pictures of its own: the true one beside it stays on, within the hold limit.
    const i = video.indexOf(now);
    const beside = [-1, 1].map((d) => video[i + d]).find((d) => d?.type === "clip" && d.url && by.has(String(d.url)) && timely(now, by.get(String(d.url)), line) && Math.max(Number(d.end), Number(now.end)) - Math.min(Number(d.start), Number(now.start)) <= NAMES_LIMIT.hold);
    if (beside) put(now, by.get(String(beside.url)), "beside");
    else {
      // Ants under "concrete cracks" are worse than a true picture shown once too often, as long as it did not just leave the screen.
      const again = (isBorrowedShot(now) || strangerStock(String(now.sourceTitle ?? ""), line, storyDecade(said))) ? own.filter((e) => timely(now, e, line) && !NOT_PLACE.test(String(e.title ?? "")) && offeredTo(e, "") && !near(now, urlOf(e), JUST_LEFT)).sort((a, b) => uses(urlOf(a)) - uses(urlOf(b)) || placeRank(b, built) - placeRank(a, built))[0] : null;
      if (again) put(now, again, "quiet"); else left.push(String(now.id));
    }
  }
  return { found: wrong.length, changed, left };
}

/**
 * Licensed pictures first (owner's task, 31 Dec 2026: a clip with no licence must not cost the film its safety). Surfside run
 * 52985660615 showed a borrowed collapse video over "rust expanding inside the concrete" while the bank held public-domain
 * photographs of the event. Every borrowed shot gives way to the film's own licensed picture, film or drawing; it stays only
 * where the bank has nothing true and free for that moment. A licensed film also drops its borrowed spares, so a failed
 * download cannot bring one back. In place. The owner's 21 Dec allowance (BORROWED_MOST) is kept: the renderer skips this
 * step when ZUPONA_BORROWED=on.
 * @param {any[]} video @param {Parameters<typeof keepStockOffOwn>[1]} [o]
 * @returns {ReturnType<typeof keepStockOffOwn> & { spares: number }}
 */
export function licensedFirst(video, o = {}) {
  const done = keepStockOffOwn(video, { ...o, only: "borrowed" });
  let spares = 0;
  if ((o.bank ?? []).some((e) => urlOf(e) && !isStock(e) && !isBorrowedShot(e))) for (const v of video) {
    if (!v?.spares?.length) continue;
    const free = v.spares.filter((/** @type {any} */ s) => !isBorrowedShot(s));
    spares += v.spares.length - free.length;
    v.spares = free.length ? free : undefined;
  }
  return { ...done, spares };
}
