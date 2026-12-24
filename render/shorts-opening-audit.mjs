/** Read-only first-second source picture checks for candidate Shorts.
 * Pixel motion and OCR density are only triage proxies, never a semantic,
 * provenance, or quality certificate. No audio decoding or external API.
 */
import { spawnSync } from "node:child_process";

const W=480,H=270,FRAME=W*H;
const round=n=>Math.round(n*10000)/10000;
/** Coarse difference hash of the center source picture, not object identity. @param {Uint8Array} frame */
export function openingFingerprint(frame){
 if(frame.length!==FRAME)return null;
 const samples=[];
 for(let y=0;y<8;y++)for(let x=0;x<9;x++){
  const left=Math.floor(24+x*432/9),right=Math.floor(24+(x+1)*432/9),top=Math.floor(27+y*203/8),bottom=Math.floor(27+(y+1)*203/8);
  let n=0,v=0;for(let j=top;j<bottom;j++)for(let i=left;i<right;i++){v+=frame[j*W+i];n++;}
  samples.push(v/n);
 }
 let hex="";for(let k=0;k<64;k+=4){let v=0;for(let j=0;j<4;j++){const bit=k+j,row=Math.floor(bit/8),col=bit%8;v=(v<<1)|Number(samples[row*9+col]>samples[row*9+col+1]);}hex+=v.toString(16);}
 return hex;
}


/** @param {Uint8Array[]} frames @param {{wordCount:number,lineCount:number,creditLike:boolean}|null} ocr */
export function classifyOpeningFrames(frames,ocr=null){
 if(frames.length<3||frames.some(f=>f.length!==FRAME))return {status:"unknown",reason:"insufficient source picture samples",motion:null,changed:null,ocrWords:ocr?.wordCount??null};
 let mean=0,sq=0,area=0;
 for(let y=27;y<230;y++)for(let x=24;x<456;x++){const v=frames[0][y*W+x];mean+=v;sq+=v*v;area++;}
 mean/=area;const sd=Math.sqrt(Math.max(0,sq/area-mean*mean));
 let maxMotion=0,maxChanged=0;
 for(let n=1;n<frames.length;n++){
  let diff=0,changed=0;
  for(let y=27;y<230;y++)for(let x=24;x<456;x++){
   const j=y*W+x,d=Math.abs(frames[n][j]-frames[n-1][j]);diff+=d;changed+=Number(d>=20);
  }
  maxMotion=Math.max(maxMotion,diff/area);maxChanged=Math.max(maxChanged,changed/area);
 }
 const metrics={fingerprint:openingFingerprint(frames[0]),motion:round(maxMotion),changed:round(maxChanged),ocrWords:ocr?.wordCount??null,mean:round(mean),deviation:round(sd)};
 if(mean<12||sd<4)return {status:"reject",reason:"opening is dark or nearly flat",...metrics};
 if(ocr&&(ocr.creditLike||ocr.wordCount>=16&&ocr.lineCount>=3))return {status:"reject",reason:"opening OCR indicates credit or dense text card",...metrics};
 if(maxMotion<.9&&maxChanged<.015)return {status:"reject",reason:"opening central picture is nearly stationary",...metrics};
 if(!ocr)return {status:"unknown",reason:"motion measured; text-card exclusion unavailable",...metrics};
 return {status:"candidate",reason:"motion and text-density proxy pass; actual event relevance unverified",...metrics};
}

/** @param {Uint8Array} frame */
function readOcr(frame){
 const pgm=Buffer.concat([Buffer.from(`P5\n${W} ${H}\n255\n`),Buffer.from(frame)]);
 const p=spawnSync("tesseract",["stdin","stdout","--psm","11","tsv"],{input:pgm,timeout:5000,maxBuffer:1000000});
 if(p.error||p.status!==0)return null;
 const rows=String(p.stdout).split(/\r?\n/).slice(1).map(s=>s.split("\t")).filter(x=>x.length>=12&&Number(x[10])>=45&&x[11].trim().length>=2);
 const text=rows.map(r=>r[11]).join(" ");
 return {wordCount:rows.length,lineCount:new Set(rows.map(r=>[r[1],r[2],r[3],r[4]].join("/"))).size,creditLike:rows.length>=6&&/\b(?:this film is dedicated|dedicated to the|produced by|presented by|copyright|all rights reserved)\b/i.test(text)};
}

/** Summarize known black/plain text intervals from the actual joined timeline.
 * Planned shot names never establish that the final pixels show the event.
 * @param {any} timeline @param {number} start
 */
export function timelineOpening(timeline,start){
 const rows=Array.isArray(timeline?.video)?timeline.video:[];
 const cover=rows.filter(v=>Number.isFinite(v?.start)&&Number.isFinite(v?.end)&&v.end>start&&v.start<start+1);
 if(!cover.length)return {available:false,plainCardSeconds:null,heldSeconds:null};
 const clipped=cover.map(v=>({start:Math.max(start,v.start),end:Math.min(start+1,v.end),plain:v.type==="black"||v.type==="card"&&!v.map&&!v.chart&&!v.graphic&&!v.split,held:Boolean(v.held)})).filter(v=>v.end>v.start).sort((a,b)=>a.start-b.start);
 let covered=0,plain=0,held=0,prev=start;
 for(const v of clipped){const a=Math.max(v.start,prev),d=Math.max(0,v.end-a);prev=Math.max(prev,v.end);covered+=d;if(v.plain)plain+=d;if(v.held)held+=d;}
 return {available:covered>=.95,plainCardSeconds:round(plain),heldSeconds:round(held)};
}

/** @param {any} timeline @param {number} start */
export function earlyRhythm(timeline,start){
 const rows=Array.isArray(timeline?.video)?timeline.video:[];
 const end=start+8, cover=rows.filter(v=>Number.isFinite(v?.start)&&Number.isFinite(v?.end)&&v.end>start&&v.start<end).sort((a,b)=>a.start-b.start);
 let covered=0,longestHeld=0,same=0,prev=start,last=null;const sources=new Set();
 for(const v of cover){
  const a=Math.max(start,prev,v.start),b=Math.min(end,v.end),duration=Math.max(0,b-a);
  if(!duration)continue;
  covered+=duration;prev=b;
  const id=v.url??(v.type==="card"?"card:"+String(v.text??""):v.id??v.type??"unknown");
  sources.add(id);
  if(v.held||v.still){same=last===id?same+duration:duration;longestHeld=Math.max(longestHeld,same);}else same=0;
  last=id;
 }
 return {available:covered>=7.9,sourceChanges:Math.max(0,sources.size-1),longestHeldSeconds:round(longestHeld),coveredSeconds:round(covered)};
}

/** @param {{film:string,start:number,ffmpeg?:string,timeline?:any}} o */
export function inspectSourceOpening(o){
 const timeline=timelineOpening(o.timeline,o.start);
 const rhythm=earlyRhythm(o.timeline,o.start);
 const p=spawnSync(o.ffmpeg??"ffmpeg",["-v","error","-ss",o.start.toFixed(3),"-i",o.film,"-t","1","-an","-sn","-dn","-vf",`fps=4,scale=${W}:${H}:force_original_aspect_ratio=decrease,pad=${W}:${H}:(ow-iw)/2:(oh-ih)/2,format=gray`,"-pix_fmt","gray","-c:v","rawvideo","-threads","1","-f","rawvideo","pipe:1"],{timeout:12000,maxBuffer:2_000_000});
 if(p.error||p.status!==0||!p.stdout||p.stdout.length%FRAME!==0)return {start:o.start,status:"unknown",reason:"source opening probe unavailable",motion:null,changed:null,ocrWords:null,timeline,rhythm};
 const frames=[];
 for(let i=0;i<p.stdout.length;i+=FRAME)frames.push(p.stdout.subarray(i,i+FRAME));
 const ocr=frames.length?readOcr(frames[Math.min(frames.length-1,1)]):null;
 const measured=classifyOpeningFrames(frames,ocr);
 if(timeline.available&&timeline.plainCardSeconds!==null&&timeline.plainCardSeconds>=.5)return {start:o.start,...measured,status:"reject",reason:"joined timeline declares majority plain card/black opening",timeline,rhythm};
 return {start:o.start,...measured,timeline,rhythm};
}
