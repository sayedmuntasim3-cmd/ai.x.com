// Which Zupona template (if any) draws a timeline shot, read from the FX fields the film already carries
// (engine/src/timeline.mjs VideoSegment). Null means "keep the ffmpeg drawing", so every shot has a fallback.
import { dateLabel } from "./date-label.mjs";
import { TEMPLATES, diagramFor } from "./templates.mjs";
import { THUMB_PALETTE } from "./brand/brand.mjs";
import { MECH_PRESETS, MOTION_TEMPLATES, mechanismPresetFor, presetSpec } from "./motion-kit.mjs";

/** @typedef {{ template: import("./templates.mjs").TemplateName, data: any, alpha: boolean }} Graphic */

const QUOTE = /^\s*[“"](.{8,220}?)[”"]\s*[—–-]{1,2}\s*(.{2,60})$/s;

/**
 * @param {any} v a VideoSegment, plus an optional M2 field `graphic: { template, data }` when the shot plan asks for one by name
 * @param {{ counterParts?: (text: string) => { before: string, value: number, after: string } | null }} [helpers]
 * @returns {Graphic | null}
 */
export function graphicFor(v, helpers = {}) {
  if (!v || v.type === "black") return null;
  const g = v.graphic;
  if (g && typeof g.template === "string" && (g.template in TEMPLATES || g.template in MOTION_TEMPLATES)) {
    // A preset names a mechanism the kit already draws (well, cement, buckling); the shot script says which.
    if (g.preset && g.template === "mechanism" && g.preset in MECH_PRESETS) {
      const data = fillPhaseSpec(/** @type {any} */ (g.preset), g.data?.fillPhase, g.source);
      if (data.fillPhase && Number.isFinite(g.data?.actionAt) && g.data.actionAt >= 0) data.actionAt = g.data.actionAt;
      return { template: "mechanism", data, alpha: false };
    }
    if (g.data && typeof g.data === "object") {
      return { template: /** @type {any} */ (g.template), data: g.data, alpha: g.template === "lowerThird" || (v.type === "clip" && g.template !== "document") };
    }
  }
  const text = String(v.text ?? "").trim();
  // "Chapter 2 · The Long Winter" -> kicker and title (the form timeline.mjs writes). The accent is the thumbnail
  // style's orange, so a chapter card and the thumbnail of the same film are one design (BIG-11 Part 3).
  const chapter = (/** @type {string} */ c) => { const [a, ...b] = c.split(" · "); return { ...(b.length ? { kicker: a, title: b.join(" · ") } : { title: a }), accent: THUMB_PALETTE.orange }; };
  // The shot plan's TYPE (docs/TRANSFORMATION.md section 3, M2), when present, names the template outright.
  const st = v.shotType;
  if (v.type === "card" && st === "title" && (v.chapterTitle || text)) return { template: "chapter", data: chapter(v.chapterTitle || text), alpha: false };
  if (v.type === "card" && st === "kinetic-type" && text) return { template: "kinetic", data: { text }, alpha: false };
  // A date stamp: the date the line is about, set on the thumbnail style's plate (never a date invented here).
  if (v.type === "card" && st === "datestamp" && text) {
    // The longest date the card names (a full day wins over its year), and the words around it as the label.
    const date = /\b\d{1,2}\s+[A-Z][a-z]+\s+\d{4}\b|\b[A-Z][a-z]+\s+\d{1,2},\s*\d{4}\b|\b(1[5-9]\d\d|20[0-2]\d)\b/.exec(text)?.[0];
    if (date) {
      const label = dateLabel(text, date, 12);
      return { template: "datestamp", data: { date, label, accent: THUMB_PALETTE.orange }, alpha: false };
    }
  }
  // B3: a "diagram" card is a mechanism the voice explains; the template and its labels come from those words.
  if (v.type === "card" && st === "diagram" && text) {
    // The animated mechanism drawings first (well, cement, buckling); the older diagrams keep the rest.
    const topic = typeof v.filmTopic === "string" ? v.filmTopic : undefined;
    const preset = mechanismPresetFor(text, { topic });
    if (preset) return { template: "mechanism", data: presetSpec(preset, { source: v.source }), alpha: false };
    const d = diagramFor(text, { topic });
    if (d) return { template: d.template, data: d.data, alpha: false };
    // No drawing knows this mechanism yet: the sentence is set as designed kinetic type, never a held stock photo
    // with nothing on it (Hyatt film 477c6f27, SC0017-1).
    return { template: "kinetic", data: { text }, alpha: false };
  }
  // A "stat" card is one number the voice says, drawn as the kit's callout: "114 people killed".
  if (v.type === "card" && st === "stat" && text) {
    const m = /(-?\d[\d,]*(?:\.\d+)?)/.exec(text);
    if (m) {
      const value = Number(m[1].replace(/,/g, ""));
      const label = text.replace(m[0], " ").replace(/\s+/g, " ").trim();
      if (Number.isFinite(value)) return { template: "callout", data: { value, text: label, sub: v.chip ?? "", source: v.source ?? "" }, alpha: false };
    }
  }
  if (v.type === "card" && st === "document" && text) return { template: "document", data: { kind: v.style === "paper" ? "document" : "newspaper", text, highlight: v.highlight ?? "", masthead: v.chip ?? "" }, alpha: false };
  if (v.type === "card" && st === "quote" && text) {
    const q = QUOTE.exec(text);
    return { template: "quote", data: q ? { quote: q[1].trim(), by: q[2].trim() } : { quote: text.replace(/^[“"]|[”"]$/g, "") }, alpha: false };
  }
  if (v.type === "card") {
    // Only a card that says nothing but the chapter becomes the chapter card; a card with its own words keeps them.
    if (v.chapterTitle && (!text || text === v.chapterTitle)) return { template: "chapter", data: chapter(v.chapterTitle), alpha: false };
    // FX-CHART with two or more ledger numbers: bars that grow, or a line that draws left to right for years.
    if (v.chart?.bars?.length >= 2) return { template: "datachart", data: { title: v.chart.title || "", items: v.chart.bars, source: v.chart.source || "the film's source ledger" }, alpha: false };
    // FX-MAP with one place (a route keeps its own two-pin drawing): the zoom from the region to the site.
    if (v.map && !v.map.to && Number.isFinite(v.map.lat) && Number.isFinite(v.map.lon) && !(v.map.lat === 0 && v.map.lon === 0)) return { template: "geomap", data: { lat: v.map.lat, lon: v.map.lon, label: v.map.label || "", context: v.map.context }, alpha: false };
    if (!text || v.chart || v.map || v.split?.length) return null; // the rest of charts, maps and splits keep their own drawing
    if (v.counter && helpers.counterParts) {
      const c = helpers.counterParts(text);
      // counterParts escapes for drawtext; the page needs the plain words back.
      const plain = (/** @type {string} */ s) => s.replace(/\\(.)/g, "$1").trim();
      if (c) return { template: "counter", data: { before: plain(c.before), value: c.value, after: plain(c.after) }, alpha: false };
    }
    if (v.style === "paper") return null; // FX-PAPER keeps its tested ffmpeg highlighter; TYPE "document" asks for the reveal
    const q = QUOTE.exec(text);
    if (q) return { template: "quote", data: { quote: q[1].trim(), by: q[2].trim() }, alpha: false };
    // A counter card whose number is no count ("Saturday, June 5th") is still a designed line, never plain text on black.
    if (v.kinetic || (v.counter && helpers.counterParts)) return { template: "kinetic", data: { text }, alpha: false };
    return null;
  }
  if (v.type === "clip") {
    if (v.chapterTitle) return { template: "chapter", data: chapter(v.chapterTitle), alpha: true };
    if (v.title && String(v.title).length <= 60) return { template: "lowerThird", data: { name: String(v.title) }, alpha: true };
  }
  return null;
}

/**
 * True when the shot's picture is a finished motion-kit graphic (mechanism, geomap, datachart, callout): it
 * carries its own kicker, caption and source line, so nothing is drawn on it or moved over it.
 * @param {any} v a VideoSegment @param {Parameters<typeof graphicFor>[1]} [helpers]
 */
export function isKitShot(v, helpers = {}) {
  if (v?.kit === true) return true;
  const g = graphicFor(v, helpers);
  return Boolean(g && !g.alpha && v.type === "card" && g.template in MOTION_TEMPLATES);
}

// Preserve the preset identity (the existing repeat caps count it), while
// drawing only the supported part of the existing mechanism. Do not accept
// an arbitrary modified preset from a caller. Only these two bounded phases
// can be reconstructed, including after a timeline is serialized.
function fillPhaseSpec(/** @type {string} */ preset, /** @type {string | undefined} */ phase, /** @type {string | undefined} */ source) {
  const d = presetSpec(preset, { source });
  if (preset === "cement" && phase === "placement") {
    return { ...d, fillPhase: phase, title: "Cement placement", steps: ["Casing in rock", "Cement around casing"],
      parts: d.parts.filter((/** @type {any} */ p) => p.step <= 1), flows: [], beat: undefined };
  }
  if (preset === "well" && phase === "inflow") {
    return { ...d, fillPhase: phase, title: "Gas enters the well", steps: ["Well cross-section", "Oil and gas enter"],
      // The preset's casing, reservoir and entry arrows, without its sealed
      // barrier, pressure buildup, failure beat or escape animation.
      parts: d.parts.filter((/** @type {any} */ p) => p.step === 0 || p.step === 2).map((/** @type {any} */ p) => ({
        ...p, step: p.step === 2 ? 1 : 0,
        ...(p.label?.text === "Gas reservoir" ? { label: { ...p.label, text: "Oil and gas" } } : {}),
        ...(p.label?.text === "Rising pressure" ? { label: undefined } : {})
      })), flows: [], beat: undefined };
  }
  return d;
}
const uncertainFill = /\b(no|not|never|without|if|whether|could|would|may|might|should|planned|proposed|seem\w*|thought|suppos\w*|believ\w*|estimate\w*|claim\w*|alleg\w*|suspect\w*|reportedly|risk|potential|hypothetic\w*)\b|n't\b|\?/;
function supportedPartialPhase(/** @type {string} */ preset, /** @type {string} */ line) {
  const text = line.toLowerCase().replace(/[’]/g, "'");
  for (const sentence of text.matchAll(/[^.!?;]+[.!?;]*/g)) {
    const t=sentence[0];
    if (uncertainFill.test(t)) continue;
    const m = preset === "cement"
      ? /\bcement\b[^.!?;]{0,35}\b(pumped|placed)\b[^.!?;]{0,60}\b(?:seal|fill|around)\b/d.exec(t)
      : preset === "well"
      ? /\b(?:oil and gas|gas and oil|gas|oil)\b[^.!?;]{0,35}\b(flowing|flowed|entered|entering|slipping|slipped)\s+into the well\b/d.exec(t)
      : null;
    if (m) {
      return { phase: preset === "cement" ? "placement" : "inflow", at:Number(sentence.index)+m.indices[1][0],
        from:Number(sentence.index)+m.index,to:Number(sentence.index)+m.index+m[0].length };
    }
  }
  return null;
}

/** Bind the same positive spoken phase to its actual ASR verb. No estimated
 * timings or unrelated preceding words qualify a phase asset for 3D. */
export function fillPhaseActionAt(/** @type {any} */ graphic, /** @type {any[]} */ words, /** @type {number} */ start) {
  const phase=graphic?.data?.fillPhase;
  if (!phase || !Array.isArray(words) || !Number.isFinite(start)) return null;
  let line="";const spans=[];
  for(const w of words) {
    const text=String(w?.text??"").trim().replace(/\s+/g," ");
    if(!text) continue;
    if(line) line+=" ";
    const at=line.length;line+=text;
    // alignScript marks exact recognizer matches "heard", fuzzy matches
    // "near", and interpolated words "placed". An absent per-word flag is
    // not affirmative evidence of a heard verb, even if the number is finite.
    spans.push({at,end:line.length,time:w.start,heard:w.timing==="heard"&&w.estimated!==true});
  }
  const match=supportedPartialPhase(String(graphic.preset??""),line);
  if(!match || match.phase!==phase)return null;
  const hit=spans.find(w=>w.at<=match.at && match.at<w.end);
  const clause=spans.filter(w=>w.at<match.to&&w.end>match.from);
  // A correctly timed verb alone is not enough if the substance or its
  // destination was inserted from an unheard script. Keep the 2D fallback.
  return hit && clause.length>0 && clause.every(w=>w.heard&&Number.isFinite(w.time)) && Number.isFinite(hit.time) && hit.time>=start ? hit.time-start : null;
}

// The generic oil-well presets show a complete failure sequence, not just a
// piece of equipment. A keyword alone must not turn a retrospective, a proposed
// design or an integrity test into a depiction of gas escaping through a seal.
// Only the automatic fill path is constrained: a script-planned mechanism
// may instead describe its own shorter, explicitly labelled phase.
function supportsFillPhase(/** @type {string} */ preset, /** @type {string} */ line) {
  if (preset !== "cement" && preset !== "well") return true;
  const t = line.toLowerCase().replace(/[’]/g, "'");
  if (uncertainFill.test(t)) return false;
  // Both the prior sealed state and the subsequent failure must be spoken
  // in that order, not inferred from the film's topic or an earlier scene.
  const sealed = /\b(?:cement|seal|barrier)\b[^.!?;]{0,55}\b(?:sealed|held|blocked|closed)\b/.exec(t);
  if (!sealed) return false;
  const after = t.slice(sealed.index + sealed[0].length);
  if (preset === "cement") {
    const opened = /\b(?:channel|path|gap)\b[^.!?;]{0,45}\b(?:opened|formed|developed)\b/.exec(after);
    return !!opened && /\b(?:gas|hydrocarbons?)\b[^.!?;]{0,45}\b(?:escaped|leaked|flowed|rose)\b[^.!?;]{0,35}\bthrough (?:it|(?:the|that) (?:channel|path|gap|cement))\b/.test(after.slice(opened.index + opened[0].length));
  }
  const pressure = /\bpressure\b[^.!?;]{0,45}\b(?:built|rose|increased)\b[^.!?;]{0,35}\b(?:below|beneath|under)\b/.exec(after);
  return !!pressure && /\b(?:barrier|seal|cement)\b[^.!?;]{0,45}\b(?:failed|gave way|broke)\b/.test(after.slice(pressure.index + pressure[0].length));
}

/**
 * A motion-kit graphic that can stand in for a picture shot whose footage would repeat (engine/src/footage-variety.mjs),
 * only when the sentence heard over it supports one: a mechanism the words explain, or one clear number the words state
 * (never a year, never a made-up figure). Null means "the line supports no graphic": the shot gets other footage instead.
 * @param {string} text the narration over the shot
 * @returns {{ template: "mechanism" | "callout", data: any } | null}
 */
export function fillGraphicFor(text, topic) {
  const t = String(text ?? "").replace(/\s+/g, " ").trim();
  if (t.length < 12) return null;
  const preset = mechanismPresetFor(t, { topic });
  if (preset && supportsFillPhase(preset, t)) return { template: "mechanism", data: presetSpec(preset), preset };
  const phase = preset ? supportedPartialPhase(preset, t)?.phase : null;
  if (preset && phase) return { template: "mechanism", data: fillPhaseSpec(preset, phase, undefined), preset };
  const m = /(?:^|[^\d.,])([$€£]?)(\d{1,3}(?:,\d{3})+|\d+(?:\.\d+)?)\s*(%|percent|million|billion|thousand)?\s+([A-Za-z][A-Za-z'-]*(?:\s+[A-Za-z'-]+){0,5})/.exec(t);
  if (!m) return null;
  const whole = m[2].replace(/,/g, "");
  const value = Number(whole);
  if (!Number.isFinite(value) || value < 2) return null;
  // A year counts up to nothing: 1981 is a date, not a quantity.
  if (Number.isInteger(value) && !m[2].includes(",") && value >= 1500 && value <= 2100 && !m[3] && !m[1]) return null;
  // A time of day or a bare number says nothing on a card: "Between 9.30 and 10" was drawn as a big 9.3 over "and", and
  // "By 9 o 'clock" as a 9 over "o 'clock" (run 51244825434, Teton).
  if (!m[1] && !m[3] && (/^\d{1,2}\.[0-5]\d$/.test(whole) && /\b(?:between|at|by|around|about|until|till|before|after|from|since)\s+$/i.test(t.slice(0, m.index + m[0].indexOf(m[2])))
    || /^(?:o\s*'?\s*clock|[ap]\.?\s?m\b|in the (?:morning|afternoon|evening)|at night)/i.test(m[4]))) return null;
  if (/^(?:and|or|to|but|nor|than|that|which|who|when|while|because|so)\b/i.test(m[4])) return null;
  const suffix = m[3] === "%" || m[3] === "percent" ? "%" : m[3] ? ` ${m[3]}` : "";
  // The label is the words after the number up to the next clause, never cut on a loose word ("114 people died and" -> "114 people died").
  const label = m[4].trim().replace(/\s+(?:and|but|that|which|who|when|while|because|so)\b.*$/i, "").replace(/(?:\s+(?:the|a|an|of|to|and|or|but|with|in|on|at|for|from|by|its|their|his|her|that|which|who|was|were|is|are|as|into|this|these|those))+$/i, "");
  return { template: "callout", data: { value, prefix: m[1] ?? "", suffix, text: label, sub: "" } };
}

/**
 * The words a designed graphic says, for the plain ffmpeg card that stands in when the browser cannot draw it.
 * A card whose only content is its graphic (a callout, a timeline) used to come out as an empty dark frame
 * (Hyatt film 477c6f27: SC0011-1, SC0019-1, SC0026-2, SC0040-1 black); now it shows the same facts as text.
 * @param {{ template: string, data: any } | null | undefined} g
 * @returns {string} "" when the graphic carries no words
 */
export function graphicWords(g) {
  const d = g?.data ?? {};
  const s = (/** @type {unknown} */ x) => String(x ?? "").replace(/\s+/g, " ").trim();
  const num = (/** @type {unknown} */ x) => { const n = Number(String(x ?? "").replace(/,/g, "")); return Number.isFinite(n) ? n.toLocaleString("en-US") : s(x); };
  switch (g?.template) {
    case "callout": return s(`${s(d.prefix)}${num(d.value)}${s(d.suffix)} ${s(d.text)}`);
    case "counter": return s(`${s(d.before)} ${num(d.value)}${s(d.after)}`);
    case "timeline": return (Array.isArray(d.items) ? d.items : []).map((/** @type {any} */ i) => s(`${s(i.year)} ${s(i.label)}`)).filter(Boolean).join(" · ");
    case "kinetic": case "document": return s(d.text);
    case "quote": return s(d.by ? `“${s(d.quote)}” — ${s(d.by)}` : `“${s(d.quote)}”`);
    case "datestamp": return s(`${s(d.label)} ${s(d.date)}`);
    case "chapter": return s(d.title);
    case "lowerThird": return s(d.name);
    case "datachart": return s(d.title || (Array.isArray(d.items) ? d.items.map((/** @type {any} */ i) => `${s(i.label)} ${num(i.value)}`).join(" · ") : ""));
    case "geomap": return s(d.label);
    case "clockface": return s(`${s(d.about ? "about" : "")} ${d.hour}:${String(d.minute).padStart(2, "0")} ${s(d.text)}`);
    case "calpage": return s(`${["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"][Number(d.month) - 1] ?? ""} ${d.day} ${s(d.year)}`);
    case "distance": return s(`${s(d.about)} ${num(d.miles)} miles ${s(d.text)}`);
    case "cube": return s(`${s(d.about)} ${num(d.value)} ${s(d.unit)}, in one cube`);
    case "toscale": return s(`${s(d.about)} ${num(d.feet)} ft ${s(d.text)}`);
    case "gauges": case "barriers": return s(`${s(d.title)}: ${(Array.isArray(d.items) ? d.items : []).map((/** @type {any} */ i) => s(`${s(i.label)} ${s(i.text)}`)).join(" · ")}`);
    case "links": return s([d.from, ...(Array.isArray(d.to) ? d.to : [])].map((/** @type {any} */ n) => s(n?.text ?? n)).join(" · "));
    case "mechanism": return s(d.title || (Array.isArray(d.steps) ? (typeof d.steps[0] === "string" ? d.steps[0] : d.steps[0]?.note) : ""));
    default: return s(d.text || d.title || d.label || "");
  }
}
