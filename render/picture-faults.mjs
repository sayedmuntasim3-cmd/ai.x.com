/**
 * The critic's own picture rules, asked of a picture BEFORE the film is finished (no frame of a film may ever be black,
 * tilted or small inside a border).
 *
 * Why: the Key Bridge film (run 52627899324) and the Challenger film (run 52811123447) were held back by the critic for
 * "black or empty picture" (7 and 11 stretches), "a tilted or floating picture" (6 and 3 shots) and "fills less than
 * 85 % of the frame" (3 and 4 shots). Every one of those stretches lay on a bank or archive photograph, not on a missing
 * file: night pictures of the bridge and of shuttle launches (entropy 0.53-0.70 at brightness 32-48), a near-black,
 * posterised frame (entropy 0.33), and one aerial picture that lies turned by about 15 degrees on a flat ground and was
 * used three times (fills 28 %). The renderer had rules of its own (a pale blank page, a satellite strip on pure black,
 * "almost black" = mean luma under 40 with its 90th percentile under 70), all looser than the critic's, so those
 * pictures passed every guard and the critic blocked the film afterwards.
 *
 * So this module asks the very same questions the critic asks, with the critic's own functions and numbers:
 *   - empty    render/visual-audit.mjs EMPTY (dark and plain, or flat), from ffmpeg's entropy + signalstats exactly as
 *              the master is measured
 *   - tilted   render/film-agents.mjs tiltOf (a straight slanted border edge on a drawn ground)
 *   - unfilled render/picture-taste.mjs contentBox + MIN_FILLED, confirmed by drawnBorder like measureTaste
 * on a still framed the way render/picture-taste.mjs prepareStill frames it (its content box, then the 16:9 cover), and
 * on a drawn segment (the last net before the join).
 */
import { spawn } from "node:child_process";
import { emptySample, emptyStretches, parseSamples } from "./visual-audit.mjs";
import { MIN_FILLED, contentBox, drawnBorder, grayOf, mountedPrint, voidMask } from "./picture-taste.mjs";
import { AGENT_LIMITS, frameDiff, grayOfRgb, isBeamFlash, tiltOf } from "./film-agents.mjs";

/** The small frame the tilt and fill rules read (the critic reads 96x54 for tilt and 128x72 for fill: both are fractions). */
export const READ_W = 128;
export const READ_H = 72;

export { emptySample };

/**
 * The share of a frame that is picture by the critic's fill rule (render/picture-taste.mjs tasteOfFrames + measureTaste):
 * the clean box inside a drawn border, or 1 when there is no drawn border (a night sky is content, never border). Pure.
 * @param {Uint8Array} gray full-range grey @param {number} w @param {number} h
 */
export function filledShare(gray, w, h) {
  const b = contentBox(gray, w, h, { floor: 0.15 });
  if (!b.trimmed) return 1;
  return drawnBorder(gray, voidMask(gray, w, h), w, h) ? b.w * b.h : 1;
}

/**
 * The verdict on one framed picture, from numbers already read (so a test needs no ffmpeg). Pure.
 * @param {{ samples: { entropy: number, brightness: number, low?: number, high?: number }[], rgb?: Uint8Array | null, w?: number, h?: number, fill?: boolean }} o
 * @returns {{ empty: { entropy: number, brightness: number } | null, tilted: { slope: number, side: string } | null, filled: number, why: string | null }}
 */
export function pictureVerdict(o) {
  const w = o.w ?? READ_W, h = o.h ?? READ_H;
  const bad = (o.samples ?? []).find(emptySample);
  const empty = bad ? { entropy: round(bad.entropy, 3), brightness: round(bad.brightness, 1) } : null;
  let tilted = null, filled = 1;
  if (o.rgb && o.rgb.length >= w * h * 3) {
    const gray = grayOfRgb(o.rgb);
    const t = tiltOf(gray, w, h);
    if (t.tilted) tilted = { slope: t.slope, side: t.side };
    if (o.fill !== false) filled = round(filledShare(gray, w, h), 3);
  }
  const why = empty ? `a dark or empty picture (detail ${empty.entropy}, brightness ${empty.brightness}: the critic calls it black)`
    : tilted ? `a tilted picture on a flat ground (${tilted.side} edge slopes ${tilted.slope})`
      : filled < MIN_FILLED ? `the picture fills only ${Math.round(filled * 100)}% of the frame`
        : null;
  return { empty, tilted, filled, why };
}

/**
 * A big frame-to-frame jump inside a run of frames, by the critic's own glitch rule (render/film-agents.mjs quality-artifact-qc):
 * at least AGENT_LIMITS.glitchMin levels and AGENT_LIMITS.glitchTimes times the run's median movement, and not a beam or a
 * lamp in a night shot. Returns the indices k (the jump lies between frame k-1 and frame k). Pure.
 * @param {Uint8Array[]} frames rgb frames of one size
 */
export function jumpsOf(frames) {
  if (frames.length < 3) return [];
  const d = [];
  for (let k = 1; k < frames.length; k += 1) d.push(frameDiff(frames[k - 1], frames[k]));
  const s = [...d].sort((a, b) => a - b);
  const med = s[Math.floor(s.length / 2)];
  const out = [];
  for (let k = 1; k < frames.length; k += 1) {
    const x = d[k - 1];
    if (x >= AGENT_LIMITS.glitchMin && x >= med * AGENT_LIMITS.glitchTimes && !isBeamFlash(frames[k - 1], frames[k])) out.push(k);
  }
  return out;
}

/** @param {number} n @param {number} p */
const round = (n, p) => Math.round(n * 10 ** p) / 10 ** p;

/** @param {string} bin @param {string[]} args @returns {Promise<{ stdout: Buffer, stderr: string }>} */
function exec(bin, args) {
  return new Promise((ok, fail) => {
    const p = spawn(bin, args, { stdio: ["ignore", "pipe", "pipe"] });
    /** @type {Buffer[]} */
    const out = [];
    let err = "";
    p.stdout.on("data", (d) => out.push(d));
    p.stderr.on("data", (d) => { err += d; });
    p.on("error", fail);
    p.on("close", (code) => (code === 0 ? ok({ stdout: Buffer.concat(out), stderr: err }) : fail(new Error(err.slice(-200) || `${bin} exited ${code}`))));
  });
}

/**
 * The crop a still gets before it is framed (render/picture-taste.mjs prepareStill): an archive card's photograph, or the
 * picture's content box; empty when nothing is cut. Pure.
 * @param {{ gray: Uint8Array, w: number, h: number }} img the picture at 256x144 grey (render/picture-taste.mjs grayOf)
 */
export function contentCrop(img) {
  const card = mountedPrint(img.gray, img.w, img.h);
  const box = card ? { ...card, trimmed: true } : contentBox(img.gray, img.w, img.h);
  if (!box.trimmed) return "";
  const f = (/** @type {number} */ n) => Math.max(0, Math.min(1, n)).toFixed(4);
  return `crop=iw*${f(box.w)}:ih*${f(box.h)}:iw*${f(box.x)}:ih*${f(box.y)},`;
}

/**
 * The critic's questions asked of a still picture, framed as the renderer will frame it (its content box, then the cover of a
 * 16:9 frame). A picture that cannot be read is reported as such by the caller's own decode check, never here: an unreadable
 * file gives `why: null`. `gray` is the picture's 256x144 grey reading when the caller already has it (one decode fewer).
 * @param {string} file @param {{ ffmpeg?: string, gray?: { gray: Uint8Array, w: number, h: number } }} [o]
 */
export async function stillFaults(file, o = {}) {
  const ffmpeg = o.ffmpeg ?? "ffmpeg";
  try {
    const crop = contentCrop(o.gray ?? await grayOf(file, { ffmpeg }));
    const cover = (/** @type {number} */ w, /** @type {number} */ h) => `scale=${w}:${h}:force_original_aspect_ratio=increase:flags=area,crop=${w}:${h}`;
    // One decode, two readings: the 320x180 empty-rule reading (printed to the log) and the small frame for the tilt and fill rules.
    const graph = `[0:v]${crop}split=2[a][b];[a]${cover(320, 180)},format=yuv420p,entropy,signalstats,metadata=print[ao];[b]${cover(READ_W, READ_H)},format=rgb24[bo]`;
    const { stdout, stderr } = await exec(ffmpeg, ["-hide_banner", "-nostats", "-v", "info", "-i", file, "-frames:v", "1", "-filter_complex", graph, "-map", "[ao]", "-f", "null", "-", "-map", "[bo]", "-frames:v", "1", "-f", "rawvideo", "-"]);
    const size = READ_W * READ_H * 3;
    const rgb = stdout.length >= size ? new Uint8Array(stdout.buffer, stdout.byteOffset, size) : null;
    return pictureVerdict({ samples: parseSamples(stderr), rgb });
  } catch {
    return { empty: null, tilted: null, filled: 1, why: null };
  }
}

/**
 * The critic's questions asked of a drawn segment (one shot): every half-second sample outside its fades for the empty rule
 * (a stretch of at least EMPTY.minSeconds, as the master gate counts it), and its middle frame for the tilt and fill rules.
 * `bars` is the crop that leaves out the film's own letterbox (render/picture-taste.mjs insideBars), used for the fill rule only,
 * as measureTaste does. A segment that cannot be read gives `why: null` (the blank check reports it).
 * @param {string} file @param {{ seconds: number, fadeIn?: number, fadeOut?: number, bars?: string, ffmpeg?: string }} o
 */
export async function segmentFaults(file, o) {
  const ffmpeg = o.ffmpeg ?? "ffmpeg";
  const seconds = Math.max(0.04, Number(o.seconds) || 0);
  try {
    // round=up: the sample stamped t shows the frame AT t. ffmpeg's default (near) stamps t on the frame 0.23 s later.
    const { stdout } = await exec(ffmpeg, ["-v", "error", "-i", file, "-an", "-vf", "fps=2:round=up,scale=320:-2,format=yuv420p,entropy,signalstats,metadata=print:file=-", "-f", "null", "-"]);
    const samples = parseSamples(stdout.toString());
    const empty = emptyStretches(samples, { step: 0.5, total: seconds, fadeIn: Math.max(0, Number(o.fadeIn) || 0), fadeOut: Math.max(0, Number(o.fadeOut) || 0) });
    const mid = Math.max(0, seconds / 2);
    const rgb = await frameAt(ffmpeg, file, mid, "");
    const filledRgb = o.bars ? await frameAt(ffmpeg, file, mid, o.bars) : rgb;
    const v = pictureVerdict({ samples: [], rgb, fill: false });
    const filled = filledRgb ? round(filledShare(grayOfRgb(filledRgb), READ_W, READ_H), 3) : 1;
    const first = empty[0];
    const why = first ? `a dark or empty picture for ${first.seconds} s (detail ${first.entropy}, brightness ${first.brightness}: the critic calls it black)`
      : v.tilted ? v.why
        : filled < MIN_FILLED ? `the picture fills only ${Math.round(filled * 100)}% of the frame` : null;
    return { empty: first ? { entropy: first.entropy, brightness: first.brightness } : null, tilted: v.tilted, filled, why };
  } catch {
    return { empty: null, tilted: null, filled: 1, why: null };
  }
}

/**
 * The frames of a clip's window at the critic's rate (2 a second, each stamped on its own time), and the seconds inside the
 * window where a jump lies. Null when the window cannot be read.
 * @param {{ file: string, at: number, need: number, ffmpeg?: string, before?: string }} o
 * @returns {Promise<number[] | null>} seconds from the start of the window
 */
export async function clipJumps(o) {
  const ffmpeg = o.ffmpeg ?? "ffmpeg";
  try {
    const size = READ_W * READ_H * 3;
    const { stdout } = await exec(ffmpeg, ["-v", "error", "-ss", String(Math.max(0, o.at)), "-t", String(Math.max(0.5, o.need)), "-i", o.file, "-an", "-vf", `${o.before ? o.before + "," : ""}fps=2:round=up,scale=${READ_W}:${READ_H}:flags=area,format=rgb24`, "-f", "rawvideo", "-"]);
    const n = Math.floor(stdout.length / size);
    const frames = Array.from({ length: n }, (_, i) => new Uint8Array(stdout.buffer, stdout.byteOffset + i * size, size));
    return jumpsOf(frames).map((k) => k * 0.5 - 0.25);
  } catch {
    return null;
  }
}

/** @param {string} ffmpeg @param {string} file @param {number} at @param {string} before */
async function frameAt(ffmpeg, file, at, before) {
  const size = READ_W * READ_H * 3;
  const { stdout } = await exec(ffmpeg, ["-v", "error", ...(at > 0 ? ["-ss", at.toFixed(3)] : []), "-i", file, "-frames:v", "1", "-an", "-vf", `${before}scale=${READ_W}:${READ_H}:flags=area,format=rgb24`, "-f", "rawvideo", "-"]);
  return stdout.length >= size ? new Uint8Array(stdout.buffer, stdout.byteOffset, size) : null;
}
