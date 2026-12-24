// A shot longer than a few seconds is split, so a film that cuts every few seconds is not a 10-second picture on a 10-second line
// (Hyatt run 48670780051: the plan's 132 beats became 56 shots of 7 s; the target is a median near 4.5 s). The first part keeps what the
// shot had (its picture), or, for a designed moment (a map, a diagram, a timeline), the LAST part keeps it and the earlier parts are
// left empty for the bank fill: so the film opens on a real photograph and the map comes after it. Pure: timeline in, timeline out.
import { wordsOf } from "./card-text.mjs";
import { aimMoves } from "./motion.mjs";

export const SPLIT_OVER = 6;
export const SPLIT_TARGET = 4.5;
/** The opening keeps its quick cuts (hook-pace.mjs); after it a long shot is cut into the FEWEST parts that fit under `over`. */
const HOOK_SECONDS = 30;
/** @param {number} d @param {number} start @param {number} over @param {number} target */
const partsFor = (d, start, over, target) => Math.ceil(d / (start < HOOK_SECONDS ? target : over));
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
  // A drawing planned with the script steps through its explanation: cut in two, its first half became a photograph and three steps ran
  // by in 3 s (Deepwater 51461947355, 3 of its 9 drawings).
  const candidates = (video ?? []).filter((v) => v && v.type !== "black" && !v.visualPlan && Number(v.end) - Number(v.start) > over)
    .sort((a, b) => (Number(a.start) < 1 ? -1 : Number(b.start) < 1 ? 1 : (Number(b.end) - Number(b.start)) - (Number(a.end) - Number(a.start))));
  for (const v of candidates) { const need = partsFor(Number(v.end) - Number(v.start), Number(v.start), over, target) - 1; const hook = Number(v.start) < 1; if (hook || need <= budget) { allowed.add(v); budget -= need; } }
  const words = wordsOf(o.captions ?? []);
  /** @type {any[]} */
  const out = [];
  /** @type {{ id: string, parts: number }[]} */
  const split = [];
  for (const v of video ?? []) {
    const d = Number(v?.end) - Number(v?.start);
    if (!v || v.type === "black" || !(d > over) || !allowed.has(v)) { out.push(v); continue; }
    const k = partsFor(d, Number(v.start), over, target);
    // The cuts: even steps, each moved to the nearest spoken word boundary within 0.8 s, so a part never starts mid-word.
    /** @type {number[]} */
    const cuts = [Number(v.start)];
    for (let i = 1; i < k; i += 1) {
      const ideal = Number(v.start) + (d * i) / k;
      const edge = words.map((w) => w.start).filter((t) => Math.abs(t - ideal) <= 0.8 && t > cuts[cuts.length - 1] + 1.2 && t < Number(v.end) - 1.2 && t - cuts[cuts.length - 1] <= over && Number(v.end) - t <= over * (k - i)).sort((a, b) => Math.abs(a - ideal) - Math.abs(b - ideal))[0];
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

/**
 * Beats without a new picture: a still that holds longer than `over` seconds is cut into parts of about `target` seconds that show the
 * SAME picture again, each with its own camera move (never the same move twice running); the visual editor then gives every part
 * its own framing (a close detail of a photograph, or the line of a document that is being read out). The plan's 1.8-second beats
 * (run/shots.json, 132 of them for Hyatt) never reached the timeline, which followed only the 53 scenes of pictures.md; this is how
 * the cut rate follows the voice again without inventing pictures. Footage is not split (its own cuts are real).
 * @param {any[]} video @param {{ fps?: number, over?: number, target?: number, captions?: any[] }} [o]
 * @returns {{ video: any[], split: { id: string, parts: number }[] }}
 */
export function beatSplit(video, o = {}) {
  const fps = o.fps ?? 30, over = o.over ?? SPLIT_OVER, target = o.target ?? SPLIT_TARGET;
  const words = wordsOf(o.captions ?? []);
  /** @type {any[]} */
  const out = [];
  /** @type {{ id: string, parts: number }[]} */
  const split = [];
  /** @type {any[]} */
  const moves = [];
  for (const v of video ?? []) {
    const d = Number(v?.end) - Number(v?.start);
    if (v?.move) moves.push(v.move);
    if (!v || v.type !== "clip" || !v.url || v.still !== true || !(d > over)) { out.push(v); continue; }
    const k = partsFor(d, Number(v.start), over, target);
    /** @type {number[]} */
    const cuts = [Number(v.start)];
    for (let i = 1; i < k; i += 1) {
      const ideal = Number(v.start) + (d * i) / k;
      const edge = words.map((w) => w.start).filter((t) => Math.abs(t - ideal) <= 0.8 && t > cuts[cuts.length - 1] + 1.5 && t < Number(v.end) - 1.5 && t - cuts[cuts.length - 1] <= over && Number(v.end) - t <= over * (k - i)).sort((a, b) => Math.abs(a - ideal) - Math.abs(b - ideal))[0];
      cuts.push(edge ?? ideal);
    }
    cuts.push(Number(v.end));
    const total = Number(v.frames) || Math.round(d * fps);
    /** @type {number[]} */
    const frames = [];
    let used = 0;
    for (let i = 0; i < k; i += 1) { const f = i === k - 1 ? total - used : Math.max(1, Math.round((cuts[i + 1] - cuts[i]) * fps)); frames.push(f); used += f; }
    if (frames.some((f) => f < 1)) { out.push(v); continue; }
    for (let i = 0; i < k; i += 1) {
      const part = { ...v, id: i === 0 ? v.id : `${v.id}.${i + 1}`, start: Math.round(cuts[i] * 1000) / 1000, end: Math.round(cuts[i + 1] * 1000) / 1000, frames: frames[i] };
      if (i > 0) { delete part.transition; delete part.fadeIn; delete part.chapterTitle; delete part.title; part.chip = ""; part.contiguous = true; }
      if (i < k - 1) delete part.fadeOut;
      if (Array.isArray(part.punchIns)) part.punchIns = i === 0 ? part.punchIns.filter((/** @type {number} */ t) => t < cuts[1] - cuts[0] - 0.3) : [];
      if (Array.isArray(part.shakes)) part.shakes = i === 0 ? part.shakes.filter((/** @type {number} */ t) => t < cuts[1] - cuts[0] - 0.3) : [];
      if (i > 0) {
        // A different move than the part before it (kind or direction), so a held picture is never the same framing twice.
        const prev = moves[moves.length - 1];
        const kinds = ["push", "pull", "pan", "drift"];
        const kind = kinds.find((x) => x !== prev?.kind) ?? "push";
        part.move = { kind, amount: Number(prev?.amount) > 0 ? prev.amount : 0.06, dir: prev?.dir === 1 ? -1 : 1, ease: "inOut", why: "a held picture changes its move on every beat" };
      }
      if (part.move) moves.push(part.move);
      out.push(part);
    }
    split.push({ id: String(v.id), parts: k });
  }
  // With the cuts settled, every still's camera takes its reason from the words spoken over it, and a document says it is one.
  aimMoves(out, { words });
  for (const v of out) if (v?.docMoment && v.type === "clip" && !/^Document\b/.test(String(v.chip ?? ""))) v.chip = ["Document", v.chip].filter(Boolean).join(" · ");
  return { video: out, split };
}

/** A plain text card: only the narrator's sentence typed on screen. @param {any} v */
export function isPlainTextCard(v) {
  return Boolean(v && v.type === "card" && String(v.text ?? "").trim() && !v.graphic && !v.counter && !v.map && !v.chart && !v.split?.length && !v.highlight && !v.chapterTitle && (!EARNED.has(String(v.shotType)) || (String(v.shotType) === "quote" && !/["“”]/.test(String(v.text)))));
}

/** A moving file, by its own name (a still of one is only its first frame: often a title or dedication card). @param {unknown} url */
export const isVideoUrl = (url) => /\.(mp4|webm|ogv|mov|m4v)(?:$|[?#])/i.test(String(url ?? ""));

/**
 * How a shot holds its neighbour's picture. A photograph is held still (a new camera move). A film keeps PLAYING from
 * just past the donor's window (or just before it, when the donor comes later): run 51131939625 froze an archive film's
 * first frame, its dedication card, over the film's first shot.
 * @param {any} donor @param {any} v the shot that takes the picture
 * @returns {{ still?: boolean, sourceIn: number }}
 */
export function heldFootage(donor, v) {
  if (!isVideoUrl(donor?.url)) return { still: true, sourceIn: 0 };
  const from = Number(donor.sourceIn) || 0;
  const at = Number(donor.start) < Number(v.start) ? from + (Number(donor.end) - Number(donor.start)) : Math.max(0, from - (Number(v.end) - Number(v.start)));
  return { sourceIn: Math.round((Number.isFinite(at) ? at : from) * 100) / 100 };
}

/** A viewer's comment drawn as a card (render/comment-cards.mjs): its own words over its own line, never held under another one. The St. Francis film kept a joke on screen for 30 s, over the families asleep below the dam. @param {any} v */
export const quotedComment = (v) => /^Quoted for commentary:/.test(String(v?.licence ?? "")) || /\/comment-[^/]*\.png$/.test(String(v?.url ?? ""));

/**
 * A beat with no picture of its own holds the picture that was just on screen, in a new framing (the visual editor sets it) and with a different
 * move, instead of a plain text card. Only straight after a still picture (the same scene's picture), and a held run never passes `maxRun`
 * seconds. Nothing is invented: the picture is already in the film (its uses count once, a held picture is one use).
 * @param {any[]} video @param {{ maxRun?: number }} [o]
 * @returns {{ held: { id: string, from: string }[] }}
 */
export function holdPictureOverCards(video, o = {}) {
  const maxRun = o.maxRun ?? 12;
  /** @type {{ id: string, from: string }[]} */
  const held = [];
  let tail = /** @type {any} */ (null);
  let runStart = 0;
  for (const v of video ?? []) {
    if (!v) continue;
    if (v.type === "clip" && v.url && v.still === true && !quotedComment(v)) {
      if (!(tail && String(tail.url) === String(v.url) && Math.abs(Number(tail.end) - Number(v.start)) < 0.05)) runStart = Number(v.start);
      tail = v; continue;
    }
    if (tail && isPlainTextCard(v) && Math.abs(Number(v.start) - Number(tail.end)) < 0.05 && Number(v.end) - runStart <= maxRun) {
      const prev = tail.move;
      const kind = ["push", "pull", "pan", "drift"].find((x) => x !== prev?.kind) ?? "push";
      Object.assign(v, { type: "clip", url: tail.url, sourcePageUrl: tail.sourcePageUrl ?? null, licence: tail.licence ?? null, sourceTitle: tail.sourceTitle, ...heldFootage(tail, v), shotType: tail.shotType ?? "archival-video", contiguous: true, text: "", motion: "push",
        move: { kind, amount: Number(prev?.amount) > 0 ? prev.amount : 0.06, dir: prev?.dir === 1 ? -1 : 1, ease: "inOut", why: "a beat with no picture of its own holds the picture before it in a new move" } });
      held.push({ id: String(v.id), from: String(tail.id) });
      tail = v; continue;
    }
    tail = null;
  }
  return { held };
}
