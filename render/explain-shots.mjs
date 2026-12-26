// A shot whose picture does not show its line, or shows one the film has already shown, becomes an explanation: a map,
// timeline, number, date or mechanism drawing that already exists in the kit, made only from the words said during that
// shot. A line that supports no drawing keeps its picture. Winners spend 35-55 % of a film this way; ours 8 %.
// No new drawing engine: design-fill.mjs `designFor`, the geomap, and film-laws.mjs's own limits.
import { designFor } from "./design-fill.mjs";
import { fillPhaseActionAt } from "./graphics/from-shot.mjs";
import { LAW } from "./film-laws.mjs";

export const EXPLAIN = Object.freeze({ floor: 0.25, after: 30, seconds: 3.5, mapSeconds: 6, mapsPerPlace: 2, mapGap: 45, mechPerPreset: 2, mechGap: 60 });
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
  // Oil wells (Deepwater 51461947355 drew nothing here): the line says the cement being placed or failing, the gas coming up, or the margin.
  "cement": /\bcement\b[^.]{0,50}\b(pumped|seals?|sealed|fills?|channel\w*|unstable|fail\w*|leak\w*)\b|\b(pumped|seal\w*)\b[^.]{0,50}\bcement\b/i,
  "well": /\b(oil|gas)\b[^.]{0,40}\b(into|up|out of|inside) the (well|pipe|drill pipe|riser|casing)\b|\bpressure (in|inside|below|under) the (well|cement|casing|drill pipe)\b/i,
  "drilling-window": /\b(fracture pressure|pore pressure|drilling window|mud weight)\b/i,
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

/**
 * @param {any[]} video the finished picture list (not changed)
 * @param {{ captions?: any[], points?: { name?: string, label?: string, lat: number, lon: number, context?: string }[], topic?: string, keep?: string[], only?: string[], film?: { structure?: string, never?: string[] } }} [o] `keep` names a repair's re-picked shots: never drawn over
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
    // A filmed reconstruction is a moving picture, not a mechanism drawing.
    if (v.graphic?.template && !v.graphic.data?.cinema) { mark(v.graphic.template, v.start); if (v.graphic.preset) mark(`mech:${v.graphic.preset}`, v.start); }
  }
  // film-laws.mjs: no more than LAW.templateCount of one template inside any window.
  const crowded = (/** @type {string} */ template, /** @type {number} */ at) => {
    const all = [...(shown[template] ?? []), at].sort((a, b) => a - b);
    // An existing crowded interval cannot forbid an unrelated later drawing.
    // Enforce the quota only in windows containing the proposed placement.
    return all.some((from) => from <= at && at < from + LAW.templateWindow && all.filter((t) => t >= from && t < from + LAW.templateWindow).length > LAW.templateCount);
  };
  const seen = new Set();
  const base = (/** @type {any} */ id) => String(id).replace(/\..*$/, "");
  const keep = new Set((o.keep ?? []).map(base));
  const only = o.only ? new Set(o.only.map(String)) : null;
  for (let i = 0; i < out.length; i += 1) {
    const v = out[i];
    // `only`: the caller's own shots (a picture that may not stay, engine/src/own-structure.mjs), and no others.
    const need = picture(v) && (only ? only.has(String(v.id)) : (Number.isFinite(v.relevance) && v.relevance < EXPLAIN.floor) || seen.has(v.url));
    if (picture(v)) seen.add(v.url);
    if (!need || keep.has(base(v.id)) || v.start < EXPLAIN.after || v.end - v.start < EXPLAIN.seconds || v.chapterTitle || v.coldOpen) continue;
    // Never two cards in a row.
    if (out[i - 1]?.type === "card" || out[i + 1]?.type === "card") continue;
    const lineWords = words.filter((w) => Number(w.start) >= v.start - 0.05 && Number(w.start) < v.end - 0.05);
    const line = lineWords.map((w) => String(w.text)).join(" ");
    if (!line) continue;
    const said = lower(line);
    let card = null;
    const place = points.find((p) => { const name = String(p.name ?? p.label ?? ""); const before = shown[`map:${p.label ?? name}`] ?? []; return name && said.includes(lower(name)) && before.length < EXPLAIN.mapsPerPlace && before.every((t) => Math.abs(t - v.start) >= EXPLAIN.mapGap); });
    if (place && v.end - v.start <= EXPLAIN.mapSeconds && !crowded("geomap", v.start)) {
      const label = String(place.label ?? place.name);
      card = { template: "geomap", set: { shotType: "diagram", text: label, map: { lat: Number(place.lat), lon: Number(place.lon), label, ...(place.context ? { context: place.context } : {}) } } };
      mark(`map:${label}`, v.start);
    } else {
      const g = designFor(line, o.topic ?? v.filmTopic, o.film);
      const preset = g?.preset;
      const ok = g && ALLOWED.has(g.template)
        && (g.template !== "callout" || honestNumber(line, g.data))
        && (g.template !== "datestamp" || (WHOLE.test(line) && String(g.data.label ?? "").split(" ").length >= 2 && !/^(in|on)\b/i.test(String(g.data.label))))
        && (g.template !== "mechanism" || Boolean(preset && MECHANISM_SAID[preset]?.test(line)))
        && !crowded(g.template, v.start)
        && (!preset || ((shown[`mech:${preset}`] ?? []).length < EXPLAIN.mechPerPreset && (shown[`mech:${preset}`] ?? []).every((t) => Math.abs(t - v.start) >= EXPLAIN.mechGap)));
      if (ok) {
        // Only an actual aligned verb from this shot can activate a reviewed
        // phase-specific 3D asset. The rest keep the existing graphic.
        const actionAt = fillPhaseActionAt(g,lineWords,v.start);
        if (actionAt !== null) g.data = { ...g.data, actionAt };
        card = { template: g.template, set: { shotType: g.template === "timeline" || g.template === "datestamp" ? g.template : g.template === "mechanism" ? "diagram" : "stat", text: "", graphic: { template: g.template, data: g.data, ...(preset ? { preset } : {}) }, designFill: true } };
        if (preset) mark(`mech:${preset}`, v.start);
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
