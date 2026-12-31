/**
 * One white balance for the whole film (23 Dec 2026, milestone 2). render/look.mjs could match casts but the renderer only ever
 * measured light, so no cast was corrected: the Teton film 51131939625 had 37 shots far from the film's own colour (an orange
 * stock sunset beside a green forest beside a pink print). Here the picture's cast is measured with the critic's own reading
 * (film-agents.mjs castOf) and only what stands out beyond a natural warmth or coolness is taken back: first by channel
 * gains, then, for a picture that is one colour all over (molten steel, a red print), by less colour. The parts of a film
 * render on separate machines, so the target is a fixed house white, not a median nobody there knows.
 */
import { execFile } from "node:child_process";
import { castOf } from "./film-agents.mjs";

export const WHITE = Object.freeze({
  rg: 0.04, bg: -0.08, // the house white: a breath warm, ln(R/G) and ln(B/G)
  free: 0.16, // a cast up to here is the picture's own light and stays
  green: 0.28, // green is leaves and fields, never a light: only its excess over the critic's limit goes
  gain: 0.3, // the most one channel is moved (ln)
  leave: 0.24, // what may be left after the gains; the rest goes by saturation
  minSaturation: 0.45,
});

const clamp = (/** @type {number} */ n, /** @type {number} */ lo, /** @type {number} */ hi) => Math.min(hi, Math.max(lo, n));
const r3 = (/** @type {number} */ n) => Math.round(n * 1000) / 1000;

/**
 * The ffmpeg filter that brings a measured cast home; "" when the picture is already there or was not measured. Pure.
 * @param {{ rg: number, bg: number } | null | undefined} cast
 */
export function whiteFilter(cast) {
  if (!cast || !Number.isFinite(cast.rg) || !Number.isFinite(cast.bg)) return "";
  const dr = cast.rg - WHITE.rg, db = cast.bg - WHITE.bg, away = Math.hypot(dr, db);
  const free = dr < 0 && db < 0 ? WHITE.green : WHITE.free;
  if (away <= free) return "";
  const back = 1 - free / away;
  const kr = clamp(-dr * back, -WHITE.gain, WHITE.gain), kb = clamp(-db * back, -WHITE.gain, WHITE.gain);
  // The gains keep the picture's light (the luma weights of the three channels).
  const R = Math.exp(kr), B = Math.exp(kb), light = 0.299 * R + 0.587 + 0.114 * B;
  const out = [`colorchannelmixer=rr=${r3(R / light)}:gg=${r3(1 / light)}:bb=${r3(B / light)}`];
  const left = Math.hypot(dr + kr, db + kb);
  const leave = Math.max(WHITE.leave, free);
  if (left > leave + 0.005) out.push(`hue=s=${r3(Math.max(WHITE.minSaturation, leave / left))}`);
  return out.join(",");
}

/**
 * The ffmpeg filter that brings a finished shot's cast to within `goal` of a reference cast (the film's own grade, as the critic
 * measures it on the master: render/film-agents.mjs castOf against the median of the other shots), by channel gains alone, each
 * at most `gain` (ln) and keeping the picture's light. "" when the shot is already that close or was not measured. Pure.
 * Unlike whiteFilter this aims at a reference, not at the house white, so no saturation is taken: less colour moves a cast
 * toward grey, which is not where a warm or a steel film's grade sits.
 * @param {{ rg: number, bg: number } | null | undefined} cast @param {{ rg: number, bg: number } | null | undefined} base
 * @param {number} goal @param {number} [gain]
 */
export function matchFilter(cast, base, goal, gain = 0.45) {
  if (!cast || !base || ![cast.rg, cast.bg, base.rg, base.bg, goal].every(Number.isFinite)) return "";
  const dr = cast.rg - base.rg, db = cast.bg - base.bg, away = Math.hypot(dr, db);
  if (away <= goal) return "";
  const back = 1 - goal / away;
  const kr = clamp(-dr * back, -gain, gain), kb = clamp(-db * back, -gain, gain);
  if (Math.abs(kr) < 0.005 && Math.abs(kb) < 0.005) return "";
  const R = Math.exp(kr), B = Math.exp(kb), light = 0.299 * R + 0.587 + 0.114 * B;
  return `colorchannelmixer=rr=${r3(R / light)}:gg=${r3(1 / light)}:bb=${r3(B / light)}`;
}

/**
 * The cast of a picture or of a clip's window, from up to three small frames, after `before` (filters that already change its colour).
 * Null when it cannot be read: an unmeasured picture is never corrected on a guess.
 * @param {{ file: string, at?: number, need?: number, still?: boolean, before?: string, ffmpeg?: string }} o
 * @returns {Promise<{ rg: number, bg: number } | null>}
 */
export function measureCast(o) {
  const need = Math.max(0.3, Number(o.need) || 1);
  const seek = o.still ? [] : [...(Number(o.at) > 0 ? ["-ss", String(o.at)] : []), "-t", String(need)];
  const vf = [o.still ? "" : `fps=${r3(3 / need)}`, o.before ?? "", "scale=64:36:flags=area,format=rgb24"].filter(Boolean).join(",");
  return new Promise((ok) => {
    execFile(o.ffmpeg ?? "ffmpeg", ["-v", "error", ...seek, "-i", o.file, "-an", "-vf", vf, "-frames:v", o.still ? "1" : "3", "-f", "rawvideo", "-"], { encoding: "buffer", maxBuffer: 1 << 22, timeout: 60e3 }, (e, out) => ok(e || !out?.length ? null : castOf(new Uint8Array(out))));
  });
}
