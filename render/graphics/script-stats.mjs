/**
 * W9: a number or a date the voice says is shown as it is said. Reads a shot script's beats (the words the narrator
 * speaks) and gives every beat that names a figure or a year, and has no graphic yet, a motion-kit `callout` (the same
 * template the hand-written script cards use: render/graphics/motion-kit.mjs CALLOUT). Nothing is invented: the value is
 * parsed from the sentence's own words and the card carries the script's first source. Pure.
 * The target is the winning films' measured graphics share (WATCH_MEASURED); this module only adds, never removes.
 */
const ONES = { zero: 0, one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10, eleven: 11, twelve: 12, thirteen: 13, fourteen: 14, fifteen: 15, sixteen: 16, seventeen: 17, eighteen: 18, nineteen: 19 };
const TENS = { twenty: 20, thirty: 30, forty: 40, fifty: 50, sixty: 60, seventy: 70, eighty: 80, ninety: 90 };
const MONTHS = ["january", "february", "march", "april", "may", "june", "july", "august", "september", "october", "november", "december"];
/** Units a figure may stand for (what it counts). */
const UNITS = ["stories", "story", "feet", "foot", "pounds", "tons", "people", "percent", "floors", "walkways", "rods", "years", "minutes", "seconds", "workers", "miles", "inches", "tonnes", "meters", "gallons", "states", "units", "dollar", "dollars", "residents", "others", "victims", "columns", "connections", "buildings"];

/** @param {string} w */ const norm = (w) => w.toLowerCase().replace(/[^a-z0-9,.-]/g, "").replace(/[,.]+$/, "");

/**
 * Parse a run of number words ("sixty-four thousand", "one hundred twenty", "sixteen hundred") or digits at tokens[i].
 * @param {string[]} tk @param {number} i @returns {{ value: number, used: number } | null}
 */
export function parseNumberAt(tk, i) {
  const t0 = tk[i];
  if ((t0 === "a" || t0 === "an") && (tk[i + 1] === "hundred" || tk[i + 1] === "thousand" || tk[i + 1] === "million")) {
    const r = parseNumberAt(["one", ...tk.slice(i + 1)], 0);
    return r ? { value: r.value, used: r.used } : null;
  }
  if (/^\d[\d,]*(\.\d+)?$/.test(t0)) return { value: Number(t0.replace(/,/g, "")), used: 1 };
  let total = 0, cur = 0, used = 0, any = false;
  for (let j = i; j < tk.length; j += 1) {
    const parts = tk[j].split("-");
    let ok = true, v = 0;
    for (const p of parts) { if (p in ONES) v += /** @type {any} */ (ONES)[p]; else if (p in TENS) v += /** @type {any} */ (TENS)[p]; else { ok = false; break; } }
    if (ok) { cur += v; any = true; used = j - i + 1; continue; }
    if (tk[j] === "hundred" && any) { cur = (cur || 1) * 100; used = j - i + 1; continue; }
    if (tk[j] === "thousand" && any) { total += (cur || 1) * 1000; cur = 0; used = j - i + 1; continue; }
    if (tk[j] === "million" && any) { total += (cur || 1) * 1000000; cur = 0; used = j - i + 1; continue; }
    if (tk[j] === "and" && any) continue;
    break;
  }
  return any ? { value: total + cur, used } : null;
}

/**
 * The first figure with a unit ("forty stories") or the first year ("nineteen seventy-eight") a sentence says.
 * @param {string} text
 * @returns {{ kind: "number" | "year", value: number, text: string, sub: string } | null}
 */
export function figureIn(text) {
  const tk = String(text ?? "").split(/\s+/).map(norm).filter(Boolean);
  const raw = String(text ?? "").split(/\s+/).filter(Boolean);
  for (let i = 0; i < tk.length; i += 1) {
    const hy = /^((?:[a-z]+-)?[a-z]+)-(story|foot|floor|mile|ton|year|inch)$/.exec(tk[i]);
    if (hy) { const n1 = parseNumberAt(hy[1].split("-"), 0); if (n1 && n1.used === hy[1].split("-").length && n1.value >= 2) return { kind: "number", value: n1.value, text: hy[2] === "story" ? "stories" : `${hy[2]}s`, sub: "" }; }
    // "twenty twenty-one" is a year, never 41 of something.
    if ((tk[i] === "nineteen" || tk[i] === "twenty") && tk[i + 1] && /^(twenty|thirty|forty|fifty|sixty|seventy|eighty|ninety|ten|eleven|twelve|thirteen|fourteen|fifteen|sixteen|seventeen|eighteen|nineteen)(-|$)/.test(tk[i + 1]) && !tk[i + 2]?.match(/^(hundred|thousand|million)$/)) { i += 1; continue; }
    const n = parseNumberAt(tk, i);
    if (!n) continue;
    const unit = tk[i + n.used];
    if (unit && UNITS.includes(unit) && n.value >= 2) {
      // "sixteen hundred" reads as 1600; "one hundred twenty" as 120, both already handled by the parser.
      const after = tk[i + n.used + 1];
      const phrase = [unit, after && /^(long|high|tall|wide|each|total|killed|injured|dead)$/.test(after) ? after : ""].filter(Boolean).join(" ");
      return { kind: "number", value: n.value, text: phrase === "dollar" ? "dollars" : phrase, sub: "" };
    }
    // A year: "nineteen eighty-one" = two parts, 19 + 81. A bare "nineteen seventy-eight" parses as 19 + 78 in words: handle below.
  }
  for (let i = 0; i < tk.length - 1; i += 1) {
    const hi = tk[i] === "nineteen" ? 19 : tk[i] === "twenty" ? 20 : null;
    if (hi !== 19 && hi !== 20) continue;
    const lo = tk[i + 1].split("-");
    let v = 0, ok = true;
    for (const p of lo) { if (p in TENS) v += /** @type {any} */ (TENS)[p]; else if (p in ONES && (/** @type {any} */ (ONES)[p] < 10 || (hi === 20 && lo.length === 1))) v += /** @type {any} */ (ONES)[p]; else { ok = false; break; } }
    if (!ok || v < 1 || v > 99) continue;
    const year = hi * 100 + v;
    const mi = tk.slice(Math.max(0, i - 4), i).reverse().findIndex((w) => MONTHS.includes(w));
    const month = mi >= 0 ? tk.slice(Math.max(0, i - 4), i).reverse()[mi] : "";
    const label = month ? `${month[0].toUpperCase()}${month.slice(1)} ${year}` : String(year);
    return { kind: "year", value: year, text: "", sub: label };
  }
  void raw;
  return null;
}

/**
 * Give every beat that says a figure or a year, and has no graphic, a callout. The sentence's gist (its words, capped
 * to four a line, three lines) is the card's text for a year so the date has its event.
 * @param {{ beats?: any[], sources?: string[] } & Record<string, any>} script
 * @param {{ maxGraphics?: number }} [opts]
 * @returns {{ script: any, added: number, numbers: number, years: number }}
 */
export function scriptWithStats(script, opts = {}) {
  const source = String(script?.sources?.[0] ?? "").trim();
  if (!Array.isArray(script?.beats) || !source) return { script, added: 0, numbers: 0, years: 0 };
  const beats = script.beats.map((b) => ({ ...b }));
  let room = Number.isFinite(opts.maxGraphics) ? Math.max(0, /** @type {number} */ (opts.maxGraphics) - beats.filter((b) => b.graphic).length) : Infinity;
  let numbers = 0, years = 0;
  for (let i = 0; i < beats.length && room > 0; i += 1) {
    if (beats[i].graphic) continue;
    const f = figureIn(beats[i].text);
    if (!f) continue;
    const gist = gistOf(beats[i].text);
    const data = f.kind === "number"
      ? { value: f.value, text: f.text, sub: "", source }
      : { value: f.value, year: true, text: gist || "the date", sub: f.sub, source };
    beats[i] = { ...beats[i], kind: "callout", graphic: { template: "callout", source, data } };
    if (f.kind === "number") numbers += 1; else years += 1;
    room -= 1;
  }
  return { script: { ...script, beats }, added: numbers + years, numbers, years };
}

const DATE_WORDS = new Set([...MONTHS, "monday", "tuesday", "wednesday", "thursday", "friday", "saturday", "sunday", "first", "second", "third", "fourth", "fifth", "sixth", "seventh", "eighth", "ninth", "tenth", "eleventh", "twelfth", "thirteenth", "fourteenth", "fifteenth", "sixteenth", "seventeenth", "eighteenth", "nineteenth", "twentieth", "thirtieth", "and", "of", "on", "in", "the", "then", "later"]);

/** The sentence without its date words: what happened on that date, at most 8 words, no dangling joiner. @param {string} text */
export function gistOf(text) {
  const words = String(text ?? "").replace(/[.!?]+$/, "").split(/\s+/).filter(Boolean);
  const keep = words.filter((w) => {
    const n = norm(w);
    if (DATE_WORDS.has(n) && !/^(the|and|of|on|in|then|later)$/.test(n)) return false;
    return !(n.split("-").every((p) => p in ONES || p in TENS));
  }).map((w) => w.replace(/,$/, ""));
  while (keep.length && /^(and|of|on|in|the|then|later|a)$/i.test(keep[keep.length - 1])) keep.pop();
  while (keep.length && /^(and|then|later|on|in|of)$/i.test(keep[0])) keep.shift();
  const out = keep.slice(0, 8).join(" ");
  return out ? out[0].toUpperCase() + out.slice(1) : "";
}
