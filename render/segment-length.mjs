/**
 * Every shot's file holds exactly the frames the plan gives it, and the joined picture is as long as the plan.
 * The Old River film (run 51360071052) lost both: a shot of 0 frames wrote an empty file, and ffmpeg's concat gave every
 * later frame of that part the same time stamp (96 s of picture gone in an instant); one map file held 41 frames of its 140.
 * From 0:40 on the picture ran 96-100 s ahead of the voice, and no check said so.
 */
import { spawn } from "node:child_process";
import { renameSync } from "node:fs";

/** @param {string} bin @param {string[]} args @returns {Promise<string>} */
const run = (bin, args) => new Promise((ok, fail) => {
  const p = spawn(bin, args, { stdio: ["ignore", "pipe", "pipe"] });
  let out = "", err = "";
  p.stdout.on("data", (d) => (out += d));
  p.stderr.on("data", (d) => (err += d));
  p.on("error", fail);
  p.on("close", (code) => (code === 0 ? ok(out) : fail(new Error(err.slice(-200) || `${bin} exited ${code}`))));
});

/** Frames and seconds of a file's picture; zeros when it holds none. @param {string} file @param {string} [ffprobe] */
export async function pictureLength(file, ffprobe = "ffprobe") {
  const text = await run(ffprobe, ["-v", "error", "-select_streams", "v:0", "-show_entries", "stream=nb_frames,duration", "-of", "json", file]).catch(() => "{}");
  const s = JSON.parse(text || "{}").streams?.[0] ?? {};
  return { frames: Number(s.nb_frames) || 0, seconds: Number(s.duration) || 0 };
}

/**
 * The files to join, each with the plan's own length: a shot of no frames is left out, a short file holds its last frame,
 * a long one is cut. What had to be mended is told, so the gate sees it.
 * @param {{ files: string[], shots: { id: string, frames: number }[], fps: number, enc: string[], ffmpeg?: string, ffprobe?: string }} o
 * @returns {Promise<{ files: string[], notes: string[] }>}
 */
export async function trueSegments(o) {
  /** @type {string[]} */ const notes = [];
  /** @type {(string | null)[]} */ const out = o.files.map(() => null);
  let next = 0;
  const work = async () => {
    for (let i = next++; i < o.files.length; i = next++) {
      const want = Number(o.shots[i].frames), file = o.files[i];
      if (!(want > 0)) continue;
      const { frames } = await pictureLength(file, o.ffprobe);
      out[i] = file;
      if (frames === want) continue;
      if (!frames) throw new Error(`${o.shots[i].id}: its file holds no picture`);
      const tmp = `${file}.length.mp4`;
      await run(o.ffmpeg ?? "ffmpeg", ["-v", "error", "-y", "-i", file, "-vf", `tpad=stop_mode=clone:stop_duration=${(want / o.fps + 1).toFixed(3)},fps=${o.fps}`, "-frames:v", String(want), "-an", ...o.enc, tmp]);
      renameSync(tmp, file);
      notes.push(`${o.shots[i].id}: its file held ${frames} of ${want} frames; ${frames < want ? "its last frame is held" : "it is cut"} so the picture stays with the voice.`);
    }
  };
  await Promise.all([work(), work(), work(), work()]);
  return { files: /** @type {string[]} */ (out.filter(Boolean)), notes };
}

/**
 * Whether the joined picture is as long as the plan (a tenth of a second is rounding); null when it is.
 * @param {{ frames: number, seconds: number }} got @param {number} frames @param {number} fps
 */
export function lengthFault(got, frames, fps) {
  if (Math.abs(got.frames - frames) <= 3 && Math.abs(got.seconds - frames / fps) <= 0.1) return null;
  return `The picture is ${got.seconds.toFixed(1)} s (${got.frames} frames) where the plan has ${(frames / fps).toFixed(1)} s (${frames} frames): picture and voice are out of step.`;
}
