/**
 * Categories of the owner's Drive library (31 Dec 2026, owner's ask: "bridges together, bridge collapses together"). Every catalogued
 * file (engine/data/owner-library-catalog.json) gets one place in a two-level tree, read from the words our own eyes wrote for it:
 * the thing it shows (domain: bridge, dam, offshore rig ...) and what is happening to it (state: standing, being built, collapsed,
 * on fire, flooded, rescue, investigation). Plus its era (old photograph look or modern) and kind (picture or clip).
 * A film line gets a category the same way, so the engine can ask for "dam / failure" and take the best-graded files there, and can
 * refuse a file whose state contradicts the line (a burning rig under a calm line, a land site under a rig line).
 * Categories live in the platform's data only: nothing on Drive is moved or renamed. Pure (browser + Node).
 */

/** The things a picture can show, most specific first: the first that the words name wins. */
export const DOMAINS = Object.freeze([
  { id: "offshore", label: "Offshore rig and platform", bn: "সমুদ্রের রিগ ও প্ল্যাটফর্ম", words: /\b(oil rigs?|offshore|oil platforms?|drilling platforms?|(drilling )?rigs?\b[^.]{0,40}\b(sea|ocean|gulf|water)|platforms? (at|in|on) (the )?(sea|ocean|gulf)|semi-?submersible|derricks?|blowout preventers?)\b/i },
  { id: "bridge", label: "Bridge", bn: "সেতু", words: /\b(bridges?|suspension spans?|truss(es)?|girders?|overpass(es)?|viaducts?)\b/i },
  { id: "dam", label: "Dam, spillway and levee", bn: "বাঁধ, স্পিলওয়ে ও লেভি", words: /\b(dams?|spillways?|reservoirs?|levees?|embankments?|floodgates?|sluice|weirs?)\b/i },
  { id: "tunnel", label: "Tunnel and underground", bn: "টানেল ও মাটির নিচ", words: /\b(tunnels?|subway|underground passage|metro line|boring machine|tbm)\b/i },
  { id: "power", label: "Power plant and nuclear", bn: "বিদ্যুৎকেন্দ্র ও পারমাণবিক", words: /\b(nuclear|reactors?|power (plant|station)s?|cooling towers?|turbines?|substations?|transmission (lines|towers?))\b/i },
  { id: "industrial", label: "Refinery, factory and pipeline", bn: "রিফাইনারি, কারখানা ও পাইপলাইন", words: /\b(refiner(y|ies)|factor(y|ies)|chemical plants?|industrial|pipelines?|storage tanks?|gas tanks?|boilers?|warehouses?|mills?|smokestacks?|manufacturing|assembly line|gas (leak|lines?|mains?))\b/i },
  { id: "building", label: "Building, tower and hall", bn: "ভবন, টাওয়ার ও হল", words: /\b(buildings?|skyscrapers?|towers?|high-?rises?|hotels?|atrium|walkways?|apartments?|condominiums?|stadiums?|arenas?|malls?|roofs?|lobby|offices?|houses?|homes?|church|school)\b/i },
  { id: "rail", label: "Train and railway", bn: "ট্রেন ও রেলপথ", words: /\b(trains?|railways?|railroads?|rails?|locomotives?|tracks?|carriages?|freight cars?)\b/i },
  { id: "ship", label: "Ship and port", bn: "জাহাজ ও বন্দর", words: /\b(ships?|boats?|vessels?|tankers?|ferr(y|ies)|barges?|cargo|harbou?rs?|ports?|docks?|submarines?|submersibles?|rovs?)\b/i },
  { id: "air-space", label: "Aircraft and spaceflight", bn: "বিমান ও মহাকাশ", words: /\b(aircraft|airplanes?|aeroplanes?|planes?|jets?|airliners?|helicopters?|rockets?|space shuttles?|shuttles?|spacecraft|launch pad|astronauts?|cockpit|runways?|airports?|hangars?)\b/i },
  { id: "mine", label: "Mine and quarry", bn: "খনি ও কোয়ারি", words: /\b(mines?|mining|miners?|quarr(y|ies)|mineshaft|coal)\b/i },
  { id: "road", label: "Road and vehicles", bn: "রাস্তা ও গাড়ি", words: /\b(highways?|roads?|streets?|cars?|trucks?|traffic|vehicles?|intersections?)\b/i },
  { id: "construction", label: "Construction and mega-project", bn: "নির্মাণ ও মেগা প্রজেক্ট", words: /\b(construction|cranes?|scaffold\w*|excavators?|bulldozers?|concrete|steel beams?|rebar|foundations?|building site|work site|site)\b/i },
  { id: "drawing", label: "Drawing, map and diagram", bn: "নকশা, মানচিত্র ও ডায়াগ্রাম", words: /\b(diagrams?|blueprints?|schematics?|technical drawings?|cross-?sections?|maps?|charts?|illustration of|infographic)\b/i },
  { id: "people", label: "People: engineers, rescue, inquiry", bn: "মানুষ: প্রকৌশলী, উদ্ধার, তদন্ত", words: /\b(engineers?|workers?|divers?|crews?|firefighters?|rescuers?|responders?|investigators?|inspectors?|officials?|crowds?|people|men|women|team|courtroom|meeting)\b/i },
  { id: "nature", label: "River, sea and natural hazard", bn: "নদী, সমুদ্র ও প্রাকৃতিক দুর্যোগ", words: /\b(rivers?|riverbanks?|streams?|creeks?|waterfalls?|channels?|sea|ocean|waves?|coast\w*|lakes?|valley|mountains?|landscape|earthquakes?|storms?|hurricanes?|tornado\w*|volcan\w*|landslides?|forest)\b/i },
]);
/** Domains that are a structure: a file of one of these never stands under a line about another. */
export const STRUCTURE_DOMAINS = new Set(["offshore", "bridge", "dam", "tunnel", "power", "industrial", "building", "rail", "ship", "air-space", "mine"]);
export const OTHER = Object.freeze({ id: "other", label: "Other", bn: "অন্যান্য" });

/** What is happening, the strongest first. "standing" is the default: the thing as built, calm. */
export const STATES = Object.freeze([
  { id: "collapse", label: "collapse or failure", bn: "ভাঙা / ধস", harm: true, words: /\b(collaps\w*|fallen|broken|break\w*|wreck\w*|rubble|debris|ruins?|destroy\w*|damag\w*|fail\w*|breach\w*|crack\w*|sinking|sunk|sank|crashed|crash site|buckl\w*|torn|twisted|crumbl\w*|disaster|aftermath|slump\w*|erosion|erod\w*|wash(ed|es)? away|gave way|scour\w*|undermin\w*|seep\w*|leak\w*)\b/i },
  { id: "fire", label: "fire or explosion", bn: "আগুন / বিস্ফোরণ", harm: true, words: /\b(fires?|flames?|burn\w*|blaz\w*|explo\w+|blast|smoke|smoking|inferno|fireball)\b/i },
  { id: "flood", label: "flood or water rush", bn: "বন্যা / পানির তোড়", harm: true, words: /\b(flood\w*|inundat\w*|torrent\w*|deluge|overflow\w*|swept away)\b/i },
  { id: "rescue", label: "rescue and emergency", bn: "উদ্ধার ও জরুরি", words: /\b(rescu\w*|firefighters?|emergency|responders?|ambulances?|paramedics?|search(ing)? (for|through)|evacuat\w*)\b/i },
  { id: "investigation", label: "inquiry and engineers at work", bn: "তদন্ত ও প্রকৌশলীদের কাজ", words: /\b(investigat\w*|inspect\w*|examin\w*|analy[sz]\w*|reviewing|studying|blueprints?|plans?|courtroom|hearing|meeting|report|measur\w*|diagrams?|schematics?)\b/i },
  { id: "construction", label: "being built", bn: "নির্মাণ চলছে", words: /\b(under construction|construction|being built|building site|scaffold\w*|cranes?|assembl\w*|pouring|welding|install\w*|excavat\w*)\b/i },
]);
export const STANDING = Object.freeze({ id: "standing", label: "standing, as built", bn: "দাঁড়িয়ে / স্বাভাবিক", harm: false });

const OLD_LOOK = /\b(black[- ]and[- ]white|monochrome|sepia|vintage|old photograph|historic(al)? photo\w*|archival|grainy old|19th[- ]century|early 20th|1[89]\d\ds?|steam (engine|locomotive|ship)s?|horse[- ]drawn)\b/i;
const NEW_LOOK = /\b(modern|contemporary|present[- ]day|drones?|led|digital|computer|screens?|smartphones?|high-?vis\w*|reflective vests?|hard ?hats?|suv|2[01]\d\d)\b/i;

/** Where in the words a domain is first named (Infinity when it is not). @param {any} d @param {string} text */
const firstAt = (d, text) => { const m = d.words.exec(text); return m ? m.index : Infinity; };
/**
 * The thing the words are about. A drawing named at the start is a drawing whatever it shows ("A technical diagram of a dam");
 * otherwise the structure named first wins ("an airport ... with the control tower" is an airport, not a tower), then the general
 * things (construction, people, roads) and a bare landscape (nature) last. @param {string} text
 */
function domainOf(text) {
  if (!text) return null;
  const drawing = DOMAINS.find((d) => d.id === "drawing");
  if (firstAt(drawing, text) < 40) return drawing;
  // An offshore rig is the most specific structure: named anywhere, it is what the picture is about ("an industrial structure, likely an oil rig").
  if (DOMAINS[0].words.test(text)) return DOMAINS[0];
  const pick = (/** @type {any[]} */ list) => list.map((d) => ({ d, at: firstAt(d, text) })).filter((x) => x.at < Infinity).sort((a, b) => a.at - b.at)[0]?.d ?? null;
  return pick(DOMAINS.filter((d) => STRUCTURE_DOMAINS.has(d.id))) ?? pick(DOMAINS.filter((d) => !STRUCTURE_DOMAINS.has(d.id) && d.id !== "nature"))
    ?? pick(DOMAINS.filter((d) => d.id === "nature"));
}
const stateOf = (/** @type {string} */ text) => STATES.find((s) => s.words.test(text)) ?? STANDING;

/**
 * One catalogued file's place in the tree. Reads the eyes' caption first; the zero-shot subject only when the caption names nothing.
 * @param {{ caption?: string | null, subject?: string | null, type?: string, video?: boolean, seenState?: string | null }} f
 * @returns {{ category: string, domain: string, state: string, era: "old" | "modern" | "unknown", kind: "clip" | "picture" }}
 */
export function categorize(f) {
  const caption = String(f.caption ?? ""), subject = String(f.subject ?? "");
  // Like the state, the thing comes from the eyes' sentence when there is one: a riverbank the sentence names stays a riverbank even if
  // the zero-shot subject said "dam" (Oroville held-out pair, 31 Dec).
  const d = (caption ? domainOf(caption) : domainOf(subject)) ?? OTHER;
  // The state comes from the eyes' sentence only: the zero-shot subject ("dam failure") is too often wrong about what is happening.
  // The bigger eyes name it apart (seenState): their longer words mention debris or smoke that says nothing about the main thing.
  const s = [...STATES, STANDING].find((x) => x.id === f.seenState) ?? (caption ? stateOf(caption) : stateOf(subject));
  const era = OLD_LOOK.test(caption) ? "old" : NEW_LOOK.test(caption) ? "modern" : "unknown";
  const kind = f.type === "clip" || f.video ? "clip" : "picture";
  return { category: `${d.id}/${s.id}`, domain: d.id, state: s.id, era, kind };
}

/**
 * A film line's category: the thing it names (or, when it names none, the film topic's own structure) and what is happening in it.
 * A line in the present tense about how things are built stays "standing" even if it names a danger in passing.
 * @param {string} line @param {string} [topic] @returns {{ category: string, domain: string, state: string, named: boolean }}
 */
export function lineCategory(line, topic = "") {
  const own = domainOf(line), d = own ?? domainOf(topic) ?? OTHER;
  const s = stateOf(line);
  return { category: `${d.id}/${s.id}`, domain: d.id, state: s.id, named: Boolean(own) };
}

const HARM = new Set(STATES.filter((s) => s.harm).map((s) => s.id));

/**
 * May a file of this category stand under a line of that category?
 * - A file that shows harm (collapse, fire, flood) never goes under a calm line (blind pairs 26 Dec: harm under calm lines).
 * - A structure file never goes under a line about another structure (blind pairs 26 Dec: land sites under rig lines).
 * People, drawings, nature, roads and construction files keep the other checks (owner-choice) as before.
 * @param {{ domain: string, state: string, era?: string }} file @param {{ domain: string, state: string, named?: boolean }} line @param {{ oldFilm?: boolean }} [o]
 */
export function categoryFits(file, line, o = {}) {
  if (HARM.has(file.state) && !HARM.has(line.state)) return false;
  if (STRUCTURE_DOMAINS.has(file.domain) && STRUCTURE_DOMAINS.has(line.domain) && file.domain !== line.domain) return false;
  // A line that names its structure ("a survey crew on a brand new dam") gets that structure, or people, a drawing or work on a site:
  // never a bare landscape (Teton blind pair 26 Dec: a canyon waterfall under it).
  if (line.named && STRUCTURE_DOMAINS.has(line.domain) && (file.domain === "nature" || file.domain === "other")) return false;
  // ... nor a construction detail at rest (a retaining wall under "the face of the dam began to slump"); work going on may stay.
  if (line.named && STRUCTURE_DOMAINS.has(line.domain) && file.domain === "construction" && file.state === "standing") return false;
  // A film set before 1950 shows no vehicle that does not look old (Johnstown blind pair 27 Dec: a yellow modern train for 1889).
  if (o.oldFilm && VEHICLES.has(file.domain) && file.era !== "old") return false;
  return true;
}
const VEHICLES = new Set(["rail", "road", "air-space", "ship"]);

/** Same thing and same happening: such a file goes first among equals. @param {{ domain: string, state: string }} file @param {{ domain: string, state: string }} line */
export const categoryBonus = (file, line) => (file.domain === line.domain ? 0.01 : 0) + (file.state === line.state ? 0.01 : 0);

/** Every label of the tree, for the owner's sheet and the studio. */
export function categoryLabel(/** @type {string} */ id) {
  const [d, s] = id.split("/");
  const dom = DOMAINS.find((x) => x.id === d) ?? OTHER, st = STATES.find((x) => x.id === s) ?? STANDING;
  return { en: `${dom.label} / ${st.label}`, bn: `${dom.bn} / ${st.bn}` };
}

/**
 * The tree built from a catalog: for each category the usable files, best grade first (clips before pictures at equal grade).
 * @param {any} catalog engine/data/owner-library-catalog.json @param {{ folderCategory?: Record<string, string> }} [o]
 */
export function buildCategoryIndex(catalog, o = {}) {
  /** @type {Record<string, { label: string, bn: string, files: number, usable: number, clips: number, old: number, best: string[] }>} */
  const tree = {};
  /** @type {Record<string, any[]>} */ const pool = {};
  for (const f of catalog?.items ?? []) {
    if (!f.caption) continue;
    const c = categorize(f), niche = o.folderCategory?.[f.folder];
    const key = niche && niche !== "engineering" && niche !== "engineering-disasters" ? `${niche}/${c.category}` : c.category;
    const l = categoryLabel(c.category);
    const t = (tree[key] ??= { label: l.en, bn: l.bn, files: 0, usable: 0, clips: 0, old: 0, best: [] });
    t.files += 1;
    if (c.kind === "clip") t.clips += 1;
    if (c.era === "old") t.old += 1;
    if (f.usable && !f.duplicateOf) { t.usable += 1; (pool[key] ??= []).push({ id: f.id, g: (f.grade ?? 0) + (c.kind === "clip" ? 0.05 : 0) }); }
  }
  for (const [k, l] of Object.entries(pool)) tree[k].best = l.sort((a, b) => b.g - a.g).map((x) => x.id);
  return tree;
}

/**
 * The best files of one category, for any caller (a film, the studio, a niche pack).
 * @param {Record<string, any>} tree buildCategoryIndex's result @param {string} category e.g. "bridge/collapse" @param {{ max?: number, used?: Set<string> }} [o]
 */
export function bestInCategory(tree, category, o = {}) {
  const used = o.used ?? new Set();
  return (tree[category]?.best ?? []).filter((/** @type {string} */ id) => !used.has(id)).slice(0, o.max ?? 20);
}
