/**
 * The score's life beyond ducking: it rises at a chapter card and falls away
 * just before the film's biggest reveal, so the hit lands out of held breath.
 * Pure plans that become ffmpeg `volume=...:eval=frame` expressions, next to the
 * ducking plan in render/mix.mjs (the same expression, one more factor).
 */
import { MIX, musicGainExpression } from "./mix.mjs";

/** @typedef {{ start: number, end: number }} Window */
/** @typedef {{ start: number, end: number, gain: number }} GainWindow */

export const DYNAMICS = Object.freeze({
  /** The music's gain multiplier at the top of a swell where nobody speaks (1 = none), and under the narrator (kept small: the voice stays clear). */
  swell: 2.0,
  swellUnderVoice: 1.4,
  /** How long a swell stays up from the card's first frame, and how it ramps in and out. */
  swellSeconds: 3.2,
  swellRamp: 0.6,
  /** The closing swell at the end of the film. */
  outroSeconds: 4,
  /** The near-silence before the biggest reveal: how long it lasts and what is left of the music (a share of its level). */
  dropSeconds: 2.0,
  dropLevel: 0.03,
});

/**
 * The parts of `from` that no `cut` window covers.
 * @param {Window[]} from @param {Window[]} cut @returns {Window[]}
 */
export function subtractWindows(from, cut) {
  let out = from.map((w) => ({ ...w }));
  for (const c of cut) {
    /** @type {Window[]} */
    const next = [];
    for (const w of out) {
      if (c.end <= w.start || c.start >= w.end) { next.push(w); continue; }
      if (c.start > w.start) next.push({ start: w.start, end: c.start });
      if (c.end < w.end) next.push({ start: c.end, end: w.end });
    }
    out = next;
  }
  return out.filter((w) => w.end - w.start > 0.25);
}

/**
 * Where the score swells: the film's first seconds (the hook), the first seconds of each chapter's opening shot,
 * and the last seconds of the film. Where the narrator is silent the swell is full; under the narrator it is a small
 * lift only, so the words stay clear.
 * @param {{ start: number, end: number, chapterTitle?: string }[]} video @param {Window[]} voice
 * @returns {{ start: number, end: number, amount: number }[]}
 */
export function swellWindows(video, voice = []) {
  if (!video.length) return [];
  const first = video[0];
  const last = video[video.length - 1];
  /** @type {Window[]} */
  const raw = [{ start: first.start, end: Math.min(first.end, first.start + DYNAMICS.swellSeconds) }];
  for (const v of video) if (v.chapterTitle) raw.push({ start: v.start, end: Math.min(v.end, v.start + DYNAMICS.swellSeconds) });
  raw.push({ start: Math.max(first.start, last.end - DYNAMICS.outroSeconds), end: last.end });
  const loud = subtractWindows(raw, voice);
  const soft = subtractWindows(raw, loud);
  return [...loud.map((w) => ({ ...w, amount: DYNAMICS.swell })), ...soft.map((w) => ({ ...w, amount: DYNAMICS.swellUnderVoice }))].sort((a, b) => a.start - b.start);
}

/**
 * The film's biggest reveal: a flash's boom beats any counter; among counters the largest number wins
 * (the later one wins a tie). Null when the film has no reveal.
 * @param {{ token: string, start: number, kind?: string }[]} sounds
 * @param {{ start: number, end: number, counter?: boolean, text?: string }[]} video
 * @returns {{ at: number, why: string } | null}
 */
export function biggestReveal(sounds, video) {
  /** @type {{ at: number, score: number, why: string } | null} */
  let best = null;
  for (const s of sounds) {
    if (s.kind === "bed") continue;
    let score = -1;
    let why = "";
    if (s.token === "AUTO-BOOM") { score = 1000; why = "flash reveal"; }
    else if (s.token === "AUTO-IMPACT") {
      const v = video.find((x) => x.counter && s.start >= x.start - 0.01 && s.start < x.end + 0.5);
      if (v) { const n = Number(String(v.text ?? "").replace(/[^\d.]/g, "")); score = 10 + (Number.isFinite(n) && n > 0 ? Math.log10(n + 1) : 0); why = "counter"; }
    }
    if (score >= 0 && (!best || score >= best.score)) best = { at: s.start, score, why };
  }
  return best ? { at: best.at, why: best.why } : null;
}

/**
 * The near-silence before the biggest reveal: a window the music drops to a whisper in (not to zero: a hole of
 * digital nothing reads as a dropout, a whisper reads as held breath).
 * @param {{ at: number } | null} reveal @returns {Window[]}
 */
export function dropWindows(reveal) {
  if (!reveal) return [];
  const start = Math.max(0, reveal.at - DYNAMICS.dropSeconds);
  return reveal.at - start > 0.4 ? [{ start, end: reveal.at }] : [];
}

/**
 * The ducking plan plus the drops (a drop wins where it overlaps a duck: it is the lower gain).
 * @param {GainWindow[]} plan @param {Window[]} drops @param {number} [music]
 * @returns {GainWindow[]}
 */
export function withDrops(plan, drops, music = MIX.music) {
  return [...plan, ...drops.map((w) => ({ ...w, gain: music * DYNAMICS.dropLevel }))].sort((a, b) => a.start - b.start);
}

/**
 * The music gain as an ffmpeg expression: ducking and drops, times a rise in each swell window.
 * @param {GainWindow[]} plan @param {{ start: number, end: number, amount: number }[]} swells @param {{ music?: number, attack?: number, release?: number }} [o]
 */
export function dynamicGainExpression(plan, swells, o = {}) {
  const r = (/** @type {number} */ n) => String(Math.round(n * 10000) / 10000);
  let expr = musicGainExpression(plan, o);
  for (const w of swells) expr += `*(1+${r(w.amount - 1)}*clip((t-${r(w.start)})/${r(DYNAMICS.swellRamp)},0,1)*clip((${r(w.end)}-t)/${r(DYNAMICS.swellRamp)},0,1))`;
  return expr;
}

/** The same swell in JavaScript, so a test can read what the expression does. @param {number} t @param {{ start: number, end: number, amount: number }[]} swells */
export function swellAt(t, swells) {
  let g = 1;
  for (const w of swells) g *= 1 + (w.amount - 1) * Math.min(1, Math.max(0, (t - w.start) / DYNAMICS.swellRamp)) * Math.min(1, Math.max(0, (w.end - t) / DYNAMICS.swellRamp));
  return g;
}
