/**
 * The research crew of a voiceover film. Six research roles (research-people-orgs, research-date-check,
 * research-statistics, research-fact-ledger, research-primary-source, research-counterevidence) read an
 * idea film's script; here they read the OWNER'S TRANSCRIPT and pull out every concrete thing a viewer should
 * SEE: named people, organisations, places (with lat/lon when known), dates, numbers with units, named objects
 * and mechanisms. Each gets exact archive search strings, most specific first, and a number, place or mechanism
 * may get a kit graphic spec (render/graphics/from-shot.mjs reads it as a designed card).
 *
 * Code first (extractSeeables: no model, always works), then an optional free-brain pass (researchCrew) that only
 * ADDS exact queries and graphic specs. Whatever a brain returns is validated in code: a number or name that is
 * not literally in the scene's words is dropped; nothing is invented. The hook is in voice-visuals.mjs
 * planVoiceVisuals (queries first) and local/voice-film.mjs (applyCrewGraphics after the shot plan).
 * Pure: no I/O, runs in the browser and in Node.
 */
import { roleCraft } from "./role-craft.mjs";
import { searchAnchor } from "./search-anchor.mjs";

/** @typedef {{ sc: string, start: number, end: number, narration: string, words?: { text: string, start: number, end: number }[] }} CrewScene */
/** @typedef {{ type: "callout" | "geomap" | "datachart" | "mechanism", text?: string, lat?: number, lon?: number, label?: string, title?: string, bars?: { label: string, value: number }[] }} CrewGraphic */
/** @typedef {{ kind: "person" | "org" | "place" | "date" | "number" | "object" | "mechanism", name: string, queries: string[], at?: number, value?: number, unit?: string, qualifier?: string, pairText?: string, pairAt?: number, lat?: number, lon?: number, graphic?: CrewGraphic, by?: "code" | "brain" }} Seeable */
/** @typedef {{ sc: string, seeables: Seeable[] }} SceneSeeables */

const MAX_PER_SCENE = 8;
const MAX_QUERIES = 6;
/** Seeables are listed for the picture search in this order: what can be drawn exactly comes first. */
const KIND_ORDER = ["mechanism", "object", "place", "org", "date", "person", "number"];

const ONES = new Map(Object.entries({ zero: 0, one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10, eleven: 11, twelve: 12, thirteen: 13, fourteen: 14, fifteen: 15, sixteen: 16, seventeen: 17, eighteen: 18, nineteen: 19 }));
const TENS = new Map(Object.entries({ twenty: 20, thirty: 30, forty: 40, fifty: 50, sixty: 60, seventy: 70, eighty: 80, ninety: 90 }));
const SCALES = new Map(Object.entries({ hundred: 100, thousand: 1e3, million: 1e6, billion: 1e9 }));
const MONTHS = ["january", "february", "march", "april", "may", "june", "july", "august", "september", "october", "november", "december"];
const ORDINALS = new Map(Object.entries({ first: 1, second: 2, third: 3, fourth: 4, fifth: 5, sixth: 6, seventh: 7, eighth: 8, ninth: 9, tenth: 10, eleventh: 11, twelfth: 12, thirteenth: 13, fourteenth: 14, fifteenth: 15, sixteenth: 16, seventeenth: 17, eighteenth: 18, nineteenth: 19, twentieth: 20, "twenty-first": 21, "twenty-second": 22, "twenty-third": 23, "twenty-fourth": 24, "twenty-fifth": 25, "twenty-sixth": 26, "twenty-seventh": 27, "twenty-eighth": 28, "twenty-ninth": 29, thirtieth: 30, "thirty-first": 31 }));
const UNITS = /^(feet|foot|miles?|meters?|metres?|kilometers?|kilometres?|inches|inch|yards?|tons?|tonnes?|pounds?|gallons?|barrels?|degrees?|percent|people|men|women|workers|crew|miners|passengers|residents|soldiers|dollars|deaths|lives|victims|survivors|injured|acres|volts|psi|hours?|minutes?|seconds?|days?|weeks?|months?|years?|stories|floors|cars|vehicles|homes|houses|bolts|rods|cables|ships|boats)$/i;

const word = (/** @type {string} */ s) => s.toLowerCase().replace(/^[^\p{L}\p{N}$]+|[^\p{L}\p{N}%]+$/gu, "");
const key = (/** @type {string} */ s) => s.toLowerCase().normalize("NFKC").replace(/[^\p{L}\p{N}]+/gu, "");

/**
 * The scene's words as tokens (hyphenated spoken numbers are split), each with its time and whether the word
 * ended a clause (a number never runs across a comma or a full stop).
 * @param {CrewScene} s
 */
function tokensOf(s) {
  const src = s.words?.length ? s.words.map((w) => ({ text: String(w.text), start: Number(w.start), end: Number(w.end) })) : String(s.narration ?? "").split(/\s+/).filter(Boolean).map((t) => ({ text: t, start: NaN, end: NaN }));
  /** @type {{ w: string, raw: string, at: number, brk: boolean }[]} */
  const out = [];
  for (const t of src) {
    const brk = /[.,;:!?)"”]$/.test(t.text);
    const raw = t.text;
    const plain = word(raw);
    // Only "seventy-six" is one number said as two words; "nine-forty" (a time) is not.
    const hy = plain.split("-");
    const parts = hy.length === 2 && TENS.has(hy[0]) && ONES.has(hy[1]) && (ONES.get(hy[1]) ?? 0) < 10 ? hy : [plain];
    parts.forEach((p, i) => out.push({ w: p, raw, at: t.start, brk: brk && i === parts.length - 1 }));
  }
  return out;
}

const isNumWord = (/** @type {string} */ w) => ONES.has(w) || TENS.has(w) || SCALES.has(w);

/**
 * The value of a run of spoken number words: "one hundred fourteen" 114, "four point nine million" 4900000,
 * "nineteen seventy six" 1976 (a year), "two thousand ten" 2010, "twenty ten" 2010.
 * @param {string[]} ws
 * @returns {{ value: number, year: boolean } | null}
 */
export function spokenValue(ws) {
  if (!ws.length) return null;
  const a = ws[0], b = ws[1];
  const hasScale = ws.some((w) => w === "hundred" || w === "thousand" || w === "million" || w === "billion");
  if (!hasScale && ws.length > 1 && (a === "eighteen" || a === "nineteen" || (a === "twenty" && b !== undefined && /^(ten|eleven|twelve|thirteen|fourteen|fifteen|sixteen|seventeen|eighteen|nineteen)$/.test(b)))) {
    const rest = ws.slice(1);
    let v = 0;
    if (rest.length === 1 && (ONES.has(rest[0]) || TENS.has(rest[0]))) v = ONES.get(rest[0]) ?? TENS.get(rest[0]) ?? 0;
    else if (rest.length === 2 && TENS.has(rest[0]) && ONES.has(rest[1]) && (ONES.get(rest[1]) ?? 0) < 10) v = (TENS.get(rest[0]) ?? 0) + (ONES.get(rest[1]) ?? 0);
    else return null;
    const year = (ONES.get(a) ?? TENS.get(a) ?? 0) * 100 + v;
    return year >= 1800 && year <= 2099 ? { value: year, year: true } : null;
  }
  let total = 0, cur = 0, pointAt = -1;
  for (let i = 0; i < ws.length; i += 1) {
    const w = ws[i];
    if (w === "point") { pointAt = i; break; }
    if (ONES.has(w) || TENS.has(w)) cur += ONES.get(w) ?? TENS.get(w) ?? 0;
    else if (w === "hundred") cur = (cur || 1) * 100;
    else if (SCALES.has(w)) { total += (cur || 1) * (SCALES.get(w) ?? 1); cur = 0; }
  }
  let value = total + cur;
  if (pointAt >= 0) {
    let decimal = "";
    for (let i = pointAt + 1; i < ws.length; i += 1) { const d = ONES.get(ws[i]); if (d === undefined || d > 9) break; decimal += String(d); }
    const tailScale = ws.slice(pointAt + 1).find((w) => SCALES.has(w));
    value = Number(`${value}.${decimal || 0}`) * (tailScale ? (SCALES.get(tailScale) ?? 1) : 1);
  }
  return Number.isFinite(value) ? { value: Math.round(value * 1000) / 1000, year: false } : null;
}

/** Return the complete unit heard, including an explicit rate denominator, not a volume
 * masquerading as a flow rate. Never infer a denominator not in the voice.
 * @param {ReturnType<typeof tokensOf>} t @param {number} j
 */
function heardUnit(t, j) {
  if (t[j - 1]?.brk || !t[j] || !UNITS.test(t[j].w)) return "";
  const unit = t[j].w;
  if (!t[j].brk && /^(?:a|an|per)$/.test(t[j + 1]?.w ?? "") && !t[j + 1]?.brk && /^(?:seconds?|minutes?|hours?|days?|weeks?|months?|years?)$/.test(t[j + 2]?.w ?? "")) {
    return `${unit} ${t[j + 1].w} ${t[j + 2].w}`;
  }
  return unit;
}

/** Repeating the same explicit place value after "and" means separate quantities,
 * not one number: "six hundred and nine hundred" is 600, 900, not 60,900.
 * A smaller place value or plain remainder still belongs to the first number
 * ("two thousand and three hundred", "a hundred and fifty").
 * @param {string[]} run @param {ReturnType<typeof tokensOf>} t @param {number} k
 */
function repeatedScaleAfterAnd(run, t, k) {
  const scale = run[run.length - 1];
  if (!SCALES.has(scale)) return false;
  for (let j = k + 1; j < t.length && isNumWord(t[j].w); j += 1) {
    if (SCALES.has(t[j].w)) return t[j].w === scale;
    if (t[j].brk) break;
  }
  return false;
}

/** The literal bound or approximation immediately preceding a number.
 * "More than 88 miles" must never become an exact 88 on screen.
 * @param {ReturnType<typeof tokensOf>} t @param {number} i
 */
function quantityQualifier(t, i) {
  for (const count of [3, 2, 1]) {
    const before = t.slice(Math.max(0, i - count), i);
    if (before.length !== count || before.some(w => w.brk)) continue;
    const phrase = before.map(w => w.w).join(" ");
    if (/^(?:more than|less than|fewer than|at least|at most|about|around|roughly|approximately|nearly|almost|over|under|(?:no|not) (?:more than|less than|fewer than|over|under))$/.test(phrase)) return phrase;
  }
  return "";
}

/** @param {string} q */
function qualifierKind(q) {
  if (/^(?:about|around|roughly|approximately)$/.test(q)) return "approx";
  if (/^(?:more than|over)$/.test(q)) return "greater";
  if (/^(?:less than|fewer than|under)$/.test(q)) return "less";
  if (/^(?:nearly|almost)$/.test(q)) return "near-below";
  if (/^(?:no|not) (?:more than|over)$/.test(q)) return "at most";
  if (/^(?:no|not) (?:less than|fewer than|under)$/.test(q)) return "at least";
  return q;
}

/**
 * Every number and date the scene says, spoken or in digits.
 * @param {CrewScene} s
 * @returns {{ kind: "number" | "date", name: string, value: number, unit: string, at: number, qualifier?: string, pairText?: string, pairAt?: number }[]}
 */
export function spokenNumbers(s) {
  const t = tokensOf(s);
  /** @type {{ kind: "number" | "date", name: string, value: number, unit: string, at: number, from: number, qualifier?: string, pairText?: string, pairAt?: number }[]} */
  const out = [];
  for (let i = 0; i < t.length; i += 1) {
    const w = t[i].w;
    const qualifier = quantityQualifier(t, i);
    const dig = /^\$?(\d[\d,]*(?:\.\d+)?)(%|st|nd|rd|th)?$/.exec(w);
    if (dig) {
      if (dig[2] && dig[2] !== "%") continue;
      let value = Number(dig[1].replace(/,/g, ""));
      if (!Number.isFinite(value)) continue;
      let j = i + 1;
      const scale = t[j] && SCALES.has(t[j].w) && !t[i].brk ? t[j].w : "";
      if (scale) { value *= SCALES.get(scale) ?? 1; j += 1; }
      const unitTok = heardUnit(t, j);
      const isYear = !dig[2] && !scale && /^\d{4}$/.test(dig[1]) && value >= 1800 && value <= 2099;
      out.push({ kind: isYear ? "date" : "number", name: isYear ? String(value) : `${dig[1]}${scale ? ` ${scale}` : ""}${dig[2] === "%" ? "%" : ""}`, value, unit: dig[2] === "%" ? "percent" : unitTok, at: t[i].at, from: i, ...(!isYear && qualifier ? { qualifier } : {}) });
      i = j - 1;
      continue;
    }
    let j = i;
    if ((w === "a" || w === "an") && t[i + 1] && SCALES.has(t[i + 1].w) && !t[i].brk) j = i + 1;
    if (!isNumWord(t[j].w)) continue;
    /** @type {string[]} */
    const run = [];
    let k = j;
    while (k < t.length) {
      const x = t[k].w;
      if (isNumWord(x)) run.push(x);
      else if (x === "and" && run.length && /hundred|thousand|million/.test(run[run.length - 1]) && t[k + 1] && isNumWord(t[k + 1].w)) {
        if (repeatedScaleAfterAnd(run, t, k)) break;
        /* "a hundred and twenty" */
      }
      else if (x === "point" && run.length && t[k + 1] && ONES.has(t[k + 1].w)) run.push(x);
      else if (run.includes("point") && ONES.has(x)) run.push(x);
      else break;
      k += 1;
      if (t[k - 1].brk) break;
    }
    let v = spokenValue(run);
    // A spoken half belongs to the preceding whole before any following scale:
    // "thirty-nine and a half million dollars" is 39.5 million, not 1 million.
    // Require the literal uninterrupted phrase and a following measurement unit.
    let half = false;
    if (v && !v.year && !run.includes("point") && !/^(?:thousand|million|billion)$/.test(run.at(-1) ?? "") &&
        !t[k - 1]?.brk && t.slice(k, k + 3).map(x => x.w).join(" ") === "and a half" &&
        !t.slice(k, k + 3).some(x => x.brk)) {
      let end = k + 3;
      const scale = /^(?:thousand|million|billion)$/.test(t[end]?.w ?? "") ? SCALES.get(t[end].w) ?? 1 : 1;
      if (scale > 1) end += 1;
      if (heardUnit(t, end)) {
        v = { value: (v.value + 0.5) * scale, year: false };
        k = end;
        half = true;
      }
    }
    if (!v || (v.value < 2 && !half && !run.includes("point"))) { i = Math.max(i, k - 1); continue; }
    const unitTok = heardUnit(t, k);
    out.push({ kind: v.year ? "date" : "number", name: String(v.value), value: v.value, unit: unitTok, at: t[j].at, from: i, ...(!v.year && qualifier ? { qualifier } : {}) });
    i = k - 1;
  }
  // A spoken approximate pair can share its trailing unit: "about forty
  // and sixty gallons a minute" is two approximate flow rates, not an
  // unlabelled 40 followed by an exact 60. Only carry the explicit
  // approximation through an adjacent, uninterrupted numeric conjunction.
  for (let j = 1; j < out.length; j += 1) {
    const a = out[j - 1], b = out[j];
    const between = t.slice(a.from, b.from);
    if (a.kind !== "number" || b.kind !== "number" || a.unit || !b.unit || b.qualifier ||
        qualifierKind(a.qualifier ?? "") !== "approx" || between.at(-1)?.w !== "and" ||
        between.some(x => x.brk || !isNumWord(x.w) && !/^\$?\d[\d,.]*$/.test(x.w) && !/^(?:a|an|and|point)$/.test(x.w))) continue;
    a.unit = b.unit;
    b.qualifier = a.qualifier;
    // Only one graphic is allowed per scene: keep both observations in it.
    a.pairText = b.pairText = `${a.qualifier} ${shown(a.value)} and ${shown(b.value)} ${b.unit}`;
    a.pairAt = b.pairAt = b.at;
  }
  // Full dates: "April 20th, 2010", "June fifth, nineteen seventy-six".
  /** @type {typeof out} */
  const dates = [];
  for (let i = 0; i < t.length - 1; i += 1) {
    const m = MONTHS.indexOf(t[i].w);
    if (m < 0) continue;
    const dayTok = t[i + 1].w;
    const day = ORDINALS.get(dayTok) ?? (/^\d{1,2}(?:st|nd|rd|th)?$/.test(dayTok) ? Number(dayTok.replace(/\D/g, "")) : null);
    if (!day || day > 31) continue;
    const yr = out.find((x) => x.kind === "date" && x.from >= i + 2 && x.from <= i + 3);
    const month = MONTHS[m][0].toUpperCase() + MONTHS[m].slice(1);
    dates.push({ kind: "date", name: `${month} ${day}${yr ? `, ${yr.value}` : ""}`, value: yr?.value ?? 0, unit: "", at: t[i].at, from: i });
  }
  return [...dates, ...out].map(({ from: _f, ...rest }) => rest);
}

/** Named things that can be drawn: label -> kind. A phrase here is exact enough for an archive search. */
const THINGS = /** @type {[string, "mechanism" | "object"][]} */ ([
  ["blowout preventer", "mechanism"], ["cement barrier", "mechanism"], ["cement job", "mechanism"], ["negative pressure test", "mechanism"], ["pressure test", "mechanism"], ["drill pipe", "mechanism"], ["riser", "mechanism"], ["shear ram", "mechanism"], ["float collar", "mechanism"], ["centralizer", "mechanism"],
  ["hanger rod", "mechanism"], ["box girder", "mechanism"], ["gusset plate", "mechanism"], ["suspension cable", "mechanism"], ["expansion joint", "mechanism"], ["eyebar", "mechanism"], ["spillway", "mechanism"], ["abutment", "mechanism"], ["footing", "mechanism"], ["levee", "mechanism"], ["core trench", "mechanism"], ["grout curtain", "mechanism"], ["key trench", "mechanism"], ["lateral buckling", "mechanism"], ["resonance", "mechanism"], ["flutter", "mechanism"], ["punching shear", "mechanism"], ["load path", "mechanism"], ["rivet", "mechanism"],
  ["walkway", "object"], ["atrium", "object"], ["drilling rig", "object"], ["rig floor", "object"], ["control room", "object"], ["lifeboat", "object"], ["reactor", "object"], ["turbine", "object"], ["embankment", "object"], ["reservoir", "object"], ["penstock", "object"], ["steel truss", "object"], ["girder", "object"],
]);
const THING_RE = THINGS.map(([t, kind]) => ({ t, kind, re: new RegExp(`\\b${t.replace(/ /g, "\\s+")}s?\\b`, "i") }));

const CALENDAR = new Set([...MONTHS, "monday", "tuesday", "wednesday", "thursday", "friday", "saturday", "sunday"]);
const STARTERS = new Set(["the", "a", "an", "and", "but", "so", "then", "it", "its", "he", "she", "they", "we", "you", "i", "this", "that", "these", "those", "in", "on", "at", "by", "for", "from", "with", "as", "if", "when", "while", "after", "before", "now", "first", "second", "third", "not", "no", "yes", "what", "why", "how", "who", "where", "there", "here", "his", "her", "their", "our", "one", "two", "three", "once", "today", "later", "meanwhile", "still", "just", "even", "every", "each", "some", "many", "most", "all", "both", "because", "until", "since", "however", "inside", "outside", "over", "under", "between", "within", "without", "during", "about", "against", "among", "total", "next", "last", "finally", "eventually", "years", "congress", "american", "americans"]);
const ORG_HEAD = /\b(Administration|Agency|Bureau|Corps|Commission|Company|Corporation|Corp|Inc|Ltd|Board|Department|Guard|Navy|Army|Institute|University|Council|Association|Group|Industries|Service|Survey|Authority|Office|Committee|Foundation|Laboratory|Engineers|Reclamation|Petroleum|Energy|Drilling|Oil|Steel|Construction|Contractors)\b/;
const ORG_KNOWN = new Set(["bp", "transocean", "halliburton", "cameron", "ntsb", "csb", "nist", "noaa", "nara", "osha", "fema", "nasa", "epa", "usgs", "fbi", "uscg", "asce", "ferc", "mms", "boemre"]);
const OBJECT_HEAD = /\b(Dam|Bridge|Tower|Towers|Rig|Horizon|Canal|Tunnel|Hotel|Regency|Building|Plant|Reactor|Station|Skyway|Titanic|Reservoir|Powerhouse|Walkway|Atrium|Condominium|Condos|Stadium|Refinery)\b/;
const PLACE_HEAD = /\b(River|Lake|Gulf|Bay|Sea|Ocean|Canyon|Valley|Mountain|Mountains|Island|County|City|Creek|Falls|Strait|Basin|Harbor|Harbour|Coast|Peninsula|State)\b/;
const NOT_NAME = /^(?:Mr|Mrs|Ms|Dr|Sir|Chapter|Part|God|Earth)$/;

/** @type {Readonly<Record<string, [number, number]>>} lat, lon of places a map can show (well-known sites). */
export const PLACE_COORDS = Object.freeze({
  "deepwater horizon": [28.7366, -88.3659], "macondo": [28.7381, -88.3866], "gulf of mexico": [25, -90], "new orleans": [29.9511, -90.0715], "houston": [29.7604, -95.3698], "galveston": [29.3013, -94.7977],
  "tacoma": [47.2529, -122.4443], "tacoma narrows": [47.2686, -122.5516], "seattle": [47.6062, -122.3321], "san francisco": [37.7749, -122.4194], "golden gate bridge": [37.8199, -122.4783], "los angeles": [34.0522, -118.2437], "hoover dam": [36.016, -114.7377],
  "boston": [42.3601, -71.0589], "chicago": [41.8781, -87.6298], "pittsburgh": [40.4406, -79.9959], "philadelphia": [39.9526, -75.1652], "new york": [40.7128, -74.006], "manhattan": [40.7831, -73.9712], "brooklyn": [40.6782, -73.9442],
  "three mile island": [40.1531, -76.7248], "harrisburg": [40.2732, -76.8867], "johnstown": [40.3267, -78.922], "minneapolis": [44.9778, -93.265], "miami": [25.7617, -80.1918], "surfside": [25.8782, -80.1227], "kansas city": [39.0997, -94.5786],
  "teton dam": [43.9141, -111.5352], "idaho": [44.0682, -114.742], "oroville": [39.5138, -121.5564], "chernobyl": [51.389, 30.099], "pripyat": [51.4045, 30.0549], "fukushima": [37.4211, 141.0328], "bhopal": [23.2599, 77.4126], "tokyo": [35.6762, 139.6503],
  "london": [51.5074, -0.1278], "paris": [48.8566, 2.3522], "dhaka": [23.8103, 90.4125], "cape canaveral": [28.3922, -80.6077], "kennedy space center": [28.5721, -80.648], "panama canal": [9.08, -79.68], "suez canal": [30.5852, 32.2654],
});

/** @param {string} s */
const titleCase = (s) => s.replace(/\b\p{L}/gu, (c) => c.toUpperCase());

/**
 * Names in a line of narration: runs of capitalised words (with "of" and "the" inside); a sentence opener alone is not a name.
 * @param {string} text
 */
export function capitalisedRuns(text) {
  /** @type {string[]} */
  const out = [];
  for (const sentence of text.split(/(?<=[.!?])\s+/)) {
    const toks = sentence.split(/\s+/).filter(Boolean);
    /** @type {string[]} */
    let cur = [];
    let startIdx = 0;
    const flush = () => {
      while (cur.length && (STARTERS.has(word(cur[0])) || CALENDAR.has(word(cur[0])) || NOT_NAME.test(cur[0]))) { cur.shift(); startIdx = -1; }
      while (cur.length && /^(of|the|de|la|and)$/i.test(cur[cur.length - 1])) cur.pop();
      if (cur.length) {
        const name = cur.join(" ").replace(/['’]s$/, "");
        const single = !name.includes(" ");
        if (!(single && (startIdx === 0 || startIdx === -1) && !/^\p{Lu}{2,6}$/u.test(name) && !(name.toLowerCase() in PLACE_COORDS))) out.push(name);
      }
      cur = [];
    };
    toks.forEach((tk, i) => {
      const clean = tk.replace(/^[("“']+|[)"”,.;:!?]+$/g, "");
      const cap = (/^\p{Lu}[\p{L}'’.-]*$/u.test(clean) && !/^\p{Lu}$/u.test(clean)) || /^\p{Lu}{2,6}$/u.test(clean);
      const link = /^(of|the|de|la)$/.test(clean) && cur.length > 0 && toks[i + 1] !== undefined && /^\p{Lu}/u.test(toks[i + 1]);
      if (cap || link) { if (!cur.length) startIdx = i; cur.push(clean); } else flush();
      if (/[,.;:!?]$/.test(tk)) flush();
    });
    flush();
  }
  return out;
}

/** @param {string} name */
export function classify(name) {
  const low = name.toLowerCase();
  if (OBJECT_HEAD.test(name)) return /** @type {const} */ ("object");
  if (low in PLACE_COORDS || PLACE_HEAD.test(name)) return "place";
  if (ORG_KNOWN.has(low) || ORG_HEAD.test(name) || /^\p{Lu}{2,6}$/u.test(name)) return "org";
  return name.split(" ").length >= 2 ? "person" : null;
}

/**
 * The exact archive searches for one seeable, most specific first.
 * @param {Seeable} s @param {string} subject the film's subject ("Deepwater Horizon oil spill")
 * @param {number | null} year
 */
function queriesFor(s, subject, year) {
  const n = s.name;
  // Dec 17: the topic's anchor ("lighthouse"), not the whole topic ("Fresnel lens and the lighthouse": an AND search
  // that found nothing); a plain one-word thing is never searched alone ("storm" found any storm). search-anchor.mjs.
  const anchor = searchAnchor(subject);
  const sub = anchor && !key(anchor).includes(key(n)) && !key(n).includes(key(anchor)) ? anchor : "";
  const plainThing = s.kind === "object" && !/\s/.test(n) && /^\p{Ll}/u.test(n);
  /** @type {string[]} */
  let q = [];
  if (s.kind === "mechanism") q = [`${n} ${sub}`, `${n} diagram`, `${n} cutaway`, `${n} NTSB report figure`, `${n} schematic`, n];
  else if (s.kind === "object") q = plainThing && sub ? [`${n} ${sub}`, `${sub} ${n} historic photograph`, sub] : [`${n} ${sub}`, `${n} historic photograph`, `${n} ${year ?? ""}`, `${n} Library of Congress HABS`, `${n} aerial`, n];
  else if (s.kind === "place") q = [`${n} ${year ?? ""}`, `${n} ${sub}`, `${n} aerial`, `${n} historic photograph`, `${n} NOAA`, n];
  else if (s.kind === "org") q = [`${n} ${sub}`, `${n} ${year ?? ""}`, `${n} headquarters`, `${n} logo`, n];
  else if (s.kind === "person") q = [`${n} ${sub}`, `${n} portrait`, n];
  else if (s.kind === "date") q = sub ? [`${sub} ${s.name}`, `${sub} newspaper ${s.name.slice(-4)}`] : [];
  return [...new Set(q.map((x) => x.replace(/\s+/g, " ").trim()).filter(Boolean))].slice(0, MAX_QUERIES);
}

/** A number as a viewer reads it: 100000000 -> "100 million", 16000 -> "16,000". @param {number} v */
function shown(v) {
  const trim = (/** @type {number} */ x) => String(Math.round(x * 100) / 100);
  if (v >= 1e9) return `${trim(v / 1e9)} billion`;
  if (v >= 1e6) return `${trim(v / 1e6)} million`;
  return v >= 1000 && v < 1800 || v > 2099 ? v.toLocaleString("en-US") : String(v);
}

/** Every number in a text's digits. */
const digitsOf = (/** @type {string} */ t) => [...t.matchAll(/\d[\d,]*(?:\.\d+)?/g)].map((m) => Number(m[0].replace(/,/g, ""))).filter((v) => Number.isFinite(v));

/**
 * The seeables of every scene found in code: no model, no network, the same answer every run.
 * @param {CrewScene[]} scenes
 * @param {{ topic?: string, structure?: any }} [o]
 * @returns {SceneSeeables[]}
 */
export function extractSeeables(scenes, o = {}) {
  const subject = String(o.topic ?? "").trim();
  return scenes.map((s) => {
    const text = String(s.narration ?? "");
    /** @type {Map<string, Seeable>} */
    const found = new Map();
    const put = (/** @type {Seeable} */ x) => { const k = `${x.kind}:${key(x.name)}`; if (!found.has(k)) found.set(k, { ...x, by: "code" }); };
    const nums = spokenNumbers(s);
    const year = nums.find((n) => n.kind === "date" && n.value)?.value ?? null;
    for (const t of THING_RE) if (t.re.test(text)) put({ kind: t.kind, name: t.t, queries: [] });
    for (const raw of capitalisedRuns(text)) {
      const kind = classify(raw);
      if (!kind) continue;
      const c = PLACE_COORDS[raw.toLowerCase()];
      put({ kind, name: raw, queries: [], ...((kind === "place" || kind === "object") && c ? { lat: c[0], lon: c[1] } : {}) });
    }
    // Places the list knows, even in lower case ("houston").
    const have = () => [...found.values()].map((f) => key(f.name));
    for (const g of Object.keys(PLACE_COORDS)) {
      if (new RegExp(`\\b${g.replace(/ /g, "\\s+")}\\b`, "i").test(text) && !have().some((h) => h.includes(key(g)))) put({ kind: "place", name: titleCase(g), queries: [], lat: PLACE_COORDS[g][0], lon: PLACE_COORDS[g][1] });
    }
    for (const n of nums) {
      if (n.kind === "date") put({ kind: "date", name: n.name, queries: [], at: n.at, value: n.value });
      else if (n.value >= 2 && (n.unit || n.value >= 10)) put({ kind: "number", name: `${n.value >= 1000 ? shown(n.value) : n.name}${n.unit ? ` ${n.unit}` : ""}`, queries: [], at: n.at, value: n.value, unit: n.unit, ...(n.qualifier ? { qualifier: n.qualifier } : {}), ...(n.pairText ? { pairText: n.pairText, pairAt: n.pairAt } : {}) });
    }
    const list = [...found.values()].map((x) => ({ ...x, queries: queriesFor(x, subject, year) }));
    // A seeable another longer one of its kind contains ("Horizon" in "Deepwater Horizon") is not listed twice.
    const pruned = list.filter((x) => !list.some((y) => y !== x && y.kind === x.kind && key(y.name).length > key(x.name).length && key(y.name).includes(key(x.name))));
    pruned.sort((a, b) => KIND_ORDER.indexOf(a.kind) - KIND_ORDER.indexOf(b.kind));
    return { sc: s.sc, seeables: pruned.slice(0, MAX_PER_SCENE) };
  });
}

/**
 * The code's own graphic ideas: a place with coordinates becomes a map, a number with a unit becomes a callout,
 * a mechanism the voice names becomes a mechanism card. A valid brain spec replaces these.
 * @param {Seeable} s @returns {CrewGraphic | null}
 */
function codeGraphic(s) {
  if ((s.kind === "place" || s.kind === "object") && Number.isFinite(s.lat) && Number.isFinite(s.lon)) return { type: "geomap", lat: /** @type {number} */ (s.lat), lon: /** @type {number} */ (s.lon), label: s.name };
  if (s.kind === "mechanism") return { type: "mechanism", text: s.name };
  if (s.kind === "number" && s.unit) return { type: "callout", text: s.pairText ?? [s.qualifier, s.name].filter(Boolean).join(" ") };
  return null;
}

/**
 * A graphic spec from a brain, kept only when every number in it is in the scene's words. Null otherwise.
 * @param {any} g @param {CrewScene} scene @param {Set<number>} said
 * @returns {CrewGraphic | null}
 */
export function validGraphic(g, scene, said) {
  if (!g || typeof g !== "object") return null;
  const type = String(g.type ?? "");
  const text = String(scene.narration ?? "").toLowerCase();
  const inScene = (/** @type {number} */ v) => said.has(v) || said.has(Math.round(v));
  if (type === "geomap") {
    const lat = Number(g.lat), lon = Number(g.lon);
    if (!(Math.abs(lat) <= 90 && Math.abs(lon) <= 180) || (lat === 0 && lon === 0)) return null;
    const label = String(g.label ?? "").slice(0, 40);
    if (!label || !text.includes(label.toLowerCase().split(/[ ,]/)[0])) return null;
    return { type, lat, lon, label };
  }
  if (type === "callout" || type === "mechanism") {
    const t = String(g.text ?? "").trim().slice(0, 60);
    if (!t || digitsOf(t).some((v) => !inScene(v))) return null;
    if (type === "callout") {
      // A model may shorten a code callout, but it cannot turn a measured
      // rate into a quantity. Compare literal units, allowing "a" / "per" /
      // slash notation for a spoken denominator.
      const normalRate = (/** @type {string} */ u) => u.toLowerCase().replace(/\s*\/\s*|\s+(?:a|an|per)\s+/g, " per ").replace(/\b(seconds|minutes|hours|days|weeks|months|years)\b/g, (w) => w.slice(0,-1));
      const spoken = spokenNumbers(scene);
      // Match expanded quantities (400 million = 400000000). Only require a
      // qualifier when every mention of this value in the voice has one.
      for (const n of spokenNumbers({ sc: scene.sc, start: 0, end: 0, narration: t })) {
        const same = spoken.filter(x => x.kind === "number" && x.value === n.value);
        if (n.kind === "number" && same.length && same.every(x => x.qualifier) &&
            !same.some(x => qualifierKind(x.qualifier ?? "") === qualifierKind(n.qualifier ?? ""))) return null;
      }
      for (const v of digitsOf(t)) {
        const measured = spoken.filter((n) => n.kind === "number" && n.value === v && n.unit);
        if (measured.length && measured.every((n) => /\s(?:a|an|per)\s/.test(n.unit)) && !measured.some((n) => normalRate(t).includes(normalRate(n.unit)))) return null;
      }
    }
    if (type === "mechanism" && !text.includes(t.toLowerCase())) return null;
    return { type, text: t };
  }
  if (type === "datachart") {
    const bars = (Array.isArray(g.bars) ? g.bars : []).map((/** @type {any} */ b) => ({ label: String(b?.label ?? "").slice(0, 16), value: Number(b?.value) })).filter((/** @type {{ label: string, value: number }} */ b) => b.label && Number.isFinite(b.value) && b.value >= 0);
    if (bars.length < 2 || bars.length > 6 || bars.some((/** @type {{ value: number }} */ b) => !inScene(b.value))) return null;
    return { type, title: String(g.title ?? "").slice(0, 60), bars };
  }
  return null;
}

/** The numbers a scene says, as a set (every digit in its words and every spoken number). */
function saidNumbers(/** @type {CrewScene} */ s) {
  const set = new Set(digitsOf(String(s.narration ?? "")));
  for (const n of spokenNumbers(s)) if (n.value) { set.add(n.value); for (const d of [1e3, 1e6, 1e9]) if (n.value >= d) set.add(Math.round((n.value / d) * 100) / 100); }
  return set;
}

export const CREW_SYSTEM = [
  "You are the research crew of a documentary film. You read a recording's transcript (scenes SC#### with their words) and list, per scene, every concrete thing a viewer should SEE while it is said.",
  "Answer with one JSON array only: [{\"sc\":\"SC0001\",\"seeables\":[{\"kind\":\"person|org|place|date|number|object|mechanism\",\"name\":\"words exactly as spoken\",\"queries\":[\"3 to 6 exact archive search strings, most specific first\"],\"graphic\":{\"type\":\"callout|geomap|datachart|mechanism\"}}]}].",
  "Rules: a name, date or number must be in the scene's own words; never add a number the scene does not say; never invent a person. Searches name the real thing first, in the archive's own words (Wikimedia Commons, NARA, Library of Congress HABS/HAER, USCG, NOAA, NTSB, CSB, NIST report figures), most specific first.",
  "graphic is optional: callout {type,text} for a spoken number with its unit; geomap {type,lat,lon,label} for a place whose coordinates you know; datachart {type,title,bars:[{label,value}]} only for 2 to 6 numbers the scene says; mechanism {type,text} for a named part the voice explains.",
].join("\n");

/**
 * @param {string} reply
 * @returns {{ sc: string, seeables: any[] }[]}
 */
export function parseCrewReply(reply) {
  const t = String(reply ?? "");
  const a = t.indexOf("["), b = t.lastIndexOf("]");
  const o = t.indexOf("{"), c = t.lastIndexOf("}");
  /** @type {any} */
  let v = null;
  try { if (a >= 0 && b > a) v = JSON.parse(t.slice(a, b + 1)); } catch { /* try the object form */ }
  if (!v) { try { if (o >= 0 && c > o) v = JSON.parse(t.slice(o, c + 1)); } catch { return []; } }
  const rows = Array.isArray(v) ? v : Array.isArray(v?.scenes) ? v.scenes : [];
  return rows.filter((/** @type {any} */ r) => r && typeof r.sc === "string" && Array.isArray(r.seeables));
}

/**
 * The crew's result for the film: the code's seeables, then (with a brain) the brain's exact queries and graphic
 * specs merged in after validation. Works with no brain; a brain that fails changes nothing.
 * @param {{ brain?: { call: (req: any) => Promise<{ text?: string }> } | null, scenes: CrewScene[], topic?: string, structure?: any, batchChars?: number, maxCalls?: number }} o
 * @returns {Promise<{ scenes: SceneSeeables[], brainUsed: boolean, calls: number, dropped: number, stopped: string }>}
 */
export async function researchCrew(o) {
  const base = extractSeeables(o.scenes, { topic: o.topic, structure: o.structure });
  const byId = new Map(base.map((b) => [b.sc, b]));
  const sceneOf = new Map(o.scenes.map((s) => [s.sc, s]));
  const filmSaid = new Set(o.scenes.flatMap((x) => [...saidNumbers(x)]));
  let calls = 0, dropped = 0, stopped = "";
  if (o.brain) {
    const brain = o.brain;
    const system = `${CREW_SYSTEM}\n\n${roleCraft("RC")}`;
    const line = (/** @type {CrewScene} */ s) => `${s.sc} | ${s.narration}`;
    /** @type {CrewScene[][]} */
    const batches = [];
    let cur = /** @type {CrewScene[]} */ ([]), n = 0;
    for (const s of o.scenes) {
      if (cur.length && n + line(s).length > (o.batchChars ?? 5000)) { batches.push(cur); cur = []; n = 0; }
      cur.push(s); n += line(s).length + 1;
    }
    if (cur.length) batches.push(cur);
    const brief = `The film is about: ${o.topic || "(not named: read the words)"}.`;
    /** @param {CrewScene[]} part */
    const ask = async (part) => {
      const reply = await brain.call({ stage: "RC", system: [{ text: system, cache: true }], messages: [{ role: "user", content: [{ text: `${brief}\n\n${part.map(line).join("\n")}` }] }], maxTokens: Math.min(3000, 300 + part.length * 160), effort: "low" });
      calls += 1;
      for (const row of parseCrewReply(reply.text ?? "")) {
        const scene = sceneOf.get(row.sc), mine = byId.get(row.sc);
        if (!scene || !mine) continue;
        const said = saidNumbers(scene);
        const narration = key(scene.narration);
        for (const raw of row.seeables) {
          const kind = String(raw?.kind ?? "");
          const name = String(raw?.name ?? "").trim().slice(0, 80);
          if (!["person", "org", "place", "date", "number", "object", "mechanism"].includes(kind) || !name) { dropped += 1; continue; }
          // Never invent: a name's words are in the scene, and every number in it is said there.
          const nums = digitsOf(name);
          const spoken = spokenNumbers({ sc: "x", start: 0, end: 0, narration: name }).map((x) => x.value).filter(Boolean);
          const wordsOk = kind === "number" || kind === "date" ? true : narration.includes(key(name));
          const numsOk = [...nums, ...spoken].every((v) => said.has(v) || said.has(Math.round(v)));
          const numberHasNumber = kind !== "number" || nums.length > 0 || spoken.length > 0;
          if (!wordsOk || !numsOk || !numberHasNumber) { dropped += 1; continue; }
          const queries = (Array.isArray(raw.queries) ? raw.queries : []).map((/** @type {any} */ q) => String(q ?? "").replace(/\s+/g, " ").trim()).filter((/** @type {string} */ q) => q.length >= 3 && q.length <= 90 && digitsOf(q).every((v) => said.has(v) || filmSaid.has(v)));
          const graphic = validGraphic(raw.graphic, scene, said) ?? undefined;
          const hit = mine.seeables.find((x) => x.kind === kind && key(x.name) === key(name));
          if (hit) { hit.queries = [...new Set([...queries, ...hit.queries])].slice(0, MAX_QUERIES); if (graphic) hit.graphic = graphic; }
          else if (mine.seeables.length < MAX_PER_SCENE) mine.seeables.push({ kind: /** @type {any} */ (kind), name, queries: queries.slice(0, MAX_QUERIES), ...(graphic ? { graphic } : {}), by: "brain" });
        }
      }
    };
    /** @param {CrewScene[]} part @returns {Promise<void>} */
    const fit = async (part) => {
      try { await ask(part); } catch (e) {
        if (/** @type {any} */ (e)?.daily) throw e;
        if (/** @type {any} */ (e)?.tooLarge && part.length > 1) { const h = Math.ceil(part.length / 2); await fit(part.slice(0, h)); await fit(part.slice(h)); return; }
        if (/** @type {any} */ (e)?.status === 429 || /** @type {any} */ (e)?.permanent) stopped = String(/** @type {any} */ (e)?.message ?? e).slice(0, 160);
      }
    };
    for (const b of batches) { if (stopped || calls >= (o.maxCalls ?? 20)) break; await fit(b); }
  }
  // Code graphics for what the brain gave none, and the order the picture search wants.
  for (const sc of byId.values()) {
    for (const x of sc.seeables) if (!x.graphic || x.pairText) { const g = codeGraphic(x); if (g) x.graphic = g; }
    sc.seeables.sort((a, b) => KIND_ORDER.indexOf(a.kind) - KIND_ORDER.indexOf(b.kind));
  }
  return { scenes: base, brainUsed: calls > 0, calls, dropped, stopped };
}

/**
 * The hook for planVoiceVisuals: each shot's SRC group gets the scene's exact queries FIRST and the planner's own
 * queries after (never removed). `first: "line"` turns the order around for a scene a hand-written shot script
 * owns: its own searches stay Q1, the crew's exact named-thing searches follow instead of being dropped (R3: on the
 * 7 Dec Hyatt film the script matched 88 of 88 shots and the crew's queries reached no shot at all).
 * A group with no "label · " prefix (the form sceneFields writes) keeps that form; queries are never repeated.
 * @param {string} line a scene line with "| SRC: ..." @param {Seeable[]} seeables
 * @param {{ first?: "crew" | "line" }} [o]
 * @returns {{ line: string, shots: number }}
 */
export function prependSeeableQueries(line, seeables, o = {}) {
  const usable = seeables.filter((s) => s.queries.length && s.kind !== "number");
  const m = /(\|\s*SRC:\s?)([^|]*?)(?=\s\|\s|$)/.exec(line);
  if (!usable.length || !m) return { line, shots: 0 };
  const groups = m[2].split(/;\s*/).filter(Boolean);
  if (!groups.length) return { line, shots: 0 };
  const lineFirst = o.first === "line";
  const clean = (/** @type {string} */ q) => q.replace(/["“”]/g, "'").replace(/\s+/g, " ").trim();
  let changed = 0;
  const next = groups.map((g, i) => {
    const mine = usable[i % usable.length];
    const own = [...g.matchAll(/\bQ\d+\s*["“]([^"”]+)["”]/g)].map((x) => clean(x[1])).filter(Boolean);
    const bar = g.indexOf(" · ");
    const label = bar > 0 ? g.slice(0, bar).trim() : "";
    const crew = mine.queries.map(clean).filter(Boolean);
    /** @type {string[]} */
    const merged = [];
    // A plain word the code found ("storm") does not outrank what this shot itself names ("clockwork"): on the Dec 17
    // self-test every shot of a scene asked first for the one word the code found in it.
    const plainWord = mine.by !== "brain" && /^\p{Ll}\S*$/u.test(mine.name) && label !== "" && key(label) !== key(mine.name);
    for (const q of lineFirst || plainWord ? [...own, ...crew] : [...crew, ...own]) {
      if (!merged.some((x) => x.toLowerCase() === q.toLowerCase())) merged.push(q);
    }
    // Specific before general (Dec 17): a query whose words all sit inside another query ("lighthouse" inside "keepers
    // lighthouse", a bare "towers" inside "towers lighthouse") goes after every more specific one, so a shot asks for
    // what its own line shows first and the film's subject alone only last.
    const wordsOf = (/** @type {string} */ q) => q.toLowerCase().split(/\s+/).filter(Boolean);
    const general = (/** @type {string} */ q) => merged.some((o) => o !== q && wordsOf(q).every((w) => wordsOf(o).includes(w)));
    const ordered = [...merged.filter((q) => !general(q)), ...merged.filter(general)];
    const kept = ordered.slice(0, MAX_QUERIES + 2);
    if (kept.length === own.length && kept.every((q, k) => q === own[k])) return g;
    changed += 1;
    const qs = kept.map((q, k) => `Q${k + 1} "${q}"`).join(" ");
    return label ? `${label} · ${qs}` : qs;
  });
  return { line: line.replace(m[0], `${m[1]}${next.join("; ")}`), shots: changed };
}

/** @param {number} n */
const clock = (n) => { const t = Math.max(0, n); const h = Math.floor(t / 3600), mm = Math.floor((t % 3600) / 60), ss = (t % 60).toFixed(1).padStart(4, "0"); return `${h}:${String(mm).padStart(2, "0")}:${ss}`; };

/** The text of one graphic shot, in the forms engine/src/timeline.mjs already reads (map with coordinates, chart pairs, a quoted card). */
function graphicShotText(/** @type {CrewGraphic} */ g) {
  const q = (/** @type {string} */ t) => t.replace(/["“”]/g, "'");
  if (g.type === "geomap") return { text: `R1 diagram card map "${q(g.label ?? "")}" (${g.lat}, ${g.lon}) FX-MAP`, type: "diagram", fx: "" };
  if (g.type === "datachart") return { text: `R1 diagram card FX-CHART "${q(g.title ?? "")}" ${(g.bars ?? []).map((b) => `${q(b.label)}: ${b.value}`).join(" ")}`, type: "diagram", fx: "FX-CHART" };
  if (g.type === "mechanism") return { text: `R1 diagram card "${q(g.text ?? "")}"`, type: "diagram", fx: "" };
  return { text: `R1 kinetic-type card "${q(g.text ?? "")}"`, type: "kinetic-type", fx: "FX-COUNTER" };
}

/**
 * The hook for local/voice-film.mjs, after planShots: ONE picture shot of a scene may become a kit graphic when a
 * seeable of that scene has a valid graphic spec. Never the only picture of a scene, never a scene a designed card
 * already holds, never more than a tenth of the picture shots (the variety rule's own share is left to it).
 * A shot a hand-written shot script owns (shot.scripted) is never touched.
 * @param {{ markdown: string, shots: any[] }} plan @param {SceneSeeables[]} crew @param {string[]} [designedTypes]
 * @returns {{ markdown: string, shots: any[], graphics: number, ids: string[] }}
 */
export function applyCrewGraphics(plan, crew, designedTypes = ["title", "kinetic-type", "quote", "document", "timeline", "diagram"]) {
  const shots = plan.shots.map((s) => ({ ...s }));
  const pictures = shots.filter((s) => !designedTypes.includes(s.type)).length;
  const cap = Math.max(1, Math.floor(pictures * 0.1));
  let markdown = plan.markdown;
  /** @type {string[]} */
  const ids = [];
  for (const sc of crew) {
    if (ids.length >= cap) break;
    const g = sc.seeables.find((x) => x.graphic && (x.kind === "number" || x.kind === "place" || x.kind === "object" || x.kind === "mechanism"));
    if (!g?.graphic) continue;
    const mine = shots.filter((s) => s.scene === sc.sc);
    const pics = mine.filter((s) => !designedTypes.includes(s.type));
    if (mine.length - pics.length > 0 || pics.length < 2 || pics.some((s) => s.scripted)) continue;
    const at = g.pairAt ?? g.at;
    const target = (Number.isFinite(at) ? pics.find((s) => /** @type {number} */ (at) >= s.start && /** @type {number} */ (at) < s.end) : null) ?? pics[Math.floor(pics.length / 2)];
    const d = graphicShotText(g.graphic);
    const index = mine.indexOf(target) + 1;
    const row = new RegExp(`^.*\\b${sc.sc}\\b.*$`, "m").exec(markdown)?.[0];
    const sm = row ? /(\|\s*SHOTS:\s?)([^|]*?)(?=\s\|\s|$)/.exec(row) : null;
    if (!row || !sm) continue;
    const parts = sm[2].split(/(?=\(\d+\)\s)/).map((x) => x.trim()).filter(Boolean);
    if (parts.length !== mine.length || !parts[index - 1]) continue;
    const time = /^\(\d+\)\s+(\d+:\d{2}:\d{2}(?:\.\d+)?-\d+:\d{2}:\d{2}(?:\.\d+)?)\s/.exec(parts[index - 1])?.[1] ?? `${clock(target.start)}-${clock(target.end)}`;
    parts[index - 1] = `(${index}) ${time} ${d.text}`;
    let next = row.replace(sm[0], () => `${sm[1]}${parts.join(" ")}`);
    const tm = /(\|\s*TYPE:\s?)([^|]*?)(?=\s\|\s|$)/.exec(next);
    if (tm) {
      const types = tm[2].split(/;\s*/);
      if (types.length === mine.length) { types[index - 1] = d.type; next = next.replace(tm[0], () => `${tm[1]}${types.join("; ")}`); }
    }
    if (d.fx) {
      const fm = /(\|\s*FX:\s?)([^|]*?)(?=\s\|\s|$)/.exec(next);
      if (fm) { if (!fm[2].includes(d.fx)) next = next.replace(fm[0], () => `${fm[1]}${fm[2]}, ${d.fx}`); }
      else next += ` | FX: ${d.fx}`;
    }
    markdown = markdown.replace(row, () => next);
    Object.assign(target, { type: d.type, rung: "R1", subject: g.graphic.text ?? g.graphic.label ?? g.graphic.title ?? g.name, move: "graphic", crewGraphic: g.graphic.type });
    ids.push(target.id);
  }
  return { markdown, shots, graphics: ids.length, ids };
}

/**
 * The one log line of the crew.
 * @param {{ scenes: SceneSeeables[] }} crew @param {number} shots @param {number} graphics
 */
export function crewLine(crew, shots, graphics) {
  // A scene the shot script owns keeps its finds as tags; counting only `seeables` reported "0 seeables" on a film
  // that had 43 of them (7 Dec Hyatt run), which reads as success.
  const n = crew.scenes.reduce((a, s) => a + Math.max(s.seeables.length, /** @type {any} */ (s).tags?.length ?? 0), 0);
  return `research crew: ${n} seeables, ${shots} shots got exact queries, ${graphics} graphics`;
}
