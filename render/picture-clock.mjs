/**
 * The picture keeps the voice's clock. Old River film (run 51360071052, 23 Dec 2026): one shot planned at 0 frames was joined
 * as an empty file and squeezed 96 seconds of picture into one instant, one card came out 41 of its 140 frames long, and the
 * film was delivered with its picture 100 s ahead of the voice at the end. No check read the length. Now every shot is
 * counted before it is joined and every joined picture is measured.
 */
import { spawn } from "node:child_process";
import { renameSync } from "node:fs";

/** @param {string} bin @param {string[]} args @returns {Promise<string>} */
const call = (bin, args) => new Promise((ok, fail) => {
  const p = spawn(bin, args, { stdio: ["ignore", "pipe", "pipe"] });
  let out = "", err = "";
  p.stdout.on("data", (d) => { out += d; });
  p.stderr.on("data", (d) => { err = (err + d).slice(-4000); });
  p.on("error", fail);
  p.on("close", (code) => (code === 0 ? ok(out) : fail(new Error(`${bin} exited ${code}: ${err.trim().split("\n").slice(-3).join("\n")}`))));
});

/** The picture's own frames and seconds; 0 and 0 for a file with no picture in it. @param {string} file @param {string} [ffprobe] */
export async function pictureLength(file, ffprobe = "ffprobe") {
  const s = JSON.parse(await call(ffprobe, ["-v", "error", "-select_streams", "v:0", "-show_entries", "stream=nb_frames,duration", "-of", "json", file])).streams?.[0];
  return { frames: Number(s?.nb_frames) || 0, seconds: Number(s?.duration) || 0 };
}

/**
 * Every shot at exactly its planned frames: a short one holds its last frame, a long one is cut, one planned at no frames is
 * left out of the join. An empty file of a shot that should be there cannot be mended: it is an error, never a silent hole.
 * @param {{ files: string[], frames: number[], ids?: string[], enc: string[], ffmpeg?: string, ffprobe?: string }} o
 * @returns {Promise<{ files: string[], notes: string[] }>}
 */
export async function exactShots(o) {
  /** @type {string[]} */
  const files = [], notes = [];
  for (const [k, file] of o.files.entries()) {
    const want = Number(o.frames[k]), name = o.ids?.[k] ?? `shot ${k}`;
    if (!(want > 0)) { notes.push(`${name}: planned at no frames, so it is left out of the join.`); continue; }
    const got = (await pictureLength(file, o.ffprobe)).frames;
    if (!got) throw new Error(`${name}: its picture file is empty (${want} frames were planned).`);
    if (got !== want) {
      await call(o.ffmpeg ?? "ffmpeg", ["-v", "error", "-y", "-i", file, "-vf", `tpad=stop_mode=clone:stop=${Math.max(0, want - got)}`, "-frames:v", String(want), ...o.enc, `${file}.part.mp4`]);
      renameSync(`${file}.part.mp4`, file);
      notes.push(`${name}: drawn at ${got} of its ${want} frames; ${got < want ? "its last picture is held" : "the rest is cut"} so the film keeps the voice's clock.`);
    }
    files.push(file);
  }
  return { files, notes };
}

/**
 * Is the joined picture as long as planned? When its clock is wrong but its frames are there, the frames are timed again by
 * their count; a picture that still does not fit is refused.
 * @param {{ file: string, frames: number, fps: number, enc: string[], ffmpeg?: string, ffprobe?: string }} o
 * @returns {Promise<string | null>} what was mended
 */
export async function keepClock(o) {
  const want = o.frames / o.fps, fits = (/** @type {{ seconds: number }} */ p) => Math.abs(p.seconds - want) <= 0.25;
  const before = await pictureLength(o.file, o.ffprobe);
  if (fits(before)) return null;
  if (Math.abs(before.frames - o.frames) <= 0.25 * o.fps) {
    await call(o.ffmpeg ?? "ffmpeg", ["-v", "error", "-y", "-i", o.file, "-vf", `setpts=N/${o.fps}/TB`, ...o.enc, `${o.file}.part.mp4`]);
    const after = await pictureLength(`${o.file}.part.mp4`, o.ffprobe);
    if (fits(after)) { renameSync(`${o.file}.part.mp4`, o.file); return `the joined picture ran ${before.seconds.toFixed(1)} s for ${want.toFixed(1)} s of voice; its frames were timed again.`; }
  }
  throw new Error(`the joined picture is ${before.seconds.toFixed(1)} s (${before.frames} frames) but ${want.toFixed(1)} s (${o.frames} frames) were planned: refused, or the picture would leave the voice.`);
}

/** Audio mixing and gain passes must stream-copy the joined animation.
 * Read the video track itself, excluding cover art. An audio track can give
 * a broken MP4 the correct container duration even when its picture is gone.
 * @param {string} source @param {string} candidate @param {number} fps @param {string} [ffprobe]
 */
export async function verifyPictureCopy(source, candidate, fps, ffprobe = "ffprobe") {
  const read = async (/** @type {string} */ file) => {
    const data = await call(ffprobe, ["-v", "error", "-select_streams", "V:0", "-show_entries",
      "stream=nb_frames,start_time,duration,width,height", "-of", "json", file]);
    const s = JSON.parse(data).streams?.[0];
    const track = { frames: Number(s?.nb_frames), start: Number(s?.start_time), seconds: Number(s?.duration),
      width: Number(s?.width), height: Number(s?.height) };
    if (!Object.values(track).every(Number.isFinite) || track.frames < 1 || track.seconds <= 0 || track.width < 1 || track.height < 1)
      throw new Error(`PICTURE CLOCK: missing video or incomplete video metadata in ${file}`);
    return track;
  };
  const [before, after] = await Promise.all([read(source), read(candidate)]);
  // Permit MP4 timescale rounding, never a lost frame.
  const tolerance = 0.5 / fps;
  if (before.frames !== after.frames || before.width !== after.width || before.height !== after.height ||
      Math.abs(before.start - after.start) > tolerance || Math.abs(before.seconds - after.seconds) > tolerance)
    throw new Error(`PICTURE CLOCK: picture changed during audio mux in ${candidate}: ${JSON.stringify(before)} -> ${JSON.stringify(after)}`);
}
