/**
 * The motion law's caps on the timeline the gate reads, as the very last cut before the plan is written (render/render-film.mjs)
 * and again after the last look has swapped pictures on that plan (render/last-look.mjs).
 *
 * Why a last pass: every guard before it runs early and many passes after it lengthen shots. The motion gate (engine/src/film-motion.mjs)
 * held Johnstown 52797326835 ("longest shot: 7.97 s") and Challenger 52811123447 ("longest shot: 7.17 s; longest still: 6.53 s"), and
 * the critic's hold check (render/film-agents.mjs) held Key Bridge 52627899324 and Challenger for one picture across shots (9.37 s and
 * 10.97 s); St Francis 52900391215 ("longest still: 6.17 s", "longest shot: 8 s", one picture 13.13 s over 2 shots) and its rerun
 * 52928834042 ("longest shot: 8.27 s", 12 s over 3 shots, and the proof's longestShotSeconds 8.27 against <= 8). The causes, read from those runs: a weak picture joined into the footage before it ran to 7 s (engine/src/weak-joins.mjs), a
 * shot split only as far as the bank had pictures (splitLongShots' budget), footage that beatSplit never splits, the last look turning a
 * 6.5 s film clip into a still, and two shots of one clip (the same seconds, or a held beat that plays on) side by side.
 *
 * What it does, in this order (the voice's words and timings never move; the shots keep tiling the same seconds):
 *  1. a card longer than its limit (a designed drawing that moves to its end: MOTION_TARGETS.maxDrawnSeconds, and never past the proof's
 *     PROOF_LONGEST_SHOT; any other card: maxShotSeconds)
 *     keeps its start and as much as the limit allows; the rest holds the picture beside it (a film plays on, a photograph moves anew);
 *  2. a picture shot past maxShotSeconds is cut into beats of about 4.5 s on word starts: a photograph gets a new camera move on every
 *     beat, a film clip plays on with a punch-in framing on every other beat (a cut, never a replayed second);
 *  3. one picture never runs past the critic's 9 s over consecutive shots: the beat that would pass it takes another photograph the film
 *     already shows (the one that shares most words with its line, under the repeat rule, never the picture beside it).
 * A shot it may not change (the cold open, the owner's own, a planned or locked picture, a document being read) is named in `stuck`.
 * Pure: the input is not changed.
 */
import { MOTION_TARGETS, animatedDrawing, filmMotion } from "../engine/src/film-motion.mjs";
import { PROOF_LONGEST_SHOT } from "../engine/src/proof-numbers.mjs";
import { heldFootage, isVideoUrl, quotedComment } from "../engine/src/split-shots.mjs";
import { wordsOf } from "../engine/src/card-text.mjs";
import { topicWords } from "../engine/src/blank-shots.mjs";
import { REPEAT_RULE } from "../engine/src/footage-variety.mjs";
import { moveAiLabel } from "../engine/src/owner-library.mjs";
import { LIMIT as HOLD_LIMIT, put, recordOf } from "./hold-limit.mjs";

export const SHOT_CAPS = Object.freeze({
  shot: MOTION_TARGETS.maxShotSeconds,
  still: MOTION_TARGETS.maxStillSeconds,
  /** A drawing that moves to its end: the motion law's own limit, and never past the proof's longest shot (it counts every shot,
   * drawings too: St Francis 52928834042 "longestShotSeconds (8.27 against <= 8)" kept retention at 6/10). */
  drawn: Math.min(MOTION_TARGETS.maxDrawnSeconds, PROOF_LONGEST_SHOT),
  /** One picture over consecutive shots (the critic's critic.hold, render/film-agents.mjs AGENT_LIMITS.holdSeconds). */
  run: HOLD_LIMIT,
  /** A cut piece is about this long, never shorter than `least`, and moves to a spoken word's start within `snap`. */
  target: 4.5,
  least: 1.5,
  snap: 0.8,
  /** Two windows of one clip this far apart (s) are two moments, not one picture held. */
  apart: 1,
  /** A shot the critic does not read (it skips 0.15 s at each end of a shot). */
  unread: 0.3,
});

const EPS = 0.001;
const r3 = (/** @type {number} */ n) => Math.round(n * 1000) / 1000;
const len = (/** @type {any} */ v) => Number(v?.end) - Number(v?.start);
const isPicture = (/** @type {any} */ v) => Boolean(v && v.type === "clip" && v.url);
const isStillPicture = (/** @type {any} */ v) => v.still === true || !isVideoUrl(v.url);
const rate = (/** @type {any} */ v) => (Number(v.speed) > 0 && Number(v.speed) < 1 ? Number(v.speed) : 1);
const hasIn = (/** @type {any} */ v) => v.sourceIn !== undefined && v.sourceIn !== null && Number.isFinite(Number(v.sourceIn));
const MOVE_KINDS = ["push", "pull", "pan", "drift"];

/**
 * Do two shots side by side show one picture? The same photograph always; the same film clip unless both windows are known and lie
 * at least SHOT_CAPS.apart seconds apart (two moments of one film, like the cold open's: Challenger SC0001-1, SC0001-2 and SC0002-1
 * came 3, 61 and 71 s into one launch film). A clip that plays on from the shot before is one picture.
 * @param {any} a @param {any} b
 */
export function samePicture(a, b) {
  if (!a?.url || !b?.url || String(a.url) !== String(b.url)) return false;
  if (a.still === true || b.still === true || !isVideoUrl(a.url)) return true;
  if (!hasIn(a) || !hasIn(b)) return true;
  const ai = Number(a.sourceIn), bi = Number(b.sourceIn);
  const aOut = ai + len(a) * rate(a), bOut = bi + len(b) * rate(b);
  return !(bi >= aOut + SHOT_CAPS.apart || bOut <= ai - SHOT_CAPS.apart);
}

/** The shots the critic reads, in order: no black, nothing too short to sample. @param {any[]} video */
const readShots = (video) => video.filter((v) => v && v.type !== "black" && len(v) > SHOT_CAPS.unread);

/**
 * The longest time one picture stays on screen over consecutive shots (samePicture), seconds.
 * @param {any[]} video
 */
export function longestRun(video) {
  const shots = readShots(video ?? []);
  let longest = 0, total = 0;
  for (let i = 0; i < shots.length; i += 1) {
    total = i > 0 && samePicture(shots[i - 1], shots[i]) ? total + len(shots[i]) : len(shots[i]);
    if (shots[i].url) longest = Math.max(longest, total);
  }
  return Math.round(longest * 100) / 100;
}

/** The numbers this pass answers for. @param {any[]} video */
export function capMeasure(video) {
  const m = filmMotion(video ?? []);
  return { longestShot: m.longestShotSeconds, longestStill: m.longestStillSeconds, longestDrawn: m.longestDrawnSeconds, longestRun: longestRun(video) };
}

/** A shot's cap: a drawing that moves to its end runs as a drawing; every other shot is held to the motion law. @param {any} v */
const capOf = (v) => (animatedDrawing(v) ? SHOT_CAPS.drawn : isPicture(v) && v.still === true ? Math.min(SHOT_CAPS.shot, SHOT_CAPS.still) : SHOT_CAPS.shot);

/**
 * The cut points of one shot into `k` pieces, each at most `cap` and at least SHOT_CAPS.least, on a word's start where one is near.
 * @param {number} start @param {number} end @param {number} k @param {number} cap @param {{ start: number }[]} words
 */
function cutsOf(start, end, k, cap, words) {
  const most = cap - 0.01;
  const cuts = [start];
  for (let i = 1; i < k; i += 1) {
    const prev = cuts[cuts.length - 1], left = k - i + 1;
    const ideal = prev + (end - prev) / left;
    const fits = (/** @type {number} */ t) => t > prev + SHOT_CAPS.least && t < end - SHOT_CAPS.least && t - prev <= most && end - t <= (left - 1) * most;
    const edge = words.map((w) => w.start).filter((t) => Math.abs(t - ideal) <= SHOT_CAPS.snap && fits(t)).sort((a, b) => Math.abs(a - ideal) - Math.abs(b - ideal))[0];
    cuts.push(r3(edge ?? ideal));
  }
  cuts.push(end);
  return cuts;
}

/** Frames for each piece; the last takes what is left, so the pieces fill the shot's own frames. @param {any} v @param {number[]} cuts @param {number} fps */
function framesOf(v, cuts, fps) {
  const total = Number(v.frames) || Math.round(len(v) * fps);
  const out = [];
  let used = 0;
  for (let i = 0; i < cuts.length - 1; i += 1) {
    const f = i === cuts.length - 2 ? total - used : Math.max(1, Math.round((cuts[i + 1] - cuts[i]) * fps));
    out.push(f); used += f;
  }
  return out;
}

/** Seconds from a shot's start (punch-ins, shakes) that fall inside one of its pieces, counted from the piece's start. @param {number[] | undefined} list @param {number} from @param {number} span */
const within = (list, from, span) => (Array.isArray(list) ? list.map((t) => r3(Number(t) - from)).filter((t) => t >= 0 && t < span - 0.3) : undefined);

/** A camera move unlike the one before it (kind or direction). @param {any} prev */
const nextMove = (prev, why = "a held picture changes its move on every beat") => {
  const kind = MOVE_KINDS.find((x) => x !== prev?.kind) ?? "push";
  return { kind, amount: Number(prev?.amount) > 0 ? Number(prev.amount) : 0.06, dir: prev?.dir === 1 ? -1 : 1, ease: "inOut", why };
};

/** A fresh id beside `base` that no shot has. @param {string} base @param {number} n @param {Set<string>} taken */
function freshId(base, n, taken) {
  let id = `${base}.${n}`;
  for (let k = 2; taken.has(id); k += 1) id = `${base}.${n}.${k}`;
  taken.add(id);
  return id;
}

/** A picture that may be lent to another beat (not the owner's own file, a comment, another place, a page being read). @param {any} v */
const lendable = (v) => isPicture(v) && !quotedComment(v) && !v.elsewhere && !v.owner && !v.fileHash && !v.locked && !v.docMoment && !v.smallDocument;

/** A shot whose picture this pass may change. @param {any} v */
const swappable = (v) => lendable(v) && !v.coldOpen && !v.planned && !v.chapterTitle && !v.graphic && !v.map && !v.counter && !v.dateStamp;

/**
 * @param {any[]} video the finished timeline's shots, in time order (not changed)
 * @param {{ fps?: number, captions?: any[], pool?: any[] }} [o] pool: more photographs a beat may take (records with url, title, licence...)
 * @returns {{ video: any[], split: { id: string, parts: number, kind: "still" | "footage" }[], cut: { id: string, rest: string, to: string }[],
 *   swapped: { id: string, from: string, to: string }[], stuck: { id: string, why: string }[], before: ReturnType<typeof capMeasure>, after: ReturnType<typeof capMeasure>, changed: boolean }}
 */
export function capShots(video, o = {}) {
  const fps = Number(o.fps) || 30;
  const words = wordsOf(o.captions ?? []);
  const before = capMeasure(video ?? []);
  const taken = new Set((video ?? []).map((v) => String(v?.id ?? "")));
  /** @type {{ id: string, parts: number, kind: "still" | "footage" }[]} */ const split = [];
  /** @type {{ id: string, rest: string, to: string }[]} */ const cut = [];
  /** @type {{ id: string, from: string, to: string }[]} */ const swapped = [];
  /** @type {{ id: string, why: string }[]} */ const stuck = [];

  // 1. A card past its limit: its start (where its words land) stays; the rest holds the picture beside it.
  /** @type {any[]} */
  const carded = [];
  const list = (video ?? []).map((v) => (v ? { ...v } : v));
  list.forEach((v, i) => {
    if (!v || v.type === "black" || isPicture(v)) { carded.push(v); return; }
    const cap = capOf(v);
    if (!(len(v) > cap + EPS)) { carded.push(v); return; }
    const touches = (/** @type {any} */ d, /** @type {number} */ at) => d && lendable(d) && Math.abs(at) < 0.05;
    const next = list[i + 1], prev = carded[carded.length - 1];
    const donor = touches(next, Number(next?.start) - Number(v.end)) ? next : touches(prev, Number(v.start) - Number(prev?.end)) ? prev : null;
    if (!donor) { stuck.push({ id: String(v.id), why: `a ${r3(len(v))} s card with no picture beside it` }); carded.push(v); return; }
    let at = Math.min(Number(v.start) + cap - 0.01, Number(v.end) - SHOT_CAPS.least);
    const edge = words.map((w) => w.start).filter((t) => t <= at && t >= at - SHOT_CAPS.snap && t > Number(v.start) + SHOT_CAPS.least).sort((a, b) => b - a)[0];
    at = r3(edge ?? at);
    const [fCard, fRest] = framesOf(v, [Number(v.start), at, Number(v.end)], fps);
    if (!(fCard >= 1 && fRest >= 1)) { stuck.push({ id: String(v.id), why: "too short to cut" }); carded.push(v); return; }
    const rest = { ...donor };
    for (const k of ["transition", "fadeIn", "fadeOut", "chapterTitle", "title", "chip", "creditTop", "coldOpen", "planned", "relevance", "eyes", "punchIns", "shakes", "text", "lowerThird", "moment", "highlight", "kinetic", "said", "spares", "playsOn", "cold", "governed"]) delete rest[k];
    Object.assign(rest, { id: freshId(String(v.id), 2, taken), scene: v.scene ?? donor.scene, shot: v.shot ?? donor.shot, start: at, end: Number(v.end), frames: fRest, held: true, contiguous: true });
    Object.assign(rest, heldFootage(donor, rest));
    if (isVideoUrl(rest.url) && rest.still !== true) { rest.playsOn = true; delete rest.move; }
    else rest.move = nextMove(donor.move, "the rest of a long card holds the picture beside it, in a new move");
    Object.assign(v, { end: at, frames: fCard });
    if (v.fadeOut) { rest.fadeOut = v.fadeOut; delete v.fadeOut; }
    cut.push({ id: String(v.id), rest: String(rest.id), to: String(donor.id) });
    carded.push(v, rest);
  });

  // 2. A picture past the shot cap: beats on word starts; a photograph moves anew, a film plays on and changes its framing.
  /** @type {any[]} */
  const beats = [];
  /** @type {any} */ let lastMove = null;
  for (const v of carded) {
    if (!isPicture(v) || animatedDrawing(v) || !(len(v) > capOf(v) + EPS)) { if (v?.move) lastMove = v.move; beats.push(v); continue; }
    const cap = capOf(v);
    const k = Math.max(2, Math.ceil(len(v) / SHOT_CAPS.target));
    const cuts = cutsOf(Number(v.start), Number(v.end), k, cap, words);
    const frames = framesOf(v, cuts, fps);
    if (frames.some((f) => f < 1)) { stuck.push({ id: String(v.id), why: "too short to cut" }); beats.push(v); continue; }
    const still = isStillPicture(v);
    /** @type {any} */ let prevPart = null;
    for (let i = 0; i < k; i += 1) {
      const from = cuts[i] - Number(v.start), span = cuts[i + 1] - cuts[i];
      const part = { ...v, id: i === 0 ? v.id : freshId(String(v.id), i + 1, taken), start: cuts[i], end: cuts[i + 1], frames: frames[i] };
      if (i > 0) { delete part.transition; delete part.fadeIn; delete part.chapterTitle; delete part.title; part.chip = ""; }
      if (i < k - 1) delete part.fadeOut;
      for (const key of ["punchIns", "shakes"]) { const t = within(v[key], from, span); if (t) part[key] = t; }
      if (still) {
        if (i > 0) { part.contiguous = true; part.move = nextMove(lastMove); }
      } else {
        // The film plays on from where the beat before it stopped, every beat keeping its in-point (`playsOn`: the renderer looks for no
        // other window, which could replay a second the beat before showed); every other beat is framed tighter (a punch-in cut).
        // A first beat with no in-point of its own keeps the renderer's choice (an archive film's titles are skipped there).
        if (i > 0 || hasIn(v)) part.playsOn = true;
      }
      if (!still && i > 0) {
        part.sourceIn = Math.round(((Number(prevPart.sourceIn) || 0) + (prevPart.end - prevPart.start) * rate(prevPart)) * 100) / 100;
        const punches = (part.punchIns ?? []).filter((/** @type {number} */ t) => t > 0.05);
        part.punchIns = i % 2 === 1 ? [0, ...punches] : punches;
      }
      if (part.move) lastMove = part.move;
      beats.push(part);
      prevPart = part;
    }
    split.push({ id: String(v.id), parts: k, kind: still ? "still" : "footage" });
  }

  // 3. One picture never past SHOT_CAPS.run over consecutive shots: the beat that would pass it takes another photograph.
  const choice = new Map();
  for (const v of beats) if (lendable(v) && isStillPicture(v) && /^https?:/i.test(String(v.url)) && !v.ai && !v.aiGenerated && !v.illustration && !/^image \d+ of /i.test(String(v.sourceTitle ?? ""))) if (!choice.has(String(v.url))) choice.set(String(v.url), recordOf(v));
  for (const e of o.pool ?? []) { const url = String(e?.url ?? e?.mediaUrl ?? ""); if (url && /^https?:/i.test(url) && !isVideoUrl(url) && !choice.has(url) && !e.ai && !e.aiGenerated) choice.set(url, { ...e, url }); }
  const spoken = words;
  const uses = (/** @type {string} */ url) => beats.filter((v, i) => v?.url === url && beats[i - 1]?.url !== url).length;
  const nearBy = (/** @type {string} */ url, /** @type {any} */ v, /** @type {number} */ s) => beats.some((x) => x !== v && x?.url === url && Number(x.start) < Number(v.end) + s && Number(x.end) > Number(v.start) - s);
  const pick = (/** @type {any} */ v, /** @type {Set<string>} */ not) => {
    const line = new Set(topicWords(`${spoken.filter((w) => w.start >= Number(v.start) - 0.05 && w.start < Number(v.end)).map((w) => w.text).join(" ")} ${v.said ?? ""}`));
    for (const strict of [true, false]) {
      let best = null, score = -Infinity;
      for (const [url, rec] of choice) {
        if (not.has(url)) continue;
        const n = uses(url);
        if (strict ? n >= REPEAT_RULE.limit || nearBy(url, v, REPEAT_RULE.floorSeconds) : nearBy(url, v, 20)) continue;
        const s = topicWords(`${rec.title ?? rec.sourceTitle ?? ""} ${rec.caption ?? ""}`).filter((w) => line.has(w)).length * 10 - n;
        if (s > score) { best = rec; score = s; }
      }
      if (best) return best;
    }
    return null;
  };
  const shots = readShots(beats);
  let runFrom = 0;
  for (let j = 0; j < shots.length; j += 1) {
    if (j > 0 && !samePicture(shots[j - 1], shots[j])) runFrom = j;
    if (!shots[j].url) continue;
    const total = shots.slice(runFrom, j + 1).reduce((n, v) => n + len(v), 0);
    if (total <= SHOT_CAPS.run + EPS) continue;
    let m = -1;
    for (let k = j; k >= runFrom; k -= 1) if (swappable(shots[k])) { m = k; break; }
    const v = m >= 0 ? shots[m] : null;
    const to = v ? pick(v, new Set([String(v.url), String(shots[m - 1]?.url ?? ""), String(shots[m + 1]?.url ?? "")])) : null;
    if (!v || !to) { stuck.push({ id: String(shots[j].id), why: `one picture for ${r3(total)} s over ${j - runFrom + 1} shots, ${v ? "no other photograph free" : "none of them may change"}` }); runFrom = j; continue; }
    const from = String(v.url);
    put(v, to);
    moveAiLabel(v, to);
    for (const k of ["eyes", "colourised", "colour", "punchIns", "playsOn", "contiguous", "fromClip"]) delete v[k];
    Object.assign(v, { held: true, motion: "push", move: nextMove(shots[m - 1]?.move, "one picture never runs past 9 s: this beat shows another") });
    swapped.push({ id: String(v.id), from, to: String(v.url) });
    runFrom = m + 1;
    j = m;
  }

  const after = capMeasure(beats);
  const changed = split.length > 0 || cut.length > 0 || swapped.length > 0;
  return { video: beats, split, cut, swapped, stuck, before, after, changed };
}

/** One log line for what the pass did. @param {ReturnType<typeof capShots>} r */
export function capLine(r) {
  const n = (/** @type {number | null} */ x) => (x === null || x === undefined ? "-" : String(Math.round(x * 100) / 100));
  return `Shot caps: ${r.split.length} picture(s) cut into beats (${r.split.slice(0, 4).map((x) => `${x.id}x${x.parts} ${x.kind}`).join(", ")}), ${r.cut.length} long card(s) cut (${r.cut.slice(0, 3).map((x) => x.id).join(", ")}), ${r.swapped.length} beat(s) past 9 s of one picture took another (${r.swapped.slice(0, 4).map((x) => x.id).join(", ")}); longest shot ${n(r.before.longestShot)} -> ${n(r.after.longestShot)} s, still ${n(r.before.longestStill)} -> ${n(r.after.longestStill)} s, drawing ${n(r.before.longestDrawn)} -> ${n(r.after.longestDrawn)} s, one picture ${n(r.before.longestRun)} -> ${n(r.after.longestRun)} s${r.stuck.length ? `; ${r.stuck.length} left: ${r.stuck.slice(0, 4).map((x) => `${x.id} (${x.why})`).join("; ")}` : ""}.`;
}
