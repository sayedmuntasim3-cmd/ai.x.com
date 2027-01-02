// Drawings a script's visuals file names sentence by sentence ("drawings" in <script>.visuals.json), chosen by a strong model
// when the script is written (docs/missions/any-story/VISUALS-PROMPT.md). The film takes them before the word rules of
// render/explain-general.mjs, after this check: every name, number and action on the screen stands in the sentence or in the
// story's facts. Anything else is refused with its reason; a film without such a list is unchanged.
import { SCENES } from "./explain-scenes.mjs";
import { inDigits } from "../engine/src/spoken-digits.mjs";
import { DENIED, amount, clocked, dateSaid } from "./explain-general.mjs";
import { whyNoFailure } from "./failure-clips.mjs";

/** Per scene, what may be put on it. s: words, n: a number, b: yes/no, a list: one of these. A "!" needs it. */
export const PARAMS = /** @type {Record<string, Record<string, any>>} */ ({
  gUnder: { thing: "s", water: "s" }, gOver: { water: "s", thing: "s" }, gCut: { thing: "s", water: "s", wall: "s" },
  gLevel: { value: "s", water: "s" }, gRust: { thing: "s", host: "s" },
  gCrack: { thing: "s", flaw: ["Crack", "Flaw"], material: ["steel", "concrete"] },
  gColumns: { thing: "s", support: "s", load: "s" }, gHang: { thing: "s", support: "s", chain: "b", river: "b", roof: "b" },
  gLoad: { thing: "s", load: "s" }, gSlide: { thing: "s", below: "s" }, gPressure: { thing: "s", stuff: "s", gas: "b" }, gWind: { thing: "s" },
  gSize: { "value!": "s", "feet!": "n", dir: ["deep", "high", "wide", "long"], thing: "s" }, gBars: { thing: "s", "items!": "items" },
  gTime: { "n!": "n", "unit!": ["second", "minute", "hour", "day", "week", "month", "year"], "value!": "s", thing: "s" },
  gChain: { "steps!": "list" }, gBreach: { thing: "s", water: "s", kind: ["earth", "concrete"] }, gFlood: { stuff: "s", place: "s" },
  gFloors: { thing: "s" }, gStops: { "stops!": "list" }, gRoute: { "value!": "s", from: "s", to: "s" }, gLayers: { thing: "s", core: "b" },
  gWell: { sea: "b", stuff: "s", cement: "b", mud: "b" }, gGates: { thing: "s", water: "s" }, gPiles: { thing: "s", ground: "s" },
  gSilt: { water: "s", stuff: "s" }, gChannel: { water: "s", old: "s", new: "s" }, gSplit: { "percent!": "n", "value!": "s", thing: "s" },
  gJoint: { thing: "s", flaw: "s" }, gTank: { stuff: "s", thing: "s" },
  gDate: { "year!": "n", day: "s", who: "s", deed: ["", "fire", "cut", "law", "paper", "fall", "build"], share: "n" },
  gPlace: { "place!": "s", near: "s", far: "s", dir: ["", "north", "south", "east", "west", "northeast", "northwest", "southeast", "southwest"], river: "b" },
  gMessage: { "from!": "s", "to!": "s", what: "s" },
  gReport: { "kind!": ["Report", "Memo", "Letter", "Study", "Warning", "Findings"], by: "s", year: "n", day: "s", warn: "b" },
  gClock: { "h!": "n", "m!": "n", "value!": "s", part: ["", "am", "pm"] }, gPeople: { "n!": "n", "value!": "s" },
});
/** The scenes a file may name: the general ones, no story's own. */
export const NAMEABLE = Object.keys(PARAMS);
/** Plain names of what a drawing itself shows: they claim nothing. */
const PLAIN = /^(?:water|river|lake|dam|wall|columns|load|weight|pressure|rust|crack|flaw|tank|concrete|steel bar|deck|old course|shorter way)$/i;

const flat = (/** @type {unknown} */ s) => ` ${inDigits(String(s ?? "").replace(/%/g, " percent")).toLowerCase().replace(/(\d),(?=\d{3})/g, "$1").replace(/['’]/g, "").replace(/[^a-z0-9.]+/g, " ").replace(/\.(?!\d)/g, " ").replace(/\s+/g, " ").trim()} `;
/** A sentence that asks the viewer to imagine something else. */
const COMPARED = /^(?:(?:and|but|now|so),? )?(?:picture|imagine|think of|consider|suppose)\b/i;
const NUMBER_WORDS = "(?:zero|one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve|thirteen|fourteen|fifteen|sixteen|seventeen|eighteen|nineteen|twenty|thirty|forty|fifty|sixty|seventy|eighty|ninety|hundred|thousand|million|billion)";
const SPOKEN = new RegExp(`\\b(?:(?:a|an) (?=hundred|thousand|million|billion))?${NUMBER_WORDS}(?:[ -](?:and[ -])?${NUMBER_WORDS})*\\b`, "gi");

/** Every number a text gives, in figures or in words. @param {string} text */
function statedNumbers(text) {
  const out = new Set();
  for (const m of text.replace(/(\d),(?=\d{3})/g, "$1").matchAll(/\d+(?:\.\d+)?/g)) out.add(Number(m[0]));
  for (const m of text.matchAll(SPOKEN)) {
    out.add(amount(m[0]));
    // "two point five million", "nineteen seventy three"
    const d = dateSaid(`in ${m[0]}`);
    if (d) out.add(d.year);
  }
  // "more than a year"
  if (/\ban? (?:second|minute|hour|day|week|month|year)\b/i.test(text)) out.add(1);
  for (const s of text.split(/(?<=[.!?])\s+/)) { const d = dateSaid(s); if (d) out.add(d.year); }
  return out;
}

/**
 * One entry against its sentence. Returns the reason it is refused, or "".
 * @param {any} d @param {string} text the sentence @param {string} facts
 */
export function whyRefused(d, text, facts) {
  if (d.scene === "none") return "";
  if (!NAMEABLE.includes(d.scene)) return `no general scene "${d.scene}"`;
  if (/\?["”']?$/.test(text)) return "the sentence is a question";
  if (COMPARED.test(text)) return "the sentence is a comparison, not the thing itself";
  const said = flat(text), all = said + flat(facts), numbers = statedNumbers(`${text}\n${facts}`);
  if (!Array.isArray(d.actions) || !d.actions.length) return "no action";
  for (const x of d.actions) {
    if (!SCENES[d.scene].actions[x?.a]) return `${d.scene} has no action "${x?.a}"`;
    const at = text.toLowerCase().indexOf(String(x.word ?? "").toLowerCase());
    if (!x.word || at < 0) return `the action's words "${x.word ?? ""}" are not in the sentence`;
    if (/\b(?:just )?like (?:a|an)\b/i.test(text.slice(0, at))) return `"${x.word}" is said of a comparison`;
    const clause = text.slice(0, at).split(/[,;:]| but | and /).pop() ?? "";
    // A message that does not get through is said with a "no": that is what the drawing shows.
    if (x.a !== "stop" && DENIED.test(clause)) return `"${x.word}" is denied in the sentence`;
  }
  const rules = PARAMS[d.scene], g = d.g ?? {};
  for (const key of Object.keys(rules)) {
    const name = key.replace("!", ""), v = g[name];
    if (key.endsWith("!") && (v === undefined || v === "")) return `${d.scene} needs "${name}"`;
  }
  const claim = (/** @type {unknown} */ v) => typeof v === "string" && (PLAIN.test(v) || all.includes(flat(v)));
  const figure = (/** @type {unknown} */ v) => typeof v === "number" && numbers.has(v);
  for (const [name, v] of Object.entries(g)) {
    const kind = rules[name] ?? rules[`${name}!`];
    if (kind === undefined) return `${d.scene} takes no "${name}"`;
    if (v === "" || v === undefined) continue;
    if (Array.isArray(kind)) { if (!kind.includes(v)) return `"${name}" must be one of ${kind.filter(Boolean).join(", ")}`; }
    else if (kind === "b") { if (typeof v !== "boolean") return `"${name}" must be true or false`; }
    else if (kind === "n") { if (!(figure(v) || name === "m" && v === 0 || name === "share" && v === 0)) return `the number ${v} ("${name}") is not in the sentence or the facts`; }
    else if (kind === "s") { if (!claim(v)) return `"${v}" ("${name}") is not in the sentence or the facts`; }
    else if (kind === "list") { if (!Array.isArray(v) || v.length < 2 || !v.every(claim)) return `"${name}" needs two or more, each in the sentence or the facts`; }
    else if (kind === "items") { if (!Array.isArray(v) || v.length < 2 || !v.every((i) => figure(i?.n) && claim(i?.value) && (!i.name || claim(i.name)))) return `"items" need two or more numbers that are in the sentence or the facts`; }
  }
  if (d.scene === "gPlace" && g.dir && !said.includes(` ${g.dir} `)) return "the sentence gives no such direction";
  if (d.scene === "gClock") { const c = clocked(text); if (!c || c.h !== g.h || c.m !== g.m) return "the sentence gives no such time of day"; }
  if (d.scene === "gDate" && !statedNumbers(text).has(g.year)) return "the sentence gives no such year";
  return "";
}

/**
 * Each entry of a visuals file on its sentence of the film.
 * @param {any[]} drawings @param {{ text: string }[]} sentences @param {string} facts
 * @returns {{ told: Map<number, any>, refused: { quote: string, scene: string, why: string }[] }}
 */
export function namedDrawings(drawings, sentences, facts = "") {
  const told = new Map();
  /** @type {{ quote: string, scene: string, why: string }[]} */ const refused = [];
  // The quote is matched by its words as written: a number cut in two by the quote's end reads differently in figures.
  const bare = (/** @type {string} */ t) => ` ${t.toLowerCase().replace(/['’]/g, "").replace(/[^a-z0-9]+/g, " ").trim()} `;
  const plain = sentences.map((s) => bare(s.text));
  for (const d of Array.isArray(drawings) ? drawings : []) {
    const quote = String(d?.quote ?? ""), no = (/** @type {string} */ why) => refused.push({ quote, scene: String(d?.scene ?? ""), why });
    const want = bare(quote);
    if (want.trim().split(" ").length < 3) { no("the quote needs three words or more"); continue; }
    const i = plain.findIndex((p, k) => !told.has(k) && p.includes(want));
    // Not said in this film (a short test window, a changed script): nothing to draw.
    if (i < 0) { no("not said"); continue; }
    const why = whyRefused(d, sentences[i].text, facts);
    if (why) { no(why); continue; }
    // A stored 3D shot of the failure: refused on its own, so the flat drawing of the entry still stands.
    const not3d = d.failure ? whyNoFailure(d.failure, sentences[i].text, facts, sentences.map((s) => s.text).join(" ")) : "";
    if (not3d) no(`3D shot: ${not3d}`);
    told.set(i, not3d ? { ...d, failure: undefined } : d);
  }
  return { told, refused };
}
