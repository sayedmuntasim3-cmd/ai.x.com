// Which Zupona template (if any) draws a timeline shot, read from the FX fields the film already carries
// (engine/src/timeline.mjs VideoSegment). Null means "keep the ffmpeg drawing", so every shot has a fallback.
import { TEMPLATES, diagramFor } from "./templates.mjs";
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
      return { template: "mechanism", data: presetSpec(/** @type {any} */ (g.preset), { source: g.source }), alpha: false };
    }
    if (g.data && typeof g.data === "object") {
      return { template: /** @type {any} */ (g.template), data: g.data, alpha: g.template === "lowerThird" || (v.type === "clip" && g.template !== "document") };
    }
  }
  const text = String(v.text ?? "").trim();
  // "Chapter 2 · The Long Winter" -> kicker and title (the form timeline.mjs writes).
  const chapter = (/** @type {string} */ c) => { const [a, ...b] = c.split(" · "); return b.length ? { kicker: a, title: b.join(" · ") } : { title: a }; };
  // The shot plan's TYPE (docs/TRANSFORMATION.md section 3, M2), when present, names the template outright.
  const st = v.shotType;
  if (v.type === "card" && st === "title" && (v.chapterTitle || text)) return { template: "chapter", data: chapter(v.chapterTitle || text), alpha: false };
  if (v.type === "card" && st === "kinetic-type" && text) return { template: "kinetic", data: { text }, alpha: false };
  // B3: a "diagram" card is a mechanism the voice explains; the template and its labels come from those words.
  if (v.type === "card" && st === "diagram" && text) {
    // The animated mechanism drawings first (well, cement, buckling); the older diagrams keep the rest.
    const preset = mechanismPresetFor(text);
    if (preset) return { template: "mechanism", data: presetSpec(preset, { source: v.source }), alpha: false };
    const d = diagramFor(text);
    if (d) return { template: d.template, data: d.data, alpha: false };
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
    if (v.map && !v.map.to && Number.isFinite(v.map.lat) && Number.isFinite(v.map.lon)) return { template: "geomap", data: { lat: v.map.lat, lon: v.map.lon, label: v.map.label || "", context: v.map.context }, alpha: false };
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
    if (v.kinetic) return { template: "kinetic", data: { text }, alpha: false };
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
