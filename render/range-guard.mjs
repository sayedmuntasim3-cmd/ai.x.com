/**
 * One range for the whole picture (1 Jan 2027). A shot drawn from a full-range source can come out flagged "full range"
 * (yuvj420p) although the encoder asked for yuv420p; the shots are joined with -c copy, so the flag travels into the film and
 * the contrast shifts mid-film (Hyatt 53094018907: from 136.8 s on, a number card; Surfside 53094017268: 89 to 150 s).
 * Every file that goes into the join is asked, and a full-range one is converted (its levels, not only its flag).
 */
import { execFile } from "node:child_process";
import { existsSync, renameSync } from "node:fs";

/** @param {string} bin @param {string[]} args @returns {Promise<string>} */
const text = (bin, args) => new Promise((ok, fail) => execFile(bin, args, { maxBuffer: 1 << 20, timeout: 300e3 }, (e, out) => (e ? fail(e) : ok(String(out)))));

/** Whether ffprobe's "pix_fmt,color_range" line says full range. @param {string} line */
export const isFullRange = (line) => /(^|,)(pc|jpeg)(,|$)|yuvj/.test(String(line).trim());

/**
 * @param {string[]} files in join order @param {{ enc: string[], ffmpeg?: string, ffprobe?: string, concurrency?: number }} o
 * @returns {Promise<{ files: string[], converted: number[] }>} the files to join and which of them were converted
 */
export async function oneRange(files, o) {
  const out = [...files];
  /** @type {number[]} */
  const converted = [];
  let next = 0;
  const worker = async () => {
    while (next < files.length) {
      const i = next;
      next += 1;
      const line = await text(o.ffprobe ?? "ffprobe", ["-v", "error", "-select_streams", "v:0", "-show_entries", "stream=pix_fmt,color_range", "-of", "csv=p=0", files[i]]);
      if (!isFullRange(line)) continue;
      const file = files[i].replace(/\.mp4$/i, "") + "-tv.mp4";
      if (!existsSync(file)) {
        await text(o.ffmpeg ?? "ffmpeg", ["-v", "error", "-y", "-i", files[i], "-an", "-vf", "scale=in_range=pc:out_range=tv,format=yuv420p", "-color_range", "tv", "-threads", "2", ...o.enc, file + ".part.mp4"]);
        renameSync(file + ".part.mp4", file);
      }
      out[i] = file;
      converted.push(i);
    }
  };
  await Promise.all(Array.from({ length: Math.max(1, Math.min(o.concurrency ?? 4, files.length)) }, worker));
  return { files: out, converted: converted.sort((a, b) => a - b) };
}
