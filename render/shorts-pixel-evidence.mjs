/**
 * Finished narration Shorts pixel evidence. Reads existing local video only:
 * neither edits nor generates media. Reuse the clip guard's signalstats,
 * held threshold, crop decision and brightness-step threshold.
 * This is a diagnostic, not an independent semantic/accessibility judge.
 */
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { pathToFileURL } from "node:url";
import { capture, HELD_DIF, heldWindow, STROBE_STEP } from "./clip-probe.mjs";
import { barCrop } from "./clip-bars.mjs";
import { parseLuma } from "../engine/src/clip-black.mjs";

export const PIXEL_PROBE = Object.freeze({ width: 180, height: 320, centerWidth: 162, centerHeight: 102, centerX: 9, centerY: 109, maxHoldSeconds: 2.5 });
/** @param {number} n */
const round = n => Math.round(n * 1000) / 1000;

/**
 * One crop box and blackframe flag from each actual ffmpeg metadata block.
 * A missing or invalid box is not a full-frame pass.
 * @param {string} text
 */
export function cropFrameRecords(text) {
  /** @type {{t:number,box:{w:number,h:number,x:number,y:number}|null,blackPct:number|null}[]} */
  const records = [];
  for (const block of String(text).split(/(?=^frame:\d+)/m)) {
    const clock = /pts_time:([\d.]+)/.exec(block);
    if (!clock) continue;
    const val = (/** @type {string} */ key) => {
      const m = new RegExp("lavfi\\.cropdetect\\." + key + "=(-?\\d+)").exec(block);
      return m ? Number(m[1]) : NaN;
    };
    const w = val("w"), h = val("h"), x = val("x"), y = val("y");
    const black = /lavfi\.blackframe\.pblack=([\d.]+)/.exec(block);
    records.push({ t: Number(clock[1]), box: [w,h,x,y].every(Number.isFinite) && w > 0 && h > 0 && x >= 0 && y >= 0
      && x + w <= PIXEL_PROBE.width && y + h <= PIXEL_PROBE.height ? { w,h,x,y } : null,
      blackPct: black ? Number(black[1]) : null });
  }
  return records;
}

/** @param {{t:number}[]} frames @param {number|null} expectedFrames */
function completeClock(frames,expectedFrames){
  return expectedFrames!==null&&Number.isInteger(expectedFrames)&&expectedFrames>0&&frames.length===expectedFrames&&frames.every((f,i)=>Number.isFinite(f.t)&&f.t>=0&&(i===0||f.t>frames[i-1].t));
}

/**
 * Group time-stamped cropdetect candidates using the existing barCrop
 * decision (same thresholds). Dark scenery and text can influence cropdetect.
 * @param {ReturnType<typeof cropFrameRecords>} frames @param {number|null} expectedFrames
 */
export function edgeEvidence(frames, expectedFrames) {
  const valid = frames.filter(f => f.box !== null);
  const measured = valid.map(f => ({t:f.t,...barCrop(f.box,PIXEL_PROBE.width,PIXEL_PROBE.height)}));
  const flagged = measured.filter(f=>f.action!=="keep");
  const complete = completeClock(frames,expectedFrames);
  return { decodedRecords:frames.length, expectedFrames, validBoxes:valid.length,
    boxCoverageComplete:complete && valid.length === frames.length,
    flaggedFrames:flagged.length, firstFlagAt:flagged[0]?.t ?? null,
    lowestContentShare:measured.length ? Math.min(...measured.map(f=>f.share)) : null,
    nearBlackFlags:frames.filter(f=>f.blackPct !== null && f.blackPct >= 98).length,
    nearBlackFrames:complete ? frames.filter(f=>f.blackPct !== null && f.blackPct >= 98).length : null,
    firstNearBlackAt:frames.find(f=>f.blackPct !== null && f.blackPct>=98)?.t ?? null,
    basis:"180x320 every decoded frame; cropdetect candidate, not proof of black bars/subject size" };
}

/**
 * Repeated large opposing luma jumps within one second are review flags;
 * normal scene cuts can also trigger them. Not a photosensitivity test.
 * @param {{t:number,luma:number}[]} frames @param {number|null} expectedFrames
 */
export function flashEvidence(frames,expectedFrames) {
  const complete = frames.length>1&&completeClock(frames,expectedFrames)&&frames.every(f=>Number.isFinite(f.luma));
  /** @type {{at:number,step:number}[]} */
  const jumps=[];
  for(let i=1;i<frames.length;i++){
    const step=frames[i].luma-frames[i-1].luma;
    if(Number.isFinite(step)&&Math.abs(step)>=STROBE_STEP)jumps.push({at:frames[i].t,step:round(step)});
  }
  /** @type {{start:number,end:number,changes:number}[]} */
  const windows=[];
  for(let i=0;i<jumps.length;i++){
    let alternating=1, last=jumps[i];
    for(let j=i+1;j<jumps.length&&jumps[j].at-jumps[i].at<=1;j++){
      if(Math.sign(jumps[j].step)!==Math.sign(last.step)){alternating++;last=jumps[j];}
    }
    if(alternating>=3&&(!windows.length||jumps[i].at>windows[windows.length-1].end)){
      windows.push({start:round(jumps[i].at),end:round(last.at),changes:alternating});
    }
  }
  return {frames:frames.length, complete, threshold:STROBE_STEP, largeTransitions:jumps.length,
    repeatReviewWindows:windows, largestStep:frames.length<2||!frames.every(f=>Number.isFinite(f.luma))?null:round(Math.max(...frames.slice(1).map((f,i)=>Math.abs(f.luma-frames[i].luma)))),
    basis:"whole-frame average luma, repeated opposing transitions; review only, no flash safety clearance"};
}

/**
 * Low-change central band spans over 2.5 s. Reuse the clip guard's HELD_DIF
 * and heldWindow instead of inventing a motion score. The center crop helps
 * avoid animated hook/caption overlays but cannot exclude every graphic.
 * @param {{t:number,luma:number,dif?:number}[]} frames @param {number|null} fps
 * @param {number|null} expectedFrames
 */
export function centerHoldEvidence(frames,fps,expectedFrames){
  const complete=frames.length>1&&completeClock(frames,expectedFrames)&&fps!==null&&fps>0&&frames.slice(1).every((f,i)=>typeof f.dif==="number"&&Number.isFinite(f.dif)&&f.t-frames[i].t<=2/fps);
  if(fps===null||!(fps>0))return {frames:frames.length,complete:false,spans:[],openingChangedFrames:null,basis:"frame cadence unknown"};
  /** @type {{start:number,end:number,seconds:number}[]} */
  const spans=[];
  let start=-1,last=-1;
  const close=()=>{
    if(start>=0&&last-start>PIXEL_PROBE.maxHoldSeconds&&heldWindow(frames,start,last-start+0.001))
      spans.push({start:round(start),end:round(last),seconds:round(last-start)});
    start=-1;last=-1;
  };
  for(let i=1;i<frames.length;i++){
    const f=frames[i],p=frames[i-1];
    if(f.t>p.t&&f.t-p.t<=2/fps&&typeof f.dif==="number"&&Number.isFinite(f.dif)&&f.dif<HELD_DIF){
      if(start<0)start=p.t;
      last=f.t;
    }else close();
  }
  close();
  const first=frames.filter(f=>f.t<1).slice(1);
  return {frames:frames.length,complete,spans,openingChangedFrames:first.length&&first.every(f=>Number.isFinite(f.dif))?first.filter(f=>Number(f.dif)>=HELD_DIF).length:null,
    openingComparedFrames:first.length,basis:"90% width × 32% height central-band YDIF; low motion proxy, not footage or speech meaning"};
}

/** @param {unknown} v */
function positive(v){const n=Number(v);return Number.isFinite(n)&&n>0?n:null;}
/** @param {unknown} v */
function rate(v){const [a,b]=String(v??"").split("/").map(Number);return positive(a/b);}

/** @typedef {(bin:string,args:string[])=>Promise<{stdout:string,stderr:string}>} Exec */
/** @param {{file:string,ffmpeg?:string,ffprobe?:string,exec?:Exec}} o */
export async function probeShortPixels(o){
  const exec=o.exec??capture,ffmpeg=o.ffmpeg??"ffmpeg",ffprobe=o.ffprobe??"ffprobe";
  const fail=(/** @type {string} */ reason)=>({ready:false,measurements:null,reason});
  try{
    const {stdout}=await exec(ffprobe,["-v","error","-select_streams","v:0","-show_entries","stream=width,height,nb_frames,avg_frame_rate:format=duration","-of","json",o.file]);
    const p=JSON.parse(stdout),v=p.streams?.[0],seconds=positive(p.format?.duration);
    if(!v||seconds===null||v.width!==1080||v.height!==1920||seconds>60.5)return fail("not a measurable local 1080x1920 Short <=60.5s");
    const expectedFrames=positive(v.nb_frames),fps=rate(v.avg_frame_rate);
    const read=(/** @type {string} */ filter)=>exec(ffmpeg,["-hide_banner","-nostats","-v","error","-i",o.file,"-an","-vf",filter,"-f","null","-"]);
    const whole=await read("scale=180:320,cropdetect=limit=24:round=2:reset=1:skip=0,blackframe=amount=98:threshold=32,signalstats,metadata=print:file=-");
    const center=await read("scale=180:320,crop=162:102:9:109,signalstats,metadata=print:file=-");
    const boxes=cropFrameRecords(whole.stdout),luma=parseLuma(whole.stdout),band=parseLuma(center.stdout);
    return {ready:false,reason:"pixel diagnostics only; semantic/phone/flash safety and benchmark judge pending",seconds,fps,expectedFrames,
      measurements:{edges:edgeEvidence(boxes,expectedFrames),flash:flashEvidence(luma,expectedFrames),centerMotion:centerHoldEvidence(band,fps,expectedFrames)}};
  }catch{return fail("pixel measurement unavailable");}
}

/**
 * Declared Cap style margins, not actual rendered glyph positions. Separate
 * from the existing ASR/ASS word audit. At 360px width use the script raster
 * as the nominal scale; font rendering and per-event overrides can differ.
 * @param {string|null} ass
 */
export function captionStyleEvidence(ass){
  if(typeof ass!=="string")return null;
  const width=positive(/^PlayResX:\s*(\d+)\s*$/mi.exec(ass)?.[1]),height=positive(/^PlayResY:\s*(\d+)\s*$/mi.exec(ass)?.[1]);
  const section=/^\[V4\+ Styles\]\s*\r?\n([\s\S]*?)(?=^\[|(?![\s\S]))/m.exec(ass)?.[1];
  if(!width||!height||!section)return null;
  const format=/^Format:\s*([^\r\n]+)/mi.exec(section)?.[1]?.split(",").map(x=>x.trim().toLowerCase());
  const style=/^Style:\s*(Cap,[^\r\n]+)/mi.exec(section)?.[1]?.split(",");
  if(!format||!style||format.length!==style.length)return null;
  const fields=Object.fromEntries(format.map((key,i)=>[key,style[i]]));
  const right=Number(fields.marginr), bottom=Number(fields.marginv),font=positive(fields.fontsize);
  if(!Number.isFinite(right)||!Number.isFinite(bottom)||right<0||bottom<0||font===null)return null;
  return {scriptWidth:width,scriptHeight:height,declaredRightShare:round(right/width),declaredBottomShare:round(bottom/height),
    nominalFontPx360:round(font*360/width),declaredRightMeets12Pct:right/width>=.12,declaredBottomMeets20Pct:bottom/height>=.2,
    basis:"ASS Cap style declaration only; actual glyph geometry, overrides and readability unmeasured"};
}

/** Reads preserved narration Shorts without modifying any film or Short. @param {string} dir */
export async function auditShortPixels(dir){
  const report=JSON.parse(readFileSync(join(dir,"shorts.json"),"utf8"));
  if(report.kind!=="narration")throw new Error("Narration Shorts only");
  /** @type {any[]} */const items=[];
  for(const row of report.shorts??[]){
    if(!/^short-\d+$/.test(row.id))throw new Error("Invalid Short ID");
    if(row.failed){items.push({id:row.id,ready:false,reason:"render failed"});continue;}
    let ass=null;
    try{ass=readFileSync(join(dir,row.id+".ass"),"utf8");}catch{/* unknown */}
    items.push({id:row.id,...await probeShortPixels({file:join(dir,row.id+".mp4")}),captionStyle:captionStyleEvidence(ass)});
  }
  return items;
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){
  if(!process.argv[2]){console.error("Usage: node render/shorts-pixel-evidence.mjs <shorts-dir>");process.exitCode=2;}
  else try{console.log(JSON.stringify(await auditShortPixels(process.argv[2]),null,2));}
  catch(error){console.error(String(error));process.exitCode=1;}
}
