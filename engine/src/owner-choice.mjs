/**
 * When is a library picture the right one for a line, and when is there none? Pure (browser + Node).
 *
 * The first choice (nearest CLIP vector, then our eyes' yes) lost its blind test on 23 Dec 2026: 17 better, 10 worse, because a small
 * model says yes to anything near: a fallen bridge under "600,000 people were driven from their homes", bridge piers under an earth dam.
 * So a picture is first given ONE thing it shows (zero-shot over THINGS, from the vectors already in the index), and it may stand under
 * a line only when the line's own words name that thing. Structures may also be the film's own (its topic names them). A picture of
 * destruction needs a line that speaks of it. A line about people lost or driven out gets no AI picture at all: it is a real record.
 */

/**
 * name: the zero-shot prompt ("a photo of <name>"); line: words that ask for it; own: the film's topic may stand for the line's words;
 * harm: it shows destruction, so the line must speak of destruction too.
 * @type {readonly { name: string, line: RegExp, own?: boolean, harm?: boolean }[]}
 */
export const THINGS = Object.freeze([
  { name: "an oil drilling rig at sea", line: /\b(rig|drill\w*|platform|derrick|offshore)\b/i, own: true },
  { name: "a ship or boat", line: /\b(ships?|boats?|vessels?|barges?|ferry|ferries|towboats?|tugboats?|steam(er|boat)s?)\b/i },
  { name: "a bridge", line: /\b(bridges?|span|girders?|piers?)\b/i, own: true },
  { name: "a dam", line: /\b(dams?|reservoir|spillway)\b/i, own: true },
  { name: "a river gate structure with floodgates", line: /\b(gates?|floodgates?|sill|spillway|control structure|locks?|weir)\b/i, own: true },
  { name: "a levee or earthen embankment", line: /\b(levees?|embankments?|dikes?|earth(en)? (wall|dam|bank))\b/i, own: true },
  { name: "a river landscape", line: /\b(rivers?|bayou|channel|delta|banks?|Mississippi|Atchafalaya|creek)\b/i, own: true },
  { name: "a flooded town", line: /\bflood\w*\b.*\b(town|city|streets?|homes?|houses?|village|farms?)\b|\b(town|city|streets?|homes?|houses?|village|farms?)\b.*\b(flood\w*|under ?water)\b/i, harm: true },
  { name: "the sea surface", line: /\b(sea|ocean|gulf|waves?|coast|waters?)\b/i, own: true },
  { name: "a collapsed building", line: /\b(building|tower|walkways?|roof|hotel)\b/i, harm: true },
  { name: "a tall building", line: /\b(skyscrapers?|towers?|high-?rise|building)\b/i },
  { name: "a hotel atrium with walkways", line: /\b(walkways?|atrium|lobby|hotel|skybridge)\b/i, own: true },
  { name: "an airplane", line: /\b(air(plane|craft|liner)s?|planes?|jets?|flight|cockpit)\b/i, own: true },
  { name: "a train or railway", line: /\b(trains?|rail(way|road)?s?|locomotives?|tracks)\b/i, own: true },
  { name: "a tunnel", line: /\b(tunnels?)\b/i, own: true },
  { name: "a rocket or spacecraft", line: /\b(rockets?|shuttle|spacecraft|launch\s?pad|orbit)\b/i, own: true },
  { name: "a nuclear power plant", line: /\b(nuclear|reactors?|power (plant|station))\b/i, own: true },
  { name: "an oil refinery or factory fire", line: /\b(fire|flames?|burn\w*|explo\w+|blast|ignit\w*)\b/i, harm: true },
  { name: "a pipeline", line: /\b(pipelines?|pipes?|riser)\b/i },
  { name: "a mine", line: /\b(mines?|miners?|mineshaft)\b/i, own: true },
  { name: "a volcano", line: /\b(volcan\w*|erupt\w*|lava)\b/i, own: true },
  { name: "a road or highway with cars", line: /\b(roads?|highways?|freeway|traffic|cars)\b/i },
  { name: "a city street", line: /\b(streets?|downtown|city|town)\b/i },
  { name: "a house interior", line: /\b(kitchens?|bedrooms?|living rooms?|inside (the|their) (house|home))\b/i },
  { name: "a control room with instruments", line: /\b(control room|console|gauges?|monitors?|instruments?|readings?|alarms?|displays?)\b/i },
  { name: "engineers looking at blueprints", line: /\b(blueprints?|drawings?|(engineers|designers?) (design|drew|draw|plan|study|calculat)\w*|design (team|office))\b/i },
  { name: "a technical diagram or drawing", line: /\b(diagrams?|schematics?|cross-section)\b/i },
  { name: "workers on a construction site", line: /\b(workers?|crews?|construct\w*|buil(t|ding|ders?)|concrete|poured|pouring|weld\w*|excavat\w*|laborers?|contractors?)\b/i },
  { name: "a crowd of people", line: /\b(crowds?|audience|guests|dancers|spectators|passengers)\b/i },
  { name: "a portrait of a person", line: /(?!)/ },
  { name: "an office meeting", line: /\b(meetings?|board|committee|managers?|executives?|office)\b/i },
  { name: "a courtroom or hearing", line: /\b(court\w*|hearings?|trial|testif\w*|congress|judge|lawsuits?)\b/i },
  { name: "a memorial with flowers", line: /\b(memorials?|monument|plaque)\b/i },
  { name: "a document or newspaper", line: /(?!)/ },
  { name: "machinery and pipes close up", line: /\b(machine\w*|pumps?|valves?|engines?|turbines?|blowout preventer|equipment|bolts?|gears?)\b/i },
  { name: "a forest or mountain landscape", line: /\b(forest|mountains?|valley|hills|canyon)\b/i },
  { name: "rescue workers in rubble", line: /\b(rescu\w+|rubble|debris|search(ed|ing)? (the|for)|firefighters?|survivors?)\b/i, harm: true },
  { name: "a map", line: /(?!)/ },
  { name: "a night sky", line: /\b(night sky|stars|moon)\b/i },
  { name: "a crack in concrete", line: /\b(cracks?|cracked|cracking|fractur\w*)\b/i, harm: true },
  { name: "underwater equipment on the sea floor", line: /\b(sea ?(floor|bed)|seabed|underwater|wellhead|beneath the (sea|water|waves)|bottom of the)\b/i, own: true },
  { name: "a helicopter", line: /\b(helicopters?|airlift\w*)\b/i },
  { name: "a car or truck", line: /\b(cars?|trucks?|vehicles?|drivers?)\b/i },
  { name: "a farm field", line: /\b(farm\w*|fields?|crops?|cotton|soybeans?|cattle)\b/i },
]);

export const THING_PROMPTS = Object.freeze(THINGS.map((t) => `a photo of ${t.name}`));
/** Below this share of the zero-shot vote the picture has no one clear subject, and none is claimed for it. */
export const THING_SURE = 0.5;

const HARM_LINE = /\b(collaps\w*|fail(s|ed|ure|ing)?|broke\w*|burst|breach\w*|flood\w*|fire|burn\w*|explo\w+|blast|sank|sink\w*|fell|falling|destroy\w*|wreck\w*|damag\w*|crack\w*|rubble|debris|disaster|swept|washed|crash\w*|rupture\w*|spill\w*|leak\w*|scour\w*|erod\w*|undermin\w*)\b/i;
/** A line that states what happened to real people or what it cost: only a real record may stand under it. */
const LOSS_LINE = /\b(killed|kills|died|dies|dead|deaths?|lives|victims?|injured|bod(y|ies)|drowned|missing|homeless|evacuat\w*|displaced|refugees?|driven from|lost their|families|widows?|funerals?|buried)\b|\b[\d,]{2,}\s+(people|men|women|children|workers|residents|homes|houses|families)\b|\b(hundreds|thousands|millions) of (people|homes|families|residents)\b/i;

/**
 * What our eyes name in a picture, and what a line must say before it may be shown. The one thing above is not enough: a river picture
 * with a bridge in it went under a river line of a film with no bridge. `seen` finds it in the eyes' description, `line` must allow it.
 * `own`: the film's topic may stand for the line (its own structure is in many of its pictures).
 */
export const SEEN = Object.freeze([
  { seen: /\b(bridges?)\b/i, line: /\bbridges?\b/i, own: true },
  { seen: /\b(skyscrapers?|high-?rise|buildings?|hotel|apartments?)\b/i, line: /\b(skyscrapers?|towers?|hotel|offices?|apartments?|city|town|buildings)\b/i, own: true },
  { seen: /\b(houses?|homes?|village|huts?|cabins?|town)\b/i, line: /\b(houses?|homes?|village|towns?|city)\b/i },
  { seen: /\b(dams?|reservoir)\b/i, line: /\b(dams?|reservoir|spillway)\b/i, own: true },
  { seen: /\b(rigs?|drilling platform|oil platform|derrick)\b/i, line: /\b(rigs?|platform|derrick|drill\w*)\b/i, own: true },
  { seen: /\b(wind turbines?|windmills?)\b/i, line: /\bwind (turbines?|farms?)\b/i, own: true },
  { seen: /\b(ships?|boats?|barges?|vessels?|submarines?)\b/i, line: /\b(ships?|boats?|barges?|vessels?|fleet|submarines?|rov)\b/i, own: true },
  { seen: /\b(pipelines?|pipes?)\b/i, line: /\b(pipelines?|pipes?|riser|drill)\b/i, own: true },
  { seen: /\b(trains?|rail(way|road)?|locomotives?)\b/i, line: /\b(trains?|rail\w*|locomotives?)\b/i, own: true },
  { seen: /\b(air(plane|craft)s?|planes?|jets?|helicopters?)\b/i, line: /\b(air(plane|craft)s?|planes?|jets?|flight|helicopters?)\b/i, own: true },
  { seen: /\b(rockets?|space(craft| shuttle))\b/i, line: /\b(rockets?|shuttle|spacecraft|launch)\b/i, own: true },
  { seen: /\b(roads?|highways?|cars?|trucks?)\b/i, line: /\b(roads?|highways?|traffic|cars?|trucks?|drivers?)\b/i },
  { seen: /\b(under construction|construction site|cranes?|scaffold\w*|excavation)\b/i, line: /\b(construct\w*|buil(t|ding|ders?)|workers?|crews?|repair\w*|poured|pouring|rebuil\w*)\b/i },
  { seen: /\b(mountains?|alpine|canyon|cliffs?|snow\w*|glacier|desert)\b/i, line: /\b(mountains?|canyon|cliffs?|snow\w*|glacier|desert|hills?)\b/i },
  { seen: /\b(oil spill|oil slick|spill(ed|ing)? oil)\b/i, line: /\b(spill\w*|slick|leak\w*)\b/i },
  { seen: /\b(fire|flames?|burning|smoke|explosion)\b/i, line: /\b(fire|flames?|burn\w*|smoke|explo\w+|blast|ignit\w*)\b/i },
  { seen: /\b(collaps\w*|fail(ure|ed)|damaged?|broken|wreck\w*|ruins?|ruined|rubble|debris|crack\w*|destroy\w*|dismantled|demoli\w*)\b/i, line: /\b(collaps\w*|fail\w*|damag\w*|broke\w*|breach\w*|wreck\w*|rubble|debris|crack\w*|destroy\w*|fell|gave way|burst|cav(e|ed|ing)|scour\w*|erod\w*)\b/i },
  { seen: /\b(flood\w*|submerged)\b/i, line: /\b(flood\w*|high water|overflow\w*|under ?water|rose|rising)\b/i },
  { seen: /\b(diagram|cross[- ]section|illustration of|map|newspaper|document|sign|text)\b/i, line: /(?!)/ },
]);

/** The question for the second look. */
// Asking about damage made it write "no damage, no vehicles", and every picture was then refused for the words it denied.
export const SEEN_QUESTION = "Describe what this picture shows in one short sentence.";
const DENIED = /\b(no|not|without)\b[^.;]*/gi;

/**
 * Yes/no questions on a picture that its film's own words decide: a river through mountains under a Louisiana line, a pump in a
 * concrete shaft under a line about a rig at sea. A "yes" to `refuseOn` (or a "no" to `needs`) drops the picture.
 * @param {string} topic @param {string[]} sentences @param {number} thing @param {string} [line]
 * @returns {{ ask: string, pass: "yes" | "no" }[]}
 */
export function settingQuestions(topic, sentences, thing, line = "") {
  /** @type {{ ask: string, pass: "yes" | "no" }[]} */ const out = [];
  const said = (/** @type {RegExp} */ r) => r.test(topic) || sentences.filter((s) => r.test(s)).length >= 3;
  if (!said(/\b(mountains?|canyon|cliffs?|hills?|valley|gorge)\b/i)) out.push({ ask: "Are there mountains or high hills in this picture? Answer with one word, Yes or No.", pass: "no" });
  if (said(/\b(offshore|oil rig|the rig|seabed|sea floor|at sea)\b/i) && AT_SEA_TOO.has(THINGS[thing]?.name ?? "")) out.push({ ask: "Is this picture taken on a ship, on a platform at sea, or under the sea? Answer with one word, Yes or No.", pass: "yes" });
  // The film's own kind of structure: an earthen dam is not a concrete one, a floating rig does not stand on legs (Teton, Deepwater blind pairs).
  if (said(/\b(earth(en)?|embankment|earthfill|earth-fill|rockfill)\b/i) && /dam|gate|tall building|tunnel/.test(THINGS[thing]?.name ?? "")) out.push({ ask: "Is the structure in this picture made of concrete or steel? Answer with one word, Yes or No.", pass: "no" });
  if (said(/\b(semi-?submersible|pontoons?|floating rig|floated|thrusters?)\b/i) && /rig|platform/.test(THINGS[thing]?.name ?? "")) out.push({ ask: "Does this platform stand on fixed steel legs that reach down into the water? Answer with one word, Yes or No.", pass: "no" });
  // Its description can be silent on the harm: an oil spill with dead fish was described as a mangrove, under "river scientists awake".
  if (!HARM_LINE.test(line)) out.push({ ask: "Does this picture show pollution, dead animals, or something destroyed? Answer with one word, Yes or No.", pass: "no" });
  // A film set before 1950 gets nothing from the modern world: a diesel train stood under an 1889 Johnstown line (blind pair, 27 Dec).
  if (filmYear(topic, sentences) < ERA_MODERN) {
    out.push({ ask: "Does this picture show modern vehicles or machines, such as diesel or electric trains, cars, trucks, aircraft, cranes or excavators? Answer with one word, Yes or No.", pass: "no" });
    out.push({ ask: "Do the people in this picture wear modern clothing, such as hard hats, high-visibility vests or jeans? Answer with one word, Yes or No.", pass: "no" });
  }
  return out;
}

/** Films set before this year get the era check. */
export const ERA_MODERN = 1950;
/**
 * The year the film is set in: the first year its topic names, else the middle of the years its sentences name (two at least).
 * Infinity when nothing says, so an undated film gets no era check. @param {string} topic @param {string[]} [sentences]
 */
export function filmYear(topic, sentences = []) {
  const years = (/** @type {string} */ t) => (String(t ?? "").match(/\b(1[7-9]\d\d|20[0-2]\d)\b/g) ?? []).map(Number);
  const own = years(topic);
  if (own.length) return own[0];
  const said = sentences.flatMap(years).sort((a, b) => a - b);
  return said.length >= 2 ? said[Math.floor(said.length / 2)] : Infinity;
}
/** Words in our own description that belong to the modern world only. */
export const MODERN_SEEN = /\b(diesel|electric train|high-speed|bullet train|cars?|trucks?|highway|motorway|airplanes?|aircraft|jets?|helicopters?|drones?|excavators?|bulldozers?|cranes?|computers?|laptops?|screens?|monitors?|smartphones?|phones?|hard hats?|helmets?|safety vests?|high-visibility|hi-vis|robotic|robots?|headlights?|neon|LED|satellite|containers?|plastic)\b/i;
/** Does our description show the modern world in a film set before 1950? @param {string} caption @param {string} topic @param {string[]} [sentences] */
export const modernInOldFilm = (caption, topic, sentences = []) => filmYear(topic, sentences) < ERA_MODERN && MODERN_SEEN.test(String(caption ?? ""));
const AT_SEA_TOO = new Set(["machinery and pipes close up", "a control room with instruments", "workers on a construction site", "a pipeline", "engineers looking at blueprints", "an office meeting"]);

/** Does everything our eyes name in the picture belong under this line? @param {string} description @param {string} line @param {string} [topic] */
export const seenFits = (description, line, topic = "") => Boolean(String(description ?? "").trim())
  && SEEN.every((r) => !r.seen.test(String(description).replace(DENIED, "")) || r.line.test(line) || (Boolean(r.own) && r.line.test(topic)));

/**
 * The structures this film is about: those its topic names, or that three of its sentences name. A film about a river that once says
 * "a building as heavy as this one" is not a film with skyscrapers.
 * @param {string} topic @param {string[]} sentences @returns {Set<number>}
 */
export function filmThings(topic, sentences) {
  const out = new Set();
  THINGS.forEach((t, i) => { if (!STRUCTURES.has(t.name) || t.line.test(topic) || sentences.filter((s) => t.line.test(s)).length >= 3) out.add(i); });
  return out;
}

const STRUCTURES = new Set(["an oil drilling rig at sea", "a bridge", "a dam", "a collapsed building", "a tall building", "a hotel atrium with walkways", "an airplane", "a train or railway", "a tunnel", "a rocket or spacecraft", "a nuclear power plant", "a mine", "a volcano"]);

/**
 * An AI picture stands for a general thing only: concrete, water, engineers at work. A line about the film's real event, people or
 * place gets none, whatever it shows: it names one (a capitalised word inside a sentence, anywhere in the script), dates it, speaks of
 * a real person ("he had tried") or points at the real structure ("the dam", "this valley"). And it tells what happened: a general
 * thing is said in the present ("Dams are built with drains"). All four wrong pictures of the St. Francis replay stood under past-tense
 * lines ("Workers on the aqueduct had complained...").
 * @param {string} line @param {ReadonlySet<string>} [names] from filmNames
 */
export function aboutTheReal(line, names = new Set()) {
  const t = String(line ?? "");
  // A line that opens on "It" points at the film's own structure ("It stands a short distance to the south"): Old River, 26 Dec.
  return /^\W*(it|its|it's)\b/i.test(t) || REAL_PERSON.test(t) || DATED.test(t) || REAL_PLACE.test(t) || PAST.test(t.replace(PRESENT_PASSIVE, "$1")) || (t.match(/\b[A-Z][a-z]{2,}/g) ?? []).some((w) => names.has(w));
}
const PRESENT_PASSIVE = /\b(is|are|be|being|get|gets)\s+(\w+ed|built|made|held|put|left|found|sent|broken|driven|set)\b/gi;
const PAST = /\b(was|were|had|did|came|went|gave|took|told|saw|said|began|stood|fell|rose|wrote|held|got|sent|knew|felt|broke|built|made|left|ran|found|put|brought|thought|became|could|would|\w+[^e\s]ed)\b/i;
const REAL_PERSON = /\b(he|she|him|his|her|hers|himself|herself|my|we|our)\b/i;
const DATED = /\b(1[789]\d\d|20\d\d|January|February|March \d|April|June|July|August|September|October|November|December|nineteen|eighteen hundred|that (day|night|morning|evening)|midnight)\b/i;
const REAL_PLACE = /\b(the|this|that|its|their)\s+(\w+\s+)?(dam|reservoir|valley|canyon|town|city|bridge|rig|well|river|structure|disaster|flood|collapse|failure)\b/i;

/** The proper names of a script: words with a capital that do not start a sentence. @param {string[]} sentences @returns {Set<string>} */
export function filmNames(sentences) {
  const out = new Set();
  for (const s of sentences ?? []) for (const m of String(s).matchAll(/(?<=[a-z0-9,;:] )[A-Z][a-z]{2,}/g)) out.add(m[0]);
  return out;
}

/** @param {string} line */
export const isLossLine = (line) => LOSS_LINE.test(String(line ?? ""));

const dot = (/** @type {ArrayLike<number>} */ a, /** @type {ArrayLike<number>} */ b) => { let n = 0; for (let k = 0; k < a.length; k += 1) n += a[k] * b[k]; return n; };

/** What a picture shows, or -1 when no one thing is clear. @param {ArrayLike<number>} vector @param {ArrayLike<number>[]} things vectors of THING_PROMPTS */
export function thingOf(vector, things) {
  const s = things.map((t) => 100 * dot(vector, t));
  const max = Math.max(...s);
  const sum = s.reduce((n, x) => n + Math.exp(x - max), 0);
  return 1 / sum >= THING_SURE ? s.indexOf(max) : -1;
}

/**
 * May a picture showing THINGS[thing] stand under this line of this film? A picture with no clear subject may not.
 * @param {number} thing @param {string} line @param {string} [topic]
 */
export function thingFits(thing, line, topic = "") {
  const t = THINGS[thing];
  if (!t) return false;
  if (t.harm && !HARM_LINE.test(line)) return false;
  if (t.line.test(line)) return true;
  // The film's own structure may stand under a line that speaks of it without naming it ("it holds back the river").
  return Boolean(t.own) && t.line.test(topic) && /\b(it|its|the structure|this structure)\b/i.test(line);
}
