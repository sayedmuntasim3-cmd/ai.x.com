// A shot whose picture does not show its line, or shows one the film has already shown, becomes an explanation: a map,
// timeline, number, date or mechanism drawing that already exists in the kit, made only from the words said during that
// shot. A line that supports no drawing keeps its picture. Winners spend 35-55 % of a film this way; ours 8 %.
// No new drawing engine: design-fill.mjs `designFor`, the geomap, and film-laws.mjs's own limits.
import { designFor } from "./design-fill.mjs";
import { LAW } from "./film-laws.mjs";
import { candidate } from "./graphics/animation-plan.mjs";
import { dateLabel } from "./graphics/date-label.mjs";

export const EXPLAIN = Object.freeze({ floor: 0.25, after: 30, seconds: 3.5, mapSeconds: 6, mapsPerPlace: 2, mapGap: 45, mechPerPreset: 2, mechGap: 60, mechSeconds: 3.5 });

const DULL = new Set("about after again before being could every first from have into more most only other over same some than that their them then there these they this those under very were what when where which while with would water dam dams river".split(" "));
const keys = (/** @type {string} */ s) => new Set(String(s).toLowerCase().replace(/(\d),(?=\d{3})/g, "$1").match(/\d+(?:\.\d+)?|[a-z]{4,}/g)?.map((w) => w.replace(/(?<=[a-z]{3})s$/, "")).filter((w) => !DULL.has(w)) ?? []);

/** The checked statement that says what the line says: every number of the line is in it, and two of its words. @param {string} line @param {string[]} facts */
export function factFor(line, facts) {
  const said = keys(line);
  const numbers = [...said].filter((k) => /\d/.test(k));
  let best = null, score = 1;
  for (const fact of facts ?? []) {
    const has = keys(fact);
    if (!numbers.every((n) => has.has(n))) continue;
    const words = [...said].filter((k) => !/\d/.test(k) && has.has(k)).length;
    if (words > score) { best = fact; score = words; }
  }
  return best;
}
// A report page or a newspaper set from the narration would be a document that does not exist: never.
const ALLOWED = new Set(["callout", "timeline", "datestamp", "mechanism"]);
const MONTH = /\b(january|february|march|april|may|june|july|august|september|october|november|december)\s*$/i;
// "11.55 in the morning", "at 7 a.m.": a clock time counts nothing. A number's label starts with what it counts.
const CLOCK = /\b(?:at|by|around|until|before|after)\s*$/i;
const NOT_A_UNIT = /^(?:in|on|at|of|to|a|an|the|and|or|but|past|before|after|later|when|that|which|was|were|is|are|it|he|she|they|we|this|there|so|as|by|from|for|with|then|no|not)\b/i;

// The kit's matcher takes one loose word ("twisting" drew a bridge's flutter over falling gates; "spillway" drew erosion
// over gates being opened, run 51231653336). A mechanism replaces a picture only when the line says the failure
// itself; a preset with no rule here is never drawn by this pass.
const MECHANISM_SAID = /** @type {Record<string, RegExp>} */ ({
  "torsional-flutter": /\b(flutter|torsion\w*)\b|\bdeck\b[^.]{0,40}\btwist/i,
  "spillway-headcut": /\bhead ?cut|\bspillway\b[^.]{0,60}\b(erod\w*|erosion|ate|eating|tore|tearing|carv\w*|crater)|\b(erosion|crater)\b[^.]{0,60}\bspillway\b/i,
  "uplift": /\b(uplift|lifts? the base|(water )?pressure (under|beneath) the)\b/i,
  "overtopping": /\bovertopp?\w*|\b(water|river|flood)\b[^.]{0,40}\bover the top\b/i,
  "piping-tunnel": /\b(internal erosion|seep\w*)\b|\bpiping\b/i,
  "pier-scour": /\bscour\w*\b/i,
  "rebar-corrosion": /\b(rebar|reinforc\w+)\b[^.]{0,60}\b(rust\w*|corro\w*)|\b(rust\w*|corro\w*)\b[^.]{0,60}\b(rebar|reinforc\w+)\b/i,
  "gusset-plate": /\bgusset\b/i,
  "eyebar-crack": /\beyebar\b[^.]{0,60}\bcrack|\bcrack\w*\b[^.]{0,60}\beyebar\b/i,
});
// A date stamp's words are the sentence's own, whole: a shot that stops mid-sentence names half a thing.
const WHOLE = /[.!?…]["”']?$/;

const picture = (/** @type {any} */ v) => v?.type === "clip" && Boolean(v.url);
const lower = (/** @type {string} */ s) => ` ${s.toLowerCase().replace(/[^a-z0-9\s]/g, " ").replace(/\s+/g, " ")} `;

/** Whether a callout's number is a quantity the line states, not a time, a date or half a phrase. @param {string} line @param {any} data */
export function honestNumber(line, data) {
  const shown = Number(data.value);
  const found = [...line.matchAll(/\d[\d,]*(?:\.\d+)?/g)].find((m) => Number(m[0].replace(/,/g, "")) === shown);
  if (!found) return false;
  const before = line.slice(0, found.index).replace(/[$€£]$/, "");
  if (MONTH.test(before) || (CLOCK.test(before) && !/[$€£]$/.test(line.slice(0, found.index)))) return false;
  const label = String(data.text ?? "").trim();
  return label.length >= 3 && !NOT_A_UNIT.test(label);
}

/** The word the line puts before a number to soften it ("about", "more than"). @param {string} line @param {number} value */
export function hedgeFor(line, value) {
  const m = [...line.matchAll(/\b(about|around|nearly|almost|roughly|more than|less than|over|under|at least|up to|as many as)\s+(?:as many as\s+)?[$€£]?(\d[\d,]*(?:\.\d+)?)/gi)].find((x) => Number(x[2].replace(/,/g, "")) === value);
  return m ? m[1].toLowerCase() : "";
}

/** The hedge drawn on the number itself, where it can be read. @param {any} data @param {string} hedge */
export function hedged(data, hedge) {
  if (/^(more than|over|at least)$/.test(hedge)) return { ...data, suffix: `${data.suffix ?? ""}+` };
  const sign = /^(about|around|roughly)$/.test(hedge) ? "≈" : `${hedge} `;
  return { ...data, prefix: `${sign}${data.prefix ?? ""}` };
}

/**
 * @param {any[]} video the finished picture list (not changed)
 * @param {{ captions?: any[], points?: { name?: string, label?: string, lat: number, lon: number, context?: string }[], facts?: string[], topic?: string }} [o]
 * @returns {{ video: any[], drawn: { id: string, template: string, line: string }[] }}
 */
export function explainWeakShots(video, o = {}) {
  const words = (o.captions ?? []).flatMap((c) => c.words ?? []);
  const points = [...(o.points ?? []), ...(video ?? []).filter((v) => v?.map && !v.map.to).map((v) => v.map)];
  const out = (video ?? []).map((v) => ({ ...v }));
  /** @type {{ id: string, template: string, line: string }[]} */
  const drawn = [];
  /** @type {Record<string, number[]>} where each template, map place and mechanism already shows */
  const shown = {};
  const mark = (/** @type {string} */ key, /** @type {number} */ at) => (shown[key] ??= []).push(at);
  for (const v of out) {
    if (v.map) { mark(`map:${v.map.label}`, v.start); mark("geomap", v.start); }
    if (v.graphic?.template) { mark(v.graphic.template, v.start); if (v.graphic.preset) mark(`mech:${v.graphic.preset}`, v.start); }
  }
  // film-laws.mjs: no more than LAW.templateCount of one template inside any window.
  const crowded = (/** @type {string} */ template, /** @type {number} */ at) => {
    const all = [...(shown[template] ?? []), at].sort((a, b) => a - b);
    return all.some((from) => all.filter((t) => t >= from && t < from + LAW.templateWindow).length > LAW.templateCount);
  };
  const seen = new Set();
  for (let i = 0; i < out.length; i += 1) {
    const v = out[i];
    const need = picture(v) && ((Number.isFinite(v.relevance) && v.relevance < EXPLAIN.floor) || seen.has(v.url));
    if (picture(v)) seen.add(v.url);
    if (!need || v.start < EXPLAIN.after || v.end - v.start < EXPLAIN.seconds || v.chapterTitle || v.coldOpen) continue;
    // Never two cards in a row.
    if (out[i - 1]?.type === "card" || out[i + 1]?.type === "card") continue;
    const line = words.filter((w) => Number(w.start) >= v.start - 0.05 && Number(w.start) < v.end - 0.05).map((w) => String(w.text)).join(" ");
    if (!line) continue;
    const said = lower(line);
    let card = null;
    const place = points.find((p) => { const name = String(p.name ?? p.label ?? ""); const before = shown[`map:${p.label ?? name}`] ?? []; return name && said.includes(lower(name)) && before.length < EXPLAIN.mapsPerPlace && before.every((t) => Math.abs(t - v.start) >= EXPLAIN.mapGap); });
    if (place && v.end - v.start <= EXPLAIN.mapSeconds && !crowded("geomap", v.start)) {
      const label = String(place.label ?? place.name);
      card = { template: "geomap", set: { shotType: "diagram", text: label, map: { lat: Number(place.lat), lon: Number(place.lon), label, ...(place.context ? { context: place.context } : {}) } } };
      mark(`map:${label}`, v.start);
    } else {
      // A mechanism or cutaway: the same strict matcher as the animation planner, on the words said over this shot.
      const topic = o.topic ?? v.filmTopic;
      const drawing = v.end - v.start >= EXPLAIN.mechSeconds ? candidate({ ...v, type: "card", said: line, text: line, filmTopic: topic }, o.captions ?? []) : null;
      const sign = drawing?.data ? String(drawing.signature ?? drawing.preset) : "";
      const fresh = sign && !crowded("mechanism", v.start) && (shown[`mech:${sign}`] ?? []).length < EXPLAIN.mechPerPreset && (shown[`mech:${sign}`] ?? []).every((t) => Math.abs(t - v.start) >= EXPLAIN.mechGap);
      let g = fresh ? { template: "mechanism", data: drawing.data, preset: drawing.preset } : designFor(line, topic);
      // A date whose sentence runs past the shot gets its words from the checked statement about the same thing.
      const fact = factFor(line, o.facts ?? []);
      if (fact && g?.template === "datestamp") {
        const label = dateLabel(fact, String(g.data.date));
        if (label && factFor(label, [line])) g = { ...g, data: { ...g.data, label }, fact };
      }
      const preset = g?.preset;
      const ok = g && ALLOWED.has(g.template)
        && (g.template !== "callout" || honestNumber(line, g.data))
        && (g.template !== "datestamp" || ((WHOLE.test(line) || g.fact) && String(g.data.label ?? "").split(" ").length >= 2 && !/^(in|on)\b/i.test(String(g.data.label)) && String(g.data.label).split(" ").length <= 7 && !/\b(could|would|might|nobody)\b/i.test(String(g.data.label))))
        && (g.template !== "mechanism" || fresh || Boolean(preset && MECHANISM_SAID[preset]?.test(line)))
        && !crowded(g.template, v.start)
        && (!preset || ((shown[`mech:${preset}`] ?? []).length < EXPLAIN.mechPerPreset && (shown[`mech:${preset}`] ?? []).every((t) => Math.abs(t - v.start) >= EXPLAIN.mechGap)));
      if (ok) {
        // "about 150 feet" is not "150 feet": the line's own hedge is shown under the number.
        if (g.template === "callout") { const hedge = hedgeFor(line, Number(g.data.value)); if (hedge) g = { ...g, data: hedged(g.data, hedge) }; }
        card = { template: g.template, set: { shotType: g.template === "timeline" || g.template === "datestamp" ? g.template : g.template === "mechanism" ? "diagram" : "stat", text: "", graphic: { template: g.template, data: g.data, ...(preset ? { preset } : {}), ...(sign && g.template === "mechanism" ? { signature: sign } : {}) }, designFill: true, ...(g.fact ? { fact: g.fact } : {}) } };
        if (g.template === "mechanism") mark(`mech:${sign || preset}`, v.start);
      }
    }
    if (!card) continue;
    mark(card.template, v.start);
    for (const key of ["still", "move", "relevance", "held", "sourceIn", "speed", "sourceTitle", "credit", "creditTop", "crop", "focus", "frame", "colourised", "spares", "illustration"]) delete v[key];
    Object.assign(v, { type: "card", url: null, sourcePageUrl: null, licence: null, motion: "none", title: "", chip: "", said: line, ...card.set });
    drawn.push({ id: String(v.id), template: card.template, line });
  }
  return { video: out, drawn };
}
