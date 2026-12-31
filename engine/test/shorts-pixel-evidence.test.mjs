import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync,rmSync,writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { cropFrameRecords,edgeEvidence,flashEvidence,centerHoldEvidence,captionStyleEvidence,probeShortPixels,auditShortPixels } from "../../render/shorts-pixel-evidence.mjs";

function block(i,t,w=180,h=320,x=0,y=0,black=null,luma=64,dif=0){
  return `frame:${i} pts:${i} pts_time:${t}\nlavfi.cropdetect.w=${w}\nlavfi.cropdetect.h=${h}\nlavfi.cropdetect.x=${x}\nlavfi.cropdetect.y=${y}\n${black===null?"":`lavfi.blackframe.pblack=${black}\n`}lavfi.signalstats.YAVG=${luma}\nlavfi.signalstats.YDIF=${dif}\n`;
}
test("crop evidence uses actual timestamped boxes, missing is not full-frame",()=>{
  const f=cropFrameRecords(block(0,0)+block(1,.033,160,200,10,60)+block(2,.066,-1,200,0,0,99));
  assert.equal(f.length,3);assert.equal(f[2].box,null);
  const r=edgeEvidence(f,3);
  assert.equal(r.validBoxes,2);assert.equal(r.flaggedFrames,1);assert.equal(r.boxCoverageComplete,false);
  assert.equal(r.nearBlackFrames,1);assert.equal(r.firstNearBlackAt,.066);
  assert.equal(edgeEvidence(f,4).nearBlackFrames,null);
  assert.equal(edgeEvidence([f[0],f[0]],2).boxCoverageComplete,false);
  assert.equal(edgeEvidence([],0).lowestContentShare,null);
});
test("flash proxy reports repeated opposed steps, not a single scene cut",()=>{
  const single=[{t:0,luma:40},{t:.1,luma:100},{t:.2,luma:101},{t:.3,luma:100}];
  assert.equal(flashEvidence(single,4).repeatReviewWindows.length,0);
  const multi=[{t:0,luma:40},{t:.1,luma:100},{t:.2,luma:40},{t:.3,luma:100}];
  const f=flashEvidence(multi,4);assert.equal(f.repeatReviewWindows.length,1);assert.equal(f.largestStep,60);
  assert.equal(flashEvidence(multi,5).complete,false);
  assert.match(f.basis,/no flash safety clearance/);
});
test("central-band long holds use existing threshold; gaps or high changes break them",()=>{
  const frames=Array.from({length:101},(_,i)=>({t:i/30,luma:70,dif:.1}));
  assert.equal(centerHoldEvidence(frames,30,101).spans.length,1);
  assert.equal(centerHoldEvidence(frames,30,101).openingChangedFrames,0);
  const broken=frames.map((f,i)=>i===50?{...f,dif:3}:f);
  assert.equal(centerHoldEvidence(broken,30,101).spans.length,0);
  const gap=frames.filter((_,i)=>i<45||i>60);
  assert.equal(centerHoldEvidence(gap,30,gap.length).complete,false);
  assert.equal(centerHoldEvidence(gap,30,gap.length).spans.length,0);
  assert.equal(centerHoldEvidence(frames,null,101).complete,false);
});
test("pixel probe consumes actual metadata contract, never labels it ready on partial reads",async()=>{
  const raw=block(0,0)+block(1,.033)+block(2,.066);
  const calls=[];
  const exec=async(bin,args)=>{calls.push({bin,args});return{stdout:bin==="probe"?JSON.stringify({streams:[{width:1080,height:1920,nb_frames:"3",avg_frame_rate:"30/1"}],format:{duration:".1"}}):raw,stderr:""}};
  const result=await probeShortPixels({file:"test.mp4",ffmpeg:"ff",ffprobe:"probe",exec});
  assert.equal(result.ready,false);
  assert.equal(result.measurements.edges.boxCoverageComplete,true);
  assert.equal(result.measurements.flash.complete,true);
  assert.equal(calls.length,3);
  assert.ok(calls.slice(1).every(c=>c.args.includes("-an")));
  const fail=await probeShortPixels({file:"missing.mp4",exec:async()=>{throw new Error("missing")}});
  assert.equal(fail.ready,false);assert.equal(fail.measurements,null);
  const wrong=await probeShortPixels({file:"wide.mp4",exec:async()=>({stdout:JSON.stringify({streams:[{width:1920,height:1080}],format:{duration:10}}),stderr:""})});
  assert.equal(wrong.measurements,null);
});
test("standalone audit rejects Quran and unsafe manifest IDs; render failures remain visible",async()=>{
  const dir=mkdtempSync(join(tmpdir(),"shorts-pixel-audit-"));
  try{
    writeFileSync(join(dir,"shorts.json"),JSON.stringify({kind:"narration",shorts:[{id:"short-1",failed:"bad input"}]}));
    assert.deepEqual(await auditShortPixels(dir),[{id:"short-1",ready:false,reason:"render failed"}]);
    writeFileSync(join(dir,"shorts.json"),JSON.stringify({kind:"narration",shorts:[{id:"../movie"}]}));
    await assert.rejects(auditShortPixels(dir),/Invalid Short ID/);
    writeFileSync(join(dir,"shorts.json"),JSON.stringify({kind:"quran",shorts:[]}));
    await assert.rejects(auditShortPixels(dir),/Narration Shorts only/);
  }finally{rmSync(dir,{recursive:true,force:true});}
});

test("caption declaration flags right margin without pretending to prove rendered glyph bounds",()=>{
  const ass="[Script Info]\nPlayResX: 1080\nPlayResY: 1920\n[V4+ Styles]\nFormat: Name, Fontsize, MarginR, MarginV\nStyle: Cap,78,76,499\n[Events]\n";
  const r=captionStyleEvidence(ass);
  assert.equal(r.declaredRightShare,.07);
  assert.equal(r.declaredBottomShare,.26);
  assert.equal(r.nominalFontPx360,26);
  assert.equal(r.declaredRightMeets12Pct,false);
  assert.equal(r.declaredBottomMeets20Pct,true);
  assert.match(r.basis,/glyph geometry/);
  assert.equal(captionStyleEvidence(null),null);
});

test("timed caption raster requires a distinct actual frame and balanced selection",async()=>{
  const {captionRasterFrames,captionSelectExpression,captionRasterBox}=await import("../../render/shorts-caption-raster.mjs");
  const ass="[Script Info]\nPlayResX: 1080\nPlayResY: 1920\n[Events]\nDialogue: 0,0:00:00.00,0:00:00.20,Cap,,0,0,0,,Hello\nDialogue: 0,0:00:00.20,0:00:00.40,Cap,,0,0,0,,world";
  assert.deepEqual(captionRasterFrames(ass,.4).map(x=>x.frame),[3,9]);
  assert.equal(captionSelectExpression([3,9]),"(eq(n,3)+eq(n,9))");
  assert.throws(()=>captionRasterFrames(ass.replace("0:00:00.20,0:00:00.40","0:00:00.10,0:00:00.40"),.4),/ambiguous/);
  assert.throws(()=>captionRasterFrames(ass.replaceAll("Cap","Other"),.4),/ambiguous/);
  const pixels=new Uint8Array(360*640).fill(128);pixels[450*360+100]=255;pixels[470*360+200]=0;
  assert.deepEqual(captionRasterBox(pixels),{visible:true,safe:true,bbox:[100,450,200,470],height:21});pixels[520*360+330]=255;assert.equal(captionRasterBox(pixels).safe,false);
  assert.equal(captionRasterBox(new Uint8Array(360*640).fill(128)).visible,false);
});
test("real libass phone-size caption layer detects a safe event and an unsafe override",async t=>{
  const {spawnSync}=await import("node:child_process");const f=spawnSync("ffmpeg",["-v","error","-filters"],{encoding:"utf8"});if(f.status!==0||!f.stdout.includes("subtitles"))return t.skip("local libass unavailable");
  const {probeCaptionRaster}=await import("../../render/shorts-caption-raster.mjs");
  const base="[Script Info]\nScriptType: v4.00+\nPlayResX: 1080\nPlayResY: 1920\n[V4+ Styles]\nFormat: Name, Fontname, Fontsize, PrimaryColour, SecondaryColour, OutlineColour, BackColour, Bold, Italic, Underline, StrikeOut, ScaleX, ScaleY, Spacing, Angle, BorderStyle, Outline, Shadow, Alignment, MarginL, MarginR, MarginV, Encoding\nStyle: Cap,DejaVu Sans,78,&H00FFFFFF,&H00FFFFFF,&H00000000,&H80000000,-1,0,0,0,100,100,0,0,1,6,2,2,86,140,499,1\n[Events]\nFormat: Layer, Start, End, Style, Name, MarginL, MarginR, MarginV, Effect, Text\n";
  const a=await probeCaptionRaster({ass:base+"Dialogue: 0,0:00:00.00,0:00:00.20,Cap,,0,0,0,,Hello\nDialogue: 0,0:00:00.20,0:00:00.40,Cap,,0,0,0,,{\\an2\\pos(540,1880)}Unsafe",seconds:.4});
  assert.equal(a.complete,true);assert.equal(a.events,2);assert.equal(a.visible,2);assert.equal(a.unsafe,1);assert.equal(a.ready,false);assert.equal(a.unsafeExamples[0].frame,9);
});
