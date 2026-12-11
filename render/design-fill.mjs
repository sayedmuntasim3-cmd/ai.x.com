// D3: a shot no picture fits is DRAWN, not typed. A plain text card (the narration set as words with nothing else) becomes the
// designed graphic its own spoken words support: an animated mechanism or one stated number (fillGraphicFor), a timeline when
// the line names two or more years, a date stamp for one date, a report page close-up when the line cites a report.
// Never invents a fact: every word and number comes from what is said over the shot. A line that supports nothing stays a card.
import { fillGraphicFor } from "./graphics/from-shot.mjs";
import { mechanismPresetFor } from "./graphics/motion-kit.mjs";
import { spokenOver } from "../engine/src/blank-shots.mjs";

const YEAR = /\b(1[5-9]\d\d|20[0-4]\d)\b/g;
const DATE = /\b\d{1,2}\s+[A-Z][a-z]+\s+\d{4}\b|\b[A-Z][a-z]+\s+\d{1,2},\s*\d{4}\b/;
const REPORT = /\b(report|commission|board of engineers|NTSB|NIST|NBS|Bureau of Standards|investigation|investigators?|hearing|court|testimony|findings?|concluded|guilty|negligence|misconduct|verdict|engineer of record|calculation|specifications?|inspection)\b/i;

/** A card that is only words: not a title, quote, stat, map, chart or any designed graphic. @param {any} v */
export function isPlainCard(v) {
  if (!v || v.type !== "card") return false;
  if (v.graphic || v.counter || v.map || v.chart || v.split?.length || v.highlight || v.chapterTitle) return false;
  return !["title", "quote", "stat", "timeline", "diagram", "document", "datestamp", "map", "chart"].includes(String(v.shotType));
}

/** @param {string} said @returns {{ template: string, data: any } | null} */
export function designFor(said, topic) {
  const t = String(said ?? "").replace(/\s+/g, " ").trim();
  if (t.length < 12) return null;
  const years = [...new Set([...t.matchAll(YEAR)].map((m) => m[1]))];
  if (years.length >= 2) {
    const items = years.slice(0, 4).map((y) => {
      const after = t.slice(t.indexOf(y) + y.length).replace(/^[\s,:;—–-]+/, "");
      const label = after.split(/[.;]|\b(?:15|16|17|18|19|20)\d\d\b/)[0].trim().split(" ").slice(0, 6).join(" ").replace(/[,\s]+$/, "");
      return { year: y, label };
    }).filter((i) => i.label);
    if (items.length >= 2) return { template: "timeline", data: { items, active: items.length - 1 } };
  }
  const mech = fillGraphicFor(t, topic);
  if (mech) return mech;
  const full = DATE.exec(t)?.[0] ?? (years.length === 1 ? years[0] : null);
  if (full) return { template: "datestamp", data: { date: full, label: t.replace(full, " ").replace(/[·—–,-]+/g, " ").replace(/\s+/g, " ").trim().split(" ").slice(0, 8).join(" ") } };
  if (REPORT.test(t)) return { template: "document", data: { kind: "document", text: t.split(/[.;]/)[0].slice(0, 140), highlight: REPORT.exec(t)?.[0] ?? "", masthead: "" } };
  return null;
}

/**
 * Turn plain text cards into designed graphics, in place.
 * @param {any[]} video @param {{ captions?: any[] }} [o]
 * @returns {{ before: number, after: number, designed: { id: string, template: string }[] }}
 */
export function designFill(video, o = {}) {
  const plain = (video ?? []).filter(isPlainCard);
  /** @type {{ id: string, template: string }[]} */
  const designed = [];
  for (const v of plain) {
    const said = spokenOver(o.captions ?? [], Number(v.start), Number(v.end)) || String(v.text ?? "");
    const g = designFor(said, typeof v.filmTopic === "string" ? v.filmTopic : undefined);
    if (!g) continue;
    v.graphic = { template: g.template, data: g.data, ...(g.preset ? { preset: g.preset } : {}) };
    v.shotType = g.template === "timeline" ? "timeline" : g.template === "datestamp" ? "datestamp" : g.template === "document" ? "document" : v.shotType;
    v.designFill = true;
    designed.push({ id: String(v.id), template: g.template });
  }
  return { before: plain.length, after: plain.length - designed.length, designed };
}

/**
 * One mechanism drawing shows at most `max` times in a film, `gap` seconds apart (the pack's own drawing, a sentence's diagram card or a
 * design fill all count). A shot over the cap is demoted to an empty slot (its words stay in the captions) for the picture fill to take, or,
 * with no picture left, a designed card of its own words; the drawing is never repeated 14 times.
 * @param {any[]} video @param {{ max?: number, gap?: number }} [o]
 * @returns {{ demoted: { id: string, preset: string }[], uses: Record<string, number> }}
 */
export function capMechanisms(video, o = {}) {
  const max = o.max ?? 2, gap = o.gap ?? 60;
  /** @type {Record<string, number>} */
  const uses = {};
  /** @type {Record<string, number>} */
  const last = {};
  /** @type {{ id: string, preset: string }[]} */
  const demoted = [];
  for (const v of video ?? []) {
    if (!v || v.type !== "card") continue;
    const preset = v.graphic?.template === "mechanism" ? String(v.graphic.preset ?? "") : String(v.shotType) === "diagram" && !v.graphic ? String(mechanismPresetFor(String(v.text ?? ""), { topic: typeof v.filmTopic === "string" ? v.filmTopic : undefined }) ?? "") : "";
    if (!preset) continue;
    if ((uses[preset] ?? 0) >= max || (last[preset] !== undefined && Number(v.start) - last[preset] < gap)) {
      for (const k of ["graphic", "counter", "map", "chart", "highlight"]) delete v[k];
      Object.assign(v, { shotType: "live-video", text: "", url: null });
      demoted.push({ id: String(v.id), preset });
      continue;
    }
    uses[preset] = (uses[preset] ?? 0) + 1; last[preset] = Number(v.start);
  }
  return { demoted, uses };
}
