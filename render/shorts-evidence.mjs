/** Reuse the existing final-master measurement; only the finished Short is read. */
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { pathToFileURL } from "node:url";
import { run, measureMaster } from "./render-film.mjs";
import { captionWordEvidence, scoreShort } from "../engine/src/shorts-score.mjs";
import {probeShortPixels} from "./shorts-pixel-evidence.mjs";
import {probeCaptionRaster} from "./shorts-caption-raster.mjs";

/** @param {string} file @param {string} [ffprobe] */
export async function probeShort(file, ffprobe = "ffprobe") {
  const info = JSON.parse(await run(ffprobe, ["-v", "error",
    "-show_entries", "stream=codec_type,width,height,duration,nb_frames,avg_frame_rate:format=duration", "-of", "json", file]));
  const v = info.streams?.find((/** @type {any} */ s) => s.codec_type === "video");
  const a = info.streams?.find((/** @type {any} */ s) => s.codec_type === "audio");
  const positive=(/** @type {unknown} */ n)=>Number.isFinite(Number(n))&&Number(n)>0?Number(n):null;
  const seconds=positive(info.format?.duration);
  if (!v || seconds===null) throw new Error("Short has no measurable video duration");
  const [num,den]=String(v.avg_frame_rate??"").split("/").map(Number);
  return {seconds,width:v.width,height:v.height,videoSeconds:positive(v.duration),videoFrames:positive(v.nb_frames),
    videoFps:positive(num/den),hasAudio:Boolean(a),audioSeconds:positive(a?.duration)};
}

/**
 * The renderer supplies the same already-read master when possible, so this
 * doesn't decode the MP4 twice. Standalone runs measure the existing file.
 * @param {{file:string, span:{start:number,end:number}, rawWords:any, ass:string|null,
 * hook?:string, reframe?:string, editorial?:{presentation?:string,sourceMotionShare?:number,rights?:{blocked?:number,unreviewed?:number,declaredCommercial?:number,total?:number}|null}|null,audience?:{status?:string}|null,standalone?:{hookEnd?:number}|null, loopProxy?:boolean, master?:Awaited<ReturnType<typeof measureMaster>>|null,
 * ffmpeg?:string, ffprobe?:string}} o
 */
export async function measureShortEvidence(o) {
  // A failed meter is unknown, not a failed render. No raw tool error may
  // escape into an otherwise successful movie delivery.
  const probe = await probeShort(o.file, o.ffprobe).catch(() => null);
  const master = o.master === undefined
    ? await measureMaster(o.file, o.ffmpeg).catch(() => null) : o.master;
  const pixel=o.editorial?.presentation==="full-screen"?(await probeShortPixels({file:o.file,ffmpeg:o.ffmpeg,ffprobe:o.ffprobe})).measurements:null;
  const captionRaster=o.editorial?.presentation==="full-screen"&&probe?.videoFps===30&&probe.width===1080&&probe.height===1920?await probeCaptionRaster({ass:o.ass,seconds:probe.videoSeconds??probe.seconds,ffmpeg:o.ffmpeg}):null;
  return scoreShort({ probe, expectedSeconds:o.span.end-o.span.start, master, hook: o.hook, reframe: o.reframe, editorial:o.editorial, audience:o.audience, standalone:o.standalone, pixel, captionRaster, loopProxy: o.loopProxy,
    captionWords: captionWordEvidence(o.rawWords, o.ass, o.span) });
}

/** Read the already delivered Shorts, without altering the existing report.
 * Usage: node render/shorts-evidence.mjs <run-dir> <shorts-dir>
 * @param {string} runDir @param {string} shortsDir */
export async function auditShorts(runDir, shortsDir) {
  const words = JSON.parse(readFileSync(join(runDir, "words.json"), "utf8"));
  const report = JSON.parse(readFileSync(join(shortsDir, "shorts.json"), "utf8"));
  if (report.kind !== "narration") throw new Error("Narration Shorts only");
  /** @type {any[]} */
  const results = [];
  for (const s of report.shorts) {
    if (s.failed) { results.push({ id: s.id, failed: String(s.failed), ready: false }); continue; }
    // Stable IDs only, never a path from a remote manifest.
    if (!/^short-\d+$/.test(s.id)) throw new Error("Invalid Short ID in report");
    let ass = null;
    try { ass = readFileSync(join(shortsDir, s.id + ".ass"), "utf8"); } catch { /* unknown */ }
    results.push({ id: s.id, quality: await measureShortEvidence({ file: join(shortsDir, s.id + ".mp4"),
      span: s, rawWords: words, ass, hook: s.hook, reframe: s.reframe, editorial:s.editorial??null,audience:s.audience??null,standalone:report.standalone??null, loopProxy: s.loop?.ok }) });
  }
  return results;
}
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  if (!process.argv[2] || !process.argv[3]) {
    console.error("Usage: node render/shorts-evidence.mjs <run-dir> <shorts-dir>");
    process.exitCode = 2;
  } else {
    try { console.log(JSON.stringify(await auditShorts(process.argv[2], process.argv[3]), null, 2)); }
    catch (error) { console.error(String(error)); process.exitCode = 1; }
  }
}
