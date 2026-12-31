import { narratedGraphic, matchesFailure, uncertainFailure } from "./narrated-graphic.mjs";
import { inDigits } from "../engine/src/spoken-digits.mjs";
import { walkwayFill } from "./graphics/walkway-cards.mjs";
// D3: a shot no picture fits is DRAWN, not typed. A plain text card (the narration set as words with nothing else) becomes the
// designed graphic its own spoken words support: an animated mechanism or one stated number (fillGraphicFor), a timeline when
// the line names two or more years, a date stamp for one date, a report page close-up when the line cites a report.
// Never invents a fact: every word and number comes from what is said over the shot. A line that supports nothing stays a card.
import { sectionFits, sectionAction } from "./graphics/sections.mjs";
import { fillGraphicFor } from "./graphics/from-shot.mjs";
import { dateLabel } from "./graphics/date-label.mjs";
import { mechanismPresetFor, presetSpec } from "./graphics/motion-kit.mjs";
import { spokenOver } from "../engine/src/blank-shots.mjs";
import { seedSpokenOf } from "../engine/src/topic-banks.mjs";

const YEAR = /\b(1[5-9]\d\d|20[0-4]\d)\b/g;
const DATE = /\b\d{1,2}\s+[A-Z][a-z]+\s+\d{4}\b|\b[A-Z][a-z]+\s+\d{1,2},\s*\d{4}\b/;
const REPORT = /\b(report|commission|board of engineers|NTSB|NIST|NBS|Bureau of Standards|investigation|investigators?|hearing|court|testimony|findings?|concluded|guilty|negligence|misconduct|verdict|engineer of record|calculation|specifications?|inspection)\b/i;

/** A card that is only words: not a title, quote, stat, map, chart or any designed graphic. @param {any} v */
export function isPlainCard(v) {
  if (!v || v.type !== "card") return false;
  if (v.graphic || v.counter || v.map || v.chart || v.split?.length || v.highlight || v.chapterTitle) return false;
  return !["title", "quote", "stat", "timeline", "diagram", "document", "datestamp", "map", "chart"].includes(String(v.shotType));
}

/**
 * What the narration says the dam is made of, when it says so often enough: "earth-dam", "concrete", or "" (unknown). A film's own
 * visual plan names it (visualPlan.structure); a voice the owner uploads has no plan.
 * @param {string} narration
 */
export function damMaterial(narration) {
  const t = String(narration ?? ""), count = (/** @type {RegExp} */ re) => (t.match(re) ?? []).length;
  const earth = count(/\b(?:earth(?:en|[- ]?fill)?|embankment|rock[- ]?fill) (?:dams?|embankments?)\b|\bclay core\b/gi);
  const concrete = count(/\bconcrete (?:gravity |arch |curved )*(?:dams?|walls?)\b|\b(?:gravity|arch) dams?\b/gi);
  return earth >= 2 && earth > concrete ? "earth-dam" : concrete >= 2 && concrete > earth ? "concrete" : "";
}

/**
 * A mechanism that is false for this structure. Only dam sections require earth fill: the St. Francis film, a concrete dam, showed three of them (run 51416961984). `never` is the visual plan's own list.
 * @param {any} graphic @param {{ structure?: string, never?: string[] }} [film]
 */
export function untrueDrawing(graphic, film = {}) {
  if (graphic?.template !== "mechanism") return false;
  if (film.never?.includes(String(graphic.preset ?? ""))) return true;
  const data = graphic.data ?? (graphic.preset ? presetSpec(graphic.preset) : null);
  return !sectionFits(data?.section, film.structure);
}

/**
 * Take the untrue drawings off the plan: the shot becomes an empty slot, as a repeat does (capMechanisms). A drawing planned with the script stays.
 * @param {any[]} video changed in place @param {{ structure?: string, never?: string[] }} film @returns {string[]} ids
 */
export function dropUntrueDrawings(video, film) {
  /** @type {string[]} */ const off = [];
  for (const v of video ?? []) {
    if (!v || v.type !== "card" || v.visualPlan) continue;
    const preset = !v.graphic && String(v.shotType) === "diagram" ? mechanismPresetFor(String(v.text ?? ""), { topic: typeof v.filmTopic === "string" ? v.filmTopic : undefined }) : null;
    if (preset && untrueDrawing({ template: "mechanism", preset }, film)) { v.shotType = "kinetic-type"; off.push(String(v.id)); continue; }
    if (!untrueDrawing(v.graphic, film)) continue;
    for (const k of ["graphic", "designFill", "mechFill", "varied"]) delete v[k];
    Object.assign(v, { shotType: "live-video", text: "", url: null });
    off.push(String(v.id));
  }
  return off;
}

/** The whole sentence that cites the report, or "": a line cut at an initial or before the sentence read "closely, J" and "bomb" on a page. @param {string} t */
function citedSentence(t) {
  const sentence = t.replace(/\b([A-Z]|St|Dr|Mr|Mrs|Gov|Gen|No)\./g, "$1\u0001").split(/(?<=[.!?;])\s+/).find((x) => REPORT.test(x)) ?? "";
  const out = sentence.replace(/\u0001/g, ".").replace(/[.;]+$/, "").trim();
  return out.split(" ").length >= 4 ? page(out) : "";
}

/** What fits on the page: a long sentence stops at a word and says so. @param {string} t */
const page = (t) => (t.length <= 140 ? t : `${t.slice(0, 139).replace(/[\s,;:]+\S*$/, "")}\u2026`);

/**
 * The full sentence a report page quotes. A shot starts and ends inside sentences, so its own words read "Lawyers concluded the federal"
 * (film 741, 23:54); the voice's words hold the rest of it. @param {any[]} captions @param {number} start @param {number} end
 */
function sentenceOver(captions, start, end) {
  const words = captions.flatMap((c) => c.words ?? []);
  /** @type {any[]} */ let one = [];
  for (const [i, w] of words.entries()) {
    one.push(w);
    if (!/[.!?]["”']?$/.test(String(w.text)) && i < words.length - 1) continue;
    if (/^(?:[A-Z]|St|Dr|Mr|Mrs|Gov|Gen|No)\.$/.test(String(w.text)) && i < words.length - 1) continue;
    const text = one.map((x) => x.text).join(" ");
    if (Number(one[0].start) < end && Number(w.end ?? w.start) > start && REPORT.test(text)) return text;
    one = [];
  }
  return "";
}

/** @param {string} said @param {string} [topic] @param {{ structure?: string, never?: string[] }} [film] @returns {{ template: string, data: any, preset?: string } | null} */
export function designFor(said, topic, film = {}) {
  const t = String(said ?? "").replace(/\s+/g, " ").trim();
  const exact = narratedGraphic(t);
  if (exact) return exact;
  // Do not turn one endpoint of a rejected comparison into a lone fact or a year.
  if (/\b(?:from|between)\b.*\b(?:to|and)\b/i.test(t) && /\d.*\d/.test(inDigits(t)) &&
      /(?:%|\b(?:percent|psi|bar|kPa|MPa|mph|km\/h|meters|feet|miles|seconds|minutes|hours|days|dollars|tons|tonnes|kg|MW|kW)\b)/i.test(t)) return null;
  if (t.length < 12) return null;
  const pressure = /^(?:the )?pressure (?:was|reached|rose to|fell to|measured) (\d{1,3}(?:,\d{3})+|\d{1,7}) (psi|kPa|MPa|bar)\.?$/i.exec(inDigits(t));
  if (pressure) return { template: "callout", data: { value: Number(pressure[1].replaceAll(",", "")), suffix: " " + pressure[2], text: "Pressure" } };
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
  if (mech?.template === "mechanism") {
    if (uncertainFailure(t)) return null;
    if (/** @type {any} */ (mech).preset === "well" && !/\b(?:well(?:head|bore)?|oil rig|drilling|deepwater horizon|blowout|drill pipe)\b/i.test([topic, t].join(" "))) return null;
    if (/** @type {any} */ (mech).preset === "gusset-plate" && /\b(?:buckl\w*|bend\w*|bent|warp\w*)\b/i.test(t)) return null;
  }
  const section = mech?.data?.section;
  if ((section === "pier" || section === "shield") && !sectionAction(section, t)) return null;
  if (mech && !untrueDrawing(mech, film)) return /** @type {any} */ (mech);
  const full = DATE.exec(t)?.[0] ?? (years.length === 1 ? years[0] : null);
  if (full) return { template: "datestamp", data: { date: full, label: dateLabel(t, full) } };
  const cited = REPORT.test(t) ? citedSentence(t) : "";
  if (cited) return { template: "document", data: { kind: "document", text: cited, highlight: REPORT.exec(cited)?.[0] ?? "", masthead: "" } };
  return null;
}

// A drawing number is a reference, not a count or a description of the
// structure. Require the same identifier on the card and on the voice clock.
function drawingReference(v, said) {
  if (v.owner || v.locked || v.coldOpen || v.visualPlan || v.moment || v.end - v.start < 2) return null;
  const match = /\b((?:drawing|sheet|figure|diagram) (?:was |is )?number(?:ed)? (\d{1,3}))(?=[.!?](?:\s|$)|$)/i.exec(inDigits(v.text));
  if (!match || /\b(?:never|not|if|could|might|would|no)\b/i.test(v.text)) return null;
  const id = match[2];
  if (!new RegExp("\\bnumber(?:ed)? " + id + "(?=[.!?](?:\\s|$)|$)", "i").test(inDigits(said))) return null;
  return {template:"document", data:{kind:"document", text:match[1], highlight:id, masthead:""}};
}

/**
 * Turn plain text cards into designed graphics, in place.
 * @param {any[]} video @param {{ captions?: any[], film?: { structure?: string, never?: string[] } }} [o]
 * @returns {{ before: number, after: number, designed: { id: string, template: string }[] }}
 */
export function designFill(video, o = {}) {
  const plain = (video ?? []).filter(isPlainCard);
  /** @type {{ id: string, template: string }[]} */
  const designed = [];
  for (const v of plain) {
    const said = spokenOver(o.captions ?? [], Number(v.start), Number(v.end)) || String(v.text ?? "");
    const reference = drawingReference(v, said);
    const proposed = reference ?? designFor(said, typeof v.filmTopic === "string" ? v.filmTopic : undefined, o.film);
    const g = walkwayFill(v, proposed, said, o.film?.structure);
    if (!g) continue;
    if (["links", "datachart", "share"].includes(g.template)) {
      if (v.locked || v.owner || v.coldOpen || v.visualPlan || v.moment) continue;
      if (v.end - v.start < (g.template === "links" ? 4 : 3)) continue;
      if (o.captions?.length && !o.captions.some(c => c.start < v.end && c.end > v.start)) continue;
    }
    // A caption line can start in one sentence and end in the next: the shot's own sentence names what the date is about.
    if (g.template === "datestamp") for (const own of [v.said, v.text]) { const label = dateLabel(String(own ?? ""), String(g.data.date)); if (label) { g.data = { ...g.data, label }; break; } }
    if (!reference && g.template === "document") { const whole = citedSentence(sentenceOver(o.captions ?? [], Number(v.start), Number(v.end))); if (whole) g.data = { ...g.data, text: whole, highlight: REPORT.exec(whole)?.[0] ?? g.data.highlight }; }
    v.graphic = { template: g.template, data: g.data, ...(g.preset ? { preset: g.preset } : {}) };
    v.shotType = g.template === "timeline" ? "timeline" : g.template === "datestamp" ? "datestamp" : g.template === "document" ? "document" : v.shotType;
    v.designFill = true;
    designed.push({ id: String(v.id), template: g.template });
  }
  return { before: plain.length, after: plain.length - designed.length, designed };
}

/**
 * A mechanism card that a fill pass made to stand in for a missing or repeating picture: the design fill (`designFill`),
 * the blank-shot repair (`mechFill`, engine/src/blank-shots.mjs) or the footage-variety fill (`varied: "graphic"`). Every
 * other mechanism card was designed by the plan (the shot script's beat, the pack's explaining scene): it is the film's
 * explanation, not a repeat. @param {any} v
 */
export const isFillMechanism = (v) => Boolean(v?.designFill || v?.mechFill || v?.varied === "graphic");

/**
 * The repeat cap (PR #381) is for stand-ins, not for the explanation. A mechanism card a fill pass made shows only while the
 * film has fewer than `max` cards of that drawing, `gap` seconds from any of them (Hyatt: a fill put "Load shared twice" on
 * 14 empty shots, 25 s apart). A card the plan designed is kept wherever it explains (W9: the cap cut 4 of Boston's 6
 * tank-fatigue cards and 5 of Silver Bridge's 7 eyebar cards); only one that comes back less than `designedGap` seconds after
 * the same drawing is dropped, so the drawing never plays back to back. A dropped shot becomes an empty slot (its words stay
 * in the captions) for the picture fill to take, or, with no picture left, a designed card of its own words.
 * @param {any[]} video @param {{ max?: number, gap?: number, designedGap?: number }} [o]
 * @returns {{ demoted: { id: string, preset: string }[], uses: Record<string, number>, kept: { designed: number, fill: number } }}
 */
export function capMechanisms(video, o = {}) {
  const max = o.max ?? 2, gap = o.gap ?? 60, designedGap = o.designedGap ?? 20;
  /** @type {Record<string, number>} */
  const uses = {};
  /** @type {Record<string, number[]>} */
  const shown = {};
  /** @type {{ id: string, preset: string }[]} */
  const demoted = [];
  const kept = { designed: 0, fill: 0 };
  const presetOf = (/** @type {any} */ v) => (v?.graphic?.template === "mechanism" ? String(v.graphic.preset ?? "") : String(v?.shotType) === "diagram" && !v?.graphic ? String(mechanismPresetFor(String(v.text ?? ""), { topic: typeof v.filmTopic === "string" ? v.filmTopic : undefined }) ?? "") : "");
  const cards = (video ?? []).filter((v) => v && v.type === "card" && presetOf(v));
  // The designed cards first, in film order: a fill card is judged against every designed card of its drawing, wherever it sits.
  for (const v of cards.filter((x) => !isFillMechanism(x))) {
    const preset = presetOf(v), at = Number(v.start);
    if ((shown[preset] ?? []).some((t) => Math.abs(at - t) < designedGap)) { demote(v, preset); continue; }
    (shown[preset] ??= []).push(at); uses[preset] = (uses[preset] ?? 0) + 1; kept.designed += 1;
  }
  for (const v of cards.filter(isFillMechanism)) {
    const preset = presetOf(v), at = Number(v.start);
    if ((uses[preset] ?? 0) >= max || (shown[preset] ?? []).some((t) => Math.abs(at - t) < gap)) { demote(v, preset); continue; }
    (shown[preset] ??= []).push(at); uses[preset] = (uses[preset] ?? 0) + 1; kept.fill += 1;
  }
  demoted.sort((a, b) => (video ?? []).findIndex((v) => String(v?.id) === a.id) - (video ?? []).findIndex((v) => String(v?.id) === b.id));
  return { demoted, uses, kept };

  /** @param {any} v @param {string} preset */
  function demote(v, preset) {
    for (const k of ["graphic", "counter", "map", "chart", "highlight"]) delete v[k];
    delete v.designFill; delete v.mechFill; if (v.varied === "graphic") delete v.varied;
    Object.assign(v, { shotType: "live-video", text: "", url: null });
    demoted.push({ id: String(v.id), preset });
  }
}

/**
 * The film's subject as words for the drawings (not engine/src/voice-visuals.mjs filmSubject, which names the subject with a model): the topic lock's own words, then
 * the kind of thing the topic is. A script that speaks of a topic seed takes the seed's `draws`; otherwise the structure the narration keeps naming
 * (Jeddah film 25646314 has no topic: "tower" said again and again makes it a tower film). Never a guess from one word.
 * @param {any} lock @param {string} narration
 */
export function drawingSubject(lock, narration) {
  const own = lock ? [...(lock.entities ?? []), ...(lock.phrases ?? []), ...(lock.place ?? []), ...(lock.mechanism ?? [])].join(" ") : "";
  const t = String(narration ?? "");
  const count = (/** @type {RegExp} */ re) => (t.match(re) ?? []).length;
  const seed = seedSpokenOf(t);
  const said = [];
  // A seed with no family still names itself, so that no other family's drawing is taken for it.
  if (seed) said.push(seed.draws || seed.title);
  else {
    // The structure the narration names most. A tower is a bridge's part too, so it wins only when it is named most
    // (the Tacoma and Silver Bridge films were tagged "tower" and lost their bridge drawings; Johnstown its dam's).
    // The Teton film said "dam" on every page, yet with no topic typed its subject was only "collapse" (run 51227907365).
    const built = [["tower", 3, /\b(tower|towers|skyscrapers?|supertall|megatall|high-rise)\b/gi], ["dam", 5, /\b(dams?|embankment)\b/gi], ["bridge", 5, /\b(bridges?|viaduct)\b/gi],
      ["tunnel", 5, /\btunnels?\b/gi], ["levee", 5, /\blevees?\b/gi], ["tank", 5, /\btanks?\b/gi], ["oil well", 5, /\b(oil wells?|oil rigs?|drilling rigs?|drill ?pipes?|wellhead|blowout|drilling mud)\b/gi]]
      .map(([name, least, re]) => ({ name: String(name), least: Number(least), n: count(/** @type {RegExp} */ (re)) })).filter((x) => x.n >= x.least).sort((a, b) => b.n - a.n)[0];
    if (built) said.push(built.name);
  }
  if (count(/\b(collapsed?|collapsing|disaster)\b/gi) >= 3) said.push("collapse");
  return [own, ...said].filter(Boolean).join(" ");
}

/**
 * Rebuild a failed media shot with a clean card, so its source credits,
 * camera moves and bad URL cannot leak into a generated explanation.
 * @param {any} shot @param {any[]} captions @param {{structure?: string, never?: string[]}} film
 */
export function recoveryCard(shot, captions, film = {}) {
  if (!["still", "photo", "image", "clip"].includes(shot.type) || shot.coldOpen ||
      shot.locked || shot.owner || shot.chapterTitle || shot.graphic || shot.visualPlan ||
      shot.moment || shot.map || shot.chart || shot.split?.length || shot.end - shot.start < 3) return null;
  const { id, start, end, frames, filmTopic } = shot;
  const local = (captions ?? []).filter(c => Number(c.start) < end && Number(c.end) > start);
  const text = spokenOver(local, start, end) || String(shot.said ?? "").trim();
  if (!text) return null;
  /** @type {any} */
  const card = { id, start, end, frames, filmTopic, text, type: "card", motion: "none", style: "paper" };
  const result = designFill([card], { captions: local, film });
  const template = result.designed[0]?.template;
  if (!template) return null;
  if (template === "mechanism") {
    if (!matchesFailure(card.graphic.preset, text) || local.length > 1) return null;
    if (local.length && (local[0].start > start + 0.4 || local[0].end < end - 0.4)) return null;
  }
  return card;
}
