/**
 * Stage 3 (pictures sharp and clear): how much real detail a picture or a clip frame shows on a 1920x1080 screen.
 *
 * `eff` is the picture's detail in pixels across the frame: 1920 for a truly sharp 1080p picture, ~960 for a picture
 * blown up 2x or a soft scan, whatever its file size says. The frame (scaled to cover 1920x1080 as the render does)
 * is shrunk to a smaller width and enlarged back; the smallest width that keeps TAU of its edge energy is the detail
 * it really holds (a blown-up picture loses nothing until its true width). Same measure as
 * render/asset-rank/sharp_audit.py (calibrated: copies blown up from 1440/1080/960/640 px read 1440/1152/1056/768).
 *
 * Only ffmpeg is needed (one call per picture), so it runs in any job of the film, browser or not.
 */
import { execFile } from "node:child_process";

export const FRAME = Object.freeze({ width: 1920, height: 1080 });
export const STEPS = Object.freeze([1.0, 0.9, 0.8, 0.75, 0.7, 0.65, 0.6, 0.55, 0.5, 0.45, 0.4, 0.35, 0.3, 0.25, 0.2]);
export const TAU = 0.9;
/** eff at or above SHARP looks sharp on a 1080p screen; under BLURRY a viewer sees a blurred picture (measured: 2x blow-up = 1056). */
export const SHARP = 1440;
export const BLURRY = 1080;
/** A still that must be enlarged more than this to fill the frame cannot be saved by any upscaler (234 px Jackson Lake Dam at 8x, run 50536700611). */
export const TINY_ENLARGE = 3;

/** Mean squared gradient of one gray plane (w x h) inside a buffer, borders excluded. Pure. @param {Uint8Array} buf @param {number} off @param {number} w @param {number} h */
export function gradientPower(buf, off, w, h) {
  let sum = 0;
  for (let y = 1; y < h - 1; y += 1) {
    const r = off + y * w;
    for (let x = 1; x < w - 1; x += 1) {
      const gx = buf[r + x + 1] - buf[r + x - 1];
      const gy = buf[r + x + w] - buf[r + x - w];
      sum += gx * gx + gy * gy;
    }
  }
  return sum / ((w - 2) * (h - 2));
}

/**
 * eff from a stack of gray planes: plane 0 is the frame, plane i the frame shrunk to STEPS[i] and enlarged back. Pure.
 * @param {Uint8Array} buf @param {number} w @param {number} h @returns {{ eff: number | null, energy: number }}
 */
export function effFromStack(buf, w = FRAME.width, h = FRAME.height) {
  const plane = w * h;
  const e0 = gradientPower(buf, 0, w, h);
  if (e0 < 1) return { eff: null, energy: e0 };
  let best = 1;
  for (let i = 1; i < STEPS.length && (i + 1) * plane <= buf.length; i += 1) {
    if (gradientPower(buf, i * plane, w, h) / e0 >= TAU) best = STEPS[i];
    else break;
  }
  return { eff: Math.round(w * best), energy: Math.round(e0 * 10) / 10 };
}

/** The class a viewer sees. @param {number | null | undefined} eff */
export function detailClass(eff) {
  if (eff === null || eff === undefined) return "flat";
  return eff >= SHARP ? "sharp" : eff >= BLURRY ? "soft" : "blurry";
}

/** How much the render enlarges a picture of w x h to cover the frame (1 = none). @param {number} w @param {number} h */
export function coverEnlarge(w, h, frame = FRAME) {
  return w > 0 && h > 0 ? Math.max(frame.width / w, frame.height / h) : Infinity;
}

/** The ffmpeg graph that writes the stack effFromStack reads. Pure. */
export function stackFilter(frame = FRAME) {
  const { width: W, height: H } = frame;
  const n = STEPS.length;
  const head = `format=gray,scale=${W}:${H}:force_original_aspect_ratio=increase:flags=lanczos,crop=${W}:${H},split=${n}${STEPS.map((_, i) => `[s${i}]`).join("")}`;
  const legs = STEPS.map((f, i) => (i === 0 ? `[s0]null[o0]` : `[s${i}]scale=${Math.max(16, Math.round((W * f) / 2) * 2)}:${Math.max(16, Math.round((H * f) / 2) * 2)}:flags=lanczos,scale=${W}:${H}:flags=lanczos[o${i}]`));
  return `[0:v]${head};${legs.join(";")};${STEPS.map((_, i) => `[o${i}]`).join("")}vstack=inputs=${n}[out]`;
}

/** @param {string} cmd @param {string[]} args @returns {Promise<Buffer>} */
function bytes(cmd, args, timeout = 120_000) {
  return new Promise((ok, fail) => execFile(cmd, args, { encoding: "buffer", maxBuffer: 1 << 26, timeout }, (e, out) => (e ? fail(e) : ok(out))));
}

/**
 * Size and real detail of a picture or of a clip's frame at `at` seconds.
 * @param {string} file @param {{ ffmpeg?: string, ffprobe?: string, at?: number }} [o]
 * @returns {Promise<{ w: number, h: number, enlarge: number, eff: number | null, class: string }>}
 */
export async function detailOf(file, o = {}) {
  const [w, h] = (await bytes(o.ffprobe ?? "ffprobe", ["-v", "error", "-select_streams", "v:0", "-show_entries", "stream=width,height", "-of", "csv=p=0:s=x", file])).toString().trim().split("x").map(Number);
  const seek = Number(o.at) > 0 ? ["-ss", String(o.at)] : [];
  const raw = await bytes(o.ffmpeg ?? "ffmpeg", ["-v", "error", ...seek, "-i", file, "-frames:v", "1", "-filter_complex", stackFilter(), "-map", "[out]", "-f", "rawvideo", "-pix_fmt", "gray", "-"]);
  const { eff } = effFromStack(new Uint8Array(raw.buffer, raw.byteOffset, raw.length));
  return { w, h, enlarge: Math.round(coverEnlarge(w, h) * 1000) / 1000, eff, class: detailClass(eff) };
}
