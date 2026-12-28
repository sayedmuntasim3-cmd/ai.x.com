import {planMoments,attachMoments,PACE} from "../engine/src/voice-moments.mjs";
// A clock time, a date, a distance in miles, a volume, and a height, a depth or a length in feet, said in words ("nine forty-one", "five thousand feet of water"), drawn: a clock
// face whose hands turn to the time, and the size to scale beside a thing whose size everyone knows (graphics/motion-kit.mjs clockface, toscale).
// The numbers in a script are written as words, so nothing that looks for digits ever saw them. Only a whole phrase counts: a range, a
// distance with no direction, or a time with no hour draws nothing. The drawings go in by visual-plan.mjs, under the film's own laws.
import { spokenValue } from "../engine/src/story-critic.mjs";
import { MOMENT_OPEN } from "../engine/src/cold-open.mjs";
import { CUBIC_FEET } from "./graphics/motion-kit.mjs";

export const SAID = Object.freeze({ seconds: 5, lead: 0.3, apart: 25 });

const ONES = "one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve|thirteen|fourteen|fifteen|sixteen|seventeen|eighteen|nineteen";
const TENS = "twenty|thirty|forty|fifty|sixty|seventy|eighty|ninety";
const SMALL = `(?:(?:${TENS})(?: (?:one|two|three|four|five|six|seven|eight|nine))?|${ONES}|\\d{1,2})`;
const HOUR = "(?:one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve|\\d{1,2})";
const BIG = `(?:an? (?=hundred|thousand))?(?:(?:${ONES}|${TENS}|(?:hundred|thousand)(?: and)?|\\d[\\d,]*)(?: |$))+`;
const PART = "(?: (?:in the|that|this|the next|the same) (morning|afternoon|evening)| at (night))?";
const ABOUT = "(?:(about|around|roughly|nearly|almost|shortly|just|more than|less than|over|some|at least) )?";

const value = (/** @type {string} */ s) => { const w = s.trim().replace(/,/g, "").split(/\s+/); return w.length === 1 && /^\d+$/.test(w[0]) ? Number(w[0]) : w.some((x) => /\d/.test(x)) ? NaN : spokenValue(w.filter((x) => x !== "and" && x !== "a" && x !== "an")); };

const CLOCKS = /** @type {[RegExp, (m: RegExpExecArray) => [number, number] | null][]} */ ([
  [new RegExp(`\\b${ABOUT}(half|quarter|(?:a )quarter|${SMALL})(?: minutes?)? (past|after|to|before) (${HOUR}|midnight|noon)(?: o'clock)?(?! (?:and|hundred|thousand|feet|foot|hours?|minutes?|seconds?|days?|miles?|men|people|million|other|of|more|years?|weeks?|months?)\\b)${PART}`, "g"), (m) => {
    const hour = /midnight|noon/.test(m[4]) ? 12 : value(m[4]), n = m[2] === "half" ? 30 : m[2].endsWith("quarter") ? 15 : value(m[2]);
    // "Five to nine" men is a range: without "minutes" only a half, a quarter or a named end is a time.
    if (!/minutes?/.test(m[0]) && !/half|quarter|midnight|noon|o'clock/.test(m[0])) return null;
    if (m[2] === "half" && !/past|after/.test(m[3])) return null;
    return /past|after/.test(m[3]) ? [hour, n] : [hour === 1 ? 12 : hour - 1, 60 - n];
  }],
  [new RegExp(`\\b(?:at|by|until|from|before|after) ${ABOUT}(${HOUR}) ((?:${TENS})(?: (?:one|two|three|four|five|six|seven|eight|nine))?|ten|eleven|twelve|${ONES.split("|").slice(12).join("|")})(?! (?:feet|foot|hours?|minutes?|seconds?|days?|miles?|men|people|percent|hundred|thousand|million|tons?|pounds?|years?))${PART}`, "g"), (m) => [value(m[2]), value(m[3])]],
  [new RegExp(`\\b${ABOUT}(${HOUR}) o'clock${PART}`, "g"), (m) => [value(m[2]), 0]],
  [new RegExp(`\\b(?:at|by|until|from|before|after) ${ABOUT}(${HOUR})(?: (?:in the|that) (morning|afternoon|evening)| at (night))`, "g"), (m) => [value(m[2]), 0]],
]);
// "Below the toe of the dam" is along the river, "above sea level" is a height nobody sees, and "a thirty-foot wall of water" has no "feet of water".
const DOWN = "deep|down|of water|underground|underwater|below (?:the )?(?:sea ?floor|surface|ground|top|crest|water|sea ?bed|street|deck)", UP = "high|tall|above(?! sea| the sea)|into the air", LONG = "long|wide|across";
const SIZE = new RegExp(`\\b${ABOUT}(${BIG})feet (?:(${DOWN})|(${UP})|(${LONG}))\\b`, "g");

// People and stretches of time the voice counts: one figure for each person, one bar for each minute or day (number-drawings.mjs draws
// the same for a number card). An age, a rate, "years ago" and a part of a larger count ("of the eleven men") are no count to draw.
const COUNTS = new RegExp(`\\b${ABOUT}(${BIG})(men|women|people|workers|survivors|passengers|children|miners|firefighters|minutes|hours|days|weeks|months|years)\\b(?! (?:ago|old|of age|a |per |past|to|before|after|earlier|later than))`, "g");
const LEAST = Object.freeze({ people: 5, span: 4 }), MOST = Object.freeze({ people: 200, span: 100 });

// A date, a distance in miles and a volume (motion-kit.mjs calpage, distance, cube). A rate ("cubic feet every second"), square miles, a
// speed, a range and "miles of wire" are none of these.
const MONTH = ["january", "february", "march", "april", "may", "june", "july", "august", "september", "october", "november", "december"];
const NTH = ["first", "second", "third", "fourth", "fifth", "sixth", "seventh", "eighth", "ninth", "tenth", "eleventh", "twelfth", "thirteenth", "fourteenth", "fifteenth", "sixteenth", "seventeenth", "eighteenth", "nineteenth", "twentieth"];
const dayOf = (/** @type {string} */ w) => { const m = /^(twenty|thirty) ([a-z]+)$/.exec(w); return m ? (m[1] === "twenty" ? 20 : 30) + NTH.indexOf(m[2]) + 1 : w === "thirtieth" ? 30 : /^\d/.test(w) ? parseInt(w, 10) : NTH.indexOf(w) + 1; };
const DATE = new RegExp(`\\b(${MONTH.join("|")}) (?:the )?((?:twenty|thirty) (?:${NTH.slice(0, 9).join("|")})|${NTH.join("|")}|thirtieth|\\d{1,2}(?:st|nd|rd|th)?\\b)(?: ((?:eighteen|nineteen|twenty) (?:${TENS}|${ONES})(?: (?:one|two|three|four|five|six|seven|eight|nine))?|1[6-9]\\d\\d|20\\d\\d)\\b)?`, "g");
const QTY = `((?:half a|${BIG.replace(/^\(\?:an\? .*?\)\?/, "(?:an? (?=hundred|thousand|million|billion))?")}(?:point (?:(?:${ONES}) )+)?(?:and a half )?)(?:(?: ?million| ?billion) )?)`;
const FAR = new RegExp(`\\b(?:(more than|less than|about|around|roughly|nearly|almost|over|some|at least|only|just) )?${QTY}miles(?! (?:an|per|a) )(?: (long|wide|away|offshore|upstream|downstream|inland|up the valley|down the valley|up the river|down the river))?\\b`, "g");
const VOLUME = new RegExp(`\\b(?:(more than|less than|about|around|roughly|nearly|almost|over|some|at least|only|just) )?${QTY}(gallons|barrels|acre feet|cubic feet|cubic yards)\\b(?!(?: [a-z]+){0,6}? (?:a|per|every|each) (?:second|minute|hour|day|week|month|year)\\b)`, "g");
// Money, a weight, a speed, a share of a hundred and a count too large for one figure each: said in every film of any subject, and no
// photograph shows them (six scripts without a plan: 7 to 15 drawings in 22 minutes before these).
const HEDGE = "(?:(more than|less than|about|around|roughly|nearly|almost|over|some|at least|only|just) )?";
const MONEY = new RegExp(`\\b${HEDGE}${QTY}dollars\\b(?! (?:a|an|per|each|every)\\b)`, "g");
const WEIGHT = new RegExp(`\\b${HEDGE}${QTY}(tons|pounds)\\b(?!(?: of (?:force|pressure|torque|thrust))|(?: [a-z]+){0,2}? (?:a|an|per|every|each) )`, "g");
const SPEED = new RegExp(`\\b${HEDGE}(${BIG})miles (?:an|per) hour\\b`, "g");
const PERCENT = new RegExp(`\\b${HEDGE}(${BIG})(?:percent|per cent)\\b(?! (?:more|less|higher|lower|greater|larger|faster|slower|thinner|thicker|steeper|stronger|weaker|longer|shorter|above|below|over|under|chance|grade|slope))`, "g");
const CROWD = new RegExp(`\\b${HEDGE}${QTY}(people|men|workers|residents|homes|houses|buildings|bridges|dams|apartments|vehicles|cars|families|passengers|acres|survivors|lawsuits|wells|barges|trees|animals|cattle)\\b(?! (?:a|an|per|every|each) )`, "g");
const DIALS = [60, 120, 200, 400, 800];

const amount = (/** @type {string} */ q) => {
  let w = q.trim(), by = 1;
  const scale = / ?(million|billion)$/.exec(w);
  if (scale) { by = scale[1] === "million" ? 1e6 : 1e9; w = w.slice(0, scale.index).trim(); }
  if (w === "half a") return by / 2;
  if (/^an?$/.test(w)) return by;
  const half = / and a half$/.test(w); if (half) w = w.replace(/ and a half$/, "");
  const n = value(w); // "point" is read by spokenValue
  return Number.isFinite(n) ? Math.round((n + (half ? 0.5 : 0)) * by * 1000) / 1000 : NaN;
};
const roughly = (/** @type {string | undefined} */ w) => !w ? "" : /more than|over/.test(w) ? "more than" : /nearly|almost|less than/.test(w) ? (w === "less than" ? "less than" : "nearly") : /at least/.test(w) ? "at least" : /only|just/.test(w) ? "" : "about";

/** @param {string} t */
const plain = (t) => t.toLowerCase().replace(/[’]/g, "'").replace(/(\d),(?=\d{3})/g, "$1").replace(/-/g, " ").replace(/[^a-z0-9' ]/g, " ").replace(/\s+/g, " ").trim();

/** What a sentence says that can be drawn, with where in its plain text it starts. @param {string} line @returns {{ at: number, template: "clockface" | "toscale" | "people" | "span" | "calpage" | "distance" | "cube" | "share" | "gauges" | "callout", data: any, key: string }[]} */
export function saidDrawings(line) {
  const s = plain(line);
  /** @type {{ at: number, template: "clockface" | "toscale" | "people" | "span" | "calpage" | "distance" | "cube" | "share" | "gauges" | "callout", data: any, key: string }[]} */
  const out = [];
  // Transcribed audio can contain "9:04 p.m.". Keep the colon until the
  // meridiem is confirmed, since a bare ratio or timecode is ambiguous.
  for (const m of line.matchAll(/\b(at|by)\s+(?:(about|around|roughly)\s+)?(0?[1-9]|1[0-2]):([0-5]\d)\s*([ap])\.?m\b/gi)) {
    const before = plain(line.slice(0, m.index));
    if (/\b(not|never|n't|before|until)(?: [a-z]+){0,3}$/.test(before) || /\d[:.]\d+$/.test(line.slice(0, m.index))) continue;
    const hour = Number(m[3]), minute = Number(m[4]), period = m[5].toUpperCase() + "M";
    out.push({ at: before.length + (before ? 1 : 0), template: "clockface", data: { hour, minute, about: Boolean(m[2]), text: period }, key: 'clock:' + hour + ':' + minute + ':' + period });
  }
  for (const [re, read] of CLOCKS) for (const m of s.matchAll(re)) {
    const t = read(/** @type {any} */ (m));
    if (!t || !(t[0] >= 1 && t[0] <= 12) || !(t[1] >= 0 && t[1] < 60) || out.some((o) => Math.abs(o.at - /** @type {number} */ (m.index)) < 25)) continue;
    // A street number, a time it did not happen at, and the hours before a time.
    const lead = s.slice(0, m.index).trim(), tail = s.slice(Number(m.index) + m[0].length);
    if (/^ ?(?:[a-z]+ )?(street|avenue|road|boulevard|lane)\b/.test(tail) || /\b(not|never|n't)(?: [a-z]+){0,3}$/.test(lead) || /\b(before|until)$/.test(lead) || /^(before|until) /.test(m[0])) continue;
    const minute = Math.floor(t[1]), part = /\b(morning|afternoon|evening|night)$/.exec(m[0])?.[1];
    const day = /midnight/.test(m[0]) ? "around midnight" : /noon\b/.test(m[0]) && !part ? "around noon" : part ? (part === "night" ? "at night" : `in the ${part}`) : "";
    out.push({ at: Number(m.index), template: "clockface", data: { hour: t[0], minute, about: /\b(about|around|roughly|nearly|almost|shortly|just)\b/.test(m[1] ?? ""), text: day }, key: `clock:${t[0]}:${minute}` });
  }
  for (const m of s.matchAll(SIZE)) {
    // "Fourteen to sixteen feet down" is a range, and "two inches" or a bare "over the top" no size.
    const before = s.slice(0, m.index).trim();
    if (new RegExp(`(?:${ONES}|${TENS}|hundred|thousand|\\d) (?:to|or)$`).test(before)) continue;
    const feet = value(m[2]);
    if (!Number.isFinite(feet) || feet < 12 || feet > 36000) continue;
    const way = m[3] ? "down" : m[4] ? "up" : "long";
    const word = m[3] ? (/^(below|under)/.test(m[3]) ? "down" : m[3]) : m[4] ? (m[4] === "tall" ? "tall" : "high") : m[5];
    out.push({ at: Number(m.index), template: "toscale", data: { feet, way, about: m[1] && m[1] !== "at least" ? (/(more than|over)/.test(m[1]) ? "over" : /(nearly|almost|less than)/.test(m[1]) ? "nearly" : "about") : m[1] ? "at least" : "", text: word }, key: `feet:${feet}` });
  }
  for (const m of s.matchAll(COUNTS)) {
    const n = value(m[2]), template = /minutes|hours|days|weeks|months|years/.test(m[3]) ? "span" : "people";
    const lead = s.slice(0, m.index).trim();
    if (!Number.isInteger(n) || n < LEAST[template] || n > MOST[template] || m[1] || /\b(of|of the|the|these|those|every|each|aged?|not|than|up|least|half|quarter)$/.test(lead) || new RegExp(`(?:${ONES}|${TENS}|hundred|thousand|million|\\d) (?:to|or|and|point)$`).test(lead)) continue;
    if (out.some((o) => Math.abs(o.at - Number(m.index)) < 40)) continue;
    out.push({ at: Number(m.index), template, data: { value: n, text: m[3] }, key: `${n} ${m[3]}` });
  }
  const spoken = `(?:${ONES}|${TENS}|hundred|thousand|million|billion|point|half|\\d)`;
  // The second half of a range or of a longer number, or a thing denied.
  const open = (/** @type {number} */ at) => new RegExp(`(?:${spoken}(?: (?:to|or|and|by))?|\\b(?:not|never|between|every|each|per))$`).test(s.slice(0, at).trim());
  for (const m of s.matchAll(DATE)) {
    const month = MONTH.indexOf(m[1]) + 1, day = dayOf(m[2]), year = m[3] ? value(m[3]) : 0;
    if (day < 1 || day > new Date(Date.UTC(year || 2000, month, 0)).getUTCDate() || /\b(not|never|until|before)$/.test(s.slice(0, m.index).trim())) continue;
    // "They may first look at it" is no first of May.
    if (month === 5 && !year && !/(?:^|\b(?:on|of|by|from|since|dated|and|to|in|monday|tuesday|wednesday|thursday|friday|saturday|sunday))$/.test(s.slice(0, m.index).trim())) continue;
    out.push({ at: Number(m.index), template: "calpage", data: { month, day, ...(year >= 1600 && year <= 2100 ? { year } : {}) }, key: `date:${month}:${day}` });
  }
  for (const m of s.matchAll(FAR)) {
    const miles = amount(m[2]), tail = s.slice(Number(m.index) + m[0].length);
    if (!(miles >= 2 && miles <= 3000) || open(Number(m.index)) || /^ of /.test(tail) || (miles < 10 && /^ (?:down|deep|high|below|under|up into)\b/.test(tail))) continue;
    out.push({ at: Number(m.index), template: "distance", data: { miles, about: roughly(m[1]), text: m[3] ?? "" }, key: `miles:${miles}` });
  }
  for (const m of s.matchAll(VOLUME)) {
    const n = amount(m[2]), unit = m[3] === "acre feet" ? "acre-feet" : m[3], side = Math.cbrt(n * CUBIC_FEET[/** @type {keyof typeof CUBIC_FEET} */ (unit)]);
    if (!(side >= 12 && side <= 12000) || open(Number(m.index))) continue;
    out.push({ at: Number(m.index), template: "cube", data: { value: n, unit, about: roughly(m[1]) }, key: `cube:${n}:${unit}` });
  }
  const near = (/** @type {number} */ at) => out.some((o) => Math.abs(o.at - at) < 12);
  /** 234,000,000 as "234" and " million". @param {number} n */
  const inWords = (n) => n >= 1e9 ? { value: Math.round(n / 1e7) / 100, suffix: " billion" } : n >= 1e6 ? { value: Math.round(n / 1e4) / 100, suffix: " million" } : { value: n, suffix: "" };
  /** The figure as a big number says it: "~" for about and nearly, "+" for more than, "<" for less than. @param {number} n @param {string | undefined} hedge @param {string} [unit] */
  const figure = (n, hedge, unit = "") => { const w = roughly(hedge), f = inWords(n); return { value: f.value, prefix: (w === "about" || w === "nearly" ? "~" : w === "less than" ? "<" : "") + unit, suffix: f.suffix + (/more than|at least/.test(w) ? "+" : "") }; };
  for (const m of s.matchAll(MONEY)) {
    const n = amount(m[2]);
    if (!(n >= 1000 && n < 1e12) || open(Number(m.index))) continue;
    out.push({ at: Number(m.index), template: "callout", data: { ...figure(n, m[1], "$"), text: "" }, key: `money:${n}` });
  }
  for (const m of s.matchAll(WEIGHT)) {
    const n = amount(m[2]);
    if (!(n >= 100 && n < 1e12) || open(Number(m.index))) continue;
    out.push({ at: Number(m.index), template: "callout", data: { ...figure(n, m[1]), text: m[3] }, key: `${n} ${m[3]}` });
  }
  for (const m of s.matchAll(SPEED)) {
    const n = value(m[2]), top = DIALS.find((d) => n <= d * 0.92);
    if (!(n >= 5) || !top || open(Number(m.index))) continue;
    out.push({ at: Number(m.index), template: "gauges", data: { items: [{ label: "Miles an hour", value: Math.round((n / top) * 1000) / 1000, text: [roughly(m[1]), n].filter(Boolean).join(" ").replace(/^\w/, (c) => c.toUpperCase()) }] }, key: `mph:${n}` });
  }
  for (const m of s.matchAll(PERCENT)) {
    const n = value(m[2]);
    // "It grew by twenty percent" is a change, not a part of a whole: a hundred squares would say something else.
    if (!Number.isInteger(n) || n < 1 || n > 99 || open(Number(m.index)) || /\b(by|up|down)$/.test(s.slice(0, m.index).trim())) continue;
    out.push({ at: Number(m.index), template: "share", data: { value: n, text: /** @type {Record<string, string>} */ ({ about: "or so", nearly: "or just under", "more than": "or more", "at least": "or more", "less than": "or less" })[roughly(m[1])] ?? "" }, key: `percent:${n}` });
  }
  for (const m of s.matchAll(CROWD)) {
    const n = amount(m[2]);
    // "In November twenty eighteen, residents": a year standing before the noun.
    if (!/hundred|thousand|million|billion|\d/.test(m[2]) || /^(?:1[6-9]|20)\d\d $/.test(m[2])) continue;
    if (!(n > MOST.people && n < 1e10) || open(Number(m.index)) || near(Number(m.index))) continue;
    out.push({ at: Number(m.index), template: "callout", data: { ...figure(n, m[1]), text: m[3] }, key: `${n} ${m[3]}` });
  }
  return out.sort((a, b) => a.at - b.at);
}

/**
 * Moments for applyVisualPlan, each on the word that says it; the same time or size is drawn once in a film.
 * @param {any[]} captions @returns {{ quote: string, at: number, seconds: number, graphic: { template: string, data: any } }[]}
 */
export function saidMoments(captions) {
  const words = (captions ?? []).flatMap((c) => c.words ?? []);
  /** @type {{ quote: string, at: number, seconds: number, graphic: { template: string, data: any } }[]} */
  const out = [];
  const seen = new Set();
  let from = 0;
  for (let i = 0; i < words.length; i += 1) {
    if (i < words.length - 1 && !(/[.!?]["”']?$/.test(String(words[i].text)) && !/^(a\.m|p\.m|mr|mrs|dr|st|no|u\.s)\.$/i.test(String(words[i].text)))) continue;
    const line = words.slice(from, i + 1); from = i + 1;
    const text = line.map((w) => String(w.text)).join(" ");
    for (const d of saidDrawings(text)) {
      if (seen.has(d.key)) continue;
      // The word the phrase starts on: count the plain text word by word.
      let n = 0, k = 0;
      for (; k < line.length - 1; k += 1) { const len = plain(String(line[k].text)).length; if (n + len > d.at) break; n += len + (len ? 1 : 0); }
      const at = Math.max(0, Number(line[k].start) - SAID.lead);
      if (out.some((o) => o.graphic.template === d.template && Math.abs(o.at - at) < SAID.apart)) continue;
      // Nothing is drawn over the film's opening (visual-plan.mjs), so what is said there may be drawn when it is said again.
      if (at >= MOMENT_OPEN.untilSeconds) seen.add(d.key);
      out.push({ quote: text, at, seconds: SAID.seconds, graphic: { template: d.template, data: d.data } });
    }
  }
  return out;
}


// The planning runner has no browser. Only place accents on the repaired
// timeline, after the mechanisms, maps, footage and designed cards are final.
// Keep labels verbatim: a capitalised span can be a town, not a person.
/** @param {any[]} video @param {import("../engine/src/voice-moments.mjs").Word[]} words @param {number} duration */
export function attachSpokenAccents(video, words, duration) {
  const designed = (/** @type {any} */ v) => v.counter || v.kinetic || v.chart || v.map || v.chapterTitle || v.moment || v.graphic;
  const existing = video.filter(designed).map(v=>({ start:Number(v.start), end:Number(v.end) }));
  const plan = planMoments({ words, duration, existing, hasTitle:true });
  const seen = new Set();
  /** @type {import("../engine/src/voice-moments.mjs").Moment[]} */
  const allowed = [];
  let last = -Infinity;
  for (const m of plan.moments) {
    const cue = m.at + PACE.lead;
    const shot = video.find(v=>Number(v.start)<=cue && Number(v.end)>cue);
    if (!shot || shot.type!=="clip" || designed(shot) || shot.visualPlan || shot.coldOpen || shot.owner || shot.locked ||
        shot.title || shot.chip || shot.creditTop || shot.illustration || shot.highlight || shot.split?.length ||
        shot.style==="paper" || shot.frame==="print" || shot.kit || shot.animationPlanned || shot.start<MOMENT_OPEN.untilSeconds) continue;
    const at = Math.max(m.at, Number(shot.start)+.05);
    const seconds = Math.min(m.seconds, Number(shot.end)-at-.16);
    if (seconds<PACE.least || at-last<SAID.apart || at>cue+.06) continue;
    const phrase = words.filter(w=>w.start>=cue-.015 && w.start<at+seconds);
    if (!phrase.length || Math.abs(phrase[0].start-cue)>.015) continue;
    if (phrase.some(w=>/^(estimated|interpolated)$/.test(/** @type {any} */ (w).timing))) continue;
    const raw = phrase.map(w=>w.text).join(" ");
    let text = String(m.data.name ?? m.data.text ?? m.data.quote ?? "");
    if (m.kind==="counter") {
      // Verify the count and unit together. A neighbouring year, a range,
      // an approximation or an isolated number must not turn into an exact quantity.
      const unit = plain(String(m.data.after ?? ""));
      if (!/^(?:feet|miles|meters|metres|kilometers|tonnes|tons|percent|dollars|people|workers|homes|gallons|pounds)(?: (?:high|long|deep|wide|thick|tall))?$/.test(unit)) continue;
      const prior = words.filter(w=>w.start<cue-.015).slice(-5).map(w=>w.text).join(" ").split(/[.!?]/).pop() ?? "";
      if (/n['’]t\b|\b(?:no|not|never|between|from|over|under|almost|nearly|at least|more than|less than|up to|fewer than)\b|\bto\s*$/i.test(prior)) continue;
      const n = plain(raw).split(" ");
      const i = n.indexOf(unit.split(" ")[0]);
      if (i<1 || !n.slice(0,i).every(w=>/^(?:\d+|and|hundred|thousand|million|billion)$/.test(w) || value(w)>0) || n.slice(i,i+unit.split(" ").length).join(" ")!==unit || value(n.slice(0,i).join(" "))!==m.data.value) continue;
      if (/^(?:per|a|each|to|through|or)$/.test(n[i+unit.split(" ").length]??"")) continue;
      const about = /\b(?:about|around|roughly|approximately)\s*$/i.test(prior);
      text = (about?"About ":"")+m.data.value.toLocaleString("en-US")+" "+unit;
    } else {
      if (m.kind==="date" && !/\d|\b(?:first|second|third|\w+th)\b/i.test(text)) continue;
      if (!text || !(plain(raw)+" ").startsWith(plain(text)+" ")) continue;
    }
    if (text.split(/\s+/).some(w=>w.length>22) || text.length>38 || text.split(/\s+/).length>Math.min(6,Math.floor(seconds*2)) || seen.has(plain(text))) continue;
    seen.add(plain(text));
    last=at;
    allowed.push({...m,id:"voice-"+m.id,at,seconds,template:"kinetic",data:{text,compact:true}});
  }
  return attachMoments(video,allowed);
}
