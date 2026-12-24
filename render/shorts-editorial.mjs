/**
 * Reviewed clean-source Shorts montage. Optional narration-only path:
 * validated, already-authorized local media replaces baked long-film visual
 * pixels, never the original audio. This is not an automatic semantic or
 * rights judge; missing/rejected input fails closed, and readiness stays false.
 */
import { createHash } from "node:crypto";
import { createReadStream, existsSync, mkdirSync, realpathSync, statSync, lstatSync, writeFileSync } from "node:fs";
import { basename, join, resolve, extname, relative, isAbsolute } from "node:path";
import { run } from "./render-film.mjs";
import { wordsOf, sentences, VOICE_SHORT_LIMITS } from "../engine/src/shorts-pick.mjs";

const FPS = 30, W = 1080, H = 1920;
const F = 1/FPS;
const number = n => typeof n === "number" && Number.isFinite(n);
const clean = (s,max) => typeof s === "string" && s.trim().length > 0 && s.length <= max && !/[\u0000-\u001f\u007f]/.test(s);
const sha = s => typeof s === "string" && /^[0-9a-f]{64}$/.test(s);
const safeAsset = s => typeof s === "string" && /^[a-zA-Z0-9][a-zA-Z0-9_.-]{0,100}\.(?:jpe?g|png|webp|mp4|mov|webm)$/i.test(s) && basename(s)===s;
const sourcePage = s => { if(!clean(s,500))return false;try{const u=new URL(s);return /^https?:$/.test(u.protocol)&&!u.username&&!u.password;}catch{return false;} };
const frame = t => Math.round(t*FPS);
const within = (a,b)=>Math.abs(a-b)<=F+.004;
const asWords = s => String(s).toLowerCase().replace(/[^\p{L}\p{N}]+/gu," ").trim().split(/\s+/).filter(Boolean);
const contiguous = (needle,hay)=>needle.length>0&&hay.some((_,i)=>needle.every((w,k)=>w===hay[i+k]));
const esc = p => p.replace(/\\/g,"/").replace(/:/g,"\\:").replace(/'/g,"\\'");

async function digest(path){
 const h=createHash("sha256");
 for await (const chunk of createReadStream(path)) h.update(chunk);
 return h.digest("hex");
}

function assetPath(root,name) {
 if(!safeAsset(name))throw Error("editorial asset must be a safe local basename");
 if(lstatSync(root).isSymbolicLink()||lstatSync(join(root,name)).isSymbolicLink())throw Error("editorial media symlinks are not authorized");
 const base=realpathSync(root), p=realpathSync(join(base,name)), r=relative(base,p);
 if(!r||r.startsWith("..")||isAbsolute(r)||!statSync(p).isFile())throw Error("editorial asset outside authorized local media root");
 return p;
}

/**
 * Validate a single reviewed entry against actual source words and assets.
 * Beats use relative seconds quantized to whole frames. End and start must
 * coincide with verified sentence boundaries, not merely speech pauses in a
 * punctuated transcript. Labels and source metadata are bounded, never shell.
 */
export async function validateEditorialEntry(entry, {words,assetRoot,ffprobe="ffprobe",allowShortFixture=false}={}) {
 if(!entry||!/^short-[123]$/.test(entry.id)||!number(entry.start)||!number(entry.end)||entry.start<0||entry.end<=entry.start)throw Error("invalid editorial Short span or ID");
 const seconds=entry.end-entry.start, total=frame(seconds);
 if(!allowShortFixture&&(seconds<VOICE_SHORT_LIMITS.min||seconds>VOICE_SHORT_LIMITS.max))throw Error("editorial Short outside permitted narration length");
 if(entry.basis!=="reviewed-existing-source"||!clean(entry.topic,32)||!clean(entry.hook,64)||!Array.isArray(entry.beats)||!entry.beats.length||entry.beats.length>30)throw Error("reviewed editorial metadata required");
 if(!words||words.estimated!==false)throw Error("measured source words required for editorial montage");
 const list=wordsOf(words), sentencesIn=sentences(list);
 if(!sentencesIn.some(s=>within(s.start,entry.start))||!sentencesIn.some(s=>within(s.end,entry.end)))throw Error("editorial span is not a measured sentence boundary");
 const inside=list.filter(w=>w.end>entry.start&&w.start<entry.end);
 const intro=sentences(inside).slice(0,3).map(x=>x.text);
 if(!contiguous(asWords(entry.hook),asWords(intro.join(" ")))||asWords(entry.hook).length<3||asWords(entry.hook).length>7)throw Error("editorial hook must be 3–7 verbatim introductory words");
 if(!assetRoot||!existsSync(assetRoot))throw Error("authorized editorial media folder unavailable");
 const presentation=entry.presentation??"diagnostic-matte";
 if(!["diagnostic-matte","full-screen"].includes(presentation))throw Error("unknown editorial presentation");
 const normalized=[];
 let last=0;
 for(const [index,b] of entry.beats.entries()){
  if(!number(b.start)||!number(b.end)||b.start<0||b.end<=b.start||Math.abs(b.start-frame(b.start)/FPS)>.0011||Math.abs(b.end-frame(b.end)/FPS)>.0011)throw Error("invalid editorial beat time");
  const from=frame(b.start),to=frame(b.end);
  if(from!==last||to<=from||to>total)throw Error("editorial beat coverage has a hole, overlap or overrun");
  if(index>0&&!inside.some(w=>within(w.start,entry.start+from/FPS)))throw Error("editorial cut not anchored to a measured spoken word");
  if(!clean(b.anchor,100)||!contiguous(asWords(b.anchor),asWords(inside.filter(w=>w.start>=entry.start+from/FPS-2*F&&w.start<entry.start+to/FPS+2*F).map(w=>w.text).join(" "))))throw Error("editorial spoken anchor not found in this beat");
  if(!safeAsset(b.asset)||!sha(b.sha256)||!clean(b.sourceTitle,260)||!sourcePage(b.sourcePage)||!clean(b.credit,45)||!clean(b.licence,36)||!clean(b.label,43)||!clean(b.review,220))throw Error("editorial source provenance/review required");
  const file=assetPath(assetRoot,b.asset);
  if(await digest(file)!==b.sha256)throw Error("editorial asset digest mismatch");
  const info=JSON.parse(await run(ffprobe,["-v","error","-select_streams","v:0","-show_entries","stream=width,height,duration,nb_frames,avg_frame_rate,sample_aspect_ratio:format=duration","-of","json",file]));
  const s=info.streams?.[0],width=Number(s?.width),height=Number(s?.height);
  if(!Number.isInteger(width)||!Number.isInteger(height)||width<2||height<2||width*height>60_000_000)throw Error("editorial asset picture geometry unavailable");
  const still=/\.(?:jpe?g|png|webp)$/i.test(extname(file));
  if(still?b.kind!=="photo":!["video","graphic"].includes(b.kind))throw Error("editorial asset type mismatch");
  if(b.kind==="graphic"&&(!clean(b.graphicFact,160)||!contiguous(asWords(b.graphicFact),asWords(inside.map(w=>w.text).join(" ")))||!clean(b.graphicBasis,200)))throw Error("native graphic fact must be grounded in this narration");
  const crop=b.crop??null;
  if(crop&&(!clean(b.cropReview,180)||![crop.x,crop.y,crop.w,crop.h].every(Number.isInteger)||crop.x<0||crop.y<0||crop.w<2||crop.h<2||crop.x+crop.w>width||crop.y+crop.h>height))throw Error("manual photo crop not reviewed or outside original image");
  const sourceIn=still?0:b.sourceIn;
  if(!still){
   const d=Number(s.duration??info.format?.duration);
   if(!number(sourceIn)||sourceIn<0||!number(d)||sourceIn+(to-from)/FPS>d+.001)throw Error("editorial source video cannot cover requested beat");
  }
  if(presentation==="full-screen"){
   const ratio=(crop?crop.w:width)/(crop?crop.h:height);
   if(Math.abs(ratio-W/H)>.002)throw Error("full-screen source requires native 9:16 or exact reviewed 9:16 crop; never pad or stretch");
   if(b.kind==="graphic"&&crop)throw Error("native explanatory animation must be composed in 9:16, not cropped");
   if(crop&&!still&&(!number(b.cropSourceStart)||!number(b.cropSourceEnd)||b.cropSourceStart>sourceIn||b.cropSourceEnd<sourceIn+(to-from)/FPS))throw Error("moving crop must be reviewed across the entire selected source interval");
  }
  normalized.push({...b,file,still,crop,sourceIn,from,to,frames:to-from,width,height});
  last=to;
 }
 if(last!==total)throw Error("editorial beats do not cover entire requested picture");
 const sourceMotionFrames=normalized.reduce((n,b)=>n+(b.still?0:b.frames),0);
 const purpose=entry.purpose??"review";
 if(!["review","premium-candidate"].includes(purpose))throw Error("unknown editorial purpose");
 if(purpose==="premium-candidate"&&(presentation!=="full-screen"||sourceMotionFrames/total<.80))throw Error("premium candidate requires full-screen and at least 80% moving source or native animation; not a release verdict");
 return {id:entry.id,start:entry.start,end:entry.end,seconds,totalFrames:total,presentation,purpose,sourceMotionFrames,sourceMotionShare:sourceMotionFrames/total,topic:entry.topic,hook:entry.hook,beats:normalized,basis:"reviewed existing source assets; human relevance/rights still need release verification",ready:false};
}

/**
 * Actual media-only picture renderer. Every frame comes from a verified local
 * original source photo/video. No external retrieval, no generated audio or
 * historical action, no silent freeze to repair a short source video.
 */
export async function renderEditorialPicture(plan,{workDir,fontFile,ffmpeg="ffmpeg",ffprobe="ffprobe"}={}){
 if(!plan||plan.ready!==false||!Array.isArray(plan.beats)||!fontFile||!existsSync(fontFile))throw Error("validated editorial picture plan and font required");
 const dir=resolve(workDir);mkdirSync(dir,{recursive:true});
 const names=[];
 const textPath=(name,text)=>{const p=join(dir,name+".txt");writeFileSync(p,text);return p;};
 const title=textPath("topic",plan.topic);
 const font="fontfile='"+esc(fontFile)+"'";
 const caption=(p,size,y,color)=>"drawtext="+font+":textfile='"+esc(p)+"':expansion=none:fontsize="+size+":fontcolor="+color+":x=63:y="+y+":shadowcolor=black@0.8:shadowx=1:shadowy=1";
 for(const [i,b] of plan.beats.entries()){
  const p=join(dir,String(i).padStart(2,"0")+".mp4");
  const cropped=b.crop?"crop="+[b.crop.w,b.crop.h,b.crop.x,b.crop.y].join(":")+",":"";
  const portrait=(b.crop?b.crop.w/b.crop.h:b.width/b.height)<.9;
  const stillSize=portrait?[1740,2055]:[1950,1575]; // doubled canvas for subpixel motion
  const label=textPath(i+"-label",b.label),credit=textPath(i+"-credit",b.credit+"\n"+b.licence),type=textPath(i+"-kind",b.still?"ARCHIVE PHOTO / NOT LIVE FOOTAGE":b.kind==="graphic"?"ILLUSTRATION / NOT ACTUAL FOOTAGE":"EXISTING SOURCE VIDEO / SEE CREDIT");
  const matte="0x101317";
  let filter;
  if(plan.presentation==="full-screen"){
    // The source geometry has been explicitly verified, so this fills the portrait canvas
    // without black/blurred borders, aspect distortion or blind cropping. An archive photo
    // is not called moving footage; its still status is retained in the manifest.
    filter=cropped+"scale="+W+":"+H+":flags=lanczos,setsar=1";
    if(b.still)filter+=",tpad=stop_mode=clone:stop_duration="+(b.frames/FPS).toFixed(5)+",fps="+FPS;
    else filter+=",fps="+FPS;
    // Bottom credit and classification are deliberately separate from Cap and hook.
    if(b.kind!=="graphic")filter+=","+caption(label,29,1458,"white")+","+caption(type,25,1512,"0xE6E8EA")+","+caption(credit,23,1560,"0xE6E8EA");
  }else{
   if(b.still)filter=cropped+"scale="+stillSize.join(":")+":force_original_aspect_ratio=decrease:flags=lanczos,pad=2160:3840:(ow-iw)/2:1620-ih/2:color="+matte+",setsar=1,zoompan=z='1+0.035*on/"+Math.max(1,b.frames-1)+"':x='iw/2-iw/zoom/2':y='ih/2-ih/zoom/2':d="+b.frames+":s="+W+"x"+H+":fps="+FPS;
   else filter=cropped+"fps="+FPS+",scale=975:1050:force_original_aspect_ratio=decrease:flags=lanczos,pad="+W+":"+H+":(ow-iw)/2:810-ih/2:color="+matte+",setsar=1";
   filter+=","+caption(title,40,96,"0xD8BA83")+","+caption(label,29,1458,"white")+","+caption(type,25,1512,"0xBBC0C4")+","+caption(credit,23,1560,"0xA4A9AE");
  }
  filter+=",format=yuv420p";
  const input=b.still?["-i",b.file]:["-ss",b.sourceIn.toFixed(3),"-i",b.file];
  await run(ffmpeg,["-v","error","-y",...input,"-an","-vf",filter,"-frames:v",String(b.frames),"-c:v","libx264","-preset","veryfast","-crf","20","-pix_fmt","yuv420p","-r",String(FPS),p]);
  const info=JSON.parse(await run(ffprobe,["-v","error","-select_streams","v:0","-show_entries","stream=nb_frames,width,height","-of","json",p]));
  if(Number(info.streams?.[0]?.nb_frames)!==b.frames||info.streams[0].width!==W||info.streams[0].height!==H)throw Error("editorial picture beat has incomplete actual frame coverage");
  names.push(basename(p));
 }
 const concat=join(dir,"picture-list.txt"),out=join(dir,"editorial-picture.mp4");
 writeFileSync(concat,names.map(n=>"file '"+n+"'").join("\n")+"\n");
 await run(ffmpeg,["-v","error","-y","-f","concat","-safe","1","-i",concat,"-an","-c","copy",out]);
 const info=JSON.parse(await run(ffprobe,["-v","error","-select_streams","v:0","-show_entries","stream=nb_frames,width,height","-of","json",out]));
 if(Number(info.streams?.[0]?.nb_frames)!==plan.totalFrames)throw Error("editorial picture coverage failed after assembly");
 return out;
}
