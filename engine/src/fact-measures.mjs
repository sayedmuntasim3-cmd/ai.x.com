/**
 * Reading what a sentence states, exactly: every measure, count, sum, date, year and clock time, spoken ("three hundred
 * and five feet") or written ("305-foot-high", "$322,034,250"), with its unit turned into one base value, so the voice
 * and a government report can be compared ("a hundred gallons a minute" against "0.22 cfs").
 *
 * Built on story-critic's spokenValue (one reader of spoken numbers in the engine). Pure: no model, no network.
 *
 * @typedef {{ value: number, hi: number | null, dim: string, unit: string, base: number, baseHi: number | null, approx: "" | "about" | "over" | "under", said: string, index: number, end: number, noun: string, year?: number | null, month?: number | null, day?: number | null }} Measure
 */
import { spokenValue } from "./story-critic.mjs";

const NUM = new Set("zero one two three four five six seven eight nine ten eleven twelve thirteen fourteen fifteen sixteen seventeen eighteen nineteen twenty thirty forty fifty sixty seventy eighty ninety hundred thousand million billion trillion point".split(" "));
const SCALE = /** @type {Record<string, number>} */ ({ hundred: 100, thousand: 1e3, million: 1e6, billion: 1e9, trillion: 1e12 });
const ORD = /** @type {Record<string, number>} */ ({ first: 1, second: 2, third: 3, fourth: 4, fifth: 5, sixth: 6, seventh: 7, eighth: 8, ninth: 9, tenth: 10, eleventh: 11, twelfth: 12, thirteenth: 13, fourteenth: 14, fifteenth: 15, sixteenth: 16, seventeenth: 17, eighteenth: 18, nineteenth: 19, twentieth: 20, thirtieth: 30 });
export const MONTHS = Object.freeze(["january", "february", "march", "april", "may", "june", "july", "august", "september", "october", "november", "december"]);
const MONTH_ABBR = /** @type {Record<string, number>} */ ({ jan: 1, feb: 2, mar: 3, apr: 4, jun: 6, jul: 7, aug: 8, sep: 9, sept: 9, oct: 10, nov: 11, dec: 12 });

/** One unit of measure: the words that name it, its dimension and its size in the dimension's base unit. Longest phrase first. */
const UNITS = /** @type {[RegExp, string, string, number][]} */ ([
  [/^(?:cubic (?:feet|foot)|cu\.? ?ft\.?) (?:per|a|an|every|each|of water (?:per|every|a|each)) second|^cfs\b|^second[- ]feet/, "flow", "cubic feet a second", 0.0283168],
  [/^cubic (?:metres|meters|metre|meter) (?:per|a|every|of water (?:per|every|a)) second|^m3\/s/, "flow", "cubic metres a second", 1],
  [/^gallons? (?:per|a|every|each|of water (?:per|every|a)) minute|^gpm\b/, "flow", "gallons a minute", 6.30902e-5],
  [/^gallons?,? (?:per|a|every|each|of water (?:per|every|a)) second/, "flow", "gallons a second", 3.78541e-3],
  [/^(?:miles|mile) (?:per|an|a) hour|^mph\b/, "speed", "miles an hour", 0.44704],
  [/^(?:kilomet(?:re|er)s?) (?:per|an) hour|^km\/h/, "speed", "kilometres an hour", 0.277778],
  [/^knots?\b/, "speed", "knots", 0.514444],
  [/^(?:feet|foot) (?:per|a|every|each) day/, "rise", "feet a day", 1],
  [/^(?:feet|foot) (?:per|a|every|each) hour/, "rise", "feet a day", 24],
  [/^(?:feet|foot) (?:per|a|every|each) second/, "speed", "feet a second", 0.3048],
  [/^(?:pounds|pound|lbs?\.?) (?:per|a) square (?:inch|in\.?)|^psi\b/, "pressure", "pounds a square inch", 6894.76],
  [/^(?:pounds|pound|lbs?\.?) (?:per|a) (?:square|cubic) (?:foot|feet)/, "load", "pounds a square foot", 1],
  [/^cubic (?:yards|yard)|^cu\.? yds?\b/, "volume", "cubic yards", 0.764555],
  [/^cubic (?:feet|foot)|^cu\.? ?ft\b/, "volume", "cubic feet", 0.0283168],
  [/^cubic (?:metres|meters|metre|meter)|^m3\b/, "volume", "cubic metres", 1],
  [/^acre[- ]?(?:feet|foot|ft)\b/, "volume", "acre-feet", 1233.48],
  [/^gallons?\b/, "volume", "gallons", 3.78541e-3],
  [/^barrels?\b/, "volume", "barrels", 0.158987],
  [/^(?:litres?|liters?)\b/, "volume", "litres", 1e-3],
  [/^square (?:miles?)\b/, "area", "square miles", 2.58999e6],
  [/^square (?:feet|foot)\b/, "area", "square feet", 0.092903],
  [/^square (?:kilomet(?:re|er)s?)\b/, "area", "square kilometres", 1e6],
  [/^acres?\b/, "area", "acres", 4046.86],
  [/^hectares?\b/, "area", "hectares", 1e4],
  [/^(?:miles?|mi)\b/, "length", "miles", 1609.34],
  [/^(?:kilomet(?:re|er)s?|km)\b/, "length", "kilometres", 1000],
  [/^(?:feet|foot|ft)\b/, "length", "feet", 0.3048],
  [/^yards?\b/, "length", "yards", 0.9144],
  [/^inch(?:es)?\b|^in\.(?= (?:thick|wide|long|deep|diameter|high|by|x))/, "length", "inches", 0.0254],
  [/^(?:millimet(?:re|er)s?|mm)\b/, "length", "millimetres", 1e-3],
  [/^(?:centimet(?:re|er)s?|cm)\b/, "length", "centimetres", 1e-2],
  [/^(?:metres?|meters?|m)\b(?!\.)/, "length", "metres", 1],
  [/^(?:tonnes?|metric tons?)\b/, "mass", "tonnes", 1000],
  [/^tons?\b/, "mass", "tons", 907.185],
  [/^(?:pounds?|lbs?)\b/, "mass", "pounds", 0.453592],
  [/^(?:kilograms?|kg)\b/, "mass", "kilograms", 1],
  [/^(?:megawatts?|mw)\b/, "power", "megawatts", 1],
  [/^kilowatts?\b/, "power", "megawatts", 1e-3],
  [/^(?:percent|per cent|%)/, "percent", "percent", 1],
  [/^(?:degrees?|°)/, "degrees", "degrees", 1],
  [/^seconds?\b/, "duration", "seconds", 1],
  [/^minutes?\b/, "duration", "minutes", 60],
  [/^hours?\b/, "duration", "hours", 3600],
  [/^days?\b/, "duration", "days", 86400],
  [/^weeks?\b/, "duration", "weeks", 604800],
  [/^months?\b/, "duration", "months", 2.6298e6],
  [/^years?\b/, "duration", "years", 3.15576e7],
  [/^decades?\b/, "duration", "decades", 3.15576e8],
  [/^(?:us |u\.s\. )?dollars?\b/, "money", "dollars", 1],
]);

const ABBR = /\b(?:Mr|Mrs|Ms|Dr|St|Mt|Ft|Sr|Jr|Gen|Col|Lt|Capt|Sgt|Gov|Sen|Rep|Prof|No|Nos|Fig|Figs|El|Sta|Vol|pp?|vs|Inc|Co|Corp|Ltd|Bros|approx|ca|Jan|Feb|Mar|Apr|Jun|Jul|Aug|Sept?|Oct|Nov|Dec|cu|ft|in|yds?|lbs?|Ave|Blvd|U\.S|U\.K|U\.S\.A|[A-Z])\.$/;

/**
 * The sentences of any page or OCR text: broken lines joined, words split by a line end repaired, abbreviations
 * ("St. Francis", "a.m.", "Fig. 3") never taken for a full stop.
 * @param {string} text @returns {string[]}
 */
export function factSentences(text) {
  // A double-spaced report has a blank line under every line: a break inside a sentence is not a new paragraph.
  /** @type {string[]} */
  const paras = [];
  for (const block of String(text ?? "").replace(/\u00ad/g, "").replace(/([a-z])-\s*\n\s*([a-z])/g, "$1$2").split(/\n\s*\n+/)) {
    const b = block.replace(/\f/g, " ").trim();
    if (!b) continue;
    const had = paras[paras.length - 1];
    if (had && !/[.!?:]["'”’)\]]*\d{0,3}$/.test(had) && (/^[a-z$(\d]/.test(b) || (had.split("\n").pop() ?? "").trim().length >= 60) && !/^\d+\s*$/.test(b)) paras[paras.length - 1] = `${had}\n${b}`;
    else paras.push(b);
  }
  /** @type {string[]} */
  const out = [];
  for (const para of paras) {
    const t = para.replace(/\s+/g, " ").trim();
    if (!t) continue;
    let from = 0;
    for (const m of t.matchAll(/[.!?…]+["'”’)\]]*(?:(?<=[a-z]\.|[a-z]\.["”])\d{1,3})?\s+(?=["'“‘(]?[A-Z0-9])/g)) {
      const upto = t.slice(from, m.index + 1);
      if (/^\./.test(m[0]) && ABBR.test(upto)) continue;
      // "11:57 a.m. The dam" ends a sentence; "11:57 a.m. June 5" and "at 7 a.m. Saturday" do not.
      const next = t.slice(m.index + m[0].length, m.index + m[0].length + 12);
      if (/\b[ap]\.m\.$/i.test(upto) && /^(?:January|February|March|April|May|June|July|August|Sept|Octo|Novem|Decem|Mon|Tues|Wednes|Thurs|Fri|Satur|Sun|[A-Z]{2,3}T\b|\d)/.test(next)) continue;
      const s = t.slice(from, m.index + m[0].length).trim();
      if (s) out.push(s);
      from = m.index + m[0].length;
    }
    const tail = t.slice(from).trim();
    if (tail) out.push(tail);
  }
  return out;
}

/** @param {string} w */
const low = (w) => w.toLowerCase();
/** @param {number} y */
const isYear = (y) => Number.isInteger(y) && y >= 1600 && y <= 2100;

/**
 * Every measure in one sentence, in order. A number that only counts words of speech ("one of them", "the first time")
 * is left out; "hi" is set for a range ("twenty to thirty").
 * @param {string} sentence @returns {Measure[]}
 */
export function measuresIn(sentence) {
  const t = String(sentence ?? "").replace(/[’‘]/g, "'").replace(/[–—]/g, "-");
  /** @type {Measure[]} */
  const out = [];
  /** @type {[number, number][]} */
  const used = [];
  const taken = (/** @type {number} */ a, /** @type {number} */ b) => used.some(([x, y]) => a < y && b > x);
  /** @param {Partial<Measure> & { value: number, dim: string, index: number, end: number }} m */
  const push = (m) => { used.push([m.index, m.end]); out.push({ hi: null, unit: "", base: m.value, baseHi: null, approx: approxOf(t.slice(Math.max(0, m.index - 34), m.index)), noun: "", said: t.slice(m.index, m.end).trim(), ...m }); };

  // Clock times: "11:57 a.m.", "1057 hours", "eleven fifty-five in the morning", "nine o'clock", "seven thirty".
  const clock = (/** @type {number} */ h, /** @type {number} */ min, /** @type {string} */ half, /** @type {number} */ a, /** @type {number} */ b) => {
    let hour = h % 12;
    if (/p/i.test(half)) hour += 12;
    push({ value: hour * 60 + min, dim: "clock", unit: half ? "" : "either half", index: a, end: b, base: hour * 60 + min });
  };
  for (const m of t.matchAll(/\b(\d{1,2}):(\d{2})(?::\d{2})?\s*([ap])?\.?\s?(?:rn|m)?\b\.?/gi)) {
    if (Number(m[1]) > 23 || Number(m[2]) > 59) continue;
    clock(Number(m[1]), Number(m[2]), m[3] ?? (Number(m[1]) > 12 ? "p" : halfNear(t, m.index + m[0].length)), m.index, m.index + m[0].length);
  }
  for (const m of t.matchAll(/\b(\d{1,2})\s*([ap])\.?\s?m\b\.?/gi)) if (!taken(m.index, m.index + m[0].length) && Number(m[1]) <= 12) clock(Number(m[1]), 0, m[2], m.index, m.index + m[0].length);
  const HOUR = "one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve";
  const MIN = "(?:oh[- ](?:one|two|three|four|five|six|seven|eight|nine)|ten|eleven|twelve|thirteen|fourteen|fifteen|sixteen|seventeen|eighteen|nineteen|(?:twenty|thirty|forty|fifty)(?:[- ](?:one|two|three|four|five|six|seven|eight|nine))?)";
  for (const m of t.matchAll(new RegExp(`\\b(?:(at|by|around|about|before|after|until|between|since|from|and|past)\\s+(?:about\\s+)?)?(${HOUR})[- ](${MIN})\\b(?:\\s+(a\\.?m|p\\.?m|in the (?:morning|afternoon|evening)|at night))?`, "gi"))) {
    const lead = m[1] ? m[0].search(new RegExp(`(?:${HOUR})[- ]`, "i")) : 0;
    const a = m.index + lead, b = m.index + m[0].length;
    const after = t.slice(b, b + 24);
    // A clock needs a sign: its half of the day, or a time word before it with no unit after ("around eleven thirty,").
    const half = m[4] ?? "";
    if (!half && !(m[1] && !/^(?:about|and)$/i.test(m[1]) && /^(?:\s*[,.;]|\s+(?:and|the|a|workers|something|when|on)\b|$)/i.test(after)) && !(/^and$/i.test(m[1] ?? "") && /\bbetween\b/i.test(t.slice(Math.max(0, a - 30), a)))) continue;
    if (/^\s*(?:hundred|thousand|million|billion|percent|feet|miles|people|years|tons|dollars)/i.test(after)) continue;
    const minWord = low(m[3]).replace(/^oh[- ]/, "");
    clock(spokenValue([low(m[2])]), spokenValue(minWord.split(/[- ]/)), half ? (/p|after|even|night/i.test(half.replace(/^at /, "")) && !/a\.?m|morning/i.test(half) ? "p" : "a") : halfNear(t, b), a, b);
  }
  for (const m of t.matchAll(new RegExp(`\\b(${HOUR}|\\d{1,2})\\s+o'clock(?:\\s+(in the (?:morning|afternoon|evening)|(?:that|at) (?:night|morning|evening)))?`, "gi"))) {
    if (taken(m.index, m.index + m[0].length)) continue;
    const h = /^\d/.test(m[1]) ? Number(m[1]) : spokenValue([low(m[1])]);
    clock(h, 0, m[2] ? (/morning/i.test(m[2]) ? "a" : "p") : halfNear(t, m.index + m[0].length), m.index, m.index + m[0].length);
  }

  // "Between 11:45 and 12:00", "from 7:30 to 8:00": one clock with two ends. "Before eleven o'clock" is an open one.
  const clocks = out.filter((x) => x.dim === "clock").sort((a, b) => a.index - b.index);
  for (let i = 0; i + 1 < clocks.length; i += 1) if (/^\s*(?:and|to|-|until)\s*$/.test(t.slice(clocks[i].end, clocks[i + 1].index)) && /\b(?:between|from)\s+(?:about\s+)?$/i.test(t.slice(Math.max(0, clocks[i].index - 16), clocks[i].index)) && clocks[i + 1].value >= clocks[i].value) { clocks[i].hi = clocks[i].baseHi = clocks[i + 1].value; }
  for (const c of clocks) { const b = t.slice(Math.max(0, c.index - 16), c.index); if (/\b(?:before|by)\s+(?:about\s+)?$/i.test(b)) c.approx = "under"; else if (/\b(?:after|since)\s+(?:about\s+)?$/i.test(b)) c.approx = "over"; }

  // Dates: "June 5, 1976", "June fifth, nineteen seventy-six", "5 June 1976", "November of nineteen seventy-five".
  const MONTH = `(${MONTHS.join("|")}|jan|feb|mar|apr|jun|jul|aug|sept?|oct|nov|dec)`;
  const YEAR = `(1[6-9]\\d{2}|20\\d{2}|(?:sixteen|seventeen|eighteen|nineteen|twenty)[- ](?:hundred|oh[- ]\\w+|(?:ten|eleven|twelve|thirteen|fourteen|fifteen|sixteen|seventeen|eighteen|nineteen|(?:twenty|thirty|forty|fifty|sixty|seventy|eighty|ninety)(?:[- ](?:one|two|three|four|five|six|seven|eight|nine))?))|two thousand(?:(?: and)? (?:one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve|thirteen|fourteen|fifteen|sixteen|seventeen|eighteen|nineteen|twenty(?:[- ](?:one|two|three|four|five|six))?))?)`;
  const ORDW = "(?:twenty|thirty)[- ](?:first|second|third|fourth|fifth|sixth|seventh|eighth|ninth)|" + Object.keys(ORD).join("|");
  const dates = [
    { rx: new RegExp(`\\b${MONTH}\\b\\.?\\s+(?:the\\s+)?(\\d{1,2}(?:st|nd|rd|th)?|${ORDW})\\b(?!:)(?:(?:,|,? of)?\\s+${YEAR}\\b)?`, "gi"), m: 1, d: 2, y: 3 },
    { rx: new RegExp(`\\b(\\d{1,2})(?:st|nd|rd|th)?\\s+(?:of\\s+)?${MONTH}\\b\\.?(?:,?\\s+${YEAR}\\b)?`, "gi"), m: 2, d: 1, y: 3 },
    { rx: new RegExp(`\\b${MONTH}\\b\\.?(?:,|,? of)?\\s+${YEAR}\\b`, "gi"), m: 1, d: 0, y: 2 },
  ];
  for (const d of dates) for (const m of t.matchAll(d.rx)) {
    const a = m.index, b = m.index + m[0].length;
    if (taken(a, b)) continue;
    const mw = low(m[d.m]);
    // "may" the verb: only the capitalised month counts.
    if (/^(?:may|march|mar)$/.test(mw) && !/[A-Z]/.test(m[d.m][0])) continue;
    const month = MONTHS.indexOf(mw) + 1 || MONTH_ABBR[mw] || 0;
    const day = d.d && m[d.d] ? dayValue(m[d.d]) : null;
    if (day !== null && !(day >= 1 && day <= 31)) continue;
    const year = m[d.y] ? yearValue(m[d.y]) : null;
    push({ value: (year ?? 0) * 10000 + month * 100 + (day ?? 0), dim: "date", unit: "", index: a, end: b, year, month, day });
  }
  // Bare years.
  for (const m of t.matchAll(new RegExp(`(?<![\\d,.$#-])\\b${YEAR}\\b(?![\\d,]*\\d|[\\s-]+(?:and )?(?:one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve|twenty|thirty|forty|fifty|sixty|seventy|eighty|ninety|hundred|thousand|million|billion)\\b|\\s*(?:%|feet|foot|ft\\b|miles|people|tons|pounds|cubic|acres|gallons|acre|dollars|metres|meters|psi|men|workers|homes))`, "gi"))) {
    const a = m.index, b = m.index + m[0].length;
    if (taken(a, b)) continue;
    const y = yearValue(m[1]);
    if (!isYear(y)) continue;
    if (/^two thousand$/i.test(m[1]) && !/\b(?:in|by|since|of|until|from|year)\s+$/i.test(t.slice(Math.max(0, a - 8), a))) continue;
    if (/hundred$/i.test(m[1]) && !/\b(?:in|by|since|until|year)\s+$/i.test(t.slice(Math.max(0, a - 8), a))) continue;
    push({ value: y, dim: "year", unit: "", index: a, end: b, year: y });
  }

  // Everything else: runs of digits and number words, then their unit or the thing counted.
  /** @type {{ w: string, a: number, b: number, num: boolean }[]} */
  const toks = [];
  for (const m of t.matchAll(/\d[\d,]*(?:\.\d+)?|[A-Za-z']+|[$%°]/g)) {
    const w = low(m[0]);
    toks.push({ w, a: m.index, b: m.index + m[0].length, num: /^\d/.test(w) || NUM.has(w) });
  }
  for (let i = 0; i < toks.length; i += 1) {
    const first = toks[i];
    const aHundred = /^(?:a|an)$/.test(first.w) && toks[i + 1] && toks[i + 1].w in SCALE;
    if ((!first.num && !aHundred) || taken(first.a, first.b)) continue;
    // "Several hundred feet", "a few thousand people": no figure is stated.
    if (first.w === "point" || (first.w in SCALE && /\b(?:several|few|many|some)\s+$/i.test(t.slice(Math.max(0, first.a - 10), first.a)))) continue;
    const run = readNumber(toks, i, t);
    if (!run || !Number.isFinite(run.value)) continue;
    let { value, next: j } = run;
    let hi = null;
    // A range: "twenty to thirty", "40 or 50", "between 11 and 14", "4 to 5". One unit covers both ends.
    const link = toks[j];
    const dash = t.slice(toks[j - 1].b, toks[j]?.a ?? t.length) === "-" && toks[j]?.num && /^\d/.test(toks[j].w) && /^\d/.test(toks[j - 1].w);
    if ((link && /^(?:to|or)$/.test(link.w)) || dash || (link?.w === "and" && /\bbetween\s+(?:about\s+)?$/i.test(t.slice(Math.max(0, first.a - 18), first.a)))) {
      const at = dash ? j : j + 1;
      const r2 = toks[at] ? readNumber(toks, at, t) : null;
      if (r2 && Number.isFinite(r2.value) && r2.value > 0) {
        if (r2.scale > 1 && value < 1000 && run.scale === 1) value *= r2.scale;
        if (r2.value > value) { hi = r2.value; j = r2.next; } else if (run.scale > 1) { value = run.value; }
      }
    }
    const end = toks[j - 1].b;
    const dollar = t[first.a - 1] === "$" || (i > 0 && toks[i - 1].w === "$");
    const rest = t.slice(end).replace(/^[\s-]+/, "").replace(/^and a half\s+/, "");
    if (/^and a half\b/.test(t.slice(end).trim())) value += 0.5;
    if (dollar) { push({ value, hi, dim: "money", unit: "dollars", index: first.a - 1, end }); i = j - 1; continue; }
    // "Two thirds", "four out of five": shares, as a percentage.
    const share = /^(?:out of|in|of every)\s+(\w+)/i.exec(rest);
    const fr = /^(half|halves|thirds?|quarters?|fourths?|fifths?|tenths?)\b/i.exec(rest);
    if (fr && value < 10) { const den = { h: 2, t: 3, q: 4, f: 4 }[low(fr[1])[0]] ?? 0; const d2 = /^fif/i.test(fr[1]) ? 5 : /^ten/i.test(fr[1]) ? 10 : den; push({ value: Math.round((value / d2) * 1000) / 10, dim: "percent", unit: "percent", index: first.a, end: end + 1 + fr[1].length }); i = j; continue; }
    if (share && value <= 10 && NUM.has(low(share[1])) && /^out|^of every/i.test(rest)) { const d2 = spokenValue([low(share[1])]); if (d2 > value) { push({ value: Math.round((value / d2) * 1000) / 10, dim: "percent", unit: "percent", index: first.a, end: end + 1 + share[0].length }); i = j + 2; continue; } }
    const lowRest = low(rest).replace(/^(?:more|other|full|vertical|additional|or so)\s+/, "");
    const unit = UNITS.find(([rx]) => rx.test(lowRest));
    if (unit) {
      const len = /** @type {RegExpExecArray} */ (unit[0].exec(lowRest))[0].length;
      const at = low(t).indexOf(lowRest.slice(0, Math.max(3, len)), end);
      push({ value, hi, dim: unit[1], unit: unit[2], base: value * unit[3], baseHi: hi === null ? null : hi * unit[3], index: first.a, end: at >= 0 && at - end < 24 ? at + len : end });
      i = j - 1; continue;
    }
    // A count needs a thing counted. Small spoken numbers ("one", "two of them") are speech unless they count people or things that matter.
    const verb = /\b(killed|killing|injured|injuring|drowned|drowning|claimed|claiming)\s+(?:about |at least |some |more than |nearly |over |an estimated )?$/i.exec(t.slice(Math.max(0, first.a - 40), first.a));
    const noun = countedNoun(rest) || (verb ? low(verb[1]).replace(/ing$/, "ed").replace("claimed", "killed") : "");
    if (!noun) { if (/\d/.test(first.w) && value >= 13) push({ value, hi, dim: "count", unit: "", noun: "", index: first.a, end }); i = j - 1; continue; }
    if (value < 3 && !PEOPLE.test(noun)) { i = j - 1; continue; }
    push({ value, hi, dim: "count", unit: "", noun, index: first.a, end });
    i = j - 1;
  }
  return out.sort((x, y) => x.index - y.index);
}

/** Things worth counting even when the number is small. */
export const PEOPLE = /^(?:people|persons?|lives|deaths?|dead|men|women|children|workers?|victims?|survivors?|fatalities|residents?|passengers?|crew|crewmen|engineers?|bodies|injur\w*|died|drowned|killed|drown\w*|families|vehicles?|cars?|bridges?|dams?|towers?|bulldozers?|operators?|motorists?|drivers?|guests?)$/;

/** @param {string} before */
function approxOf(before) {
  const b = before.toLowerCase();
  if (/(?:more than|over|at least|exceeding|exceeded|upwards of|not less than|excess of)\s+(?:an? |about |some )?\$?$/.test(b)) return "over";
  if (/(?:less than|under|below|fewer than|up to|nearly|almost|close to|as much as|as many as|at most)\s+(?:an? |about )?\$?$/.test(b)) return /nearly|almost|close to|up to|as m/.test(b.slice(-22)) ? "about" : "under";
  if (/(?:about|around|roughly|some|approximately|estimated|approx\.?|perhaps|probably|estimated at|maybe|ca\.?)\s+(?:an? )?\$?$/.test(b)) return "about";
  return "";
}

/** Which half of the day a clock without a.m. or p.m. belongs to, from the words around it. @param {string} t @param {number} at */
function halfNear(t, at) {
  const near = t.slice(at, at + 40).toLowerCase();
  if (/^\s*(?:and \w+ )?(?:\w+ )?(?:in the morning|that morning)/.test(near) || /\bmorning\b/i.test(t)) return "a";
  if (/\b(?:afternoon|evening|that night|at night|p\.?m)\b/i.test(t)) return "p";
  return "";
}

/** @param {string} w */
function dayValue(w) {
  const x = low(w).replace(/(?:st|nd|rd|th)$/, (s, i) => (/\d/.test(w) ? "" : s));
  if (/^\d+$/.test(x)) return Number(x);
  const parts = low(w).split(/[- ]/);
  return parts.length === 2 ? spokenValue([parts[0]]) + (ORD[parts[1]] ?? NaN) : ORD[parts[0]] ?? NaN;
}

/** @param {string} w */
function yearValue(w) {
  if (/^\d{4}$/.test(w)) return Number(w);
  const parts = low(w).split(/[- ]+/).filter((x) => x !== "and");
  if (parts[1] === "hundred") return spokenValue([parts[0]]) * 100;
  if (parts[1] === "oh") return spokenValue([parts[0]]) * 100 + spokenValue([parts[2]]);
  return spokenValue(parts);
}

/** @param {{ w: string, a: number, b: number, num: boolean }[]} toks @param {number} i @param {string} t */
function readNumber(toks, i, t) {
  const first = toks[i];
  if (!first) return null;
  let j = i, scale = 1;
  if (/^\d/.test(first.w)) {
    let v = Number(first.w.replace(/,/g, "").replace(/\.$/, ""));
    j = i + 1;
    // "1-1/4 inch" and "3/4": a fraction is read as its own number, never as 4.
    const frac = /^[- ]?(\d)\/(\d{1,2})\b/.exec(t.slice(first.b));
    if (frac && Number(frac[2])) { v += Number(frac[1]) / Number(frac[2]); j = i + 3; } else if (t[first.b] === "/" && toks[j] && /^\d+$/.test(toks[j].w) && Number(toks[j].w) && Number(toks[j].w) < 65 && v < Number(toks[j].w)) { v /= Number(toks[j].w); j += 1; }
    while (toks[j] && toks[j].w in SCALE) { v *= SCALE[toks[j].w]; scale *= SCALE[toks[j].w]; j += 1; }
    return { value: v, next: j, scale };
  }
  /** @type {string[]} */
  const run = [];
  if (/^an?$/.test(first.w)) { run.push("one"); j += 1; }
  while (toks[j]) {
    const w = toks[j].w;
    const gap = j > i ? t.slice(toks[j - 1].b, toks[j].a) : " ";
    if (!/^[\s-]*$/.test(gap)) break;
    if (NUM.has(w)) {
      // Two numbers side by side are not one ("two one-inch rods"; "twenty twenty" is a year, read before).
      const prev = run[run.length - 1];
      if (prev && !(prev in SCALE) && prev !== "point" && !(w in SCALE) && w !== "point") {
        const pv = spokenValue([prev]), wv = spokenValue([w]);
        if (!(pv >= 20 && pv < 100 && wv < 10) && !run.includes("point")) break;
      }
      run.push(w); if (w in SCALE) scale = Math.max(scale, SCALE[w]); j += 1;
    } else if (w === "and" && run.length && run[run.length - 1] in SCALE && toks[j + 1] && NUM.has(toks[j + 1].w) && !(toks[j + 1].w in SCALE)) j += 1;
    else break;
  }
  while (run[run.length - 1] === "point") { run.pop(); j -= 1; }
  if (!run.length) return null;
  // "Six point four million": the scale after a spoken decimal multiplies it.
  let after = 1;
  while (run.includes("point") && run[run.length - 1] in SCALE) after *= SCALE[/** @type {string} */ (run.pop())];
  return { value: spokenValue(run) * after, next: j, scale };
}

const SKIP_ADJ = /^(?:of|the|more|other|new|old|small|large|big|huge|separate|different|major|local|nearby|young|innocent|brave|and|by|additional|known|reported|official|total|wooden|steel|concrete|american|full|head)$/;
const NOT_NOUN = /^(?:and|or|but|to|in|on|at|for|from|with|by|as|is|was|were|are|be|been|had|has|have|that|which|who|it|they|he|she|we|you|this|these|those|the|a|an|out|after|before|when|if|so|then|than|per|times?|into|over|under|about|did|do|does|would|could|will|can|may|might|not|no|there|here|because|until|while)$/;

/** The thing a count counts: "eleven people" → people; "seven thousand five hundred claims" → claims. @param {string} rest */
function countedNoun(rest) {
  if (/^[,;:.()?!"]/.test(rest)) return "";
  // "Eleven lost their lives", "two hundred were injured", "Six of them drowned": the verb says what is counted.
  const fate = /^(?:of (?:them|these|those|the (?:victims|dead)) |others? |(?:were|was|had) )?(?:(?:lost|gave) their lives|(?:had )?(?:died|drowned|perished)|(?:were )?(killed|dead|injured|hurt|wounded|missing))\b/i.exec(rest);
  if (fate) return low(fate[1] ?? "died");
  const ws = (rest.split(/[,;:.()?!"]/)[0].match(/[A-Za-z']+/g) ?? []).slice(0, 5).map(low);
  for (let i = 0; i < Math.min(4, ws.length); i += 1) {
    const w = ws[i];
    if (w === "head" && ws[i + 1] === "of") return ws[i + 2] ?? "head";
    if (NOT_NOUN.test(w) && w !== "of") return "";
    if (SKIP_ADJ.test(w)) continue;
    // An adjective before the noun ("eleven confirmed deaths"): the last word before a small word is the noun.
    let k = i;
    while (!PEOPLE.test(ws[k]) && k + 1 < ws.length && k < i + 2 && !NOT_NOUN.test(ws[k + 1]) && ws[k + 1] !== "of" && !/(?:ed|ing|ly)$/.test(ws[k + 1]) && !/s$/.test(ws[k])) k += 1;
    return ws[k];
  }
  return "";
}

/**
 * Does this place in the narration tell of an event older than the film's own? The film opens on its event, so a year
 * said just before that is earlier than every year of the opening belongs to another story. No year on either side: no claim.
 * @param {string} text @param {number} at
 */
export function olderEventsLine(text, at) {
  const years = (/** @type {string} */ x) => [...x.matchAll(/\b(1[789]\d\d|20\d\d)\b(?!s)/g)].map((m) => Number(m[1]));
  const opening = years(text.slice(0, 1500));
  const near = at < 1500 ? [] : years(text.slice(Math.max(0, at - 400), at));
  return opening.length > 0 && near.length > 0 && /** @type {number} */ (near.at(-1)) < Math.min(...opening);
}

const YEAR_ONES = ["one", "two", "three", "four", "five", "six", "seven", "eight", "nine"];
const YEAR_TEENS = ["ten", "eleven", "twelve", "thirteen", "fourteen", "fifteen", "sixteen", "seventeen", "eighteen", "nineteen"];
const YEAR_TENS = ["twenty", "thirty", "forty", "fifty", "sixty", "seventy", "eighty", "ninety"];
const SPOKEN_YEAR = new RegExp(`\\b(?:(eighteen|nineteen|twenty)[\\s-]+(?:(${YEAR_TEENS.join("|")})|(${YEAR_TENS.join("|")})(?:[\\s-]+(${YEAR_ONES.join("|")}))?|oh[\\s-]+(${YEAR_ONES.join("|")}))|two thousand(?:\\s+and)?(?:[\\s-]+(?:(${YEAR_TEENS.join("|")})|(${YEAR_TENS.join("|")})(?:[\\s-]+(${YEAR_ONES.join("|")}))?|(${YEAR_ONES.join("|")})))?)\\b`, "gi");

/**
 * A voice film's script is written to be read aloud, so its years are words ("nineteen seventy-six"):
 * the same text with each spoken year as digits, so a title can carry the year the film says. Pure.
 * @param {string} text
 */
export function digitYears(text) {
  const n = (/** @type {string[]} */ list, /** @type {string | undefined} */ w) => (w ? list.indexOf(w.toLowerCase()) : -1);
  return String(text ?? "").replace(SPOKEN_YEAR, (m, cent, teen, tens, one, oh, kTeen, kTens, kOne, kSolo) => {
    if (cent) {
      const c = { eighteen: 18, nineteen: 19, twenty: 20 }[/** @type {"eighteen"} */ (cent.toLowerCase())];
      const y = teen ? 10 + n(YEAR_TEENS, teen) : tens ? 20 + 10 * n(YEAR_TENS, tens) + (one ? 1 + n(YEAR_ONES, one) : 0) : 1 + n(YEAR_ONES, oh);
      return String(c * 100 + y);
    }
    const y = kTeen ? 10 + n(YEAR_TEENS, kTeen) : kTens ? 20 + 10 * n(YEAR_TENS, kTens) + (kOne ? 1 + n(YEAR_ONES, kOne) : 0) : kSolo ? 1 + n(YEAR_ONES, kSolo) : 0;
    return String(2000 + y);
  });
}
