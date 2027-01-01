// Animation-only regression. One immutable master, original timing and audio.
// No image sourcing, speech synthesis, model calls, deployment or media upload.
import { readFileSync,mkdirSync,writeFileSync } from "node:fs";
import { execFileSync } from "node:child_process";
import {reviewVoice,trialActions} from "./graphics/voice-router.mjs";
import { judgeFrames } from "../engine/src/frame-judge.mjs";
import { planAnimations, animationAudit } from "./graphics/animation-plan.mjs";
import { stage } from "./graphics/voice-scenes.mjs";
import { graphicFor } from "./graphics/from-shot.mjs";
import { loadPlaywright,renderGraphicFile } from "./graphics/render-graphic.mjs";
import { randomInt } from "node:crypto";
import { beatSplit } from "../engine/src/split-shots.mjs";
import { continueBeatMoments,drawingReview,fitSpokenDrawings,fitPartViews } from "./visual-plan.mjs";
import { saidMoments } from "./said-drawings.mjs";
import assert from "node:assert/strict";

const dir=process.argv[2]||"original", src=dir+"/film.mp4", out="proof/teton.mp4";
const original=JSON.parse(readFileSync(dir+"/film.timeline.json","utf8"));
if(process.argv.includes("--voice-review")){
  const words=(original.captions??[]).flatMap(c=>c.words??[]);
  const at=process.argv.indexOf("--trial-actions");
  const result=reviewVoice(original);
  const trial=at<0?null:trialActions(words,JSON.parse(readFileSync(process.argv[at+1],"utf8")));
  console.log(JSON.stringify({mode:"voice review only",...result,trial},null,2));
  process.exit(0);
}
const score=timeline=>judgeFrames({timeline}).dimensions.find(x=>x.id==="mechanism").score;
const timeline=structuredClone(original);
// Use the canonical timeline and joined report from the same run. Send only
// the sample intervals and the corresponding film to the independent reviewer.
if (process.argv.includes("--review")) {
  const report=JSON.parse(readFileSync(dir+"/film.report.json","utf8"));
  assert(Math.abs(report.durationSeconds-original.durationSeconds)<.001,"Different film lengths");
  const review=drawingReview(original.video,report.stats,n=>randomInt(n));
  console.log(JSON.stringify(review,null,2));
  process.exit(review.shortfall ? 1 : 0);
}
// Legacy timelines predate receipts. Infer only uniquely anchored, surviving
// placements. A projection measures opportunity, never delivered frames.
if (process.argv.includes("--delivery")) {
  const captions=timeline.captions ?? [], plan=timeline.visualPlan;
  const beats=beatSplit(timeline.video,{fps:timeline.fps,captions});
  const video=timeline.video=continueBeatMoments(beats.video,timeline.fps);
  const continued=video.filter(v=>v.moment?.sourceFrame).map(v=>[v.id,v.moment.sourceFrame]);
  const cues=saidMoments(captions), requests=[];
  for (const v of video.filter(x=>x.visualPlan && x.said)) {
    const written=(plan?.moments ?? []).filter(m=>m.quote===v.said);
    const hits=written.length ? written : cues.filter(m=>m.quote===v.said && Math.abs(m.at-v.start)<1.25);
    if (hits.length===1 && hits[0].graphic) requests.push({...hits[0].graphic,id:v.id,source:"replay",seconds:hits[0].seconds});
  }
  for (const m of cues) {
    if (m.graphic?.template==="cube") requests.push({...m.graphic,source:"spoken",why:"another designed shot there",at:m.at,seconds:m.seconds});
  }
  const numbers=fitSpokenDrawings(video,requests,plan?.never,captions);
  const parts=fitPartViews(video,captions,requests,plan);
  const cuts=video.filter(v=>numbers.includes(v.id)||parts.includes(v.id)).map(v=>[v.id,v.graphic.template,v.start,v.end]);
  const measure=t=>judgeFrames({timeline:t}).dimensions.find(x=>x.id==="mechanism");
  console.log(JSON.stringify({mode:"plan only, no render receipts",shots:video.length,continued,baseline:measure(original),
    projected:measure(timeline),numbers:numbers.length,parts:parts.length,cuts},null,2));
  process.exit(0);
}
const decisions=planAnimations(timeline);
const audit=animationAudit(timeline,decisions,graphicFor);
console.log("REPLAY AUDIT",JSON.stringify({gaps:audit.gaps,protected:decisions.filter(x=>x.reason==="protected").map(x=>[x.id,x.signature])}));
const shots=timeline.video.filter(v=>v.animationPlanned);
const report={stage,seconds:timeline.durationSeconds,baseline:score(original),
  cuts:shots.map(v=>[v.id,v.graphic.signature,v.start,v.graphic.data.eventAt??v.graphic.data.actionAt]),planned:score(timeline)};
console.log("REPLAY PLAN",JSON.stringify(report));
if(process.argv.includes("--plan"))process.exit(0);
assert(timeline.durationSeconds>=1200 && shots.length);
const run=(cmd,args)=>execFileSync(cmd,args,{encoding:"utf8",stdio:["ignore","pipe","inherit"]}).trim();
const probe=file=>JSON.parse(run("ffprobe",["-v","error","-show_entries","stream=codec_type,width,height,nb_frames,r_frame_rate:format=duration","-of","json",file]));
const audio=file=>run("ffmpeg",["-v","error","-i",file,"-map","0:a:0","-c","copy","-f","hash","-"]);
const start=probe(src), video=start.streams.find(s=>s.codec_type==="video");
assert.equal(video.r_frame_rate,timeline.fps+"/1");
assert(Math.abs(+video.nb_frames-timeline.frames)<=2);
mkdirSync("proof",{recursive:true});
const browser=await loadPlaywright().chromium.launch();
// Alternate independently trimmed master intervals and inserts. Decoder
// seeks are biased a quarter frame early to avoid microsecond rounding up.
const streams=[];
let cursor=0;
function interval(file,first,count){
  if(count===0)return;
  assert(count>0);
  const part="part"+streams.length+".ts";
  run("ffmpeg",["-nostdin","-v","error","-y","-ss",String(Math.max(0,first-.25)/timeline.fps),"-i",file,
    "-map","0:v:0","-an","-frames:v",String(count),"-c:v","libx264","-preset","ultrafast","-crf","17",
    "-pix_fmt","yuv420p","-r",String(timeline.fps),"-f","mpegts","proof/"+part]);
  streams.push("file "+part);
  console.log("REPLAY interval",first,count);
}
try{
  for(const [i,v] of shots.entries()){
    const g=graphicFor(v);
    const file="proof/"+i+".mp4",first=Math.round(v.start*timeline.fps);
    await renderGraphicFile({template:g.template,data:g.data,out:"",file,browser,
      width:video.width,height:video.height,frames:v.frames,fps:timeline.fps});
    assert.equal(+probe(file).streams[0].nb_frames,v.frames);
    interval(src,cursor,first-cursor);
    interval(file,0,v.frames);
    cursor=first+v.frames;
    console.log("REPLAY shot",v.id,v.frames);
  }
}finally{await browser.close();}
interval(src,cursor,+video.nb_frames-cursor);
writeFileSync("proof/intervals.txt",streams.join("\n")+"\n");
run("ffmpeg",["-v","error","-y","-f","concat","-i","proof/intervals.txt","-i",src,
  "-map","0:v:0","-map","1:a:0","-c","copy",out]);
const done=probe(out);
assert.equal(+done.streams[0].nb_frames,+video.nb_frames);
assert(Math.abs(+done.format.duration-start.format.duration)<.08);
assert.equal(audio(src),audio(out));
// Decode a middle frame of each insert from the finished master and compare
// to the same animation frame to catch offset errors or a dropped overlay.
const frame=(file,at)=>execFileSync("ffmpeg",["-v","error","-ss",String(at),"-i",file,"-frames:v","1","-vf","scale=160:90,format=gray","-f","rawvideo","-"]);
for (const [i,v] of shots.entries()){
  for(const fraction of [.1,.65,.92]){
  const at=Math.floor(v.frames*fraction)/timeline.fps;
  const a=frame(out,(Math.round(v.start*timeline.fps)-.25)/timeline.fps+at),b=frame("proof/"+i+".mp4",Math.max(0,at-.25/timeline.fps));
  assert(a.length===14400 && b.length===a.length);
  const error=a.reduce((n,x,k)=>n+Math.abs(x-b[k]),0)/a.length;
  assert(error<6,v.id+" insert mismatch "+error);
  }
}
const result={...report,frames:+video.nb_frames,duration:done.format.duration,verified:shots.length,
  audioIdentical:true,animation:score(timeline)};
writeFileSync("proof/result.json",JSON.stringify(result));
console.log("REPLAY VERIFIED",JSON.stringify(result));
