/**
 * Reviewed clean-source Shorts montage. Optional narration-only path:
 * validated, already-authorized local media replaces baked long-film visual
 * pixels, never the original audio. This is not an automatic semantic or
 * rights judge; missing/rejected input fails closed, and readiness stays false.
 */
import { createHash } from "node:crypto";
import { createReadStream, existsSync, mkdirSync, realpathSync, statSync, lstatSync, writeFileSync, readFileSync } from "node:fs";
import { basename, join, resolve, extname, relative, isAbsolute } from "node:path";
import { run } from "./render-film.mjs";
import {capture,HELD_DIF} from "./clip-probe.mjs";
import {parseLuma} from "../engine/src/clip-black.mjs";
import {centerHoldEvidence} from "./shorts-pixel-evidence.mjs";
import {verifiedNativeMotion} from "./shorts-native-graphics.mjs";
import {shortStoryAnalysis} from "../engine/src/story-packaging.mjs";
import {validateShortPackaging} from "../engine/src/shorts-packaging.mjs";
import { wordsOf, sentences, shortHook, VOICE_SHORT_LIMITS } from "../engine/src/shorts-pick.mjs";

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

/** A licence string is not evidence of worldwide commercial rights. The
 * declared review remains a prerequisite, not an independently certified right. */
export function assessShortVisualRights(beats){
 if(!Array.isArray(beats)||!beats.length)return {total:0,declaredCommercial:0,blocked:0,unreviewed:0,ready:false};
 const statuses=beats.map(b=>{const r=b?.rightsReview;
  if(!r)return /\b(?:pending|review only|unknown|unverified|no commercial)\b/i.test(String(b?.licence??""))?"blocked":"unreviewed";
  if(r.status!=="declared-commercial"||r.reviewed!==true||r.territory!=="worldwide"||! ["public-domain","commercial-license","owner-authorized","original-native"].includes(r.basis)||!clean(r.evidence,300)||!sourcePage(r.sourcePage)||r.sourcePage!==b.sourcePage||!sha(r.assetSha256)||r.assetSha256!==b.sha256||/\b(?:pending|review only|unknown|unverified|no commercial)\b/i.test(String(b.licence??"")))return "blocked";
  return "declared-commercial";
 });
 return {total:statuses.length,declaredCommercial:statuses.filter(x=>x==="declared-commercial").length,blocked:statuses.filter(x=>x==="blocked").length,unreviewed:statuses.filter(x=>x==="unreviewed").length,ready:false,basis:"declared source-specific commercial rights evidence; independent legal and publication review pending"};
}
/** An encoded video may be a still, a camera pan, or a real moving subject.
 * Require exact declared independent-action intervals AND actual decoded
 * non-static evidence before crediting their duration. The pixel proxy still
 * cannot independently prove the subject/action or footage authenticity. */
export async function assessReviewedSourceMotion(b,{file,crop,sourceIn,seconds,ffmpeg="ffmpeg"}){
 const r=b?.motionReview,unknown=reason=>({share:0,status:"uncredited",reason});
 if(!r||r.status!=="independent-action-reviewed"||r.reviewed!==true||r.assetSha256!==b.sha256||r.sourcePage!==b.sourcePage||!clean(r.review,200)||!Array.isArray(r.intervals)||!r.intervals.length||r.intervals.length>12)return unknown("No exact reviewed independent subject-action intervals");
 let previous=sourceIn;for(const v of r.intervals){if(!number(v.start)||!number(v.end)||v.start<sourceIn-.001||v.start<previous-.001||v.end<=v.start||v.end>sourceIn+seconds+.001||v.end-v.start<.3||!clean(v.action,160))return unknown("Motion intervals overlap, exceed the selected source or lack an action review");previous=v.end;}
 const evidence=[];let credited=0;
 for(const v of r.intervals){
  try{const duration=v.end-v.start,filter=(crop?`crop=${crop.w}:${crop.h}:${crop.x}:${crop.y},`:"")+"fps=10,scale=180:320,crop=162:102:9:109,signalstats,metadata=print:file=-";const {stdout}=await capture(ffmpeg,["-v","error","-threads","2","-filter_threads","2","-ss",String(v.start),"-i",file,"-t",String(duration),"-an","-vf",filter,"-f","null","-"]);const frames=parseLuma(stdout),expected=Math.round(duration*10),holds=centerHoldEvidence(frames,10,frames.length),changed=frames.slice(1).filter(f=>number(f.dif)&&f.dif>=HELD_DIF).length;
   const ok=holds.complete&&Math.abs(expected-frames.length)<=1&&changed>0&&holds.spans.length===0;if(ok)credited+=duration;evidence.push({start:v.start,end:v.end,frames:frames.length,changed,credited:ok});
  }catch{evidence.push({start:v.start,end:v.end,credited:false});}
 }
 return {share:Math.min(1,credited/seconds),status:credited>0?"declared-action-with-decoded-change":"uncredited",intervals:evidence,basis:"explicit reviewed independent action plus actual center-band pixel change; not independent semantic verification"};
}
/**
 * Validate a single reviewed entry against actual source words and assets.
 * Beats use relative seconds quantized to whole frames. End and start must
 * coincide with verified sentence boundaries, not merely speech pauses in a
 * punctuated transcript. Labels and source metadata are bounded, never shell.
 */
export async function validateEditorialEntry(entry, {words,assetRoot,ffprobe="ffprobe",ffmpeg="ffmpeg",allowShortFixture=false}={}) {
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
  const info=JSON.parse(await run(ffprobe,["-v","error","-select_streams","v:0","-show_entries","stream=codec_name,pix_fmt,width,height,duration,nb_frames,avg_frame_rate,sample_aspect_ratio:format=duration","-of","json",file]));
  const s=info.streams?.[0],width=Number(s?.width),height=Number(s?.height);
  if(!Number.isInteger(width)||!Number.isInteger(height)||width<2||height<2||width*height>60_000_000)throw Error("editorial asset picture geometry unavailable");
  const still=/\.(?:jpe?g|png|webp)$/i.test(extname(file));
  if(still?!["photo","illustration","document"].includes(b.kind):!["video","graphic"].includes(b.kind))throw Error("editorial asset type mismatch");
  if(b.kind==="illustration"&&(!["original-illustration","generated-illustration"].includes(b.assetOrigin)||!clean(b.illustrationFact,160)||!contiguous(asWords(b.illustrationFact),asWords(inside.filter(w=>w.start>=entry.start+from/FPS-2*F&&w.start<entry.start+to/FPS+2*F).map(w=>w.text).join(" ")))||!clean(b.illustrationBasis,200)))throw Error("illustration must be identified as original, source-grounded and explicitly reviewed");
  if(b.kind==="photo"&&b.assetOrigin&&b.assetOrigin!=="archival-photo")throw Error("non-photographic asset cannot be labeled archival photo");
  if(b.kind==="document"&&(b.assetOrigin!=="archival-document"||!clean(b.documentFact,160)||!contiguous(asWords(b.documentFact),asWords(inside.filter(w=>w.start>=entry.start+from/FPS-2*F&&w.start<entry.start+to/FPS+2*F).map(w=>w.text).join(" ")))||!clean(b.documentExcerpt,300)||!clean(b.documentBasis,200)))throw Error("archival document requires reviewed excerpt, spoken fact and scan provenance");
  if(b.cameraReview&&(!still||!clean(b.cameraReview.note,180)||!number(b.cameraReview.zoom)||b.cameraReview.zoom<.02||b.cameraReview.zoom>.12))throw Error("reviewed camera move on still asset invalid");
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
  const directNative=presentation==="full-screen"&&b.kind==="graphic"&&!crop&&sourceIn===0&&width===W&&height===H&&String(s.avg_frame_rate)==="30/1"&&Number(s.nb_frames)===to-from&&s.codec_name==="h264"&&s.pix_fmt==="yuv420p"&&(s.sample_aspect_ratio==="1:1"||s.sample_aspect_ratio==="N/A"||s.sample_aspect_ratio===undefined)&&b.generatedNative;
  const sourceMotion=b.kind==="video"?await assessReviewedSourceMotion(b,{file,crop,sourceIn,seconds:(to-from)/FPS,ffmpeg}):null;
  let motionShare=sourceMotion?.share??0;
  if(b.kind==="graphic"&&b.generatedNative&&verifiedNativeMotion(b)===b.generatedNative.meaningfulMotionShare&&number(b.generatedNative.meaningfulMotionShare)&&b.generatedNative.meaningfulMotionShare>=0&&b.generatedNative.meaningfulMotionShare<=1){
    try{
      const receipt=file+".verified.json";
      if(!lstatSync(receipt).isSymbolicLink()&&statSync(receipt).isFile()){
        const r=JSON.parse(readFileSync(receipt,"utf8"));
        if(r.key===b.generatedNative.key&&r.sha256===b.sha256&&r.meaningfulMotionShare===b.generatedNative.meaningfulMotionShare)motionShare=r.meaningfulMotionShare;
      }
    }catch{/* unverified manually supplied graphic earns no native motion credit */}
  }
  normalized.push({...b,file,still,crop,sourceIn,from,to,frames:to-from,width,height,directNative:Boolean(directNative),motionShare,sourceMotion});

  last=to;
 }
 if(last!==total)throw Error("editorial beats do not cover entire requested picture");
 const sourceMotionFrames=normalized.reduce((n,b)=>n+b.frames*b.motionShare,0);
 const purpose=entry.purpose??"review";
 if(!["review","premium-candidate"].includes(purpose))throw Error("unknown editorial purpose");
 if(purpose==="premium-candidate"&&(presentation!=="full-screen"||sourceMotionFrames/total<.80))throw Error("premium candidate requires full-screen and at least 80% moving source or native animation; not a release verdict");
 const rights=assessShortVisualRights(normalized);
 if(purpose==="premium-candidate"&&rights.declaredCommercial!==rights.total)throw Error("premium candidate requires declared worldwide commercial rights for every source asset; not independent legal clearance");
 const first=normalized[0];
 const packaging=entry.packaging?validateShortPackaging(entry.packaging,{topic:entry.topic,start:entry.start,end:entry.end,rawWords:words,beats:normalized}):null;
 const embeddedHook=Boolean(first?.kind==="graphic"&&first.generatedNative?.heading&&first.nativeGraphic?.heading===first.generatedNative.heading&&asWords(first.generatedNative.heading).join(" ")===asWords(entry.hook).join(" "));
 return {id:entry.id,start:entry.start,end:entry.end,seconds,totalFrames:total,presentation,purpose,sourceMotionFrames,sourceMotionShare:sourceMotionFrames/total,topic:entry.topic,hook:entry.hook,embeddedHook,rights,packaging,beats:normalized,basis:"reviewed existing source assets; human relevance/rights still need release verification",ready:false};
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
 const caption=(p,size,y,color,background=false)=>"drawtext="+font+":textfile='"+esc(p)+"':expansion=none:fontsize="+size+":fontcolor="+color+":x=63:y="+y+":shadowcolor=black@0.8:shadowx=1:shadowy=1"+(background?":box=1:boxcolor=black@0.62:boxborderw=7":"");
 for(const [i,b] of plan.beats.entries()){
  const p=join(dir,String(i).padStart(2,"0")+".mp4");
  const cropped=b.crop?"crop="+[b.crop.w,b.crop.h,b.crop.x,b.crop.y].join(":")+",":"";
  const portrait=(b.crop?b.crop.w/b.crop.h:b.width/b.height)<.9;
  const stillSize=portrait?[1740,2055]:[1950,1575]; // doubled canvas for subpixel motion
  const label=textPath(i+"-label",b.label),credit=textPath(i+"-credit",b.credit+"\n"+b.licence),shortCredit=textPath(i+"-short-credit",b.credit+(/^CC[- ]?BY/i.test(b.licence)?" · "+b.licence:"")),archiveLabel=textPath(i+"-archive-label",(b.kind==="photo"?"ARCHIVE PHOTO · ":"")+b.label.replace(/(?:^ARCHIVE PHOTO\s*[/·-]\s*|\s*[/·-]\s*ARCHIVE(?: PHOTO)?$)/i,"")),illustrationLabel=textPath(i+"-illustration-label","ILLUSTRATION"),type=textPath(i+"-kind",b.kind==="illustration"?"ILLUSTRATION / NOT HISTORICAL PHOTO":b.kind==="document"?"ARCHIVAL DOCUMENT / SCAN":b.still?"ARCHIVE PHOTO / NOT LIVE FOOTAGE":b.kind==="graphic"?"ILLUSTRATION / NOT ACTUAL FOOTAGE":"EXISTING SOURCE VIDEO / SEE CREDIT");
  const matte="0x101317";
  let filter;
  if(plan.presentation==="full-screen"){
    // The source geometry has been explicitly verified, so this fills the portrait canvas
    // without black/blurred borders, aspect distortion or blind cropping. An archive photo
    // is not called moving footage; its still status is retained in the manifest.
    filter=cropped+"scale="+W+":"+H+":flags=lanczos,setsar=1";
    if(b.still&&b.cameraReview)filter=cropped+"scale=2160:3840:flags=lanczos,zoompan=z='1+"+b.cameraReview.zoom+"*on/"+Math.max(1,b.frames-1)+"':x='iw/2-iw/zoom/2':y='ih/2-ih/zoom/2':d="+b.frames+":s="+W+"x"+H+":fps="+FPS+",setsar=1";
    else if(b.still)filter+=",tpad=stop_mode=clone:stop_duration="+(b.frames/FPS).toFixed(5)+",fps="+FPS;
    else filter+=",fps="+FPS;
    // Bottom credit and classification are deliberately separate from Cap and hook.
    if(b.kind==="illustration")filter+=","+caption(illustrationLabel,29,92,"white",true)+","+caption(shortCredit,23,1560,"0xE6E8EA",true);
    else if(b.kind==="document")filter+=",drawbox=x=0:y=1500:w=1080:h=220:color=0x101317@0.94:t=fill,"+caption(label,29,1528,"white")+","+caption(type,25,1569,"0xE6E8EA")+","+caption(credit,23,1610,"0xE6E8EA");
    else if(b.kind==="photo")filter+=","+caption(archiveLabel,25,1485,"white",true)+","+caption(shortCredit,21,1540,"0xE6E8EA",true);
    else if(b.kind!=="graphic")filter+=","+caption(label,29,1458,"white")+","+caption(type,25,1512,"0xE6E8EA")+","+caption(credit,23,1560,"0xE6E8EA");
  }else{
   if(b.still)filter=cropped+"scale="+stillSize.join(":")+":force_original_aspect_ratio=decrease:flags=lanczos,pad=2160:3840:(ow-iw)/2:1620-ih/2:color="+matte+",setsar=1,zoompan=z='1+0.035*on/"+Math.max(1,b.frames-1)+"':x='iw/2-iw/zoom/2':y='ih/2-ih/zoom/2':d="+b.frames+":s="+W+"x"+H+":fps="+FPS;
   else filter=cropped+"fps="+FPS+",scale=975:1050:force_original_aspect_ratio=decrease:flags=lanczos,pad="+W+":"+H+":(ow-iw)/2:810-ih/2:color="+matte+",setsar=1";
   filter+=","+caption(title,40,96,"0xD8BA83")+","+caption(label,29,1458,"white")+","+caption(type,25,1512,"0xBBC0C4")+","+caption(credit,23,1560,"0xA4A9AE");
  }
  filter+=",format=yuv420p";
  const input=b.still?["-i",b.file]:["-ss",b.sourceIn.toFixed(3),"-i",b.file];
  if(b.directNative)await run(ffmpeg,["-v","error","-y","-i",b.file,"-map","0:v:0","-an","-c:v","copy",p]);
  else await run(ffmpeg,["-v","error","-y",...input,"-an","-vf",filter,"-frames:v",String(b.frames),"-c:v","libx264","-preset","veryfast","-crf","20","-pix_fmt","yuv420p","-r",String(FPS),p]);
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

/**
 * Nonexpert audience review is separate from numerical/technical quality.
 * A review record must identify the opening promise, the answer actually
 * spoken near the end, and a plain-language reason to care. This binds the
 * review to this cut; it cannot independently prove a viewer's reaction.
 */
/** A Shorts-first narration brief uses reviewed facts, rather than pretending
 * a random continuous excerpt is a standalone script. This is a structural
 * and grounding check; timing, voice, visual evidence and audience review
 * remain separate measured release conditions. Never synthesizes narration. */
export function compileShortsFirstBrief(brief){
 if(!brief||brief.version!==1||brief.basis!=="reviewed-shorts-first-brief"||!clean(brief.topic,80)||!clean(brief.question,120)||!brief.question.endsWith("?")||!Array.isArray(brief.beats)||brief.beats.length<4||brief.beats.length>12||!Array.isArray(brief.facts)||!brief.facts.length)throw Error("standalone Shorts brief, question, beats and reviewed facts required");
 const opening=brief.beats[0]?.spoken??"",hook=brief.hook;
 if(!hook||!clean(hook.subjectAnchor,40)||!clean(hook.stakesAnchor,60)||!clean(hook.visualProof,180)||
    !contiguous(asWords(hook.subjectAnchor),asWords(opening))||!contiguous(asWords(hook.stakesAnchor),asWords(opening))||
    hook.subjectAnchor.toLowerCase()===hook.stakesAnchor.toLowerCase()||/^(?:it|this|that|they|something|a piece|some|thing)$/i.test(hook.subjectAnchor.trim()))throw Error("standalone hook needs an exact concrete subject, stakes and visual proof plan in the opening");
 const facts=new Map();
 for(const f of brief.facts){
  if(!clean(f.id,30)||facts.has(f.id)||f.reviewed!==true||!clean(f.anchor,150)||!clean(f.relation,260)||!sourcePage(f.sourcePage))throw Error("unique reviewed source fact and relation required");
  facts.set(f.id,f);
 }
 const kinds=["hook","stakes","question","evidence","turn","payoff"],seen=new Set();
 const beats=brief.beats.map((b,i)=>{
  if(!kinds.includes(b.kind)||!clean(b.spoken,300)||!clean(b.visualGoal,180)||!Array.isArray(b.factIds)||(b.kind!=="question"&&!b.factIds.length))throw Error("each factual standalone story beat needs a source-bound line and visual goal");
  for(const id of b.factIds){
   const f=facts.get(id);if(!f||!contiguous(asWords(f.anchor),asWords(b.spoken)))throw Error("story beat does not say its exact reviewed fact anchor");
   seen.add(id);
  }
  const n=asWords(b.spoken).length;
  if(i===0&&(b.kind!=="hook"||n>8||n<3))throw Error("standalone hook must be a compact 3–8 word line before any context");
  if(i===brief.beats.length-1&&(b.kind!=="payoff"||n>18||b.spoken.endsWith("?")))throw Error("standalone ending must deliver a compact answer, not another teaser");
  return {...b,words:n};
 });
 if(seen.size!==facts.size||!beats.some(b=>b.kind==="stakes")||!beats.some(b=>b.kind==="turn")||!beats.some(b=>b.kind==="evidence")||beats.findIndex(b=>b.kind==="stakes")>2)throw Error("standalone stakes, evidence and turn required; all reviewed facts must be used");
 const totalWords=beats.reduce((n,b)=>n+b.words,0);
 if(totalWords<75||totalWords>145)throw Error("standalone brief outside the provisional narration budget");
 return {version:1,topic:brief.topic,question:brief.question,hook,beats,facts:[...facts.values()],narration:beats.map(b=>b.spoken).join(" "),totalWords,estimatedVoiceSeconds:[totalWords/180*60,totalWords/135*60],ready:false,status:"draft-awaiting-measured-voice-and-audience-review",basis:"structural/anchor checks only; not independent entailment, voice timing, retention, or release approval"};
}
/** Standalone brief admission requires the ACTUAL measured voice, not
 * estimated words or an unrelated long-form cut. Exact lexical comparison is
 * intentionally conservative; ASR number/word differences require review.
 * A slow opening is a revision blocker, not a claim about retention. */
export function validateShortsFirstNarration(brief,rawWords){
 const plan=compileShortsFirstBrief(brief);
 if(!rawWords||rawWords.estimated!==false)throw Error("standalone Shorts-first requires measured narration, not estimated text");
 const words=wordsOf(rawWords),expected=asWords(plan.narration),actual=words.flatMap(w=>asWords(w.text));
 if(actual.length!==expected.length||actual.some((w,i)=>w!==expected[i]))throw Error("standalone measured narration differs from the reviewed script");
 const hookCount=asWords(plan.beats[0].spoken).length;
 let n=0,hookEnd=null;
 for(const w of words){n+=asWords(w.text).length;if(n>=hookCount){hookEnd=w.end;break;}}
 const start=words[0]?.start,end=words.at(-1)?.end;
 if(!number(start)||!number(end)||!number(hookEnd)||start<0||start>.35||hookEnd>3||end-start<VOICE_SHORT_LIMITS.min||end-start>VOICE_SHORT_LIMITS.max)throw Error("actual standalone voice timing needs revision: hook within 3 seconds and complete 45–58s story");
 return {plan,start,end,hookEnd,measuredWords:actual.length,ready:false,basis:"exact measured script/voice and initial timing prerequisites only, not independently verified pronunciation or audience response"};
}
/** Bind measured ASR sidecar to the exact existing standalone audio file.
 * The producer must record both hashes when measuring the voice. This does
 * not independently verify ASR accuracy or listening quality. */
export async function validateStandaloneVoiceReceipt(receipt,{audioFile,wordsFile,ffprobe="ffprobe"}={}){
 if(!receipt||receipt.version!==1||receipt.basis!=="measured-voice-asr"||receipt.estimated!==false||!sha(receipt.audioSha256)||!sha(receipt.wordsSha256)||!audioFile||!wordsFile)throw Error("standalone measured voice receipt required");
 if(lstatSync(audioFile).isSymbolicLink()||lstatSync(wordsFile).isSymbolicLink()||!statSync(audioFile).isFile()||!statSync(wordsFile).isFile())throw Error("standalone voice and measured words must be actual local source files");
 if(await digest(audioFile)!==receipt.audioSha256||await digest(wordsFile)!==receipt.wordsSha256)throw Error("standalone voice/word receipt digest mismatch");
 const info=JSON.parse(await run(ffprobe,["-v","error","-show_entries","stream=codec_type,duration:format=duration","-of","json",audioFile]));
 const audio=info.streams?.filter(s=>s.codec_type==="audio")??[];
 const d=Number(audio[0]?.duration??info.format?.duration);
 if(audio.length!==1||!Number.isFinite(d)||d<=0||d>65)throw Error("standalone source must contain one measurable existing narration stream");
 return {audioSeconds:d,audioSha256:receipt.audioSha256,wordsSha256:receipt.wordsSha256,ready:false,basis:"exact existing audio and measured ASR sidecar identity; independent voice review still required"};
}
/** A standalone Short is the whole reviewed voice. The hook cannot be
 * replaced by a later phrase merely because it sounds exciting. */
export function validateShortsFirstVisualSpan(proof,entries){
 const p=Array.isArray(entries)&&entries.length===1?entries[0]:null;
 const opening=asWords(proof?.plan?.beats?.[0]?.spoken),hook=asWords(p?.hook);
 if(!p||!number(p.start)||!number(p.end)||!within(p.start,proof.start)||!within(p.end,proof.end)||(p.packaging&&asWords(p.topic).join(" ")!==asWords(proof.plan.topic).join(" "))||hook.length<3||hook.length>7||!contiguous(hook,opening))throw Error("standalone visual timeline must cover the complete reviewed narration and its actual opening hook");
 return true;
}
/** Compile a standalone portrait shot plan from reviewed local visual assets
 * and exact measured words, rather than requiring handwritten seconds. No new
 * asset is inferred, downloaded, invented, or judged by stock keywords. */
export function compileStandaloneVisualCatalog(catalog,proof,rawWords){
 if(!catalog||catalog.version!==1||catalog.basis!=="reviewed-shorts-first-visual-catalog"||catalog.reviewed!==true||!proof?.plan||rawWords?.estimated!==false||asWords(catalog.topic).join(" ")!==asWords(proof.plan.topic).join(" ")||!Array.isArray(catalog.entries)||catalog.entries.length<2||catalog.entries.length>30)throw Error("reviewed standalone visual catalog and measured brief required");
 const words=wordsOf(rawWords),tokens=words.flatMap((w,i)=>asWords(w.text).map((text,j)=>({text,i,j}))),actual=tokens.map(w=>w.text);
 if(actual.join(" ")!==asWords(proof.plan.narration).join(" "))throw Error("standalone visual catalog words differ from reviewed brief");
 const start=within(proof.start,0)?0:proof.start,end=proof.end,total=frame(end-start),hook=asWords(catalog.hook);
 if(!clean(catalog.hook,64)||hook.length<3||hook.length>7||!contiguous(hook,asWords(proof.plan.beats[0].spoken)))throw Error("standalone visual catalog hook is not the reviewed opening");
 const purpose=catalog.purpose??"review";if(!["review","premium-candidate"].includes(purpose))throw Error("standalone visual catalog purpose invalid");
 let cursor=0;const brief=proof.plan.beats.map(b=>{const from=cursor;cursor+=asWords(b.spoken).length;return {from,to:cursor,factIds:b.factIds,kind:b.kind};});
 const match=(phrase)=>{const ns=asWords(phrase);if(ns.length<2||ns.length>12)return [];return actual.flatMap((_,i)=>tokens[i].j===0&&ns.every((n,j)=>actual[i+j]===n)?[i]:[]);};
 const frameAt=i=>frame(words[tokens[i].i].start-start);
 const prepared=catalog.entries.map((row,i)=>{
  if(!row||row.reviewed!==true||!clean(row.startAnchor,140)||!Array.isArray(row.factIds)||(!row.factIds.length&&row.questionReview!==true)||row.factIds.some(id=>!proof.plan.facts.some(f=>f.id===id))||!row.visual||!clean(row.visual.anchor,100)||["start","end","file","generatedNative","directNative","motionShare","frames","from","to"].some(k=>Object.hasOwn(row.visual,k)))throw Error("catalog visual must be reviewed, source-bound and free of invented time or render receipts");
  const hits=match(row.startAnchor);if(hits.length!==1)throw Error("catalog start anchor missing or ambiguous in measured voice");
  if(i===0&&hits[0]!==0)throw Error("catalog must start at the actual reviewed opening");
  return {row,token:hits[0],frame:i===0?0:frameAt(hits[0])};
 });
 const mapped=prepared.map((p,i)=>{
  const next=prepared[i+1]?.frame??total;if(p.frame<0||next<=p.frame||next>total)throw Error("catalog anchors must be strictly ordered on distinct video frames");
  const endToken=prepared[i+1]?.token??actual.length;
  const hits=match(p.row.visual.anchor).filter(k=>k>=p.token&&k+asWords(p.row.visual.anchor).length<=endToken);
  if(hits.length!==1)throw Error("catalog visual anchor not uniquely present in its own timed beat");
  if(!brief.some(b=>hits[0]>=b.from&&hits[0]<b.to&&(p.row.factIds.some(id=>b.factIds.includes(id))||b.kind==="question"&&p.row.questionReview===true&&p.row.factIds.length===0)))throw Error("catalog visual anchor does not belong to its cited reviewed story fact");
  return {...p.row.visual,start:Math.round(p.frame/FPS*1000)/1000,end:Math.round(next/FPS*1000)/1000};
 });
 return {version:1,entries:[{id:"short-1",start,end,topic:catalog.topic,basis:"reviewed-existing-source",presentation:"full-screen",purpose,hook:catalog.hook,beats:mapped,audience:catalog.audience??{status:"unreviewed",ready:false},...(catalog.packaging?{packaging:catalog.packaging}:{})}],ready:false,basis:"deterministic reviewed word-anchor timing; actual asset and release checks still required"};
}
/** Select from local, individually reviewed alternatives for every existing
 * narration slot. Search results/model scores cannot become review metadata.
 * The normal compiler and renderer remain authoritative for semantic anchors,
 * native source provenance, actual motion, rights, coverage and readiness.
 * No network, synthesized visuals, fabricated fallback, or unreviewed choice.
 */
export async function selectStandaloneVisualCandidates(input,proof,rawWords,{assetRoot,ffprobe="ffprobe"}={}){
 if(!input||input.version!==1||input.basis!=="reviewed-shorts-first-visual-candidates"||input.reviewed!==true||!Array.isArray(input.entries)||input.entries.length<2||input.entries.length>30)throw Error("reviewed standalone candidate catalog required");
 const slots=input.entries;
 const rows=slots.map((slot,i)=>{
  if(!slot||slot.reviewed!==true||!Array.isArray(slot.candidates)||slot.candidates.length<1||slot.candidates.length>8||slot.candidates.some(c=>!c||c.reviewed!==true||!clean(c.id,64)||!c.visual)||new Set(slot.candidates.map(c=>c.id)).size!==slot.candidates.length)throw Error("individually reviewed alternatives required for slot "+(i+1));
  return {reviewed:true,startAnchor:slot.startAnchor,factIds:slot.factIds,...(slot.questionReview===true?{questionReview:true}:{}),visual:slot.candidates[0].visual};
 });
 const catalog={version:1,basis:"reviewed-shorts-first-visual-catalog",reviewed:true,topic:input.topic,hook:input.hook,purpose:input.purpose??"review",audience:input.audience,packaging:input.packaging,entries:rows};
 // The baseline anchors and all alternatives must be valid for the exact
 // same slots. An invalid reviewer claim is an input error, not a fallback.
 compileStandaloneVisualCatalog(catalog,proof,rawWords);
 const seen=new Set(),selection=[];
 for(const [index,slot] of slots.entries()){
  const eligible=[];
  for(const c of slot.candidates){
   const v=c.visual;
   const trial={...catalog,entries:rows.map((row,i)=>i===index?{...row,visual:v}:row)};
   const beat=compileStandaloneVisualCatalog(trial,proof,rawWords).entries[0].beats[index];
   if(v.kind==="graphic"&&v.nativeGraphic?.reviewed===true&&!v.asset){
    // Native template must still be materialized and validated by the
    // normal renderer. No upfront native motion or rights credit.
    eligible.push({candidate:c,key:"native:"+String(v.nativeGraphic.template)+":"+String(v.nativeGraphic.sourcePage),rights:1});
    continue;
   }
   try{
    if(!["photo","illustration","document","video"].includes(v.kind)||!sha(v.sha256)||!clean(v.review,220)||!sourcePage(v.sourcePage))continue;
    const file=assetPath(assetRoot,v.asset);
    if(await digest(file)!==v.sha256)continue;
    const result=JSON.parse(await run(ffprobe,["-v","error","-select_streams","v:0","-show_entries","stream=width,height,duration:format=duration","-of","json",file]));
    const stream=result.streams?.[0],width=Number(stream?.width),height=Number(stream?.height),crop=v.crop;
    if(!Number.isInteger(width)||!Number.isInteger(height)||width<2||height<2||width*height>60_000_000)continue;
    if(crop&&(!clean(v.cropReview,180)||![crop.x,crop.y,crop.w,crop.h].every(Number.isInteger)||crop.x<0||crop.y<0||crop.w<2||crop.h<2||crop.x+crop.w>width||crop.y+crop.h>height))continue;
    if(Math.abs((crop?crop.w:width)/(crop?crop.h:height)-W/H)>.002)continue;
    const still=/\.(?:jpe?g|png|webp)$/i.test(extname(file));
    if(still===(v.kind==="video"))continue;
    if(!still){
     const d=Number(stream.duration??result.format?.duration),end=v.sourceIn+beat.end-beat.start;
     if(!number(v.sourceIn)||v.sourceIn<0||!number(d)||end>d+.002||crop&&(!number(v.cropSourceStart)||!number(v.cropSourceEnd)||v.cropSourceStart>v.sourceIn||v.cropSourceEnd<end-.001))continue;
    }
    const rights=assessShortVisualRights([v]);
    eligible.push({candidate:c,key:v.sha256,rights:rights.declaredCommercial?2:rights.blocked?0:1});
   }catch{/* missing, malformed or mismatched local asset is not eligible */}
  }
  if(!eligible.length)throw Error("no reviewed local visual candidate for slot "+(index+1));
  eligible.sort((a,b)=>b.rights-a.rights||Number(seen.has(a.key))-Number(seen.has(b.key)));
  const picked=eligible[0];seen.add(picked.key);
  rows[index]={...rows[index],visual:picked.candidate.visual};
  selection.push({slot:index+1,selected:picked.candidate.id,eligible:eligible.length,alternatives:slot.candidates.length});
 }
 return {catalog,selection,ready:false,basis:"exact measured narration, individually reviewed, local byte and portrait checks; final render/rights and audience review still required"};
}
export function assessShortAudience(record,texts){
 const unknown={status:"unreviewed",ready:false,reason:"No independent general-audience review: why care, curiosity, comprehension, and delivered answer remain unknown"};
 if(!record)return unknown;
 const first=asWords(texts.slice(0,2).join(" ")),last=asWords(texts.slice(-3).join(" "));
 if(!clean(record.question,100)||!record.question.endsWith("?")||!clean(record.whyCare,130)||!clean(record.openingAnchor,130)||!clean(record.answerAnchor,130)||!contiguous(asWords(record.openingAnchor),first)||!contiguous(asWords(record.answerAnchor),last))return {...unknown,status:"invalid",reason:"Audience promise or answer is not bound to this exact narration"};
 const checks=["understandWithoutExpertise","curiosityInFirstSecond","concreteReasonToCare","answerDelivered","plainLanguage"];
 const rejected=checks.filter(k=>record.checks?.[k]===false),missing=checks.filter(k=>typeof record.checks?.[k]!=="boolean");
 return {status:rejected.length?"needs-work":missing.length?"unreviewed":"declared-review",ready:false,question:record.question,whyCare:record.whyCare,openingAnchor:record.openingAnchor,answerAnchor:record.answerAnchor,missing,rejected,basis:"recorded audience review, not validated retention or approval"};
}

/**
 * Compile complete premium-candidate spans from a reviewed visual timeline.
 * This is deliberately separate from the animation engine: a long-form
 * producer can record the same assets and reviewed semantics once, and the
 * Shorts planner consumes the eligible portrait beat windows. No asset
 * retrieval, inference from stock tags, or fabrication of missing coverage.
 */
export function compileReviewedEditorial(manifest,rawWords,{count=3,duration=Infinity}={}){
 if(!manifest||manifest.version!==1||manifest.basis!=="reviewed-visual-timeline"||!clean(manifest.topic,32)||!Array.isArray(manifest.beats)||!rawWords||rawWords.estimated!==false)
   throw Error("reviewed visual timeline and measured narration required");
 const beats=manifest.beats;
 if(beats.length>1000||beats.some((b,i)=>!number(b.start)||!number(b.end)||b.start<0||b.end<=b.start||b.reviewed!==true||b.presentation!=="full-screen"||!["photo","illustration","document","video","graphic"].includes(b.kind)||!clean(b.review,220)||(i>0&&b.start<beats[i-1].end-F/2)))
   throw Error("reviewed visual timeline has invalid or overlapping beats");
 const words=wordsOf(rawWords),sents=sentences(words),candidates=[];
 for(let i=0;i<sents.length;i++){
  const start=sents[i].start;
  const first=beats.findIndex(b=>within(b.start,start));
  if(first<0)continue;
  for(let j=i;j<sents.length;j++){
   const end=sents[j].end,seconds=end-start;
   if(seconds>VOICE_SHORT_LIMITS.max||end>duration+.001)break;
   if(seconds<VOICE_SHORT_LIMITS.min)continue;
   const last=beats.findIndex((b,k)=>k>=first&&within(b.end,end));
   if(last<first)continue;
   let lastFrame=0,moving=0;
   const slice=beats.slice(first,last+1),mapped=[];
   for(const b of slice){
    const f=mapped.length?frame(b.start-start):0,g=b===slice.at(-1)?frame(seconds):frame(b.end-start);
    if(f!==lastFrame||g<=f)break;
    const relative={...b,start:Math.round(f/FPS*1000)/1000,end:Math.round(g/FPS*1000)/1000};
    if(b.kind==="graphic")moving+=g-f;
    else if(b.kind==="video"&&b.motionReview?.reviewed===true&&b.motionReview.status==="independent-action-reviewed"&&b.motionReview.assetSha256===b.sha256&&b.motionReview.sourcePage===b.sourcePage&&number(b.sourceIn)&&Array.isArray(b.motionReview.intervals)){
     let end=b.sourceIn,declared=0,valid=true;
     for(const v of b.motionReview.intervals){if(!number(v.start)||!number(v.end)||v.start<end-.001||v.end<=v.start||v.end>b.sourceIn+(g-f)/FPS+.001||!clean(v.action,160)){valid=false;break;}declared+=v.end-v.start;end=v.end;}
     if(valid)moving+=Math.min(g-f,declared*FPS);
    }
    mapped.push(relative);lastFrame=g;
   }
   if(mapped.length!==slice.length||lastFrame!==frame(seconds)||moving/lastFrame<.8)continue;
   const firstText=sents.slice(i,Math.min(j+1,i+3)).map(s=>s.text);
   const chosenHook=shortHook(firstText).text;
   const approved=beats[first].reviewedHook;
   const hook=clean(approved,64)&&asWords(approved).length>=3&&asWords(approved).length<=7&&contiguous(asWords(approved),asWords(firstText.join(" ")))?approved:chosenHook;
   if(!hook)continue;
   const story=shortStoryAnalysis(sents.slice(i,j+1).map(s=>s.text));
   if(!story.complete)continue; // minimum ordered cues, not a semantic or viewer verdict
   const audience=assessShortAudience(beats[first].audienceReview,sents.slice(i,j+1).map(s=>s.text));
   candidates.push({start,end,hook,story,audience,movingShare:moving/lastFrame,score:story.score+(story.complete?3:0)+moving/lastFrame,beats:mapped});
  }
 }
 candidates.sort((a,b)=>Number(b.audience.status==="declared-review")-Number(a.audience.status==="declared-review")||b.score-a.score||a.start-b.start);
 const picked=[];
 for(const c of candidates){
  if(picked.length>=Math.max(1,Math.min(3,Math.floor(count)||3)))break;
  if(picked.some(p=>c.start<p.end&&p.start<c.end||c.hook.toLowerCase()===p.hook.toLowerCase()))continue;
  picked.push(c);
 }
 return {version:1,entries:picked.sort((a,b)=>a.start-b.start).map((c,i)=>({id:"short-"+(i+1),basis:"reviewed-existing-source",presentation:"full-screen",purpose:c.audience.status==="declared-review"&&assessShortVisualRights(c.beats).declaredCommercial===c.beats.length?"premium-candidate":"review",topic:manifest.topic,...c})),basis:"auto-compiled from reviewed visual timeline and measured narration; semantic and release review still required",ready:false,candidateCount:candidates.length};
}


/**
 * Triage reusable long-form source records for a Short. Never treats a
 * model's upstream "verified" or URL as sufficient for premium admission.
 * Exact line match is required even when rights and upstream review pass.
 * Returns review candidates and gaps, never a reviewed-visuals manifest.
 */
export function auditReusableShortSources({start,end,shots,matchRows,mediaEvidence}){
 const ordered=(Array.isArray(shots)?shots:[]).filter(s=>number(s.start)&&number(s.end)&&s.end>start&&s.start<end);
 const index=(rows,key)=>{const map=new Map();for(const r of Array.isArray(rows)?rows:[]){const id=r?.[key];if(typeof id==="string")map.set(id,map.has(id)?null:r);}return map;};
 const matches=index(matchRows,"id"),media=index(mediaEvidence,"shot"),shotIds=index(shots,"id");
 const rows=ordered.map(s=>{
  const m=matches.get(s.id),e=media.get(s.id),reasons=[];
  if(!m||!e||!shotIds.get(s.id))reasons.push("missing-or-ambiguous-joined-evidence");
  if(e?.status!=="found"||e?.verified!==true||e?.review?.verdict!=="VERIFIED")reasons.push("source-not-verified");
  if(e?.rights?.verdict!=="FREE"||!clean(e?.rights?.licenseId,80)||!sourcePage(e?.source?.pageUrl))reasons.push("rights-or-source-unverified");
  if(m?.namesLine!==true||m?.held!==false||m?.shows!==true)reasons.push("not-matched-to-this-spoken-line");
  if(!["still","footage"].includes(m?.kindMatch))reasons.push("not-reusable-source-media");
  // Even a potential match requires actual source file, digest, crop, content
  // and source identity review. Do not expose unverified source URLs or fetch.
  return {id:s.id,start:Math.max(start,s.start),end:Math.min(end,s.end),kind:m?.kindMatch??null,reviewCandidate:reasons.length===0,reasons};
 });
 return {basis:"upstream evidence triage only; original asset, rights, portrait crop and semantic review still required",ready:false,total:rows.length,candidates:rows.filter(r=>r.reviewCandidate).length,rows};
}

/** Three-second archival before/after hook review. Both real photo crops
 * must be explicitly reviewed, source-bound and digest-verified. The cut is
 * not footage of the event, not moving source footage, and not release-ready.
 * Uses existing source bytes only; captions are text, never generated audio. */
export async function renderReviewedArchiveHook(spec,{assetRoot,workDir,fontFile,ffmpeg="ffmpeg",ffprobe="ffprobe"}={}){
 if(!spec||spec.reviewed!==true||!clean(spec.openingTitle,28)||!clean(spec.stakesTitle,28)||!clean(spec.questionTitle,32)||!fontFile||!existsSync(fontFile)||!assetRoot||!workDir)throw Error("reviewed before/after hook and font required");
 const frameCounts=spec.frameCounts??[24,36,30],totalFrames=Array.isArray(frameCounts)?frameCounts.reduce((n,x)=>n+x,0):0;
 if(!Array.isArray(frameCounts)||frameCounts.length!==3||frameCounts.some(n=>!Number.isInteger(n)||n<9||n>60)||totalFrames<75||totalFrames>96)throw Error("archive hook measured part frame counts invalid");
 const dir=resolve(workDir);mkdirSync(dir,{recursive:true});
 const validate=async (b)=>{
  if(!b||!safeAsset(b.asset)||!sha(b.sha256)||!clean(b.sourceTitle,180)||!sourcePage(b.sourcePage)||!clean(b.licence,50)||!clean(b.credit,36)||!clean(b.dateLabel,32)||!clean(b.cropReview,180)||b.reviewed!==true||!/(?:png|jpe?g|webp)$/i.test(b.asset))throw Error("reviewed archival photo source required");
  const file=assetPath(assetRoot,b.asset);if(await digest(file)!==b.sha256)throw Error("archive hook asset digest mismatch");
  const info=JSON.parse(await run(ffprobe,["-v","error","-select_streams","v:0","-show_entries","stream=width,height","-of","json",file]));
  const w=info.streams?.[0]?.width,h=info.streams?.[0]?.height;
  for(const [crop,ratio] of [[b.portraitCrop,9/16],[b.comparisonCrop,9/8]]){
   if(!crop||![crop.x,crop.y,crop.w,crop.h].every(Number.isInteger)||crop.x<0||crop.y<0||crop.w<2||crop.h<2||crop.x+crop.w>w||crop.y+crop.h>h||Math.abs(crop.w/crop.h-ratio)>.001)throw Error("archive crop must preserve reviewed source geometry");
  }
  return {...b,file};
 };
 const before=await validate(spec.before),after=await validate(spec.after);
 if(before.sha256===after.sha256)throw Error("before and after must be distinct verified photographs");
 const textPath=(name,text)=>{const f=join(dir,name+".txt");writeFileSync(f,text);return f;};
 const font="fontfile='"+esc(fontFile)+"'";
 const caption=(name,text,size,y)=>"drawtext="+font+":textfile='"+esc(textPath(name,text))+"':expansion=none:fontsize="+size+":fontcolor=white:x=(w-tw)/2:y="+y+":borderw=4:bordercolor=black";
 const crop=(c,w,h)=>"crop="+[c.w,c.h,c.x,c.y].join(":")+",scale="+w+":"+h+":flags=lanczos,setsar=1";
 const enc=["-an","-c:v","libx264","-preset","veryfast","-crf","19","-pix_fmt","yuv420p","-threads","2"];
 for(const [i,b,head,count] of [[0,before,spec.openingTitle,frameCounts[0]],[1,after,spec.stakesTitle,frameCounts[1]]]){
  const filter=[crop(b.portraitCrop,1080,1920),caption(i+"-header",head,76,160),caption(i+"-date",b.dateLabel,34,1425),caption(i+"-credit",b.credit,28,1500)].join(",");
  await run(ffmpeg,["-v","error","-y","-loop","1","-framerate","30","-i",b.file,"-vf",filter,"-frames:v",String(count),...enc,join(dir,"hook-"+i+".mp4")]);
 }
 const pair="[0:v]"+crop(before.comparisonCrop,1080,960)+","+caption("pair-before",before.dateLabel,44,70)+"[b];[1:v]"+crop(after.comparisonCrop,1080,960)+","+caption("pair-after",after.dateLabel,44,38)+"[a];[b][a]vstack,"+caption("pair-question",spec.questionTitle,61,1450)+","+caption("pair-credit","ARCHIVAL PHOTOS",28,1540)+"[v]";
 await run(ffmpeg,["-v","error","-y","-loop","1","-framerate","30","-i",before.file,"-loop","1","-framerate","30","-i",after.file,"-filter_complex_threads","1","-filter_complex",pair,"-map","[v]","-frames:v",String(frameCounts[2]),...enc,join(dir,"hook-2.mp4")]);
 const list=join(dir,"archive-hook-parts.txt"),out=join(dir,"archive-hook-review.mp4");
 writeFileSync(list,"file 'hook-0.mp4'\nfile 'hook-1.mp4'\nfile 'hook-2.mp4'\n");
 await run(ffmpeg,["-v","error","-y","-f","concat","-safe","1","-i",list,"-an","-c","copy","-movflags","+faststart",out]);
 const info=JSON.parse(await run(ffprobe,["-v","error","-show_entries","stream=codec_type,width,height,nb_frames,avg_frame_rate:format=duration","-of","json",out]));
 const v=info.streams?.[0];
 if(info.streams?.length!==1||v?.codec_type!=="video"||v.width!==1080||v.height!==1920||Number(v.nb_frames)!==totalFrames||v.avg_frame_rate!=="30/1"||Math.abs(Number(info.format?.duration)-totalFrames/30)>.01)throw Error("archive hook frame or audio verification failed");
 return {file:out,width:1080,height:1920,frames:totalFrames,seconds:totalFrames/30,kind:"archive-photo-comparison",movingSourceShare:0,ready:false,source:[before,after].map(({file,...b})=>b),basis:"actual archival photos with reviewed independent crops; visual-only review, not a recording of the collapse"};
}
