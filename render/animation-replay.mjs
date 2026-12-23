// Animation-only regression. One immutable master, original timing and audio.
// No image sourcing, speech synthesis, model calls, deployment or media upload.
import { readFileSync,mkdirSync,writeFileSync } from "node:fs";
import { execFileSync } from "node:child_process";
import { judgeFrames } from "../engine/src/frame-judge.mjs";
import { planAnimations, animationAudit } from "./graphics/animation-plan.mjs";
import { stage } from "./graphics/voice-scenes.mjs";
import { graphicFor } from "./graphics/from-shot.mjs";
import { loadPlaywright,renderGraphicFile } from "./graphics/render-graphic.mjs";
import assert from "node:assert/strict";

const dir=process.argv[2]||"original", src=dir+"/film.mp4", out="proof/teton.mp4";
const original=JSON.parse(readFileSync(dir+"/film.timeline.json","utf8"));
const score=timeline=>judgeFrames({timeline}).dimensions.find(x=>x.id==="mechanism").score;
const timeline=structuredClone(original);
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
const inputs=[],filters=[];
let cursor=0;
function interval(file,first,count){
  if(count===0)return;
  assert(count>0);
  const i=filters.length;
  inputs.push("-threads","1","-ss",String(Math.max(0,first-.25)/timeline.fps),"-i",file);
  filters.push("["+i+":v]trim=end_frame="+count+",settb=AVTB,setpts=N/("+timeline.fps+"*TB),setsar=1[p"+i+"]");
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
const n=filters.length;
filters.push(Array.from({length:n},(_,i)=>"[p"+i+"]").join("")+"concat=n="+n+":v=1:a=0,setpts=N/("+timeline.fps+"*TB)[film]");
run("ffmpeg",["-v","error","-y","-filter_complex_threads","2",...inputs,"-i",src,"-filter_complex",filters.join(";"),
  "-map","[film]","-map",n+":a:0","-c:a","copy","-c:v","libx264","-r",String(timeline.fps),"-preset","ultrafast","-crf","17","-pix_fmt","yuv420p",out]);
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
