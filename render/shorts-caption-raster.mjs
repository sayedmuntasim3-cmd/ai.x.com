/** Measure the exact ASS caption layer at phone scale. This is a real glyph
 * raster, not actual final-video contrast, reading speed, or release approval.
 * Bounded local silent render; no remote service or new audio. */
import {spawn} from "node:child_process";
import {mkdtempSync,writeFileSync,rmSync} from "node:fs";
import {tmpdir} from "node:os";
import {join} from "node:path";
import {createHash} from "node:crypto";
const WIDTH=360,HEIGHT=640,FRAME=WIDTH*HEIGHT,FPS=30;
export const PHONE_SAFE=Object.freeze({leftMin:29,rightMax:316,topMin:64,bottomMax:512});
const ts=s=>{const m=/^(\d{1,2}):([0-5]\d):([0-5]\d)\.(\d{2})$/.exec(s);return m?Number(m[1])*3600+Number(m[2])*60+Number(m[3])+Number(m[4])/100:NaN;};
/** Return exactly one actual CFR frame inside each timed Cap event. */
export function captionRasterFrames(ass,seconds){
 if(typeof ass!=="string"||ass.length>128_000||!Number.isFinite(seconds)||seconds<=0||seconds>60.5||!/^PlayResX:\s*1080\s*$/mi.test(ass)||!/^PlayResY:\s*1920\s*$/mi.test(ass))throw Error("bounded portrait ASS required");
 const rows=[];let lastEnd=0;
 for(const line of ass.split(/\r?\n/).filter(l=>l.startsWith("Dialogue:"))){
  const f=line.split(","),a=ts(f[1]),b=ts(f[2]);
  if(f.length<10||f[3]!=="Cap"||!Number.isFinite(a)||!Number.isFinite(b)||a<lastEnd-.001||b<=a||b>seconds+.02)throw Error("ambiguous caption raster event timing or style");
  let n=Math.round((a+b)/2*FPS);if(n/FPS<a||n/FPS>=b)n=Math.ceil(a*FPS-1e-7);
  if(n/FPS<a-.000001||n/FPS>=b||n>=Math.round(seconds*FPS)||rows.at(-1)?.frame===n)throw Error("caption event has no distinct video frame");
  rows.push({frame:n,start:a,end:b});lastEnd=b;
 }
 if(!rows.length||rows.length>400)throw Error("caption raster event count outside bounds");
 return rows;
}
/** Balanced expression avoids the ffmpeg parser's recursion limit. */
export function captionSelectExpression(ns){
 if(!Array.isArray(ns)||!ns.length||ns.length>400||ns.some(n=>!Number.isInteger(n)||n<0||n>1815))throw Error("invalid caption frame list");
 const f=xs=>xs.length===1?`eq(n,${xs[0]})`:`(${f(xs.slice(0,xs.length>>1))}+${f(xs.slice(xs.length>>1))})`;
 return f(ns);
}
/** One grayscale frame: locate actual glyph and outline pixels against the
 * dominant neutral gray. Ignore tiny antialias noise, not bounding geometry. */
export function captionRasterBox(data){
 if(!(data instanceof Uint8Array)||data.length!==FRAME)throw Error("caption raster frame size mismatch");
 const counts=new Uint32Array(256);for(const v of data)counts[v]++;
 let bg=0;for(let i=1;i<256;i++)if(counts[i]>counts[bg])bg=i;
 if(bg<115||bg>140||counts[bg]<FRAME*.45)throw Error("unexpected caption raster background");
 let x0=WIDTH,y0=HEIGHT,x1=-1,y1=-1;
 for(let y=0,i=0;y<HEIGHT;y++)for(let x=0;x<WIDTH;x++,i++)if(Math.abs(data[i]-bg)>28){x0=Math.min(x0,x);y0=Math.min(y0,y);x1=Math.max(x1,x);y1=Math.max(y1,y);}
 if(x1<0)return {visible:false,safe:false,bbox:null,height:null};
 return {visible:true,safe:x0>=PHONE_SAFE.leftMin&&x1<=PHONE_SAFE.rightMax&&y0>=PHONE_SAFE.topMin&&y1<=PHONE_SAFE.bottomMax,bbox:[x0,y0,x1,y1],height:y1-y0+1};
}
async function captureRaster(ffmpeg,args,cwd,rows){
 return new Promise((resolve,reject)=>{
  const p=spawn(ffmpeg,args,{cwd,stdio:["ignore","pipe","pipe"]});let pending=Buffer.alloc(0),failed=false;const records=[];
  const fail=e=>{if(failed)return;failed=true;p.kill();reject(e);};
  p.stdout.on("data",chunk=>{if(failed)return;try{pending=Buffer.concat([pending,chunk]);while(pending.length>=FRAME){if(records.length>=rows.length)throw Error("extra caption raster frame");records.push({...rows[records.length],...captionRasterBox(pending.subarray(0,FRAME))});pending=pending.subarray(FRAME);}}catch(e){fail(e);}});
  p.stderr.resume();p.on("error",fail);
  p.on("close",code=>{if(failed)return;if(code!==0||pending.length||records.length!==rows.length)reject(Error("caption raster incomplete: "+String(code)));else resolve(records);});
 });
}
/** An incomplete tool run remains unknown; a visible layout outside the safe
 * raster or a missing timed event may block a premium candidate. */
export async function probeCaptionRaster({ass,seconds,ffmpeg="ffmpeg"}={}){
 let dir;try{
  const rows=captionRasterFrames(ass,seconds);dir=mkdtempSync(join(tmpdir(),"short-caption-raster-"));writeFileSync(join(dir,"review.ass"),ass);
  const filter=`select='${captionSelectExpression(rows.map(r=>r.frame))}',subtitles=review.ass,scale=360:640:flags=area,format=gray`;
  const args=["-v","error","-threads","2","-filter_threads","2","-f","lavfi","-i",`color=c=gray:s=1080x1920:r=30:d=${seconds}`,"-vf",filter,"-fps_mode","passthrough","-an","-pix_fmt","gray","-threads","1","-c:v","rawvideo","-f","rawvideo","-"];
  const records=await captureRaster(ffmpeg,args,dir,rows),visible=records.filter(r=>r.visible),unsafe=records.filter(r=>!r.safe),bounds=visible.length?{leftmost:Math.min(...visible.map(r=>r.bbox[0])),rightmost:Math.max(...visible.map(r=>r.bbox[2])),topmost:Math.min(...visible.map(r=>r.bbox[1])),bottommost:Math.max(...visible.map(r=>r.bbox[3])),minHeight:Math.min(...visible.map(r=>r.height)),maxHeight:Math.max(...visible.map(r=>r.height))}:null;
  return {complete:true,ready:false,events:rows.length,visible:visible.length,unsafe:unsafe.length,bounds,safety:PHONE_SAFE,assSha256:createHash("sha256").update(ass).digest("hex"),unsafeExamples:unsafe.slice(0,12),basis:"Exact ASS glyph layer at one actual frame per event, rasterized 1080x1920 then area-downscaled to 360x640. Not final video contrast, reading speed, or platform UI certification."};
 }catch{return {complete:false,ready:false,reason:"bounded caption raster unavailable"};}finally{if(dir)rmSync(dir,{recursive:true,force:true});}
}
