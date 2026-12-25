// BIG-9 Part 1: the animation check for a rendered 3D clip, the same three findings the flat kit's
// animation-fx-qc measures (a freeze, a failure that never turns red, a clip shorter than its slot), read
// from the real file with ffmpeg. A clip that fails is not used by the film: it keeps its 2D drawing.
import { execFileSync, spawnSync } from "node:child_process";
import { createHash } from "node:crypto";
import { mkdtempSync, readFileSync, readdirSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

/** How many frames a clip is sampled at; the same count the flat kit samples. */
export const QC_SAMPLES = 9;
/** Two sampled frames at least this alike are one held picture (mean channel difference under 1/255). */
export const FREEZE_TOLERANCE = 1.0;
/** After the failure frame, at least this share of the sampled frame must be the kit's red. */
export const MIN_RED_SHARE = 0.004;
/** The kit's failure red, channel values. */
export const FAILURE_RGB = [229, 83, 61];

/** Mean absolute channel difference between two raw RGB buffers of the same size. */
export function meanDiff(a, b) {
  const n = Math.min(a.length, b.length);
  if (!n) return Infinity;
  let sum = 0;
  for (let i = 0; i < n; i += 1) sum += Math.abs(a[i] - b[i]);
  return sum / n;
}

/** The share of pixels that are the failure red (within a tolerance), from a raw RGB buffer. */
export function redShare(buf) {
  let red = 0, px = 0;
  for (let i = 0; i + 2 < buf.length; i += 3) {
    px += 1;
    if (Math.abs(buf[i] - FAILURE_RGB[0]) < 70 && Math.abs(buf[i + 1] - FAILURE_RGB[1]) < 60 && Math.abs(buf[i + 2] - FAILURE_RGB[2]) < 60) red += 1;
  }
  return px ? red / px : 0;
}

/**
 * The verdict from the measured numbers, pure so it is tested without a renderer.
 * @param {{ frames: number, expectedFrames: number, diffs: number[], redAfterFailure: number, failureExpected: boolean, samples: number }} m
 */
export function threeDVerdict(m) {
  const findings = [];
  const moving = m.diffs.filter((d) => d > FREEZE_TOLERANCE).length;
  if (m.frames !== m.expectedFrames) findings.push(`the clip has ${m.frames} frames, its slot needs ${m.expectedFrames}`);
  if (m.samples > 1 && moving < Math.max(2, Math.ceil(m.samples * 0.3))) findings.push(`the picture freezes: only ${moving} of ${m.samples - 1} sampled steps move`);
  if (m.failureExpected && m.redAfterFailure < MIN_RED_SHARE) findings.push(`the failing part never turns red (${(m.redAfterFailure * 100).toFixed(2)} % of the frame)`);
  return { passed: findings.length === 0, findings, moving, redAfterFailure: m.redAfterFailure };
}

/** @param {string} file @param {string[]} args */
const ff = (file, args) => execFileSync(file, args, { stdio: ["ignore", "pipe", "pipe"], maxBuffer: 1 << 26 });

/** A frame of the clip as raw RGB at 64 x 36 (enough to read a mean and a red share, cheap to decode). */
function rawFrame(ffmpeg, file, at) {
  return ff(ffmpeg, ["-v", "error", "-ss", String(at), "-i", file, "-frames:v", "1", "-vf", "scale=64:36", "-f", "rawvideo", "-pix_fmt", "rgb24", "-"]);
}

/**
 * Measure a rendered clip: frames, motion between samples, and the failure red after the failure frame.
 * @param {{ file: string, expectedFrames?: number, fps?: number, seconds?: number, failureAt?: number|null, ffmpeg?: string }} o
 */
export function qcClip(o) {
  const ffmpeg = o.ffmpeg ?? "ffmpeg";
  const fps = o.fps ?? 30;
  const seconds = o.seconds ?? 8;
  const frames = frameCount(o.file, ffmpeg);
  const expectedFrames = o.expectedFrames ?? Math.round(seconds * fps);
  const samples = Math.max(2, QC_SAMPLES);
  const bufs = [];
  for (let i = 0; i < samples; i += 1) {
    const at = Math.max(0, Math.min(seconds - 1 / fps, (i / (samples - 1)) * seconds));
    bufs.push(rawFrame(ffmpeg, o.file, at));
  }
  const diffs = [];
  for (let i = 1; i < bufs.length; i += 1) diffs.push(meanDiff(bufs[i - 1], bufs[i]));
  const failureExpected = typeof o.failureAt === "number" && o.failureAt >= 0 && o.failureAt <= 1;
  const redAfterFailure = failureExpected
    ? Math.max(...bufs.filter((_, i) => i / (samples - 1) >= o.failureAt).map(redShare), redShare(bufs[bufs.length - 1]))
    : 0;
  return { ...threeDVerdict({ frames, expectedFrames, diffs, redAfterFailure, failureExpected, samples }), frames, expectedFrames, diffs: diffs.map((d) => Number(d.toFixed(2))) };
}

/** Saturated cyan particles are distinct from the steel reflections in the
 * existing well cutaway. This gate is only for the opt-in cyan-flow phase;
 * it is not a general color or physical-flow simulator. */
const FLOW_WIDTH=320, FLOW_HEIGHT=180;
export const CYAN_FLOW_AUDIT_VERSION=1;
export function cyanFlowCount(/** @type {Uint8Array} */ rgb) {
  let count=0;
  for(let i=0;i+2<rgb.length;i+=3) {
    const r=rgb[i],g=rgb[i+1],b=rgb[i+2];
    if(r<130&&g>190&&b>200&&g-r>75&&b-r>75)count++;
  }
  return count;
}
/** @param {{counts:number[],fps:number,phaseStartSeconds:number,expectedFrames:number}} o */
export function continuousCyanVerdict(o) {
  const {counts,fps,phaseStartSeconds,expectedFrames}=o;
  const minPixels=Math.ceil(FLOW_WIDTH*FLOW_HEIGHT*.0005);
  const early=counts.filter((_,i)=>i/fps<phaseStartSeconds-1/fps);
  const earlyMax=Math.max(0,...early);
  const threshold=Math.max(minPixels,earlyMax*3);
  const onset=counts.findIndex(x=>x>=threshold);
  const late=counts.filter((_,i)=>i/fps>=phaseStartSeconds+.55);
  const minLate=late.length?Math.min(...late):0;
  const findings=[];
  if(counts.length!==expectedFrames)findings.push("cyan-flow decoded frame count differs");
  if(earlyMax>minPixels)findings.push("cyan flow visible before its phase");
  if(onset<0||onset/fps<phaseStartSeconds-.125||onset/fps>phaseStartSeconds+.5)findings.push("cyan-flow onset outside its phase");
  if(!late.length||minLate<threshold)findings.push("visible cyan flow stops before the cut");
  return {version:CYAN_FLOW_AUDIT_VERSION,passed:findings.length===0,findings,frames:counts.length,fps,phaseStartSeconds,threshold,earlyMax,
    onsetSeconds:onset<0?null:onset/fps,minLate,finalCount:counts.at(-1)??0,lateFrames:late.length};
}
/** Decode every frame at a fixed resolution. No synthetic manifest approval.
 * @param {{file:string,expectedFrames:number,fps:number,phaseStartSeconds:number,ffmpeg?:string}} o */
export function qcContinuousCyan(o) {
  const bytes=ff(o.ffmpeg??"ffmpeg",["-v","error","-i",o.file,"-map","0:v:0","-vf",`scale=${FLOW_WIDTH}:${FLOW_HEIGHT}`,"-pix_fmt","rgb24","-f","rawvideo","-"]);
  const stride=FLOW_WIDTH*FLOW_HEIGHT*3;
  const counts=[];
  for(let i=0;i+stride<=bytes.length;i+=stride)counts.push(cyanFlowCount(bytes.subarray(i,i+stride)));
  return continuousCyanVerdict({...o,counts});
}

/**
 * How many video frames the file has. ffprobe when it is installed (fast and exact); otherwise ffmpeg
 * decodes the stream and prints its frame count, which is how a machine with only ffmpeg still checks a clip.
 * @param {string} file @param {string} ffmpeg
 */
export function frameCount(file, ffmpeg = "ffmpeg") {
  try {
    const probe = ff(ffprobeBin(ffmpeg), ["-v", "error", "-select_streams", "v:0", "-count_frames", "-show_entries", "stream=nb_read_frames", "-of", "default=nw=1:nk=1", file]).toString().trim();
    const n = Number(probe.split(/\s+/).pop());
    if (Number.isFinite(n) && n > 0) return n;
  } catch { /* ffprobe is not installed: fall through to ffmpeg */ }
  // ffmpeg prints its progress (with the frame count) on stderr, so the count is read there.
  const r = spawnSync(ffmpeg, ["-v", "info", "-i", file, "-map", "0:v:0", "-f", "null", "-"], { encoding: "utf8", maxBuffer: 1 << 26 });
  const lines = String(r.stderr ?? "").match(/frame=\s*\d+/g) ?? [];
  return Number(lines[lines.length - 1]?.match(/\d+/)?.[0] ?? 0);
}

/** ffprobe sits beside ffmpeg; a bare "ffmpeg" on PATH means ffprobe is on PATH too. */
function ffprobeBin(ffmpeg) {
  if (ffmpeg === "ffmpeg") return "ffprobe";
  const dir = ffmpeg.replace(/[\\/][^\\/]+$/, "");
  return dir === ffmpeg ? "ffprobe" : join(dir, "ffprobe");
}

/** A cheap content hash of a file, for the manifest (so the film can cache by clip). */
export const clipHash = (/** @type {string} */ file) => createHash("sha1").update(readFileSync(file)).digest("hex").slice(0, 16);

/** Clean up a scratch folder even when the caller throws. */
export function withTemp(fn) {
  const dir = mkdtempSync(join(tmpdir(), "zupona-3d-"));
  try { return fn(dir); } finally { rmSync(dir, { recursive: true, force: true }); }
}

/** Count the PNG frames a build wrote (the builder's own report is checked against this). */
export function countFrames(/** @type {string} */ dir) {
  return readdirSync(dir).filter((f) => f.endsWith(".png")).length;
}
