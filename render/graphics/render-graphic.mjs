import { hydraulicView } from "./hydraulic-view.mjs";
import { mkdtemp,rm,writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { promisify } from "node:util";
// Renders one Zupona template to video, frame-exact: Playwright opens the template page, seeks it to each
// frame's time and photographs it; the frames go straight into ffmpeg. Opaque templates become H.264 MP4;
// alpha ones (a lower third over footage) become ProRes 4444 .mov with a real alpha channel.
// Playwright is optional: when it is missing, graphicsAvailable() is false and the film keeps its ffmpeg cards.
import { execFile, spawn } from "node:child_process";
import { randomBytes } from "node:crypto";
import { existsSync, renameSync, rmSync, statSync } from "node:fs";
import { extname } from "node:path";
import { createRequire } from "node:module";
import { TEMPLATES } from "./templates.mjs";
import { MOTION_TEMPLATES,TONE } from "./motion-kit.mjs";

const require = createRequire(import.meta.url);

/** @returns {any} the playwright module, or null when it is not installed. */
export function loadPlaywright() {
  try { return require("playwright"); } catch { return null; }
}

export function graphicsAvailable() {
  return Boolean(loadPlaywright());
}

/**
 * @param {{ template: import("./templates.mjs").TemplateName, data: any, out: string, width?: number, height?: number, bar?: number, fps?: number,
 *   seconds?: number, frames?: number, alpha?: boolean, ffmpeg?: string, browser?: any, scale?: number, timeoutMs?: number, png?: boolean }} o
 * @returns {Promise<{ out: string, frames: number, alpha: boolean }>}
 */
export async function renderGraphic(o) {
  const tpl = /** @type {any} */ (TEMPLATES)[o.template] ?? /** @type {any} */ (MOTION_TEMPLATES)[o.template];
  if (!tpl) throw new Error(`unknown graphic template: ${o.template}`);
  const width = o.width ?? 1920, height = o.height ?? 1080, fps = o.fps ?? 30;
  const frames = o.frames ?? Math.round((o.seconds ?? tpl.seconds) * fps);
  const seconds = frames / fps;
  const alpha = o.alpha ?? o.template === "lowerThird";
  // Native vector decoding avoids a browser screenshot per frame on long
  // films. Both routes seek the same drawing. Missing librsvg falls back to
  // the ordinary Playwright path, including the existing packet checks.
  if(o.template==="mechanism" && o.data?.sectionView && !alpha && !o.png && !o.scale){
    const dir=await mkdtemp(join(tmpdir(),"section-"));
    try{
      for(let i=0;i<frames;i++){
        const svg=hydraulicView(o.data,i/fps,seconds,width,height,TONE);
        await writeFile(join(dir,i+".svg"),svg);
      }
      await promisify(execFile)(o.ffmpeg??"ffmpeg",["-v","error","-y","-framerate",String(fps),
        "-i",join(dir,"%d.svg"),"-frames:v",String(frames),"-c:v","libx264","-preset","veryfast",
        "-crf","16","-pix_fmt","yuv420p","-movflags","+faststart",o.out],
        {timeout:o.timeoutMs??60000+frames*2000});
      return {out:o.out,frames,alpha};
    }catch(error){
      if(error.killed||!loadPlaywright()&&!o.browser)throw error;
    }finally{await rm(dir,{recursive:true,force:true})}
  }
  const html = /** @type {(d: any, f: any, a?: boolean) => string} */ (tpl.html)(o.data, { width, height, fps, seconds, bar: o.bar ?? 0 }, alpha);
  const pw = o.browser ? null : loadPlaywright();
  if (!o.browser && !pw) throw new Error("playwright is not installed: graphics cannot be drawn");
  const browser = o.browser ?? (await pw.chromium.launch());
  const enc = alpha
    ? ["-c:v", "prores_ks", "-profile:v", "4444", "-pix_fmt", "yuva444p10le", "-vendor", "apl0"]
    : ["-c:v", "libx264", "-preset", "medium", "-crf", "16", "-pix_fmt", "yuv420p", "-movflags", "+faststart"];
  // PNG frames for alpha, and for the second try of an opaque graphic whose JPEG frames did not make a playable file.
  const png = alpha || o.png === true;
  const ff = spawn(o.ffmpeg ?? "ffmpeg", ["-v", "error", "-y", "-f", "image2pipe", "-framerate", String(fps), "-c:v", png ? "png" : "mjpeg", "-i", "-", "-frames:v", String(frames), "-r", String(fps), ...enc, o.out], { stdio: ["pipe", "ignore", "pipe"] });
  let err = "";
  ff.stderr.on("data", (b) => { err += b; });
  // ffmpeg that exits early closes its stdin: the write error is reported through `done`, never thrown unhandled.
  ff.stdin.on("error", () => {});
  let exited = false;
  const done = new Promise((res, rej) => { ff.on("error", rej); ff.on("close", (c) => { exited = true; if (c === 0) res(null); else rej(new Error(`ffmpeg graphic encode failed: ${err.slice(-400)}`)); }); });
  done.catch(() => {});
  // Every wait is bounded: a wedged browser page or an ffmpeg that stopped reading fails this graphic
  // (the render falls back to the ffmpeg card) instead of hanging the whole film.
  const deadline = Date.now() + (o.timeoutMs ?? 60_000 + frames * 2_000);
  /** @template T @param {Promise<T>} p @param {string} what @returns {Promise<T>} */
  const bounded = (p, what) => {
    /** @type {any} */ let timer;
    const left = Math.max(1, deadline - Date.now());
    const late = new Promise((_, rej) => { timer = setTimeout(() => rej(new Error(`graphic ${o.template}: ${what} did not finish in time`)), left); });
    return /** @type {Promise<T>} */ (Promise.race([p, late]).finally(() => clearTimeout(timer)));
  };
  const ctx = await bounded(browser.newContext({ viewport: { width, height }, deviceScaleFactor: o.scale ?? 1 }), "the browser context");
  try {
    const p = await ctx.newPage();
    await bounded(p.setContent(html, { waitUntil: "load" }), "the page");
    await bounded(p.evaluate(() => document.fonts.ready), "the fonts");
    for (let i = 0; i < frames; i += 1) {
      await bounded(p.evaluate((t) => /** @type {any} */ (window).__seek(t), i / fps), `frame ${i}`);
      const shot = await bounded(p.screenshot(alpha ? { type: "png", omitBackground: true } : png ? { type: "png" } : { type: "jpeg", quality: 94 }), `frame ${i}`);
      if (exited) break;
      // Wait for the pipe to drain, or for ffmpeg to end: a drain that never comes must not hang.
      if (!ff.stdin.write(shot)) await bounded(new Promise((resolve) => {
        const resume = () => {
          ff.stdin.off("drain", resume);
          ff.off("close", resume);
          resolve(null);
        };
        ff.stdin.once("drain", resume);
        ff.once("close", resume);
      }), `frame ${i} to ffmpeg`);
    }
  } catch (error) {
    if (!exited) ff.kill("SIGKILL");
    throw error;
  } finally {
    ff.stdin.end();
    // Closing a wedged context or browser is bounded too; a close that fails changes nothing for this graphic.
    await bounded(ctx.close(), "closing the page").catch(() => {});
    if (!o.browser) await bounded(browser.close(), "closing the browser").catch(() => {});
  }
  await bounded(done, "ffmpeg");
  return { out: o.out, frames, alpha };
}

// CLI: node render/graphics/render-graphic.mjs <template> '<json data>' out.mp4 [seconds]
if (import.meta.url === `file://${process.argv[1]}`) {
  const [, , template, data, out, secs] = process.argv;
  renderGraphic({ template: /** @type {any} */ (template), data: JSON.parse(data), out, seconds: secs ? Number(secs) : undefined })
    .then((r) => console.log(JSON.stringify(r)))
    .catch((e) => { console.error(e.message); process.exit(1); });
}

/** One render per finished file at a time: two shots with the same graphic share one render. @type {Map<string, Promise<string>>} */
const inFlight = new Map();

// A title fading in does not prove that the equipment moved. Each timed
// diagram opts in with the horizontal bounds of its mechanism on a 160x90 grid.
/** @param {string} template */
export function checksMotion(template) {
  return Boolean(/** @type {any} */ (MOTION_TEMPLATES)[template]?.motionBounds);
}

/** @param {string} file @param {Parameters<typeof renderGraphic>[0] & {ffprobe?:string}} o */
export async function verifyDiagramMotion(file,o) {
  const tpl=/** @type {any} */ (MOTION_TEMPLATES)[o.template];
  if (!tpl?.motionBounds) return;
  // A split trend can legitimately hold before or after its action in this chunk.
  if (o.template==="trend" && (o.data?.offset>0 || o.data?.span>(o.frames??0)/(o.fps??30)+.01)) {
    if (!await playable(file, o.ffprobe, o.frames)) throw Error("incomplete split trend");
    return;
  }
  const [left,right]=tpl.motionBounds;
  const fps=o.fps??30, frames=o.frames??Math.round((o.seconds??tpl.seconds)*fps);
  const start=Math.floor((o.data?.actionAt??1)*fps);
  if (!Number.isSafeInteger(start) || start<0 || start>=frames-1) throw Error("action outside drawing");
  const stride=160*90*4;
  const {stdout}=await promisify(execFile)(o.ffmpeg??"ffmpeg",[
    "-v","error","-xerror","-threads","2","-i",file,"-map","0:v:0",
    "-vf","scale=160:90:flags=area,format=rgba","-vsync","0","-frames:v",String(frames+1),
    "-f","rawvideo","-"
  ],{encoding:"buffer",timeout:30000,maxBuffer:stride*(frames+2)});
  if(stdout.length!==stride*frames) throw Error("incomplete decoded drawing");
  // Compare visible ink after premultiplication, ignoring hidden RGB and
  // compression noise. Allow an intentional hold before and after the action.
  const prior=new Uint8Array(160*90);
  let steps=0;
  for(let f=start;f<frames;f++){
    let visible=0,changed=0;
    for(let y=16;y<74;y++)for(let x=left;x<right;x++){
      const pixel=y*160+x,i=f*stride+pixel*4;
      const value=Math.round((stdout[i]+2*stdout[i+1]+stdout[i+2])*stdout[i+3]/1020);
      if(value>74)visible++;
      if(Math.abs(value-prior[pixel])>16)changed++;
      prior[pixel]=value;
    }
    if(visible<6) throw Error("empty drawing at frame "+f);
    if(f>start && changed>=5)steps++;
  }
  if(steps<Math.min(3,frames-start-1)) throw Error("frozen drawing after action cue");
}

/**
 * Render a graphic to `file` safely: into a temp file of its own, checked with ffprobe (a video stream
 * with frames), and renamed only then. On any failure the temp file is deleted and the error thrown,
 * so a cut-off or killed render never leaves a half-written graphic under the final name.
 * @param {Parameters<typeof renderGraphic>[0] & { file: string, ffprobe?: string }} o
 * @param {{ render?: typeof renderGraphic, probe?: (file: string) => Promise<boolean> }} [deps]
 * @returns {Promise<string>} the finished file
 */
export function renderGraphicFile(o, deps = {}) {
  if (!checksMotion(o.template) && existsSync(o.file)) return Promise.resolve(o.file);
  const running = inFlight.get(o.file);
  if (running) return running;
  const job = (async () => {
    const tmp = `${o.file}.${process.pid}-${randomBytes(4).toString("hex")}.part${extname(o.file) || ".mp4"}`; // the container follows the file name: a ProRes alpha graphic is a .mov
    const probe = deps.probe ?? ((/** @type {string} */ f) => playable(f, o.ffprobe, o.frames));
    // Two tries: the second sends PNG frames (lossless, no JPEG decoder in the way) and says what the first one left.
    // Every CI part of the Hyatt film (477c6f27) lost its first callout this way and, with it, every designed card.
    /** @type {string[]} */
    const why = [];
    try {
      if (existsSync(o.file)) {
        try {
          await verifyDiagramMotion(o.file,o);
          return o.file;
        } catch { /* Replace a damaged cache entry only after verification. */ }
      }
      for (const png of [false, true]) {
        try {
          await (deps.render ?? renderGraphic)({ ...o, out: tmp, ...(png ? { png: true } : {}) });
          if (await probe(tmp)) {
            await verifyDiagramMotion(tmp,o);
            renameSync(tmp, o.file);
            return o.file;
          }
          why.push(`${png ? "png" : "jpeg"} frames: not playable (${existsSync(tmp) ? statSync(tmp).size : 0} bytes)`);
        } catch (error) {
          const m = error instanceof Error ? error.message : String(error);
          // A wedged page or a hung encoder is not helped by a second try; it fails at once.
          if (/did not finish in time/.test(m)) throw error;
          why.push(`${png ? "png" : "jpeg"} frames: ${m.slice(0, 200)}`);
        }
        rmSync(tmp, { force: true });
      }
      throw new Error(`graphic ${o.template}: the encoded file is not a playable video (${why.join("; ")})`);
    } catch (error) {
      rmSync(tmp, { force: true });
      throw error;
    } finally {
      inFlight.delete(o.file);
    }
  })();
  inFlight.set(o.file, job);
  return job;
}

/** A partial graphic can be playable but still cut off the last step. @param {string} file @param {string} [ffprobe] @param {number} [frames] @returns {Promise<boolean>} */
function playable(file, ffprobe = "ffprobe", frames) {
  return new Promise((res) => {
    const p = spawn(ffprobe, ["-v", "error", "-select_streams", "v:0", "-count_packets", "-show_entries", "stream=nb_read_packets", "-of", "csv=p=0", file], { stdio: ["ignore", "pipe", "ignore"] });
    let out = "";
    p.stdout.on("data", (b) => { out += b; });
    const timer = setTimeout(() => p.kill("SIGKILL"), 30_000);
    p.on("error", () => { clearTimeout(timer); res(false); });
    p.on("close", (c) => { clearTimeout(timer); res(c === 0 && Number(out.trim()) > 0 && (frames === undefined || Number(out.trim()) === frames)); });
  });
}
