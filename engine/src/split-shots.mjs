// A shot longer than a few seconds is split, so a film that cuts every few seconds is not a 10-second picture on a 10-second line
// (Hyatt run 48670780051: the plan's 132 beats became 56 shots of 7 s; the target is a median near 4.5 s). The first part keeps what the
// shot had (its picture), or, for a designed moment (a map, a diagram, a timeline), the LAST part keeps it and the earlier parts are
// left empty for the bank fill: so the film opens on a real photograph and the map comes after it. Pure: timeline in, timeline out.
import { wordsOf } from "./card-text.mjs";

export const SPLIT_OVER = 6;
export const SPLIT_TARGET = 4.5;
const EARNED = new Set(["title", "quote", "stat", "timeline", "diagram", "document", "datestamp", "map", "chart", "locator"]);

/** @param {any} v @returns {boolean} a designed moment (it must survive the split whole) */
export function isDesignedMoment(v) {
  return Boolean(v && v.type === "card" && (v.graphic || v.map || v.chart || v.counter || v.split?.length || v.highlight || v.chapterTitle || EARNED.has(String(v.shotType))));
}

/**
 * @param {any[]} video @param {{ fps?: number, captions?: any[], over?: number, target?: number, budget?: number }} [o]
 * @returns {{ video: any[], split: { id: string, parts: number }[] }}
 */
export function splitLongShots(video, o = {}) {
  const fps = o.fps ?? 30, over = o.over ?? SPLIT_OVER, target = o.target ?? SPLIT_TARGET;
  // Splitting only makes slots; a slot with no picture to fill it is a text card. `budget` is how many more picture slots the film's
  // usable pictures can fill (the caller counts them); the opening shot is split first (the hook), then the longest shots.
  let budget = Number.isFinite(Number(o.budget)) ? Number(o.budget) : Infinity;
  /** @type {Set<any>} */
  const allowed = new Set();
  const candidates = (video ?? []).filter((v) => v && v.type !== "black" && Number(v.end) - Number(v.start) > over)
    .sort((a, b) => (Number(a.start) < 1 ? -1 : Number(b.start) < 1 ? 1 : (Number(b.end) - Number(b.start)) - (Number(a.end) - Number(a.start))));
  for (const v of candidates) { const need = Math.ceil((Number(v.end) - Number(v.start)) / target) - 1; const hook = Number(v.start) < 1; if (hook || need <= budget) { allowed.add(v); budget -= need; } }
  const words = wordsOf(o.captions ?? []);
  /** @type {any[]} */
  const out = [];
  /** @type {{ id: string, parts: number }[]} */
  const split = [];
  for (const v of video ?? []) {
    const d = Number(v?.end) - Number(v?.start);
    if (!v || v.type === "black" || !(d > over) || !allowed.has(v)) { out.push(v); continue; }
    const k = Math.ceil(d / target);
    // The cuts: even steps, each moved to the nearest spoken word boundary within 0.8 s, so a part never starts mid-word.
    /** @type {number[]} */
    const cuts = [Number(v.start)];
    for (let i = 1; i < k; i += 1) {
      const ideal = Number(v.start) + (d * i) / k;
      const edge = words.map((w) => w.start).filter((t) => Math.abs(t - ideal) <= 0.8 && t > cuts[cuts.length - 1] + 1.2 && t < Number(v.end) - 1.2).sort((a, b) => Math.abs(a - ideal) - Math.abs(b - ideal))[0];
      cuts.push(edge ?? ideal);
    }
    cuts.push(Number(v.end));
    const total = Number(v.frames) || Math.round(d * fps);
    /** @type {number[]} */
    const frames = [];
    let used = 0;
    for (let i = 0; i < k; i += 1) {
      const f = i === k - 1 ? total - used : Math.max(1, Math.round((cuts[i + 1] - cuts[i]) * fps));
      frames.push(f); used += f;
    }
    if (frames.some((f) => f < 1)) { out.push(v); continue; }
    const designed = isDesignedMoment(v);
    const keepAt = designed ? k - 1 : 0;
    for (let i = 0; i < k; i += 1) {
      const part = i === keepAt ? { ...v } : {
        style: v.style, kinetic: false, scene: v.scene, shot: v.shot, brief: v.brief, title: "", chip: "", timed: v.timed,
        shotType: designed || v.type === "card" ? "live-video" : v.shotType,
        type: "card", url: null, sourcePageUrl: null, licence: null, motion: "none", text: "",
      };
      part.id = i === 0 ? v.id : `${v.id}.${i + 1}`;
      part.start = Math.round(cuts[i] * 1000) / 1000; part.end = Math.round(cuts[i + 1] * 1000) / 1000; part.frames = frames[i];
      if (i !== 0) delete part.transition;
      if (Array.isArray(part.punchIns)) part.punchIns = part.punchIns.filter((/** @type {number} */ t) => t < (cuts[i + 1] - cuts[i]) - 0.3);
      if (Array.isArray(part.shakes)) part.shakes = part.shakes.filter((/** @type {number} */ t) => t < (cuts[i + 1] - cuts[i]) - 0.3);
      if (i === keepAt && keepAt !== 0) { delete part.transition; }
      out.push(part);
    }
    split.push({ id: String(v.id), parts: k });
  }
  return { video: out, split };
}
