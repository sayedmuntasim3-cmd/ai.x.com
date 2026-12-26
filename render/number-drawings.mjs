// A card that only writes a number ("11 men", "87 days", "37 percent") becomes a drawing of what it counts (graphics/motion-kit.mjs people,
// span, share). Only a whole number the card itself already says, never one worked out here; money, barrels and miles keep their card. A
// drawing needs time to be read, so a flash of a card takes the start of the picture after it, and one too short for that stays as it was.
import { LAW } from "./film-laws.mjs";

export const DRAWN = Object.freeze({ least: 3.2, hold: 4, leave: 2.2, same: 2 });
const PEOPLE = /^(men|women|people|workers|survivors|passengers|crew|children|lives|deaths|dead|victims|miners|engineers|families|residents|firefighters)$/i;
const TIME = /^(minutes?|hours?|days?|weeks?|months?|years?)$/i;
const LIMIT = Object.freeze({ people: 200, span: 120, share: 100 });

/** What a number card counts, or null. @param {string} text @returns {{ template: "people" | "span" | "share", data: { value: number, text: string } } | null} */
export function countedDrawing(text) {
  const m = /^\s*(\d[\d,]*)\s*(%|[a-z]+)(?:\s+([a-z]+))?\s*$/i.exec(String(text ?? ""));
  if (!m) return null;
  const value = Number(m[1].replace(/,/g, "")), unit = m[2].toLowerCase(), more = m[3] ? ` ${m[3].toLowerCase()}` : "";
  // A family is not one figure.
  const template = PEOPLE.test(unit) && unit !== "families" ? "people" : TIME.test(unit) ? "span" : unit === "%" || unit === "percent" ? "share" : null;
  if (!template || !Number.isInteger(value) || value < 2 || value > LIMIT[template]) return null;
  return { template, data: { value, text: template === "share" ? more.trim() : `${unit}${more}` } };
}

/**
 * @param {any[]} video not changed @param {{ fps?: number, keep?: string[] }} [o] `keep` names a repair's re-pick
 * @returns {{ video: any[], drawn: { id: string, template: string, text: string }[] }}
 */
export function drawNumbers(video, o = {}) {
  const fps = o.fps ?? 30;
  const out = (video ?? []).map((v) => ({ ...v }));
  /** @type {{ id: string, template: string, text: string }[]} */
  const drawn = [];
  /** @type {Record<string, number[]>} */
  const shown = {};
  /** @type {Record<string, number>} */
  const same = {};
  const base = (/** @type {any} */ id) => String(id).replace(/\..*$/, ""), keep = new Set((o.keep ?? []).map(base));
  for (const v of out) if (v.graphic?.template) (shown[v.graphic.template] ??= []).push(Number(v.start));
  for (let i = 0; i < out.length; i += 1) {
    const v = out[i];
    if (v.type !== "card" || v.graphic || v.map || v.chart || v.chapterTitle || v.coldOpen || v.locked || v.owner || v.shotType === "title" || keep.has(base(v.id))) continue;
    const g = countedDrawing(v.text);
    if (!g || (same[v.text] ?? 0) >= DRAWN.same) continue;
    // The film law for one template: no more than LAW.templateCount in any window, and never two of a kind in a row.
    const times = [...(shown[g.template] ?? []), Number(v.start)].sort((a, b) => a - b);
    if (times.some((from) => times.filter((t) => t >= from && t < from + LAW.templateWindow).length > LAW.templateCount)) continue;
    if (out[i - 1]?.graphic?.template === g.template || out[i + 1]?.graphic?.template === g.template) continue;
    const n = out[i + 1];
    let length = Number(v.end) - Number(v.start);
    if (length < DRAWN.hold && n?.type === "clip" && !keep.has(base(n.id)) && !n.coldOpen && !n.chapterTitle && !n.locked && !n.owner && !n.transition && !n.shakes?.length && !n.highlight) {
      const take = Math.round(Math.min(DRAWN.hold - length, Number(n.end) - Number(n.start) - DRAWN.leave) * fps);
      if (take > 0 && length + take / fps >= DRAWN.least) {
        const s = take / fps;
        v.end = Number(v.end) + s; v.frames += take; length += s;
        if (!n.still) n.sourceIn = (Number(n.sourceIn) || 0) + s * (Number(n.speed) || 1);
        n.start = Number(n.start) + s; n.frames -= take;
        if (Array.isArray(n.punchIns)) n.punchIns = n.punchIns.map((/** @type {number} */ t) => t - s).filter((/** @type {number} */ t) => t > 0.3);
      }
    }
    if (length < DRAWN.least) continue;
    for (const k of ["counter", "kinetic", "backdrop", "backdropIn"]) delete v[k];
    Object.assign(v, { shotType: "stat", graphic: { template: g.template, data: g.data, signature: `count:${v.id}` }, punchIns: [], numberDrawing: true });
    (shown[g.template] ??= []).push(Number(v.start)); same[v.text] = (same[v.text] ?? 0) + 1;
    drawn.push({ id: String(v.id), template: g.template, text: String(v.text) });
  }
  return { video: out, drawn };
}

/**
 * Two number cards back to back, both long enough to be read, stay two numbers but not one look twice (Teton 727: "60,900 feet" then
 * "60 gallons", "88 miles" then "400 million dollars"): the longer one becomes the kit's callout, which counts up to its number.
 * @param {any[]} video changed in place @param {{ keep?: string[] }} [o] @returns {{ drawn: string[] }}
 */
export function varyNumberPairs(video, o = {}) {
  /** @type {string[]} */
  const drawn = [];
  const keep = new Set((o.keep ?? []).map((id) => String(id).replace(/\..*$/, "")));
  const plain = (/** @type {any} */ v) => Boolean(v && v.type === "card" && v.counter && !v.graphic && !v.map && !v.chart && !v.moment);
  const list = video ?? [];
  const at = list.filter((v) => v.graphic?.template === "callout").map((v) => Number(v.start));
  for (let i = 1; i < list.length; i += 1) {
    if (!plain(list[i - 1]) || !plain(list[i])) continue;
    const pair = [i - 1, i].sort((a, b) => (list[b].end - list[b].start) - (list[a].end - list[a].start));
    for (const k of pair) {
      const v = list[k];
      const m = /^\s*(\$?)(\d[\d,]*(?:\.\d+)?)\s*(thousand|million|billion)?\s+([a-z][a-z ]{1,24})$/i.exec(String(v.text ?? ""));
      if (!m || v.end - v.start < 2.4 || v.locked || v.owner || keep.has(String(v.id).replace(/\..*$/, ""))) continue;
      if (list[k - 1]?.graphic?.template === "callout" || list[k + 1]?.graphic?.template === "callout") continue;
      const times = [...at, Number(v.start)];
      if (times.some((from) => times.filter((t) => t >= from && t < from + LAW.templateWindow).length > LAW.templateCount)) continue;
      const data = { value: Number(m[2].replace(/,/g, "")), prefix: m[1], suffix: m[3] ? ` ${m[3].toLowerCase()}` : "", text: m[4].trim().toLowerCase() };
      for (const key of ["counter", "kinetic", "backdrop", "backdropIn"]) delete v[key];
      Object.assign(v, { shotType: "stat", graphic: { template: "callout", data, signature: `pair:${v.id}` }, punchIns: [], numberDrawing: true });
      at.push(Number(v.start)); drawn.push(String(v.id));
      break;
    }
  }
  return { drawn };
}
