/**
 * The Director pass of a voiceover film (TRANSFORMATION.md §3.2): a beat sheet before any picture is chosen.
 * Roster roles made real here (engine/src/agent-roster.mjs):
 * - Visual Director: visual intent per beat, evidence (R2) or illustration (R3), and missing visual beats;
 * - Emotional Arc: the emotion and the viewer goal (understand / feel) of every beat;
 * - the film's world (country, city, era, money, people), so no shot shows the wrong place or time.
 * A free brain (any model; nothing assumes Claude) may write the beats. Code fixes the vocabulary, makes the
 * beats tile the voice's scenes, takes times and words from the voice, and repairs the world in every beat:
 * the voice's country and city, rupees when the voice says rupees, the voice's people, the voice's era, and
 * never a generic stock picture (Boss, 21 Nov 2026: abstract film strips, random foreigners, the Amazon for India).
 */
import { opensLoop } from "./open-loops.mjs";
import { inDigits } from "./spoken-digits.mjs";
import { msg } from "./messages.mjs";
import { barBrief } from "./reference-bar.mjs";
import { roleCraft } from "./role-craft.mjs";
import { brainBatches, nounsAfterDeterminers, runFitting, wordsPlan } from "./voice-visuals.mjs";
import { parseSceneLines, toSeconds } from "./scene-lines.mjs";
import { checkVoiceChapter, restoreVoiceFields } from "./voice-scenes.mjs";
import { EDIT_LIMITS, editInstruction, editSheet, editStats, longHolds, uncoveredHolds, validateEditPlan } from "./edit-director.mjs";
import { buildTimeline } from "./timeline.mjs";

/** @typedef {import("./voice-scenes.mjs").VoiceScene} VoiceScene */
/** @typedef {import("./film-run.mjs").Model} Model */
/** @typedef {ReturnType<typeof import("./voice-understand.mjs").voiceStructure>} Structure */

export const BEAT_GOALS = Object.freeze(["understand", "feel"]);
export const BEAT_EMOTIONS = Object.freeze(["curiosity", "tension", "wonder", "pride", "sorrow", "hope", "fear", "triumph", "calm", "surprise", "struggle", "warmth"]);

/** Countries a voice names often, with their cities, people and money. More can be added; nothing else is assumed. */
export const WORLDS = Object.freeze([
  { country: "India", demonym: "Indian", currency: "rupees", money: /\b(?:rupees?|rs\.?|inr|crores?|lakhs?)\b|₹/i, cities: ["Bengaluru", "Bangalore", "Mumbai", "Bombay", "Delhi", "New Delhi", "Chennai", "Madras", "Kolkata", "Calcutta", "Hyderabad", "Pune", "Mysuru", "Mysore", "Kochi", "Ahmedabad", "Jaipur"], words: /\b(?:india|indian|karnataka|kerala|tamil nadu|maharashtra|kannada|hindi)\b/i },
  { country: "Bangladesh", demonym: "Bangladeshi", currency: "taka", money: /\b(?:taka|tk\.?|bdt)\b|৳/i, cities: ["Dhaka", "Chittagong", "Chattogram", "Sylhet", "Khulna", "Rajshahi"], words: /\b(?:bangladesh|bangladeshi|bengali|bangla)\b/i },
  { country: "Pakistan", demonym: "Pakistani", currency: "rupees", money: /\b(?:pkr)\b/i, cities: ["Karachi", "Lahore", "Islamabad"], words: /\b(?:pakistan|pakistani|urdu)\b/i },
  { country: "United States", demonym: "American", currency: "dollars", money: /\b(?:dollars?|usd)\b|\$/i, cities: ["New York", "Los Angeles", "Chicago", "San Francisco", "Washington", "Boston", "Houston", "Gulf of Mexico", "Louisiana", "Texas", "Alaska", "Prince William Sound"], words: /\b(?:america|american|united states|usa)\b/i },
  { country: "United Kingdom", demonym: "British", currency: "pounds", money: /\b(?:pounds? sterling|gbp)\b|£/i, cities: ["London", "Manchester", "Birmingham", "Edinburgh"], words: /\b(?:britain|british|england|english|united kingdom)\b/i },
  { country: "United Arab Emirates", demonym: "Emirati", currency: "dirhams", money: /\b(?:dirhams?|aed)\b/i, cities: ["Dubai", "Abu Dhabi", "Sharjah"], words: /\b(?:emirates|emirati|uae)\b/i },
  { country: "Brazil", demonym: "Brazilian", currency: "reais", money: /\b(?:reais|brl)\b|R\$/i, cities: ["Rio de Janeiro", "São Paulo", "Manaus"], words: /\b(?:brazil|brazilian|amazon)\b/i },
]);

/** Pictures every free archive returns for any word, which tell the viewer nothing: never a beat's visual. */
const GENERIC = /\b(?:abstract|film[- ]?strips?|filmstrips?|bokeh|particles?|light leaks?|generic|random|stock (?:footage|image|photo)s?|background (?:texture|loop)|gradient|placeholder|lens flare|motion background|blurry)\b/gi;
/** Words that mean a person is on screen: a person must be one of the voice's people. */
const PERSON = /\b(?:people|person|man|men|woman|women|boy|girl|child|children|crowd|family|mother|father|son|daughter|wife|husband|cook|workers?|barbers?|customers?|drivers?|businessman|entrepreneur|portrait|faces?)\b/i;
/** Dollar words, refused in a rupee (or taka) world unless the voice itself says dollars in that beat. */
const DOLLAR = /\$\s?\d|\b(?:dollars?|usd|bucks)\b/i;
const DOLLARS = new RegExp(DOLLAR.source, "gi");

const EMOTION_WORDS = /** @type {[string, RegExp][]} */ ([
  ["sorrow", /\b(?:died|death|lost|loss|grief|cried|tears|funeral|orphan|passed away)\b/i],
  ["struggle", /\b(?:poor|poverty|hunger|hungry|debt|struggled?|hard(?:ship)?|nothing|school ?fees|could not afford|worked? (?:day and night|nights))\b/i],
  ["fear", /\b(?:afraid|fear|danger|threat|risk|warned)\b/i],
  ["tension", /\b(?:but|until|suddenly|then one day|problem|crisis|refused|fight|against)\b/i],
  ["triumph", /\b(?:won|success|successful|millionaire|billionaire|richest|fleet|empire|crore|famous|record)\b/i],
  ["pride", /\b(?:proud|honou?r|respect|legacy|own (?:company|business))\b/i],
  ["hope", /\b(?:dream|hope|chance|opportunity|decided|started|began|first)\b/i],
  ["wonder", /\b(?:imagine|incredible|amazing|rolls[- ]royce|luxury|mercedes|bmw)\b/i],
  ["warmth", /\b(?:mother|father|family|wife|children|friend|helped)\b/i],
]);

const GENRE_LANGUAGE = /** @type {Record<string, string>} */ ({
  biography: "a life told in its real places: street level in the person's own city and era, the work done with the hands, archive photos of the time, the named person only as themselves, objects that carry the story (a tool, a car, a ledger)",
  business: "money made visible: the real city's markets and offices, counters and ledgers in the local currency, the product itself, maps of growth",
  history: "evidence first: archive photos, documents and maps of the real place and year; reconstructions only labelled as such",
  documentary: "the real place and time the voice names, evidence before illustration, one clear subject per shot",
});

/** "(2)" inside a subject or card text would read as a shot number on the SHOTS line: the digits stay, the brackets go. */
const noShotMarks = (/** @type {string} */ t) => String(t).replace(/\(\s*(\d+)\s*\)/g, "$1");
const key = (/** @type {string} */ s) => s.toLowerCase().normalize("NFKC").replace(/[^\p{L}\p{N}]+/gu, "");
const r3 = (/** @type {number} */ n) => Math.round(n * 1000) / 1000;
const decade = (/** @type {number} */ y) => `${Math.floor(y / 10) * 10}s`;
const yearsIn = (/** @type {string} */ t) => [...t.matchAll(/\b(1[89]\d\d|20[0-4]\d)\b/g)].map((m) => Number(m[1]));
const eraOf = (/** @type {number[]} */ ys) => { if (!ys.length) return ""; const a = Math.min(...ys), b = Math.max(...ys); return decade(a) === decade(b) ? decade(a) : `${decade(a)}–${decade(b)}`; };
const cityIn = (/** @type {string} */ t, /** @type {readonly string[]} */ cities) => cities.find((c) => new RegExp(`\\b${c}\\b`, "i").test(t)) ?? "";

/**
 * The film's world, from the voice's own words and the creator's topic: country, city, era, money, people.
 * The country is the one whose names, cities and money the voice says most; nothing is guessed when none is said.
 * @param {{ scenes: VoiceScene[], topic?: string }} o
 */
export function filmWorld(o) {
  const text = (o.topic ?? "") + " " + o.scenes.map((s) => s.narration).join(" ");
  const scored = WORLDS.map((w) => {
    const n = (/** @type {RegExp} */ re) => (text.match(new RegExp(re.source, "gi")) ?? []).length;
    return { w, n: n(w.words) + n(w.money) * 2 + w.cities.reduce((acc, c) => acc + n(new RegExp(`\\b${c}\\b`)) * 2, 0) };
  }).sort((a, b) => b.n - a.n);
  const top = scored[0]?.n ? scored[0].w : null;
  const cityCount = new Map();
  for (const c of top?.cities ?? []) { const n = (text.match(new RegExp(`\\b${c}\\b(?!\\s+State\\b)`, "gi")) ?? []).length; if (n) cityCount.set(c === "Bangalore" ? "Bengaluru" : c, (cityCount.get(c === "Bangalore" ? "Bengaluru" : c) ?? 0) + n); }
  // The creator's topic outweighs one mention: a place in the topic counts 5 more times, so "Deepwater Horizon
  // ... Gulf of Mexico" beats the one city where the hearings sat. The most-said place wins; a gulf or sea is a place.
  for (const [c] of cityCount) if (o.topic && new RegExp(`\\b${c}\\b`, "i").test(o.topic)) cityCount.set(c, (cityCount.get(c) ?? 0) + 5);
  const city = [...cityCount.entries()].sort((a, b) => b[1] - a[1])[0]?.[0] ?? "";
  // The money the voice says wins over the country's (a Bengaluru story told in dollars keeps dollars).
  const said = WORLDS.map((w) => ({ c: w.currency, n: (text.match(new RegExp(w.money.source, "gi")) ?? []).length })).sort((a, b) => b.n - a.n)[0];
  const currency = said?.n ? said.c : top?.currency ?? "";
  return { country: top?.country ?? "", city, demonym: top?.demonym ?? "", currency, era: eraOf(yearsIn(text)), cities: top?.cities ?? [] };
}

/** @typedef {ReturnType<typeof filmWorld>} World */

/** A film about a thing people built is never a life story, however often it names a river or an engineer. */
const BUILT_THING = /\b(?:dam|bridge|tunnel|canal|reactor|plant|tower|building|levee|spillway|river|flood|collapse|disaster|explosion|failure|spill|rig|ship|pipeline|highway|railway|walkway|skywalk|structure|mine|levees|dams|bridges)\b/i;

/** biography | business | history | documentary, from the topic and the voice's words. @param {World} world @param {Structure | null} structure @param {string} topic */
export function filmGenre(world, structure, topic = "") {
  const t = topic.toLowerCase();
  const words = new Set((structure?.topicWords ?? []).map((x) => x.word.toLowerCase()));
  // A life story says so: in its title, or a named person with a childhood or a life in it. Any name said three times
  // ("Mississippi", "Low Sill") used to make a disaster film a biography.
  const person = (structure?.entities ?? []).some((e) => !e.place && e.n >= 3);
  const lived = (structure?.topicWords ?? []).some((x) => /^(?:born|childhood|grew|biography|married)$/i.test(x.word));
  if (!BUILT_THING.test(t) && (/\bfrom\b.+\bto\b|\blife\b|\bstory of\b|\bbiograph/.test(t) || (person && lived))) return "biography";
  if (["company", "business", "money", "market", "crore", "profit", "billion"].some((w) => words.has(w) || t.includes(w))) return "business";
  if (/\b1[5-9]\d\d\b|\bwar\b|\bempire\b|\bhistory\b/.test(t) || world.era.startsWith("18")) return "history";
  return "documentary";
}

/** The brain's instructions. Short: the rules that matter are enforced in code. */
export const DIRECTOR_SYSTEM = [
  "You are the director of a documentary whose voiceover is already recorded. Before any picture is chosen you write the beat sheet.",
  "You get the film's world and one line per scene: SCxxxx | start-end | the words spoken.",
  "Group consecutive scenes into beats (a beat is one idea, usually 1 to 3 scenes). Cover every scene once, in order.",
  "Answer one line per beat, nothing else:",
  "BEAT | SC0001-SC0002 | GOAL: understand or feel | EMOTION: one of " + BEAT_EMOTIONS.join(", ") + " | REVEAL: the fact, number or name the viewer learns here, or none | RUNG: R2 (real evidence: a named person, place, document or date) or R3 (illustration) | VISUAL: what the viewer sees, concrete | PLACE: city, country | ERA: decade or years | PEOPLE: who is on screen",
  "The world is fixed: show its country and city, its money, its people and its era. Never another country, another currency, a generic abstract background, a film strip, or random people.",
  "Never invent facts the voice does not say.",
  barBrief(),
].join("\n");

/** The world line that opens every director call (shared with the role eval, tools/role-eval). @param {World} world @param {string} genre @param {string} [topic] */
export function directorBrief(world, genre, topic = "") {
  return `World: ${world.city ? world.city + ", " : ""}${world.country || "as the voice says"}; era ${world.era || "as the voice says"}; money in ${world.currency || "the voice's currency"}; people: ${world.demonym || "as the voice says"}. Genre: ${genre}. Visual language: ${GENRE_LANGUAGE[genre]}.` + (topic ? ` The film is about: ${topic}.` : "");
}

/**
 * Director instructions v2 (role training, 10 Dec 2026): the beat sheet a top engineering-documentary team would
 * hand an editor. Same output line as v1 (parseBeatLine reads both); stricter fields, the niche's grammar, two
 * worked examples (from films NOT in the eval set) and what to do when the voice is vague. v1 stays above and
 * stays in the file; v2 is the default after tools/role-eval measured it higher (see directorSystem).
 */
export const DIRECTOR_SYSTEM_V2 = [
  "You are the director of an English engineering-disaster documentary for a US audience. The voiceover is already recorded and is final. Before any picture is chosen you hand the picture editor a beat sheet, the way the best teams on YouTube do: every beat says what the viewer must understand or feel, the one fact that lands, and the exact thing on screen.",
  "INPUT: the film's world, then one line per scene: SCxxxx | start-end | the words spoken. Cover every scene exactly once, in order, with no gap and no overlap. A beat is one idea: 1 to 3 scenes (never more than 3).",
  "OUTPUT: one line per beat and NOTHING else (no heading, no comment, no blank lines, no markdown). The line, with these exact field names, in this order, separated by ' | ':",
  "BEAT | SC0001-SC0002 | GOAL: understand | EMOTION: tension | REVEAL: the fact, number or name | RUNG: R2 | VISUAL: what is on screen | PLACE: city, country | ERA: 1981 | PEOPLE: who is on screen or none",
  "FIELD RULES (a line that breaks one is repaired by code and loses its quality):",
  "- GOAL is exactly one word: understand (the viewer must follow a mechanism, a cause, a sequence) or feel (loss, scale, fear, relief). Never a sentence.",
  "- EMOTION is exactly one of: " + BEAT_EMOTIONS.join(", ") + ".",
  "- REVEAL carries the facts of the beat in the voice's own numbers: every number, date, name and unit the voice says in these scenes, copied exactly (114, 1,600, 60%, July 17). If the voice says none, write none. Never add a fact the voice does not say.",
  "- RUNG is R2 when the beat holds a named person, place, document, date or number: the picture must then be real evidence (archival photo, newspaper page, report page, drawing, court or investigation document, a real map of the real site). R3 only for a beat with no named fact: an illustration, a diagram or a clearly captioned reconstruction.",
  "- VISUAL is one concrete picture of 8 to 25 words that proves THIS line: name the kind of picture (archival photo, scanned report page, engineering drawing, animated diagram of the mechanism, map, headline, timeline) and what is in it, using the voice's own nouns. When the voice explains HOW something works or failed, the visual is an animated diagram of that mechanism (name the parts the voice names, say what moves or breaks). When the voice gives a number, the visual shows that number on screen (a stat card, a label on the drawing). Never abstract backgrounds, film strips, particles, stock skylines, handshakes, random workers or people the voice did not name.",
  "- PLACE is the real place of the event, city and country. ERA is the year or decade of what is shown, a number (1981 or 1980s), never a word like 'past'. The film's world is fixed: never another country, currency or era.",
  "- PEOPLE names the people on screen as the voice names them (role and name), or none. Never invent a person.",
  "PACE: change the picture idea every beat; alternate understand and feel; put the cause beat and the consequence beat in different pictures; the first 3 beats are the hook: lead with the strongest real picture and the biggest number.",
  "WHEN UNSURE: stay with the voice's words. A vague line gets the plainest true picture of its own nouns (the place, the document, the object it names) and REVEAL none. Never fill a gap with a guess.",
  "WORKED EXAMPLE 1 (a different film, the 1986 Challenger launch). Input:",
  "SC0001 | 0.0-9.1 | On January 28, 1986, the space shuttle Challenger broke apart 73 seconds after launch, and seven astronauts died.",
  "SC0002 | 9.1-17.4 | The morning was freezing, 36 degrees at the pad, and engineers had warned that the rubber O-rings would not seal in the cold.",
  "Output:",
  "BEAT | SC0001-SC0001 | GOAL: feel | EMOTION: sorrow | REVEAL: January 28, 1986; 73 seconds; seven astronauts | RUNG: R2 | VISUAL: archival NASA launch photograph of Challenger's forked smoke trail over the Florida coast, with the stat card 73 SECONDS | PLACE: Cape Canaveral, United States | ERA: 1986 | PEOPLE: the seven Challenger astronauts, official crew portrait",
  "BEAT | SC0002-SC0002 | GOAL: understand | EMOTION: tension | REVEAL: 36 degrees; O-rings would not seal in the cold | RUNG: R2 | VISUAL: animated cross-section of the solid rocket booster joint, the rubber O-ring stiffening and a gap opening, labelled 36°F | PLACE: Cape Canaveral, United States | ERA: 1986 | PEOPLE: none",
  "WORKED EXAMPLE 2 (a different film, the 1940 Tacoma Narrows Bridge). Input:",
  "SC0001 | 0.0-7.5 | Four months after it opened, the Tacoma Narrows Bridge twisted itself apart in a 42 mile an hour wind.",
  "SC0002 | 7.5-15.0 | Nobody was killed, but the bridge, 2,800 feet of road hung from steel cables, fell into Puget Sound.",
  "Output:",
  "BEAT | SC0001-SC0001 | GOAL: feel | EMOTION: surprise | REVEAL: four months after it opened; 42 mph wind | RUNG: R2 | VISUAL: the real 1940 newsreel frame of the deck twisting in a steep corkscrew, caption 42 MPH | PLACE: Tacoma, United States | ERA: 1940 | PEOPLE: none",
  "BEAT | SC0002-SC0002 | GOAL: understand | EMOTION: wonder | REVEAL: 2,800 feet of road hung from steel cables; fell into Puget Sound | RUNG: R2 | VISUAL: archival photograph of the main span hanging from its cables before the fall, then an animated side view of the deck dropping into the water | PLACE: Tacoma, United States | ERA: 1940 | PEOPLE: none",
  barBrief(),
].join("\n");

/** The director's system text. v2 is the default since the 10 Dec 2026 eval (79.4 → 97.5); DIRECTOR_PROMPT=v1 (env) or the argument brings back the old text. @param {string} [version] */
export function directorSystem(version = /** @type {any} */ (globalThis).process?.env?.DIRECTOR_PROMPT ?? "") {
  return version === "v1" ? DIRECTOR_SYSTEM : DIRECTOR_SYSTEM_V2;
}

/** One beat line of the brain. @param {string} line */
export function parseBeatLine(line) {
  const m = /^\s*BEAT\s*\|\s*(SC\d{4,5})\s*(?:[-–]\s*(SC\d{4,5}))?\s*\|(.*)$/i.exec(line);
  if (!m) return null;
  /** @type {Record<string, string>} */
  const f = {};
  for (const part of m[3].split("|")) { const kv = /^\s*([A-Z]+)\s*:\s*(.*?)\s*$/i.exec(part); if (kv) f[kv[1].toUpperCase()] = kv[2]; }
  return { from: m[1].toUpperCase(), to: (m[2] ?? m[1]).toUpperCase(), fields: f };
}

/**
 * A beat from the scenes' own words (no brain, or scenes the brain skipped). The era carries over from the
 * beat before when these scenes say no year, so a story stays in its time.
 * @param {VoiceScene[]} group @param {World} world @param {string} genre @param {Structure | null} structure @param {string} [topic] @param {string} [prevEra]
 */
export function wordsBeat(group, world, genre, structure, topic = "", prevEra = "") {
  const text = group.map((s) => s.narration).join(" ");
  const ids = new Set(group.map((s) => s.sc));
  const notPerson = new RegExp(`\\b(?:${[...world.cities, world.country || "-"].join("|")}|road|street|tours|travels|motors|nagar|lane|market|company)\\b`, "i");
  const names = (structure?.entities ?? []).filter((e) => !e.place && !notPerson.test(e.name) && e.scenes.some((sc) => ids.has(sc))).map((e) => e.name);
  const number = /(?:₹|\$|rs\.?\s?)?\b\d[\d,.]*\s*(?:crores?|lakhs?|rupees|dollars|cars|years|%|percent)?/i.exec(text)?.[0]?.trim() ?? "";
  const years = yearsIn(text);
  const emotion = EMOTION_WORDS.find(([, re]) => re.test(text))?.[0] ?? "curiosity";
  const reveal = [names[0], number].filter(Boolean).join(": ");
  const place = placeOf(text, world);
  const era = eraOf(years) || prevEra || world.era;
  const anchor = wordsPlan(group[0], structure, topic).ANCHOR;
  return {
    goal: ["sorrow", "struggle", "fear", "pride", "warmth", "triumph"].includes(emotion) ? "feel" : "understand",
    emotion,
    reveal: reveal || "none",
    rung: names.length || years.length ? "R2" : "R3",
    visual: `${place.includes(anchor) ? `${anchor} at street level` : (place ? `${anchor} in ${place}` : anchor)}${era ? `, ${era}` : ""}`,
    place,
    era,
    people: PERSON.test(text) || names.length ? peopleOf(names, world) : "",
  };
}

/** @param {string} text @param {World} world */
const placeOf = (text, world) => { const c = cityIn(text, world.cities) || world.city; return [c === "Bangalore" ? "Bengaluru" : c, world.country].filter(Boolean).join(", "); };
/** @param {string[]} names @param {World} world */
const peopleOf = (names, world) => [names.slice(0, 2).join(", "), world.demonym ? `${world.demonym} people of the time` : ""].filter(Boolean).join("; ");

/**
 * What is wrong with one beat against the world and the vocabulary. Each finding has a code a person can read.
 * @param {{ goal: string, emotion: string, rung: string, visual: string, place: string, era: string, people: string, words: string, reveal?: string }} b @param {World} world
 */
export function beatFindings(b, world) {
  /** @type {{ code: string, detail: string }[]} */
  const out = [];
  if (!BEAT_GOALS.includes(b.goal)) out.push({ code: "goal-unknown", detail: `goal "${b.goal}"` });
  if (!BEAT_EMOTIONS.includes(b.emotion)) out.push({ code: "emotion-unknown", detail: `emotion "${b.emotion}"` });
  if (!["R2", "R3"].includes(b.rung)) out.push({ code: "rung-unknown", detail: `rung "${b.rung}"` });
  const seen = `${b.visual} ${b.place} ${b.people} ${b.reveal ?? ""}`;
  // A word the voice itself says ("soil particles") is the voice's own noun, never a generic filler picture.
  const generic = seen.match(GENERIC)?.filter((g) => !new RegExp(`\\b${g}\\b`, "i").test(b.words ?? ""));
  if (generic?.length) out.push({ code: "generic-visual", detail: generic.join(", ") });
  if (world.currency && world.currency !== "dollars" && DOLLAR.test(seen) && !DOLLAR.test(b.words)) out.push({ code: "wrong-currency", detail: `dollars in a ${world.currency} film` });
  if (world.country) {
    const foreign = WORLDS.filter((w) => w.country !== world.country).flatMap((w) => [w.country, w.demonym, ...w.cities, ...(w.words.source.match(/[a-z][a-z ]+[a-z]/g) ?? [])])
      .filter((n) => n.length > 3 && new RegExp(`\\b${n}\\b`, "i").test(seen) && !new RegExp(`\\b${n}\\b`, "i").test(b.words));
    if (foreign.length) out.push({ code: "wrong-place", detail: [...new Set(foreign)].join(", ") });
    if (!new RegExp(`\\b${world.country}\\b`, "i").test(b.place)) out.push({ code: "place-missing", detail: `place "${b.place}" does not name ${world.country}` });
    if (PERSON.test(`${b.visual} ${b.people}`) && world.demonym && !new RegExp(`\\b${world.demonym}\\b`, "i").test(b.people) && !b.people.split(/[,;]/).some((p) => p.trim() && b.words.includes(p.trim()))) out.push({ code: "people-unplaced", detail: `people "${b.people}" are not ${world.demonym} or named by the voice` });
  }
  if (world.era && !b.era) out.push({ code: "era-missing", detail: "no era" });
  return out;
}

/**
 * Repair a beat in code so it holds the world: generic words out, dollars to the world's money, the place and
 * people of the world, the era. What the brain wrote well is kept.
 * @param {any} b @param {World} world @param {any} fallback the words beat of the same scenes
 */
function repairBeat(b, world, fallback) {
  const r = { ...b };
  if (!BEAT_GOALS.includes(r.goal)) r.goal = fallback.goal;
  if (!BEAT_EMOTIONS.includes(r.emotion)) r.emotion = fallback.emotion;
  if (!["R2", "R3"].includes(r.rung)) r.rung = fallback.rung;
  const clean = (/** @type {string} */ s) => s.replace(GENERIC, "").replace(/\s{2,}/g, " ").replace(/^[\s,;:]+|[\s,;:]+$/g, "");
  r.visual = clean(r.visual) || fallback.visual;
  r.people = clean(r.people);
  if (world.currency && world.currency !== "dollars" && !DOLLAR.test(r.words)) {
    // An amount the voice never said in dollars is not converted (that would invent a fact): it becomes "a price in rupees".
    for (const f of ["visual", "people", "reveal"]) r[f] = String(r[f] ?? "").replace(/\$\s?[\d,.]+(?:\s*(?:k|m|million|thousand))?/gi, `a price in ${world.currency}`).replace(DOLLARS, world.currency);
  }
  const f = beatFindings(r, world);
  if (f.some((x) => x.code === "wrong-place")) { r.visual = fallback.visual; r.place = fallback.place; r.people = fallback.people; }
  if (f.some((x) => x.code === "place-missing")) r.place = fallback.place;
  if (beatFindings(r, world).some((x) => x.code === "people-unplaced")) r.people = fallback.people || peopleOf([], world);
  if (!r.era) r.era = fallback.era;
  return r;
}

/**
 * The beat sheet of a voiceover film. With a free brain the beats come in batches of whole sections (the same
 * batches as the picture plan, so a free brain's limit holds); a used-up quota (429) stops the brain and the
 * rest is planned from the words. Whatever the brain answers, the beats end up tiling the scenes in order,
 * with the voice's own times and words, and every beat holds the world.
 * @param {{ scenes: VoiceScene[], structure?: Structure | null, topic?: string, brain?: Model | null, batchChars?: number, maxCalls?: number }} o
 */
export async function planBeats(o) {
  const scenes = o.scenes;
  const structure = o.structure ?? null;
  const world = filmWorld({ scenes, topic: o.topic });
  const genre = filmGenre(world, structure, o.topic);
  const messages = [];
  const lineOf = (/** @type {VoiceScene} */ s) => `${s.sc} | ${s.start.toFixed(1)}-${s.end.toFixed(1)} | ${s.narration}`;
  /** @type {Map<string, ReturnType<typeof parseBeatLine>>} */
  const written = new Map();
  let answered = 0, stopped = "", total = 0;
  if (o.brain) {
    const batches = brainBatches(scenes, structure, (sc) => lineOf(/** @type {VoiceScene} */ (scenes.find((s) => s.sc === sc))).length, o.batchChars ?? 9000);
    total = batches.length;
    const brief = directorBrief(world, genre, o.topic);
    for (const batch of batches) {
      if (stopped || answered >= (o.maxCalls ?? 40)) break;
      try {
        answered += await runFitting(batch, async (part) => {
          const reply = await /** @type {Model} */ (o.brain).call({ stage: "V3", system: [{ text: `${directorSystem()}\n\n${roleCraft("V3")}`, cache: true }], messages: [{ role: "user", content: [{ text: `${brief}\n\n${part.map(lineOf).join("\n")}` }] }], maxTokens: Math.min(16000, 300 + part.length * 120), effort: "medium" });
          for (const line of String(reply.text ?? "").split("\n")) { const b = parseBeatLine(line); if (b && !written.has(b.from)) written.set(b.from, b); }
        });
      } catch (e) {
        // A used-up day stops the whole film (voice.brainDaySpent): the run resumes from its saved stages.
        if (/** @type {any} */ (e)?.daily) throw e;
        if (/** @type {any} */ (e)?.status === 429 || /** @type {any} */ (e)?.permanent) stopped = String(/** @type {any} */ (e)?.message ?? e).slice(0, 160);
      }
    }
  }
  // Tile the scenes: a brain beat is taken only when it starts at the next uncovered scene and ends inside the film.
  const index = new Map(scenes.map((s, i) => [s.sc, i]));
  /** @type {any[]} */
  const beats = [];
  /** @type {{ beat: string, code: string, detail: string }[]} */
  const brainFindings = [];
  let fromBrain = 0;
  for (let i = 0; i < scenes.length;) {
    const w = written.get(scenes[i].sc);
    const end = w ? index.get(w.to) : undefined;
    const j = w && end !== undefined && end >= i && end - i < 6 ? end : i;
    const group = scenes.slice(i, j + 1);
    const id = `B${String(beats.length + 1).padStart(3, "0")}`;
    const fallback = wordsBeat(group, world, genre, structure, o.topic, beats.at(-1)?.era);
    const base = { id, from: group[0].sc, to: group[group.length - 1].sc, start: r3(group[0].start), end: r3(group[group.length - 1].end), words: group.map((s) => s.narration).join(" ") };
    if (w && j === end) {
      const f = w.fields;
      const raw = { ...base, goal: (f.GOAL ?? "").toLowerCase(), emotion: (f.EMOTION ?? "").toLowerCase(), reveal: f.REVEAL || "none", rung: (f.RUNG ?? "").toUpperCase(), visual: f.VISUAL ?? "", place: f.PLACE ?? "", era: f.ERA ?? "", people: f.PEOPLE ?? "", by: "brain" };
      for (const x of beatFindings(raw, world)) brainFindings.push({ beat: id, ...x });
      beats.push(repairBeat(raw, world, fallback));
      fromBrain += 1;
    } else beats.push({ ...base, ...fallback, by: "words" });
    i = j + 1;
  }
  const findings = beats.flatMap((b) => beatFindings(b, world).map((x) => ({ beat: b.id, ...x })));
  if (o.brain && (answered || stopped)) messages.push(msg("voice.beatsBrain", { done: answered, total, beats: fromBrain, of: beats.length }));
  if (stopped) messages.push(msg("voice.brainStopped", { reason: stopped }));
  if (!answered) messages.push(msg("voice.beatsWords", { beats: beats.length }));
  if (brainFindings.length) messages.push(msg("voice.beatsRepaired", { n: brainFindings.length, codes: [...new Set(brainFindings.map((f) => f.code))].join(", ") }));
  if (world.country) messages.push(msg("voice.world", { place: [world.city, world.country].filter(Boolean).join(", "), era: world.era || "—", money: world.currency || "—" }));
  return { world, genre, language: GENRE_LANGUAGE[genre], beats, findings, brainFindings, messages, brainUsed: answered > 0 };
}

/** One line for the picture plan's brief, so every shot holds the world. @param {World} world */
export function worldBrief(world) {
  if (!world.country) return "";
  return `The film's world: ${[world.city, world.country].filter(Boolean).join(", ")}${world.era ? `, ${world.era}` : ""}; money in ${world.currency}; the people on screen are ${world.demonym} or named by the voice. Every search names this place and era. Never another country, other money, generic abstract backgrounds, film strips or random people.`;
}

// ---------------------------------------------------------------------------------------------------------
// The shot plan (TRANSFORMATION.md §3.3): every shot typed from one closed vocabulary, with its subject, era,
// place, move, duration and sound cue, written into the scene lines the renderer already reads (SHOTS, SRC,
// TYPE, FX, TRANS, MOTION). Roster roles made real here: Pacing Analyst (the genre's rhythm and the hook,
// checked in code), Asset Search Strategist (each picture's queries from its subject, place and era), and the
// Visual Director's designed moments. The voice's words and times are never touched: they are checked and put back.

/** The closed vocabulary of shot types (the names render/graphics/from-shot.mjs and render-film.mjs read as v.shotType). */
export const SHOT_TYPES = Object.freeze(["live-video", "archival-video", "photo-2.5D", "photo-designed", "title", "kinetic-type", "quote", "document", "timeline", "diagram", "stat"]);
/** Types that are a designed moment (a graphic on a narration beat), drawn as an R1 card. */
export const DESIGNED_TYPES = Object.freeze(["title", "kinetic-type", "quote", "document", "timeline", "diagram", "stat"]);
/** Shot length by genre (seconds): the median band and the longest one picture may hold (TRANSFORMATION.md §4). */
export const GENRE_RHYTHM = Object.freeze({
  biography: { target: 4.5, median: [2.5, 6], max: 8 },
  business: { target: 4, median: [2.5, 5.5], max: 7 },
  history: { target: 5, median: [3, 6], max: 8 },
  documentary: { target: 4.5, median: [2.5, 6], max: 8 },
});
/**
 * The hook (docs/research/VIRAL_STUDY.md, TRANSFORMATION.md §4): the title by 0:40, a designed moment at least every 45 s.
 * 18 Dec: shots in the first 30 s were held to 4 s, which plans about 8 shots, 7 cuts, while the finished film's proof
 * (proof-numbers.mjs firstThirtyCuts) asks >= 8 cuts and the house hook (film-recipe.mjs) 10-15: two self-tests read
 * hook 6 on exactly 7 cuts. Now 3 s shots (about 10 shots, 9 cuts) and >= 8 beats, the same bar the proof holds.
 */
export const HOOK = Object.freeze({ seconds: 30, beats: 8, titleBy: 40, titleFrom: 20, numberBy: 20, stakeBy: 60, shotMax: 3, designEvery: 45 });
/**
 * The outside review's first law (docs/missions/proof/p1/ROUND-3.md): no single still on screen longer
 * than this, even with a zoom. A cut is planned before a shot reaches it, so the planner never leaves the
 * critic to repair a held picture. `render/film-laws.mjs` checks the same number on the finished timeline.
 */
export const SHOT_MAX = 5;
/** The sound cue under each designed moment (an Edit Director hit; kinetic type gets the renderer's own impact). */
export const DESIGN_SOUND = Object.freeze({ title: "boom", quote: "riser", document: "click", timeline: "whoosh", "kinetic-type": "impact", diagram: "whoosh", stat: "impact" });

/**
 * B3: the sentences that explain a mechanism (the "how it failed" visuals). A sentence that names a
 * well, a blowout preventer, cement, a bridge, a dam, a collapse or a joint gets an animated diagram
 * card instead of a stock picture: the renderer picks the template from the same words
 * (render/graphics/templates.mjs diagramFor).
 */
export const MECHANISM = /\b(blowout preventer|bop|rams?|shear|wellhead|well ?bore|well|riser|drill ?pipe|gas kick|cement|barrier|seal(?:ed|ing|s)?|pressure|bridge|span|girder|truss|pier|collision|struck|impact|dam|spillway|seepage|reservoir|collapse|floors?|columns?|rocket|booster|o-?ring|joint|shuttle|crack|fracture|fatigue|cross[- ]?section)\b/i;

/** Words that are not a picture (what the words-only plan found for 993f09ea: "behind", "basics", "cause", "film"). */
const WEAK = /^(?:behind|basics?|cause|film|image|noise|detail|record|records|numbers?|accounts?|telling|thing|things|way|part|time|times|year|years|age|today|story|money|terms|word|words|kind|lot|end|start|first|note|reports?|later|decades?|others?|better|best|kept|same|most|next|other|whole|own|everything|nothing|something|someone|anyone|people|life|world|day|days|hand|hands)$/i;
const DOC_WORDS = /\b(?:tax bill|bill|filings?|headlines?|newspapers?|letters?|contracts?|licen[cs]es?|certificates?|receipts?|ledgers?|deeds?|invoices?|registration)\b/i;
const QUOTE_SAY = /\b(?:he|she|they|i) (?:has|have|had)? ?(?:said|says|told|recalls?|recalled|remembers?)\b|\bin (?:his|her|their) (?:own )?words\b/i;
const YEAR = /\b(1[89]\d\d|20[0-4]\d)\b/;
const STRONG = /\b(?:billionaire|millionaire|crores?|lakhs?|rolls[- ]?royce|died|broke|never|only|first|seven|every|nobody|none|no one|still|gone|stayed open)\b/i;

const clockText = (/** @type {number} */ t) => { const ms = Math.round(Math.max(0, t) * 1000); const h = Math.floor(ms / 3600000); const m = Math.floor((ms % 3600000) / 60000); const sec = ((ms % 60000) / 1000).toFixed(3).padStart(6, "0"); return `${h}:${String(m).padStart(2, "0")}:${sec}`; };
const bareWord = (/** @type {string} */ w) => w.replace(/^[^\p{L}\p{N}]+|[^\p{L}\p{N}]+$/gu, "");

/** Replace (or add) one field of a scene line, leaving every other field as it was. @param {string} line @param {string} k @param {string} v */
export function setField(line, k, v) {
  const re = new RegExp(`(\\|\\s${k}:\\s?)[^|]*?(?=\\s\\|\\s|$)`);
  return re.test(line) ? line.replace(re, `$1${v.replace(/\$/g, "$$$$")}`) : `${line} | ${k}: ${v}`;
}

/**
 * The scene's sentences with their spoken times (from the voice's own word times).
 * @param {VoiceScene} s @returns {{ text: string, start: number, end: number, words: number }[]}
 */
export function sentencesOf(s) {
  /** @type {{ text: string, start: number, end: number, words: number }[]} */
  const out = [];
  let cur = /** @type {import("./voice-scenes.mjs").TimedWord[]} */ ([]);
  const flush = () => { if (cur.length) out.push({ text: cur.map((w) => w.text).join(" ").trim(), start: cur[0].start, end: cur[cur.length - 1].end, words: cur.length }); cur = []; };
  for (const w of s.words) { cur.push(w); if (/[.!?]["”]?$/.test(w.text)) flush(); }
  flush();
  return out;
}

/**
 * BOSS 12 (19 Dec 2026): a comma or point between two digits is part of the number, not a clause break. Film 530 (run 50414059205)
 * cut "for more than 2,000 years" into a cold-open stat card "...more than 2" that counted to 2 and then sat still on black
 * (motion capped at 6 by that freeze); a timeline label "80,000 acre-feet" would read "80", "3.5 miles" would read "3".
 */
const CLAUSE_COMMA = /(?<!\d),\s*|,(?!\d)\s*/;
const CLAUSE_MARK = /(?<!\d)[,.;]|[,.;](?!\d)/;

/** A short line for a card from a sentence the voice says (never new words): the sentence or one whole clause of it, at most 9 words; "" when none fits. @param {string} sentence @param {RegExp} [around] */
function cardLine(sentence, around) {
  const words = sentence.replace(/\s+/g, " ").trim().split(" ");
  if (words.length <= 9) return words.join(" ");
  // A clause (split at commas) that holds the key, if it is short enough.
  const clauses = sentence.split(CLAUSE_COMMA).map((c) => c.trim()).filter((c) => c.split(" ").length >= 3);
  const hit = clauses.find((c) => (around ? around.test(c) : true) && c.split(" ").length <= 9);
  if (hit) return hit;
  // No whole clause fits a card: a cut mid-sentence reads badly, so this sentence gets no card.
  return "";
}

const FILLER_START = /^(?:in|from|even|despite|as|but|yet|within|if|when|after|before|so|then|that|this|it|there|we|our|for|on)\b/i;

/**
 * How much a card line carries: a number, a name, a strong word or a question count; a line that opens like
 * a link between sentences ("In the months after", "Despite these measures") counts less.
 * @param {string} line
 */
export function cardWeight(line) {
  const rest = line.split(" ").slice(1).join(" ");
  return (/\d/.test(line) ? 4 : 0) + (/(?:^|\s)[A-Z][a-z]/.test(rest) ? 2 : 0) + (STRONG.test(line) ? 1 : 0) + (/\?$/.test(line) ? 1 : 0) + (line.split(" ").length >= 5 ? 1 : 0) - (FILLER_START.test(line) && !/\d/.test(line) ? 2 : 0);
}

const BREAK_BEFORE = /^(?:and|but|when|because|while|which|until|after|before|where|who|so|yet|as|then)$/i;

/**
 * The best short phrase of a sentence for a card, cut only where speech breaks: at a comma, semicolon,
 * colon or dash, or before a joining word (and, but, when, because ...). 3 to 9 of the voice's own words,
 * the ones with a number, a name or a strong word first; "" when no phrase fits.
 * @param {string} sentence
 */
export function phraseLine(sentence) {
  const fit = phrasesOf(sentence);
  return fit.sort((a, b) => cardWeight(b) - cardWeight(a) || Math.abs(a.split(" ").length - 6) - Math.abs(b.split(" ").length - 6))[0] ?? "";
}

/** The sentence cut where speech breaks into phrases of 3 to 9 of its own words. @param {string} sentence @param {RegExp} [breakBefore] */
function phrasesOf(sentence, breakBefore = BREAK_BEFORE) {
  const words = sentence.replace(/\s+/g, " ").trim().split(" ").filter(Boolean);
  /** @type {string[][]} */
  const phrases = [[]];
  for (const w of words) {
    if (breakBefore.test(w.replace(/[^A-Za-z]/g, "")) && phrases[phrases.length - 1].length) phrases.push([]);
    phrases[phrases.length - 1].push(w);
    if (/[,;:—–]$/.test(w)) phrases.push([]);
  }
  const clean = (/** @type {string[]} */ p) => p.join(" ").replace(/^[\s,;:—–-]+|[\s,;:.!?—–-]+$/g, "").replace(/^(?:and|but|so|yet|then|or)\s+/i, "");
  return phrases.map(clean).filter((t) => { const n = t.split(" ").length; return n >= 3 && n <= 9; });
}

/** A voice script's numbers in digits ("about a thousand people" -> "about 1,000 people"), for the cards and their checks. @param {unknown} t */
export const sayDigits = (t) => inDigits(String(t ?? "").replace(/\b(?:a|an)\s+(hundred|thousand|million|billion)\b/gi, "one $1"));
/** A number that counts a loss: the cold open's first choice over a crowd or a size said a few seconds earlier. */
const LOSS = /\b(?:dead|died|deaths?|killed|lost|drowned|injured|missing|victims?|destroyed)\b/i;

const MONTH = /^(?:jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|june?|july?|aug(?:ust)?|sep(?:t(?:ember)?)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?)$/i;
const HUMAN_COST = /\b(?:dead|died|deaths?|killed|lives|injured|wounded|missing|victims?|people|workers|passengers|homes|million|billion|tons?|tonnes?|feet|miles|percent)\b/i;

/**
 * The cold open's first hard number (Dept Hook, 4 Dec 2026): a phrase the voice says with a number in it that is not a
 * year or a date ("114 people were dead"), the human cost first. Hyatt run 47316881380 planned "114 people killed" in the
 * picture plan, but its 14-word sentence fit no card rule and the opening showed no number at all.
 * @param {string} sentence @returns {string}
 */
export function numberLine(sentence) {
  const real = (/** @type {string} */ t) => {
    const w = t.split(" ");
    // An age ("a 9 year old boy") says who, not what was at stake.
    return w.some((x, i) => { const n = x.replace(/[^\d,.]/g, ""); if (!/\d/.test(n) || / ,/.test(t)) return false; if (/^(1[89]\d\d|20[0-4]\d)$/.test(n)) return false; if (/^\d+-?years?-?old\b/i.test(x) || /^years?(?:-old)?$/i.test(w[i + 1] ?? "") && /^old\b/i.test(w[i + 2] ?? "")) return false; return !MONTH.test((w[i - 1] ?? "").replace(/[^A-Za-z]/g, "")); });
  };
  // 29 Dec Deepwater v5 film 797: the voice said "Eleven men died" at 6 s and the film's first number came at 124.6 s. A script
  // written out for the voice carries its numbers in words; read them as digits (spoken-digits.mjs, the thumbnails' reader too),
  // so the card counts up "11 men died". "twenty ten" reads as the year 2010 and stays out like any year.
  sentence = sayDigits(sentence);
  // 21 Dec Teton film: its first card counted up "At 11.55 in the morning". A time of day is not a hard number.
  sentence = String(sentence ?? "").replace(/\b(?:at|by|around|about|before|after|until|just after|just before)?\s*\d{1,2}(?:[.:]\d\d)?\s*(?:a\.?m\.?|p\.?m\.?|o ?'?clock|in the (?:morning|afternoon|evening)|at night)\b,?|\b(?:at|by)\s+\d{1,2}[.:]\d\d\b,?/gi, " ").replace(/\s+/g, " ").trim();
  const cand = [cardLine(sentence), ...phrasesOf(sentence)].filter((t) => t && real(t));
  const best = cand.sort((a, b) => Number(HUMAN_COST.test(b)) - Number(HUMAN_COST.test(a)) || a.split(" ").length - b.split(" ").length)[0];
  if (best) return best;
  // BOSS 12: a long sentence with no short clause still has its number: the voice's own "more than 2,000 years" (qualifier, number, unit).
  for (const m of sentence.matchAll(/\b(?:(?:more than|less than|fewer than|over|nearly|almost|about|around|at least|some|only)\s+)?\d(?:[\d,.]*\d)?%?(?:\s+(?:million|billion|thousand|hundred))?(?:\s+[A-Za-z][A-Za-z-]*){1,2}/gi)) {
    const t = m[0].replace(LOOSE_END, "").replace(/[,.;:]+$/, "");
    if (t.split(" ").length >= 2 && real(t)) return t;
  }
  return "";
}

const BREAK_STAKE = /^(?:and|but|or|when|because|while|which|until|after|before|where|who|so|yet|as|then)$/i;

/**
 * An open loop made visible (Dept Hook; the loop test is open-loops.mjs opensLoop, shared with the loop ledger): the phrase of a stake sentence that carries the stake, the voice's own words,
 * shown as a question card. "" when none fits. @param {string} sentence
 */
export function stakeLine(sentence) {
  if (!opensLoop(sentence.trim())) return "";
  const whole = cardLine(sentence);
  if (whole && opensLoop(whole)) return whole;
  return phrasesOf(sentence, BREAK_STAKE).find((t) => opensLoop(t)) ?? "";
}

/** Words a five-word timeline label must not end on ("a tea dance fills the"): the cut lands before them. */
const LOOSE_END = /(?:\s+(?:the|a|an|of|to|and|or|but|with|in|on|at|for|from|by|its|their|his|her|that|which|who|was|were|is|are|as|into|onto|this|these|those))+$/i;

/**
 * The designed moment a scene can carry, from its own words (null when it has none). Order of preference:
 * a timeline (two years said), a document (a bill, a filing, a headline), a quote (what a person said),
 * a kinetic line (a number, a name or a strong word).
 * @param {VoiceScene} s @param {any} beat @param {string} [person]
 * @returns {{ type: string, text: string, at: number, until: number, highlight?: string, paper?: boolean, items?: { year: string, label: string }[] } | null}
 */
export function designedMoment(s, beat, person = "") {
  const sentences = sentencesOf(s);
  const years = [...new Set([...s.narration.matchAll(/\b(1[89]\d\d|20[0-4]\d)\b/g)].map((m) => m[1]))];
  if (years.length >= 2) {
    // Each year with the few words the voice says after it (the label), in the order spoken.
    const items = years.map((y) => {
      const sent = sentences.find((x) => x.text.includes(y)) ?? sentences[0];
      const after = sent.text.slice(sent.text.indexOf(y) + 4).replace(/^[\s,.;:]+/, "").split(CLAUSE_MARK)[0].trim().split(" ").slice(0, 7).join(" ").replace(LOOSE_END, "");
      const before = sent.text.slice(0, sent.text.indexOf(y)).replace(/[\s,.;:]+$/, "").split(CLAUSE_MARK).pop()?.trim().split(" ").slice(-5).join(" ").replace(LOOSE_END, "") ?? "";
      return { year: y, label: after.length >= 3 ? after : before };
    });
    const first = sentences.find((x) => x.text.includes(years[0])) ?? sentences[0];
    return { type: "timeline", text: items.map((i) => `${i.year} ${i.label}`).join(" · "), at: first.start, until: s.end, items };
  }
  const doc = sentences.find((x) => DOC_WORDS.test(x.text));
  const docLine = doc ? cardLine(doc.text, DOC_WORDS) : "";
  if (doc && docLine) {
    const line = docLine;
    const key = /\b(?:billionaire \w+|tax bill|[\d,.]+ (?:rupees|crores?|lakhs?))\b/i.exec(line)?.[0] ?? DOC_WORDS.exec(line)?.[0] ?? "";
    return { type: "document", text: line, at: doc.start, until: Math.min(s.end, doc.end + 0.8), highlight: key, paper: !/headline|newspaper/i.test(doc.text) };
  }
  const said = sentences.find((x) => QUOTE_SAY.test(x.text));
  if (said && said.words <= 22) return { type: "quote", text: `“${said.text.replace(/[“”"]/g, "")}”${person ? ` — ${person}` : ""}`, at: said.start, until: Math.min(s.end, said.end + 0.6) };
  // B3: the sentence that explains the mechanism becomes the diagram card (labels are its own words).
  const mechanism = sentences.find((x) => x.words >= 3 && x.words <= 26 && MECHANISM.test(x.text) && cardLine(x.text, MECHANISM) !== "");
  if (mechanism) {
    const line = cardLine(mechanism.text, MECHANISM);
    return { type: "diagram", text: line, at: mechanism.start, until: Math.min(s.end, mechanism.end + 0.6) };
  }
  const strong = sentences.filter((x) => x.words >= 3 && cardLine(x.text, STRONG) !== "" && (STRONG.test(x.text) || /\d/.test(x.text) || (beat?.reveal && beat.reveal !== "none" && x.text.includes(String(beat.reveal).split(":")[0])))).sort((a, b) => a.words - b.words)[0];
  const strongLine = strong ? cardLine(strong.text, STRONG) : "";
  if (strong && strongLine) return { type: "kinetic-type", text: strongLine, at: strong.start, until: Math.min(s.end, strong.end + 0.5) };
  return null;
}

/** The picture type of a non-card shot: stock video for illustration, archive for the past, a photo for a named person. @param {string} rung @param {string} subject @param {any} beat @param {Set<string>} people @param {number} n */
function pictureType(rung, subject, beat, people, n) {
  const decadeStart = Number(/(\d{4})s/.exec(beat?.era ?? "")?.[1] ?? 0);
  const past = decadeStart > 0 && decadeStart < 2000;
  const person = people.has(subject.toLowerCase());
  if (rung === "R2" && person) return beat?.goal === "feel" || n % 3 === 2 ? "photo-designed" : "photo-2.5D";
  if (rung === "R2" && past) return "archival-video";
  return "live-video";
}

/** The camera move for a scene's pictures, from its emotion (alternated so two scenes in a row do not repeat). @param {string} emotion @param {string} prev */
function moveFor(emotion, prev) {
  const want = ["wonder", "triumph", "pride"].includes(emotion) ? "slow pull-out" : ["calm", "warmth", "hope"].includes(emotion) ? "slow drift" : ["struggle"].includes(emotion) ? "slow pan right" : "slow push-in";
  if (want !== prev) return want;
  return want === "slow push-in" ? "slow pan left" : want === "slow pull-out" ? "slow push-in" : "slow push-in";
}

/**
 * The shot plan of one voiceover chapter. In: the picture plan's scene lines (pictures.md), the voice's scenes,
 * the Director pass (beats.json). Out: the same scene lines with every shot re-cut to the genre's rhythm and
 * typed, designed moments on narration beats, the world in every picture's search, the shot table, the code
 * edit (sound cues and print frames for the Edit Director stage), and the findings of the code checks.
 * `rhythm` (optional) replaces the genre's rhythm: the Craft Ledger's calibrated one (craft-memory.mjs rhythmFrom), never looser.
 * @param {{ markdown: string, scenes: VoiceScene[], beats: any[], world: World, genre: string, topic?: string, structure?: Structure | null, rhythm?: { target: number, median: [number, number], max: number } }} o
 */
export function planShots(o) {
  const rhythm = o.rhythm ?? GENRE_RHYTHM[/** @type {keyof typeof GENRE_RHYTHM} */ (o.genre)] ?? GENRE_RHYTHM.documentary;
  const lines = parseSceneLines(o.markdown);
  const bySc = new Map(lines.map((l) => [l.sc, l]));
  const beatOf = (/** @type {VoiceScene} */ s) => o.beats.find((b) => s.start >= b.start - 0.01 && s.start < b.end - 0.01) ?? o.beats.at(-1) ?? null;
  const ents = o.structure?.entities ?? [];
  const people = new Set(ents.filter((e) => !e.place).map((e) => e.name.toLowerCase()));
  const lead = ents.filter((e) => !e.place).sort((a, b) => b.n - a.n)[0]?.name ?? "";
  const place = [o.world.city, o.world.country].filter(Boolean).join(", ");
  const where = o.world.city || o.world.country;

  // 1. Designed moments: the title by 0:40, then one moment at least every 45 s, each on a sentence the voice says.
  /** @type {Map<string, NonNullable<ReturnType<typeof designedMoment>>>} */
  const design = new Map();
  const title = String(o.topic ?? "").trim();
  // The cold open (Dept Hook, 4 Dec 2026): the first hard number on screen by 0:20 (a stat card, counted up, with a hit),
  // then the stake the voice raises as a question card, then the title sting near 0:30 to close the open.
  // The first number said; a loss said before 0:20 goes before a crowd or a size ("about a thousand people packed the lobby",
  // then "114 people were dead": the dead are the stake).
  const numbered = o.scenes.filter((x) => x.start < HOOK.numberBy).flatMap((s) => sentencesOf(s).filter((y) => y.start < HOOK.numberBy && numberLine(y.text)).map((x) => ({ s, x, line: numberLine(x.text) })));
  const opener = numbered.find((n) => LOSS.test(n.line)) ?? numbered[0];
  if (opener) design.set(opener.s.sc, { type: "stat", text: opener.line, at: opener.x.start, until: Math.min(opener.s.end, opener.x.end + 0.8, opener.x.start + HOOK.shotMax) });
  const stakeIn = o.scenes.filter((x) => !design.has(x.sc) && x.start >= 8 && x.start < HOOK.stakeBy)
    .flatMap((s) => sentencesOf(s).filter((y) => y.start >= 8 && y.start < HOOK.stakeBy && stakeLine(y.text)).map((y) => ({ s, y })))[0];
  if (stakeIn) design.set(stakeIn.s.sc, { type: "kinetic-type", text: stakeLine(stakeIn.y.text), at: stakeIn.y.start, until: Math.min(stakeIn.s.end, stakeIn.y.start + 2.6) });
  if (title) {
    // The title sting closes the cold open: the first scene from 0:20 the open has not already used, before 0:40;
    // else the first sentence that ends after 12 s (the older rule).
    const s = o.scenes.find((x) => !design.has(x.sc) && x.start >= HOOK.titleFrom && x.start < HOOK.titleBy - 3)
      ?? o.scenes.find((x) => !design.has(x.sc) && x.start >= 12 && x.start < HOOK.titleBy - 3)
      ?? o.scenes.find((x) => !design.has(x.sc) && x.end > 12 && x.start < HOOK.titleBy - 3);
    if (s) design.set(s.sc, { type: "title", text: title, at: Math.max(s.start, 12), until: Math.min(s.end, Math.max(s.start, 12) + 3.5) });
  }
  let last = -Infinity, before = -Infinity, lastSc = "";
  for (const s of o.scenes) {
    if (design.has(s.sc)) { before = last; last = /** @type {any} */ (design.get(s.sc)).at; lastSc = s.sc; continue; }
    // A scene with no designed moment of its own that opens a loop (a question, a stake, a denial) shows it as a
    // question card: the open loops of open-loops.mjs made visible through the whole film, not only the hook.
    const own = designedMoment(s, beatOf(s), lead);
    const asks = own ? null : sentencesOf(s).find((y) => stakeLine(y.text));
    const m = own ?? (asks ? { type: "kinetic-type", text: stakeLine(asks.text), at: asks.start, until: Math.min(s.end, asks.start + 2.6) } : null);
    const prev = design.get(lastSc);
    // The outside review's second law: the same design template never runs twice in a row. The repeat is
    // dropped here and the 45 s gap fill below finds another line for the space, so the film changes form
    // instead of repeating one dark card.
    if (m && prev?.type === m.type && m.at - last < 20) continue;
    // A timeline, document or quote is worth more than the kinetic line just before it: it takes that place.
    if (m && m.type !== "kinetic-type" && prev?.type === "kinetic-type" && m.at - last < 12 && m.at - before >= 12) { design.delete(lastSc); last = before; }
    // A designed moment needs room: not within 12 s of the last one (15 s for a kinetic line), the gap fill below makes sure 45 s never pass without one.
    if (m && m.at - last >= (m.type === "kinetic-type" ? 15 : 12)) { design.set(s.sc, m); before = last; last = m.at; lastSc = s.sc; }
  }
  // A stretch of 45 s with no moment gets a kinetic line from a sentence said in it: the shortest whole sentence
  // or clause, else a phrase cut where the speech breaks (phraseLine). A gap that has none is passed over, never
  // the gaps after it (a 40-minute film has many), and the check below still reports it.
  const end = o.scenes.at(-1)?.end ?? 0;
  const skipped = new Set();
  for (let guard = 0; guard < 400; guard += 1) {
    const ats = [...design.values()].map((d) => d.at).sort((a, b) => a - b);
    const edges = [0, ...ats, end];
    let gapAt = -1;
    for (let i = 1; i < edges.length; i += 1) if (edges[i] - edges[i - 1] > HOOK.designEvery && !skipped.has(edges[i - 1])) { gapAt = edges[i - 1]; break; }
    if (gapAt < 0) break;
    const near = o.scenes.filter((s) => !design.has(s.sc) && s.end > gapAt + 8 && s.start < gapAt + HOOK.designEvery)
      .flatMap((s) => sentencesOf(s).filter((x) => x.start >= gapAt + 8 && x.start < gapAt + HOOK.designEvery).map((x) => ({ s, x })));
    // Two or more years said in the stretch: a timeline of them (each year with the voice's own few words beside it).
    const dated = near.flatMap(({ s, x }) => [...x.text.matchAll(/\b(1[89]\d\d|20[0-4]\d)\b/g)].map((m) => ({ s, x, year: m[1] })));
    const years = [...new Map(dated.map((d) => [d.year, d])).values()].slice(0, 5);
    if (years.length >= 2) {
      const items = years.map(({ x, year }) => {
        const after = x.text.slice(x.text.indexOf(year) + 4).replace(/^[\s,.;:]+/, "").split(CLAUSE_MARK)[0].trim().split(" ").slice(0, 7).join(" ").replace(LOOSE_END, "");
        const before = x.text.slice(0, x.text.indexOf(year)).replace(/[\s,.;:]+$/, "").split(CLAUSE_MARK).pop()?.trim().split(" ").slice(-5).join(" ").replace(LOOSE_END, "") ?? "";
        return { year, label: after.length >= 3 ? after : before };
      });
      const first = years[0];
      design.set(first.s.sc, { type: "timeline", text: items.map((i) => `${i.year} ${i.label}`).join(" · "), at: first.x.start, until: first.s.end, items });
      continue;
    }
    // Every line the stretch offers (whole sentences, clauses, phrases), the one that carries the most first.
    const pick = near.flatMap(({ s, x }) => [x.words >= 4 ? cardLine(x.text) : "", phraseLine(x.text)].filter(Boolean).map((line) => ({ s, x, line })))
      .sort((a, b) => cardWeight(b.line) - cardWeight(a.line) || a.line.split(" ").length - b.line.split(" ").length)[0];
    if (!pick) { skipped.add(gapAt); continue; }
    design.set(pick.s.sc, { type: "kinetic-type", text: pick.line, at: pick.x.start, until: Math.min(pick.s.end, pick.x.end + 0.5) });
  }

  // 2. Every scene re-cut to the rhythm: shots of the genre's length (shorter in the hook), each typed.
  /** @type {any[]} */
  const shots = [];
  const out = [];
  let prevMove = "", prevTrans = -9, prevEra = "", prevSubject = "";
  for (const [i, s] of o.scenes.entries()) {
    const line = bySc.get(s.sc);
    if (!line) continue;
    const beat = beatOf(s);
    const seconds = s.end - s.start;
    const target = s.start < HOOK.seconds ? HOOK.shotMax : rhythm.target;
    // The picture subjects the picture plan found, weak words out, the beat's own anchor and the world's street as fallbacks.
    const groups = String(line.fields.SRC ?? "").split(/;\s*/).map((g) => /\bQ1\s*["“]([^"”]+)["”]/.exec(g)?.[1]?.trim() ?? "").filter(Boolean);
    const anchor = String(line.fields.ANCHOR ?? "").trim();
    // Then the things the scene itself names ("a car rental company"), so one scene never shows one subject twice.
    const named = nounsAfterDeterminers(s.words).filter((x) => x.split(" ").length <= 4);
    let subjects = [...new Set([...groups, anchor, ...named].map(noShotMarks).filter((x) => x && !WEAK.test(x) && !WEAK.test(x.split(" ").pop() ?? "")))];
    // A fragment of a longer subject ("Rolls" of "Rolls-Royce") is not a subject of its own.
    subjects = subjects.filter((x) => !subjects.some((y) => y !== x && y.toLowerCase().startsWith(x.toLowerCase())));
    const pool = where ? [`${where} street`, `${where} traffic`, `${where} market`, `${where} skyline`] : ["city street"];
    for (const p of pool) if (subjects.length < 4) subjects.push(p);
    if (subjects[0] === prevSubject && subjects.length > 1) subjects.push(/** @type {string} */ (subjects.shift()));
    const d = design.get(s.sc);
    // Cut points: the designed card where the voice says its line, pictures around it at the target length.
    /** @type {{ from: number, to: number, card: boolean }[]} */
    let parts = [];
    const cut = (/** @type {number} */ a, /** @type {number} */ b) => { const len = b - a; if (len <= 0.05) return; const n = Math.max(1, s.start < HOOK.seconds ? Math.ceil(len / target - 0.15) : Math.round(len / target), Math.ceil(len / rhythm.max), Math.ceil(len / SHOT_MAX)); for (let k = 0; k < n; k += 1) parts.push({ from: a + (len * k) / n, to: a + (len * (k + 1)) / n, card: false }); };
    if (d) {
      let a = Math.max(s.start, Math.min(d.at, s.end - 2.5));
      if (a - s.start < 1.2) a = s.start; // no sliver of picture before the card
      let b = Math.min(s.end, Math.max(a + 2.5, Math.min(d.until, a + 5)));
      if (s.end - b < 1.2 && s.end - a <= SHOT_MAX) b = s.end; // never past the 5 s law for a card either
      cut(s.start, a);
      parts.push({ from: a, to: b, card: true });
      cut(b, s.end);
    } else cut(s.start, s.end);
    const rung = /\bR2\b/.test(String(line.fields.SHOTS ?? "")) ? "R2" : "R3";
    const move = moveFor(beat?.emotion ?? "curiosity", prevMove);
    prevMove = move;
    const era = beat?.era || o.world.era || "";
    const shotText = [], src = [], types = [];
    let pic = 0;
    for (const [k, p] of parts.entries()) {
      const id = `${s.sc}-${k + 1}`;
      const time = parts.length > 1 ? `${clockText(p.from)}-${clockText(p.to)} ` : "";
      if (p.card && d) {
        const words = d.type === "document" && d.highlight ? `"${noShotMarks(d.text)}" highlight "${noShotMarks(d.highlight)}"` : `"${noShotMarks(d.text).replace(/"/g, "'")}"`;
        // A diagram card is drawn by the data-graphics kit (render/graphics/templates.mjs), labelled with
        // the voice's own words; the template itself is chosen in the renderer from those same words.
        shotText.push(`(${k + 1}) ${time}R1 ${d.type} card ${words}`);
        types.push(d.type);
        shots.push({ id, scene: s.sc, beat: beat?.id ?? "", start: r3(p.from), end: r3(p.to), seconds: r3(p.to - p.from), type: d.type, rung: "R1", subject: d.text, era, place, move: "graphic", sound: DESIGN_SOUND[/** @type {keyof typeof DESIGN_SOUND} */ (d.type)], ...(d.items ? { items: d.items } : {}) });
        continue;
      }
      const subject = subjects[pic % subjects.length];
      const type = pictureType(rung, subject, beat, people, pic);
      pic += 1;
      prevSubject = subject;
      // The Asset Search Strategist: the subject in its place first (and its decade for the archive), then the subject alone.
      const decadeWord = type === "archival-video" && /^\d{4}s/.test(era) ? ` ${era.slice(0, 5)}` : "";
      const q1 = people.has(subject.toLowerCase()) || !where || subject.toLowerCase().includes(where.toLowerCase()) ? subject : `${subject} ${where}${decadeWord}`;
      shotText.push(`(${k + 1}) ${time}${rung} ${subject}${era ? `, ${era}` : ""}`);
      src.push(q1 === subject ? `${subject} · Q1 "${subject}"` : `${subject} · Q1 "${q1}" Q2 "${subject}"`);
      types.push(type);
      shots.push({ id, scene: s.sc, beat: beat?.id ?? "", start: r3(p.from), end: r3(p.to), seconds: r3(p.to - p.from), type, rung, subject, era, place, move, sound: "" });
    }
    // Transitions: a flash on a jump in time or a reveal, a light leak into warmth, a whip into tension; rationed.
    const beatStart = beat && Math.abs(beat.start - s.start) < 0.01;
    let trans = "hard cut on the beat";
    if (i > 0 && beatStart && i - prevTrans >= 3) {
      if (beat.era && prevEra && beat.era !== prevEra) trans = "white flash";
      else if (["surprise", "triumph"].includes(beat.emotion)) trans = "white flash";
      else if (["warmth", "hope"].includes(beat.emotion)) trans = "light leak";
      else if (["tension", "fear"].includes(beat.emotion) && o.genre !== "history") trans = "whip pan";
      if (trans !== "hard cut on the beat") prevTrans = i;
    }
    if (beat?.era) prevEra = beat.era;
    const fx = [d?.type === "kinetic-type" || d?.type === "title" ? "FX-KINETIC" : "", d?.type === "document" && d.paper ? "FX-PAPER" : ""].filter(Boolean);
    let row = line.raw;
    row = setField(row, "SHOTS", shotText.join(" "));
    if (src.length) row = setField(row, "SRC", src.join("; "));
    row = setField(row, "TYPE", types.join("; "));
    if (fx.length) row = setField(row, "FX", fx.join(", "));
    row = setField(row, "TRANS", trans);
    row = setField(row, "MOTION", move);
    out.push(row);
  }
  const markdown = out.join("\n");
  // 3. The voice's words and times are put back, whatever happened above, and checked.
  const restored = restoreVoiceFields(markdown, o.scenes);
  // 4. The TYPE list is written from the shots themselves: one per planned shot, a safe default for a blank one.
  //    A missing type can never stop the film; it is repaired here and counted in the plan's report.
  const typed = repairSceneTypes(restored, shots);
  const edit = codeEdit(shots, o.scenes);
  const findings = shotFindings({ markdown: typed.markdown, scenes: o.scenes, shots, world: o.world, genre: o.genre, topic: o.topic });
  return { markdown: typed.markdown, shots, edit, findings, hook: hookScore(shots, o.scenes), typeRepairs: { filled: typed.filled, trimmed: typed.trimmed, retyped: typed.retyped } };
}

/**
 * The code's half of the edit: a sound cue on every designed moment, and print frames for designed photos.
 * Merged with the Edit Director's own choices and checked by validateEditPlan.
 * @param {any[]} shots @param {VoiceScene[]} scenes
 */
export function codeEdit(shots, scenes) {
  /** @type {Map<string, any>} */
  const by = new Map();
  const sceneOf = new Map(scenes.map((s) => [s.sc, s]));
  for (const sh of shots) {
    const s = sceneOf.get(sh.scene);
    if (!s) continue;
    const e = by.get(sh.scene) ?? { scene: sh.scene, punchIns: [], shakes: [], hits: [], why: "shot plan" };
    // The renderer already lands an impact on a kinetic card; the other moments get their own cue.
    if (sh.sound && sh.type !== "kinetic-type") {
      const at = Math.min(s.end - 0.35, Math.max(s.start + 0.35, sh.start + (sh.sound === "riser" ? 0 : 0.05)));
      if (at > s.start + 0.3 && at < s.end - 0.3) e.hits.push({ at: clockText(at), sound: sh.sound });
    }
    if (sh.type === "photo-designed") e.photo = { frame: "print" };
    if (e.hits.length || e.photo) by.set(sh.scene, e);
  }
  return [...by.values()];
}

/**
 * The code's own accent when NO director answers (a used-up free brain, or a reply with no valid scene): one
 * punch-in where the narration speaks a NUMBER — a year, a count, money, a percentage — because that is the
 * moment a documentary picture leans in, and the retention rules already want the number to land. Deliberately
 * narrow and rare: one per scene at most, inside the scene's own edges, and never more than the edit's own
 * average (one per EDIT_LIMITS.punchPerSeconds of chapter). Returns [] when nothing in the chapter says a
 * number, so a film with no numerals is left alone rather than decorated at random.
 * @param {string} markdown @returns {any[]} scene edits in validateEditPlan's input shape
 */
export function houseEdit(markdown) {
  const scenes = parseSceneLines(markdown);
  if (!scenes.length) return [];
  const chapterSeconds = scenes[scenes.length - 1].end - scenes[0].start;
  const cap = Math.max(1, Math.ceil(chapterSeconds / EDIT_LIMITS.punchPerSeconds));
  /** The words a documentary picture leans in on: a year, a figure, money, a death toll — any spoken number. */
  const SPOKEN = /(?:\$\s?)?\b\d[\d,.]*(?:\s?(?:%|percent|million|billion|thousand|trillion))?\b/i;
  /** @type {any[]} */
  const out = [];
  for (const s of scenes) {
    if (out.length >= cap) break;
    const text = String(s.narration ?? "");
    const m = SPOKEN.exec(text);
    if (!m || !s.seconds) continue;
    // Where the number is spoken: the narrator reads at an even pace across the scene.
    const at = s.start + Math.min(s.end - 0.4, Math.max(0.6, (s.seconds * (m.index + m[0].length / 2)) / Math.max(1, text.length)));
    if (at <= s.start + EDIT_LIMITS.edgeSeconds || at >= s.end - EDIT_LIMITS.edgeSeconds) continue;
    out.push({ scene: s.sc, punchIns: [clockText(at)], shakes: [], hits: [], why: "code: the spoken number lands" });
  }
  return out;
}

/**
 * The hook in numbers, for the creator: visual beats (picture changes) in the first 30 s, when the title lands,
 * designed moments in the first minute, and a score out of 10 against the viral study's rules.
 * @param {any[]} shots @param {VoiceScene[]} scenes
 */
export function hookScore(shots, scenes) {
  const beats = shots.filter((s) => s.start < HOOK.seconds).length;
  const titleAt = shots.find((s) => s.type === "title")?.start ?? null;
  const designed = shots.filter((s) => DESIGNED_TYPES.includes(s.type) && s.start < 60).length;
  // The first hard number on screen (a stat card, or a card whose words carry a number that is not a year).
  const numberAt = shots.find((s) => s.start < HOOK.seconds && (s.type === "stat" || (DESIGNED_TYPES.includes(s.type) && s.type !== "title" && s.type !== "timeline" && numberLine(String(s.subject ?? "")))))?.start ?? null;
  const firstWords = scenes[0]?.words[0]?.start ?? 0;
  let score = 0;
  score += Math.min(4, (beats / HOOK.beats) * 4);
  score += titleAt !== null && titleAt <= HOOK.titleBy ? 2 : 0;
  // A designed moment in the first minute is worth one point; the number on screen by 0:20 the other (Dept Hook:
  // Hyatt scored 10/10 here with no number and no event picture in its first 30 s).
  score += Math.min(1, designed) + (numberAt !== null && numberAt <= HOOK.numberBy ? 1 : 0);
  score += firstWords < 1.5 ? 1 : 0; // the voice starts at once: no logo, no silence
  score += shots.filter((s) => s.start < HOOK.seconds).every((s) => s.seconds <= HOOK.shotMax + 0.5) ? 1 : 0;
  return { beats, titleAt, designed, numberAt, score: Math.round(score * 10) / 10, of: 10 };
}

/**
 * The type a shot gets when its own is missing or unknown: a still with a designed move. It is always
 * renderable from one picture (no footage needed) and is in the closed vocabulary, so a plan can never be
 * stopped by one blank field.
 */
export const DEFAULT_SHOT_TYPE = "photo-2.5D";

/**
 * A TYPE list is a description of the shots the plan cut, never a reason to stop a film (a free brain wrote
 * the picture plan and sometimes writes two shots with no type at all — the Hoover Dam daily film, 1 Dec 2026,
 * stopped after 3.5 hours on `SC0155: 2 shots, 0 types`). Code writes the list back from the shots themselves:
 * one type per planned shot, in order, out of the closed vocabulary; a shot with no valid type of its own gets
 * DEFAULT_SHOT_TYPE, so the renderer always has something it can draw.
 * @param {string} markdown @param {any[]} shots @param {string} [fallback]
 * @returns {{ markdown: string, filled: number, trimmed: number, retyped: number }}
 */
export function repairSceneTypes(markdown, shots, fallback = DEFAULT_SHOT_TYPE) {
  const rows = new Map();
  for (const sh of shots) {
    if (!SHOT_TYPES.includes(sh.type)) {
      sh.type = fallback;
      rows.set("retyped", (rows.get("retyped") ?? 0) + 1);
    }
    const list = rows.get(sh.scene);
    if (Array.isArray(list)) list.push(sh.type);
    else rows.set(sh.scene, [sh.type]);
  }
  let filled = 0, trimmed = 0;
  const out = markdown.split("\n").map((raw) => {
    const l = parseSceneLines(raw)[0];
    if (!l) return raw;
    const planned = rows.get(l.sc);
    if (!Array.isArray(planned) || !planned.length) return raw;
    const have = String(l.fields.TYPE ?? "").split(/;\s*/).filter(Boolean);
    if (have.length === planned.length && have.every((t, i) => t === planned[i])) return raw;
    filled += Math.max(0, planned.length - have.length);
    trimmed += Math.max(0, have.length - planned.length);
    return setField(raw, "TYPE", planned.join("; "));
  });
  return { markdown: out.join("\n"), filled, trimmed, retyped: /** @type {number} */ (rows.get("retyped") ?? 0) };
}

/**
 * The code checks of a shot plan. Each finding has a code a person can read; a good plan has none.
 * @param {{ markdown: string, scenes: VoiceScene[], shots: any[], world: World, genre: string, topic?: string }} o
 */
export function shotFindings(o) {
  /** @type {{ shot: string, code: string, detail: string }[]} */
  const out = [];
  const rhythm = GENRE_RHYTHM[/** @type {keyof typeof GENRE_RHYTHM} */ (o.genre)] ?? GENRE_RHYTHM.documentary;
  for (const f of checkVoiceChapter(o.markdown, o.scenes)) out.push({ shot: f.scene ?? "-", code: f.code, detail: f.detail });
  const said = o.scenes.map((s) => s.narration).join(" ").replace(/\s+/g, " ");
  // A number card shows the voice's number in digits ("Eleven men died" -> "11 men died"): the same words.
  const saidDigits = sayDigits(said);
  const lines = new Map(parseSceneLines(o.markdown).map((l) => [l.sc, l]));
  for (const sh of o.shots) {
    if (!SHOT_TYPES.includes(sh.type)) out.push({ shot: sh.id, code: "type-unknown", detail: `type "${sh.type}"` });
    if (sh.seconds > rhythm.max + 0.05 && !DESIGNED_TYPES.includes(sh.type)) out.push({ shot: sh.id, code: "hold-too-long", detail: `${sh.seconds} s on one picture (the ${o.genre} limit is ${rhythm.max} s)` });
    if (DESIGNED_TYPES.includes(sh.type) && sh.type !== "title") {
      // A card shows only words the voice says (the timeline's years and labels, the quote, the kinetic line).
      const parts = sh.type === "timeline" ? (sh.items ?? []).flatMap((/** @type {any} */ i) => [i.year, i.label]) : [sh.subject.replace(/^“|”(?: — .*)?$/g, "")];
      for (const p of parts) if (p && !said.includes(p) && !saidDigits.includes(p)) out.push({ shot: sh.id, code: "card-words-invented", detail: `"${p}" is not in the voice` });
    }
    if (o.world.currency && o.world.currency !== "dollars" && DOLLAR.test(sh.subject) && !DOLLAR.test(said)) out.push({ shot: sh.id, code: "wrong-currency", detail: sh.subject });
    const foreign = o.world.country ? WORLDS.filter((w) => w.country !== o.world.country).flatMap((w) => [w.country, ...w.cities]).filter((n) => new RegExp(`\\b${n}\\b`, "i").test(sh.subject) && !said.includes(n)) : [];
    if (foreign.length) out.push({ shot: sh.id, code: "wrong-place", detail: foreign.join(", ") });
    if (!sh.rung || (sh.type !== "title" && !DESIGNED_TYPES.includes(sh.type) && WEAK.test(sh.subject))) out.push({ shot: sh.id, code: "weak-subject", detail: `"${sh.subject}"` });
  }
  // Every shot the plan cut has its type (repairSceneTypes writes the list back, so a missing type is repaired,
  // never a finding). What is left to catch is a line claiming more shots than the plan has: that picture is
  // not planned, so nothing would be on screen for it.
  for (const [sc, l] of lines) {
    const planned = (o.shots ?? []).filter((sh) => sh.scene === sc).length;
    const n = (String(l.fields.SHOTS ?? "").match(/\(\d+\)/g) ?? []).length;
    if (planned && n > planned) out.push({ shot: sc, code: "shots-unplanned", detail: `${n} shots on the line, ${planned} planned` });
  }
  // The genre's rhythm and the hook.
  const lens = o.shots.map((s) => s.seconds).sort((a, b) => a - b);
  const median = lens.length ? lens[Math.floor(lens.length / 2)] : 0;
  if (lens.length && (median < rhythm.median[0] || median > rhythm.median[1])) out.push({ shot: "-", code: "rhythm-off", detail: `median shot ${median} s (the ${o.genre} band is ${rhythm.median.join("-")} s)` });
  const film = o.scenes.at(-1)?.end ?? 0;
  const hook = hookScore(o.shots, o.scenes);
  if (film >= HOOK.seconds && hook.beats < HOOK.beats) out.push({ shot: "-", code: "hook-slow", detail: `${hook.beats} visual beats in the first 30 s (at least ${HOOK.beats})` });
  if (o.topic && film >= HOOK.titleBy && (hook.titleAt === null || hook.titleAt > HOOK.titleBy)) out.push({ shot: "-", code: "title-late", detail: hook.titleAt === null ? "no title" : `title at ${hook.titleAt} s` });
  const ats = [0, ...o.shots.filter((s) => DESIGNED_TYPES.includes(s.type)).map((s) => s.start), film];
  for (let i = 1; i < ats.length; i += 1) if (ats[i] - ats[i - 1] > HOOK.designEvery + 0.05) out.push({ shot: "-", code: "design-gap", detail: `no designed moment from ${Math.round(ats[i - 1])} s to ${Math.round(ats[i])} s` });
  return out;
}

/**
 * A free brain often times a moment from the scene's start ("0:00:02.0" in a scene at 2:27): when a time falls
 * before its scene and the same time from the scene's start falls inside it, it is read that way.
 * @param {any} x @param {{ start: number, end: number } | undefined} b
 */
function sceneClock(x, b) {
  if (!b) return x;
  const fix = (/** @type {any} */ t) => {
    const n = typeof t === "number" ? t : toSeconds(String(t));
    return Number.isFinite(n) && n < b.start && b.start + n > b.start + 0.3 && b.start + n < b.end - 0.3 ? clockText(b.start + n) : t;
  };
  return { ...x, punchIns: (x.punchIns ?? []).map(fix), shakes: (x.shakes ?? []).map(fix), hits: (x.hits ?? []).map((/** @type {any} */ h) => ({ ...h, at: fix(h?.at) })) };
}

/** The first JSON object in a reply (a fenced block or bare). @param {string} text */
function replyJson(text) {
  const fenced = /```(?:json)?\s*([\s\S]*?)```/.exec(text)?.[1] ?? text;
  const a = fenced.indexOf("{"), b = fenced.lastIndexOf("}");
  if (a < 0 || b < a) return null;
  try { return JSON.parse(fenced.slice(a, b + 1)); } catch { return null; }
}

/**
 * The Edit Director stage (edit-director.mjs, the same one film-run.mjs runs) on a voiceover chapter: a free
 * brain decides transitions, punch-ins, shakes, photo framing and sound hits in batches of scene lines (so a
 * free brain's limit holds; a used-up quota stops it), the code's own cues are merged in, and validateEditPlan
 * keeps only what is valid. With no brain the code's edit alone is checked and kept.
 * @param {{ markdown: string, chapter?: string, genre?: string, brain?: Model | null, code?: any[], batchChars?: number, maxCalls?: number }} o
 */
export async function directEdit(o) {
  const chapter = o.chapter ?? "C1";
  const laid = buildTimeline({ chapters: [{ id: chapter, markdown: o.markdown }], autoSound: false });
  const holds = longHolds(laid.video, new Set(laid.narration.map((n) => n.scene)));
  /** @type {any[]} */
  const brainScenes = [];
  const bounds = new Map(parseSceneLines(o.markdown).map((l) => [l.sc, { start: l.start, end: l.end }]));
  let calls = 0, answered = 0, stopped = "";
  if (o.brain) {
    const rows = editSheet(o.markdown).split("\n");
    const batches = /** @type {string[][]} */ ([[]]);
    for (const r of rows) { const b = batches[batches.length - 1]; if (b.length && b.join("\n").length + r.length > (o.batchChars ?? 7000)) batches.push([r]); else b.push(r); }
    for (const b of batches) {
      if (stopped || calls >= (o.maxCalls ?? 20) || !b.length) break;
      calls += 1;
      const scs = new Set(b.map((r) => /^SC\d+/.exec(r)?.[0]));
      try {
        await runFitting(b, async (part) => {
          const ps = new Set(part.map((r) => /^SC\d+/.exec(r)?.[0]));
          const reply = await /** @type {Model} */ (o.brain).call({ stage: "V5", system: [{ text: `You are a documentary film editor. Answer with one JSON block only.\n\n${roleCraft("V5")}`, cache: true }], messages: [{ role: "user", content: [{ text: editInstruction(chapter, part.join("\n"), `a ${o.genre ?? "documentary"} voiceover film`, holds.filter((h) => ps.has(h.scene))) }] }], maxTokens: 4000, effort: "medium" });
          const j = replyJson(String(reply.text ?? ""));
          const list = Array.isArray(j) ? j : Array.isArray(j?.scenes) ? j.scenes : [];
          if (j) answered += 1;
          for (const x of list) if (x && ps.has(x.scene)) brainScenes.push(sceneClock(x, bounds.get(x.scene)));
        });
      } catch (e) {
        // A used-up day stops the whole film (voice.brainDaySpent): the run resumes from its saved stages.
        if (/** @type {any} */ (e)?.daily) throw e;
        if (/** @type {any} */ (e)?.status === 429 || /** @type {any} */ (e)?.permanent) stopped = String(/** @type {any} */ (e)?.message ?? e).slice(0, 160);
      }
    }
  }
  // The code's cues first (they sit on the designed moments), then the director's additions to the same scenes.
  /** @type {Map<string, any>} */
  const merged = new Map();
  for (const c of o.code ?? []) merged.set(c.scene, { ...c, hits: [...c.hits], punchIns: [...c.punchIns], shakes: [...c.shakes] });
  for (const b of brainScenes) {
    const m = merged.get(b.scene);
    if (!m) { merged.set(b.scene, b); continue; }
    merged.set(b.scene, { ...b, ...m, transition: b.transition, punchIns: [...(b.punchIns ?? [])], shakes: [...(b.shakes ?? [])], hits: [...m.hits, ...(b.hits ?? [])], photo: { ...(b.photo ?? {}), ...(m.photo ?? {}) }, why: [m.why, b.why].filter(Boolean).join("; ") });
  }
  // Clock strings for every time (the director writes "h:mm:ss.s"; the code already does).
  let edit = validateEditPlan({ scenes: [...merged.values()] }, o.markdown, chapter);
  // A silent director (a used-up free brain is the normal case on the free tier) must not leave the film
  // with no accents at all: the code leans in on the chapter's own spoken numbers, and the same validator
  // keeps it inside the limits. A director's own punch-ins are never added to.
  if (!editStats(edit).punchIns) {
    const house = houseEdit(o.markdown);
    if (house.length) {
      const withHouse = new Map(edit.scenes.map((/** @type {any} */ s) => [s.scene, { ...s, punchIns: [...s.punchIns] }]));
      for (const h of house) {
        const at = withHouse.get(h.scene);
        if (at) at.punchIns.push(...h.punchIns);
        else withHouse.set(h.scene, h);
      }
      edit = validateEditPlan({ scenes: [...withHouse.values()] }, o.markdown, chapter);
    }
  }
  const left = uncoveredHolds(holds, edit);
  return { edit: { ...edit, holds: { found: holds.length, uncovered: left.map((h) => h.id) } }, stats: { ...editStats(edit), longHolds: holds.length, uncovered: left.length }, calls, answered, stopped, fromBrain: brainScenes.length };
}

/** The gates the voiceover QA pass may name (prompts/4 squad 8): hook, loops, cadence, sync, repetition, visual quality. */
export const QA_GATES = Object.freeze(["G2", "G3", "G4", "G9", "G10", "G15"]);

/** The QA audit's standing prompt: the Quality Checkers' own words (role-craft.mjs V6) on a fixed answer format. */
export const QA_SYSTEM = [
  "You are the Quality Checkers of a documentary whose voiceover is recorded and whose picture plan and edit are done. You audit the plan below, as the hook and retention auditor and the sync and cadence auditor.",
  "You get the film's hook (every shot of its first 60 seconds with the words spoken), the shots per minute across the film, and its longest holds.",
  "Answer one line per real defect, nothing else, at most 8 lines:",
  "FINDING | GATE: " + QA_GATES.join(" or ") + " | SCENE: SCxxxx or - for the whole film | DEFECT: what is wrong, with the number or the words | FIX: the one change that repairs it",
  "If you find no defect, answer exactly: NONE. Never invent a defect the sheet does not show.",
  roleCraft("V6"),
].join("\n");

/** The compact sheet the QA pass reads (about 3-6 KB, whatever the film's length). @param {{ shots: any[], scenes: VoiceScene[], hook: any }} o */
export function qaSheet(o) {
  const said = new Map(o.scenes.map((s) => [s.sc, s.narration.replace(/\s+/g, " ").slice(0, 90)]));
  const hook = o.shots.filter((s) => s.start < 60).slice(0, 40).map((s) => `${s.id} ${s.scene} ${s.start.toFixed(1)}-${s.end.toFixed(1)}s ${s.type}/${s.rung} | ${said.get(s.scene) ?? ""}`);
  const end = o.shots.length ? o.shots[o.shots.length - 1].end : 0;
  const perMinute = [];
  for (let m = 0; m * 60 < end && m < 90; m += 1) perMinute.push(o.shots.filter((s) => s.start >= m * 60 && s.start < (m + 1) * 60).length);
  const longest = [...o.shots].sort((a, b) => b.seconds - a.seconds).slice(0, 8).map((s) => `${s.id} ${s.scene} ${s.seconds}s ${s.type}`);
  return [`HOOK (first 60 s; code score ${o.hook.score}/10, ${o.hook.beats} beats in 30 s, title at ${o.hook.titleAt ?? "never"} s):`, ...hook, `SHOTS PER MINUTE (minute 1, 2, ...): ${perMinute.join(" ")}`, `LONGEST HOLDS: ${longest.join("; ")}`].join("\n");
}

/**
 * The QA pass after the edit: one model call, its findings in the same shape as the code's shot findings
 * ({ shot, code, detail }) so they join the existing problems list; never a loop of its own.
 * @param {{ brain?: Model | null, shots: any[], scenes: VoiceScene[], hook: any }} o
 */
export async function auditVoiceFilm(o) {
  /** @type {{ shot: string, code: string, detail: string }[]} */
  const findings = [];
  if (!o.brain || !o.shots.length) return { findings, called: 0, stopped: "" };
  const known = new Set(o.scenes.map((s) => s.sc));
  let stopped = "";
  try {
    const reply = await o.brain.call({ stage: "V6", system: [{ text: QA_SYSTEM, cache: true }], messages: [{ role: "user", content: [{ text: qaSheet(o) }] }], maxTokens: 1200, effort: "medium" });
    for (const line of String(reply.text ?? "").split("\n")) {
      const m = /^FINDING\s*\|\s*GATE:\s*(G\d+)\s*\|\s*SCENE:\s*(\S+)\s*\|\s*DEFECT:\s*(.+?)\s*(?:\|\s*FIX:\s*(.+))?$/.exec(line.trim());
      if (!m || !QA_GATES.includes(m[1]) || findings.length >= 8) continue;
      const scene = known.has(m[2]) ? m[2] : "-";
      findings.push({ shot: scene, code: `qa-${m[1]}`, detail: m[4] ? `${m[3]} Fix: ${m[4]}` : m[3] });
    }
  } catch (e) {
    // A used-up day stops the whole film (voice.brainDaySpent): the run resumes from its saved stages.
        if (/** @type {any} */ (e)?.daily) throw e;
        if (/** @type {any} */ (e)?.status === 429 || /** @type {any} */ (e)?.permanent) stopped = String(/** @type {any} */ (e)?.message ?? e).slice(0, 160);
  }
  return { findings, called: 1, stopped };
}
