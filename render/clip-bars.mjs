/**
 * Bars burned into a clip: a phone video pillarboxed into a 16:9 file, a 4:3 news clip letterboxed, a frame inside black.
 * The renderer scales a clip to cover the frame, so such bars stayed on screen: the owner's Jeddah film (a566fb73) had
 * two Pixabay clips filling 21-23 % of the frame (SC0005-2, SC0019-2) and the critic called them black stretches. The
 * black guard (B2, blackdetect) cannot see them: the frame is not black, only its sides are.
 *
 * `clipBars` reads ffmpeg's cropdetect over the exact window a shot uses and returns the content box; `barCrop` turns it
 * into a crop filter that runs before the cover scale, so the picture itself fills the frame. A box under MIN_CONTENT of
 * the source is not worth blowing up: the caller gives the shot to a spare. Pure parse + one ffmpeg call.
 */
import { spawn } from "node:child_process";

/** Below this share of the source frame the content is too small to fill a film frame sharply. */
export const MIN_CONTENT = 0.3;
/** A box this close to the whole frame is no bar (noise at the edge, a dark vignette). */
export const BAR_MARGIN = 0.97;

/**
 * The content box cropdetect settled on: the most frequent `crop=w:h:x:y` it printed (it prints one per frame).
 * @param {string} stderr @returns {{ w: number, h: number, x: number, y: number } | null}
 */
export function parseCropdetect(stderr) {
  /** @type {Map<string, number>} */
  const seen = new Map();
  for (const m of String(stderr ?? "").matchAll(/crop=(\d+):(\d+):(\d+):(\d+)/g)) seen.set(m[0], (seen.get(m[0]) ?? 0) + 1);
  const best = [...seen.entries()].sort((a, b) => b[1] - a[1])[0]?.[0];
  if (!best) return null;
  const [w, h, x, y] = best.slice(5).split(":").map(Number);
  return w > 0 && h > 0 ? { w, h, x, y } : null;
}

/**
 * What to do with a clip whose content box is `box` inside a `width` x `height` source.
 * @param {{ w: number, h: number, x: number, y: number } | null} box @param {number} width @param {number} height
 * @returns {{ action: "keep" | "crop" | "refuse", share: number, filter: string }}
 */
export function barCrop(box, width, height) {
  if (!box || !(width > 0) || !(height > 0)) return { action: "keep", share: 1, filter: "" };
  const share = (box.w * box.h) / (width * height);
  if (share >= BAR_MARGIN) return { action: "keep", share: Math.round(share * 1000) / 1000, filter: "" };
  if (share < MIN_CONTENT) return { action: "refuse", share: Math.round(share * 1000) / 1000, filter: "" };
  // Even sizes: libx264 and the cover scale after it want them.
  const w = box.w - (box.w % 2), h = box.h - (box.h % 2);
  return { action: "crop", share: Math.round(share * 1000) / 1000, filter: `crop=${w}:${h}:${box.x}:${box.y}` };
}

/** @param {string} bin @param {string[]} args @returns {Promise<{ out: string, err: string }>} */
function run(bin, args) {
  return new Promise((ok, fail) => {
    const p = spawn(bin, args, { stdio: ["ignore", "pipe", "pipe"] });
    let out = "", err = "";
    p.stdout.on("data", (d) => { out += d; });
    p.stderr.on("data", (d) => { err = (err + d).slice(-400000); });
    p.on("error", fail);
    p.on("close", (code) => (code === 0 ? ok({ out, err }) : fail(new Error(`${bin} exited ${code}`))));
  });
}

/**
 * The bars of one clip window, measured. Never throws: a clip that cannot be read is kept as it is.
 * @param {{ file: string, at: number, need: number, ffmpeg?: string, ffprobe?: string }} o
 * @returns {Promise<{ action: "keep" | "crop" | "refuse", share: number, filter: string, read: boolean }>}
 */
export async function clipBars(o) {
  const ffmpeg = o.ffmpeg ?? "ffmpeg";
  const ffprobe = o.ffprobe ?? ffmpeg.replace(/ffmpeg(\.exe)?$/, "ffprobe$1");
  try {
    const size = (await run(ffprobe, ["-v", "error", "-select_streams", "v:0", "-show_entries", "stream=width,height", "-of", "csv=p=0:s=x", o.file])).out.trim().split("x").map(Number);
    const { err } = await run(ffmpeg, ["-hide_banner", "-ss", String(Math.max(0, o.at)), "-t", String(Math.max(0.5, Math.min(o.need, 8))), "-i", o.file, "-an", "-vf", "fps=4,cropdetect=limit=24:round=2:reset=0", "-f", "null", "-"]);
    return { ...barCrop(parseCropdetect(err), size[0], size[1]), read: true };
  } catch {
    return { action: "keep", share: 1, filter: "", read: false };
  }
}
