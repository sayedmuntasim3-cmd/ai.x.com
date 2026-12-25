/**
 * W13: cut a framing (a figure, a line, a close detail) out of a picture before it becomes a plate.
 * crop = { x, y, w, h } as fractions of the picture (engine/src/visual-editor.mjs). Free: one ffmpeg call.
 */
import { execFile } from "node:child_process";
import { createHash } from "node:crypto";
import { existsSync } from "node:fs";
import { join } from "node:path";
import { promisify } from "node:util";

const run = promisify(execFile);

/** The ffmpeg crop filter for fractions (even pixel sizes). @param {{ x: number, y: number, w: number, h: number }} c */
export function cropFilter(c) {
  const f = (/** @type {number} */ n) => Math.min(1, Math.max(0, Number(n))).toFixed(4);
  return `crop=trunc(iw*${f(c.w)}/2)*2:trunc(ih*${f(c.h)}/2)*2:trunc(iw*${f(c.x)}/2)*2:trunc(ih*${f(c.y)}/2)*2`;
}

/**
 * Whether a framing falls mostly outside the picture on its page: the caption under a printed photograph. Cut to that
 * strip, the paper is trimmed away and a few rows of the photograph are blown up to the whole screen (Johnstown run
 * 51658502740, SC0067-2: "nothing drawn", a screen of coloured specks). Pure.
 * @param {{ y: number, h: number, trimmed: boolean }} box the whole picture's content (picture-taste.mjs contentBox)
 * @param {{ y: number, h: number }} crop
 */
export function cropOffPicture(box, crop) {
  if (!box?.trimmed || !(crop?.h > 0)) return false;
  return Math.max(0, Math.min(box.y + box.h, crop.y + crop.h) - Math.max(box.y, crop.y)) < crop.h / 2;
}

/** @param {string} src @param {any} crop @param {string} dir @param {string} [ffmpeg] @returns {Promise<string>} the cropped file (src itself when no crop) */
export async function cropStill(src, crop, dir, ffmpeg = "ffmpeg") {
  if (!crop || !(crop.w > 0) || !(crop.h > 0)) return src;
  const out = join(dir, `crop-${createHash("sha1").update(src + JSON.stringify(crop)).digest("hex").slice(0, 16)}.png`);
  if (!existsSync(out)) await run(ffmpeg, ["-v", "error", "-y", "-i", src, "-vf", cropFilter(crop), "-frames:v", "1", out]);
  return out;
}
