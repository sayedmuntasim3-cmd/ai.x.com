import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { test } from "node:test";
import { captionsAss, findFont, quranAss, narrationHookAss, assertNarrationShortStreams, renderShort, shortsFromRun, SHORTS, shortFilter } from "./shorts.mjs";
import { run } from "./render-film.mjs";
import { classifyOpeningFrames,inspectSourceOpening,timelineOpening,earlyRhythm,openingFingerprint } from "./shorts-opening-audit.mjs";
import { planNarrationFraming,narrationFramingGraph, largePictureGraph, largePictureSpans } from "./shorts-framing-plan.mjs";
import { auditShorts, measureShortEvidence, probeShort } from "./shorts-evidence.mjs";

/** ffmpeg and ffprobe on this machine? */
function hasFfmpeg() {
  try { execFileSync("ffmpeg", ["-version"], { stdio: "ignore" }); execFileSync("ffprobe", ["-version"], { stdio: "ignore" }); return true; } catch { return false; }
}

const WORDS = [
  { text: "In", start: 0.2, end: 0.4 }, { text: "1974", start: 0.45, end: 0.9 }, { text: "the", start: 0.95, end: 1.1 },
  { text: "dam", start: 1.15, end: 1.4 }, { text: "cracked.", start: 1.45, end: 1.9 }, { text: "Why", start: 2.2, end: 2.5 },
  { text: "did", start: 2.55, end: 2.7 }, { text: "nobody", start: 2.75, end: 3.1 }, { text: "listen?", start: 3.15, end: 3.6 },
];

test("a Short is turned upright, captioned, hooked and closed", () => {
  const crop = shortFilter({ mode: "crop", seconds: 40, ass: "/tmp/x.ass", hookFile: "/tmp/x.hook.txt", fontFile: "/tmp/font.ttf" });
  assert.match(crop, /crop=/);
  assert.doesNotMatch(crop, /gblur/, "a centre crop does not blur a fill behind the frame");
  const blurred = shortFilter({ mode: "blurred", seconds: 40, ass: "/tmp/x.ass" });
  assert.match(blurred, /gblur=sigma=28/);
  assert.match(blurred, /overlay=\(W-w\)\/2:\(H-h\)\/2/);
  assert.match(blurred, /subtitles='\/tmp\/x\.ass'/);
  // The hook is on screen for the first two seconds only, the closing line for the last two.
  // BIG-11 Part 4: the hook is on screen inside the first second and holds a little past it, then leaves.
  assert.match(crop, new RegExp(`enable='lt\\(t,${SHORTS.hookHoldSeconds}\\)'`));
  assert.ok(SHORTS.hookSeconds <= 1, "the hook line is on screen inside the first second");
  assert.match(crop, /Full film on the channel/);
  assert.match(crop, /enable='gte\(t,38\)'/);
  assert.match(shortFilter({ mode: "crop", seconds: 10, fontFile: "/tmp/font.ttf" }), /gte\(t,8\)/);
  assert.equal(SHORTS.width, 1080);
  assert.equal(SHORTS.height, 1920);
});

test("captions are 2 to 4 words at a time, the word being said lit up, in the lower-middle", () => {
  const ass = captionsAss(WORDS, { start: 0 });
  assert.match(ass, /PlayResX: 1080/);
  assert.match(ass, /PlayResY: 1920/);
  assert.match(ass, /Style: Cap,Inter,\d+,&H00FFFFFF,&H00FFFFFF,&H00000000,&H80000000,-1/);
  assert.match(ass, /,\d+,1$/m, "MarginV is the last style field");
  const events = ass.split("\n").filter((l) => l.startsWith("Dialogue:"));
  assert.ok(events.length > 0);
  for (const e of events) {
    const words = e.split(",,").at(-1).replace(/\{[^}]*\}/g, "").split(" ").filter(Boolean);
    assert.ok(words.length >= 2 && words.length <= 4, `a caption of ${words.length} words: ${e}`);
  }
  assert.match(ass, /\\c&H0000D7FF&/, "the current word is highlighted");
  // Times start at zero: a Short's clock begins with the Short.
  assert.match(events[0], /Dialogue: 0,0:00:00\.\d\d/);
  const margin = Number(/(\d+),1$/.exec(ass.split("\n").find((l) => l.startsWith("Style: Cap,")) ?? "")?.[1]);
  assert.ok(margin > 1920 * 0.2 && margin < 1920 * 0.32, `the caption band sits in the lower-middle safe area, not on the edge (${margin})`);
});

test("a recitation shows the Arabic ayah and its Pickthall line, never chopped words", () => {
  const arabic = "وَٱلضُّحَىٰ";
  const english = "By the morning hours";
  const ass = quranAss([
    { surah: 93, ayah: 1, start: 0.5, end: 3.2, arabic, english },
    { surah: 93, ayah: 2, start: 3.4, end: 6, arabic: "وَٱلَّيْلِ إِذَا سَجَىٰ", english: "And by the night when it is stillest," },
  ], { width: 1080, height: 1920 });
  const events = ass.split("\n").filter((l) => l.startsWith("Dialogue:"));
  assert.equal(events.length, 4, "one Arabic line and one English line per ayah");
  assert.ok(ass.includes(arabic), "the ayah is the shipped text, verbatim");
  assert.match(ass, /\uFD3F١\uFD3E/, "the ayah number is in ornate brackets");
  assert.ok(events.some((e) => e.includes(english)));
  assert.ok(events.some((e) => e.includes("And by the night when it is stillest,")));
  assert.match(ass, /Style: Ayah,Amiri Quran/);
  assert.match(ass, /Dialogue: 0,0:00:00\.50,0:00:03\.20,Ayah/);
  // No word captions: the Quran's words are not chopped into 2-4 word lines.
  assert.equal(ass.split("\n").filter((l) => l.startsWith("Dialogue:") && l.includes("Cap,")).length, 0);
});

test("one 10-second Short is rendered 1080×1920, at -14 LUFS and no louder than -1 dBTP", async (t) => {
  if (!hasFfmpeg()) return t.skip("ffmpeg is not installed");
  const dir = mkdtempSync(join(tmpdir(), "shorts-"));
  try {
    const film = join(dir, "film.mp4");
    execFileSync("ffmpeg", [
      "-v", "error", "-y",
      "-f", "lavfi", "-i", "testsrc2=size=1920x1080:rate=30:duration=10",
      "-f", "lavfi", "-i", "sine=frequency=220:sample_rate=48000:duration=10",
      "-c:v", "libx264", "-preset", "ultrafast", "-pix_fmt", "yuv420p", "-c:a", "aac", "-shortest", film,
    ]);
    const ass = join(dir, "short-1.ass");
    writeFileSync(ass, captionsAss(WORDS, { start: 0 }));
    const fontFile = findFont();
    const out = join(dir, "short-1.mp4");
    const r = await renderShort({
      film, start: 0, end: 10, out, id: "short-1", hook: "In 1974 the dam cracked",
      mode: "blurred", ass, workDir: dir, fontFile, fontDir: fontFile ? dirname(fontFile) : undefined, includeMasterEvidence: true,
    });
    assert.ok(existsSync(out));
    const [w, h] = execFileSync("ffprobe", ["-v", "error", "-select_streams", "v:0", "-show_entries", "stream=width,height", "-of", "csv=p=0:s=x", out]).toString().trim().split("x").map(Number);
    assert.equal(w, 1080);
    assert.equal(h, 1920);
    const seconds = Number(await run("ffprobe", ["-v", "error", "-show_entries", "format=duration", "-of", "default=nw=1:nk=1", out]));
    assert.ok(seconds > 9.4 && seconds < 10.6, `the Short is ${seconds} s, the stretch was 10 s`);
    assert.ok(r.lufs !== null && Math.abs(r.lufs + 14) <= 1, `loudness ${r.lufs} LUFS`);
    assert.ok(r.peak !== null && r.peak <= -1, `true peak ${r.peak} dBTP`);
    assert.ok(r.masterEvidence, "the actual master is reused");
    const probe = await probeShort(out);
    assert.deepEqual([probe.width, probe.height], [1080, 1920]);
    const ref = { estimated: false, words: WORDS };
    const quality = await measureShortEvidence({file: out, span: {start: 0, end: 10}, rawWords: ref,
      ass: readFileSync(ass, "utf8"), master: r.masterEvidence});
    assert.ok(quality.failedChecks.includes("duration"));
    assert.equal(quality.ready, false);
    assert.equal(quality.dimensions.find(d => d.id === "captions").checks[0].value.matched, WORDS.length);
    writeFileSync(join(dir, "words.json"), JSON.stringify(ref));
    writeFileSync(join(dir, "shorts.json"), JSON.stringify({kind:"narration",shorts:[{id:"short-1",start:0,end:10},{id:"short-2",failed:"bad input"}]}));
    const findings = await auditShorts(dir, dir);
    assert.equal(findings[0].quality.ready, false);
    assert.equal(findings[1].failed, "bad input");
    const report = await shortsFromRun({run:dir,film,out:join(dir,"run-shorts"),kind:"narration",shorts:[
      {id:"short-1",start:0,end:6,hook:"In 1974 the dam cracked",mode:"crop"},
    ]});
    assert.equal(report.count,1);
    assert.equal(report.shorts[0].framingPlan.layout,"full","even an explicit crop request cannot override missing framing evidence");
    assert.equal(report.shorts[0].mode,"blurred");
    assert.deepEqual(report.limits,{min:45,max:58});
    const delivered = JSON.parse(readFileSync(join(dir,"run-shorts","shorts.json"),"utf8"));
    assert.equal(delivered.shorts[0].quality.ready,false);
    assert.equal(delivered.shorts[0].quality.dimensions.find(d=>d.id==="captions").checks[0].value.matched,WORDS.length);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test("the centre-crop filter has no unused split output (ffmpeg exit 234 on the owner's films), and a crop Short really renders", async (t) => {
  // The graph itself: crop mode must not open a split whose second branch nothing reads.
  const f = shortFilter({ mode: "crop", seconds: 8, fontFile: null });
  assert.doesNotMatch(f, /split/);
  assert.match(f, /^\[0:v\]crop=.*\[fg\];\[fg\]setsar=1/);
  if (!hasFfmpeg()) return t.skip("ffmpeg is not installed");
  const dir = mkdtempSync(join(tmpdir(), "shorts-crop-"));
  try {
    const film = join(dir, "film.mp4");
    execFileSync("ffmpeg", ["-v", "error", "-y", "-f", "lavfi", "-i", "testsrc2=size=1280x720:rate=30:duration=6", "-f", "lavfi", "-i", "sine=frequency=330:sample_rate=48000:duration=6", "-c:v", "libx264", "-preset", "ultrafast", "-pix_fmt", "yuv420p", "-c:a", "aac", "-shortest", film]);
    // All three Shorts of a film, each in the crop mode: the one that failed 2 of 3 times on the owner's films.
    for (const id of ["short-1", "short-2", "short-3"]) {
      const ass = join(dir, `${id}.ass`);
      writeFileSync(ass, captionsAss(WORDS, { start: 0 }));
      const out = join(dir, `${id}.mp4`);
      const fontFile = findFont();
      await renderShort({ film, start: 0, end: 5, out, id, hook: "The deck fell", mode: "crop", ass, workDir: dir, fontFile, fontDir: fontFile ? dirname(fontFile) : undefined });
      assert.ok(existsSync(out), `${id} was rendered`);
      const [w, h] = execFileSync("ffprobe", ["-v", "error", "-select_streams", "v:0", "-show_entries", "stream=width,height", "-of", "csv=p=0:s=x", out]).toString().trim().split("x").map(Number);
      assert.deepEqual([w, h], [1080, 1920]);
    }
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test("missing Short evidence stays nonfatal; inaccessible video is not a passing score", async () => {
  const dir = mkdtempSync(join(tmpdir(), "shorts-evidence-"));
  try {
    const file = join(dir,"missing.mp4");
    await assert.rejects(probeShort(file));
    const r = await measureShortEvidence({file,span:{start:0,end:52},rawWords:null,ass:null,master:null});
    assert.equal(r.score,null);
    assert.equal(r.ready,false);
    assert.ok(r.unknownChecks.includes("duration"));
  } finally { rmSync(dir,{recursive:true,force:true}); }
});

test("narration Shorts entrypoint preserves planned mixed framing without blind crops", async (t) => {
  if (!hasFfmpeg()) return t.skip("ffmpeg is not installed");
  const dir = mkdtempSync(join(tmpdir(), "shorts-safe-layout-"));
  try {
    const film = join(dir, "source.mp4");
    // Deterministic visual-only diagnostic. No sound production or music.
    const input = "color=c=black:s=320x180:r=30:d=5,drawbox=x=0:y=0:w=106:h=180:color=red:t=fill,drawbox=x=106:y=0:w=108:h=180:color=lime:t=fill,drawbox=x=214:y=0:w=106:h=180:color=blue:t=fill,setsar=1";
    execFileSync("ffmpeg", ["-v","error","-y","-f","lavfi","-i",input,"-an","-c:v","libx264","-preset","ultrafast","-pix_fmt","yuv420p",film]);
    const shots = [
      {id:"a",start:1,end:2,type:"footage",finalFrameBox:{x:.01,w:.16,basis:"final-film-shot-span",from:1,to:2}},
      {id:"b",start:2,end:3,type:"map"},
      {id:"c",start:3,end:4,type:"footage",finalFrameBox:{x:.85,w:.14,basis:"final-film-shot-span",from:3,to:4}},
    ];
    writeFileSync(join(dir,"shots.json"),JSON.stringify({shots}));
    writeFileSync(join(dir,"match-score.json"),JSON.stringify({rows:shots.map(s=>({id:s.id,shows:true,kindFit:true,held:false,kindMatch:"footage"}))}));
    writeFileSync(join(dir,"words.json"),JSON.stringify({estimated:true,words:[]}));
    const r=await shortsFromRun({run:dir,film,out:join(dir,"output"),kind:"narration",shorts:[{id:"short-1",start:1,end:4,mode:"crop",hook:"The crest sagged"}]});
    assert.equal(r.count,1,JSON.stringify(r.shorts));
    const q=r.shorts[0];
    assert.equal(q.framingPlan.layout,"mixed");
    assert.ok(existsSync(join(dir,"output","short-1.hook.ass")));
    assert.match(readFileSync(join(dir,"output","short-1.hook.ass"),"utf8"),/The crest sagged/);
    assert.deepEqual(q.framingPlan.windows.map(w=>w.mode),["crop","full","crop"]);
    assert.equal(q.quality.ready,false);
    assert.equal(q.quality.score,null);
    const readFrame=seconds=>execFileSync("ffmpeg",["-v","error","-ss",String(seconds),"-i",q.file,"-frames:v","1","-an","-vf","scale=90:160","-pix_fmt","rgb24","-c:v","rawvideo","-threads","1","-f","rawvideo","pipe:1"]);
    const pixel=(b,x,y)=>[...b.subarray((y*90+x)*3,(y*90+x)*3+3)];
    const r0=readFrame(.3),r1=readFrame(1.3),r2=readFrame(2.3);
    const red=x=>x[0]>180&&x[1]<80&&x[2]<80;
    const green=x=>x[1]>180&&x[0]<80&&x[2]<80;
    const blue=x=>x[2]>180&&x[0]<80&&x[1]<80;
    assert.ok(red(pixel(r0,45,84)));assert.ok(red(pixel(r1,10,84)));
    assert.ok(green(pixel(r1,45,84)));assert.ok(blue(pixel(r1,80,84)));
    assert.ok(blue(pixel(r2,45,84)));
    const probe=JSON.parse(execFileSync("ffprobe",["-v","error","-show_entries","stream=codec_type,width,height,nb_frames:format=duration","-of","json",q.file]));
    assert.equal(probe.streams.length,1);
    assert.equal(probe.streams[0].codec_type,"video");
    assert.deepEqual([probe.streams[0].width,probe.streams[0].height],[1080,1920]);
    assert.equal(Number(probe.streams[0].nb_frames),90);
  } finally { rmSync(dir,{recursive:true,force:true}); }
});


const geom={width:320,height:180,sar:"1:1"};
const span={start:10,end:13};
const row=id=>({id,shows:true,kindFit:true,held:false,kindMatch:"footage"});
const shot=(id,start,end,x=.03,w=.16,extra={})=>({id,start,end,type:"footage",finalFrameBox:{x,w,basis:"final-film-shot-span",from:start,to:end},...extra});
const p=(shots,matchRows=shots.map(s=>row(s.id)),extra={})=>planNarrationFraming({span,shots,matchRows,source:geom,width:90,height:160,...extra});

test("no plan, gap, missing source geometry and no match are safe full-frame",()=>{
 for(const z of [p([]),p([shot("a",10,13)],[]),p([shot("a",10,13)],undefined,{source:undefined})])assert.equal(z.layout,"full");
 const z=p([shot("a",11,12)]);
 assert.deepEqual(z.windows.map(w=>[w.start,w.end,w.mode]),[[0,1,"full"],[1,2,"crop"],[2,3,"full"]]);
 assert.equal(z.ready,false);
});
test("overlap, duplicate match row and held footage fail closed",()=>{
 const a=shot("a",10,12),b=shot("b",11,13);
 assert.deepEqual(p([a,b]).windows.map(w=>w.mode),["crop","full","crop"]);
 assert.equal(p([a],[row("a"),row("a")]).layout,"full");
 assert.equal(p([a],[{...row("a"),held:true}]).layout,"full");
 assert.equal(p([a],[{...row("a"),kindFit:false}]).layout,"full");
});
test("crop is reserved for final film ROI, never unconverted stock box or focus",()=>{
 const a={id:"a",type:"footage",start:10,end:13,box:{x:.1,w:.1},focus:"left"};
 const partial=shot("partial",10,13,.1,.1,{finalFrameBox:{x:.1,w:.1,basis:"final-film-shot-span",from:10,to:11}});
 assert.equal(p([partial]).layout,"full");
 assert.equal(p([a]).layout,"full");
 assert.match(p([a]).windows[0].reason,/invalid source ROI/);
});
test("duplicate shot IDs and rotation metadata do not become crop permission",()=>{
 const z=p([shot("dup",10,11),shot("dup",11,13)]);
 assert.equal(z.layout,"full");
 assert.equal(p([shot("a",10,13)],undefined,{source:{...geom,rotation:90}}).layout,"full");
});
test("wide/invalid boxes, map or diagram and explicit full request preserve content",()=>{
 for(const b of [shot("a",10,13,.1,.5),shot("a",10,13,.9,.2),shot("a",10,13,0,0),shot("a",10,13,.1,.1,{subject:"dam diagram"}),shot("a",10,13,.1,.1,{type:"card"})])assert.equal(p([b]).layout,"full");
 assert.equal(p([shot("a",10,13)],undefined,{forceFull:true}).layout,"full");
});
test("geometry must be square pixel and portrait crop compatible",()=>{
 for(const s of [{...geom,sar:"4:3"},{width:180,height:320,sar:"1:1"},{width:99,height:180,sar:"1:1"}]){
  const z=p([shot("a",10,13)],undefined,{source:s});
  if(s.width===180){assert.equal(z.layout,"crop"); assert.equal(z.windows[0].xPx,0);}
  else assert.equal(z.layout,"full");
 }
});
test("unsorted source plan yields exact cut ordering and clamped ROI origins",()=>{
 const a=shot("left",10,11,.01,.16),b=shot("card",11,12,.45,.15,{type:"map"}),c=shot("right",12,13,.85,.14);
 const z=p([c,a,b]);
 assert.equal(z.layout,"mixed"); assert.deepEqual(z.windows.map(w=>[w.start,w.end,w.mode,w.xPx]),[[0,1,"crop",0],[1,2,"full",null],[2,3,"crop",220]]);
 assert.equal(z.cropWidth,100);
 assert.equal(z.windows[2].xPx%2,0);
});
test("real ffmpeg switches left crop -> whole frame -> right crop at original cuts, no added audio",(t)=>{
 if (!hasFfmpeg()) return t.skip("ffmpeg is not installed");
 const a=shot("left",10,11,.01,.16),b=shot("map",11,12,.45,.15,{type:"map"}),c=shot("right",12,13,.85,.14);
 const z=p([a,b,c]);
 const graph=narrationFramingGraph(z);
 // A visual-only deterministic fixture: red, green, blue vertical regions.
 const input="color=c=black:s=320x180:r=10:d=3,drawbox=x=0:y=0:w=106:h=180:color=red:t=fill,drawbox=x=106:y=0:w=108:h=180:color=lime:t=fill,drawbox=x=214:y=0:w=106:h=180:color=blue:t=fill";
 const bytes=execFileSync("ffmpeg",["-v","error","-filter_complex_threads","1","-f","lavfi","-i",input,"-filter_complex",graph,"-map","[framed]","-an","-pix_fmt","rgb24","-c:v","rawvideo","-threads","1","-f","rawvideo","pipe:1"],{maxBuffer:90*160*3*31});
 const frameSize=90*160*3;assert.equal(bytes.length,frameSize*30);
 const pixel=(n,x,y)=>[...bytes.subarray(n*frameSize+(y*90+x)*3,n*frameSize+(y*90+x)*3+3)];
 const isRed=x=>x[0]>180&&x[1]<80&&x[2]<80;
 const isGreen=x=>x[1]>180&&x[0]<80&&x[2]<80;
 const isBlue=x=>x[2]>180&&x[0]<80&&x[1]<80;
 assert.ok(isRed(pixel(0,45,80)));assert.ok(isRed(pixel(9,45,80)));
 for(const n of [10,11,19]){assert.ok(isRed(pixel(n,10,80)),JSON.stringify(pixel(n,10,80)));assert.ok(isGreen(pixel(n,45,80)));assert.ok(isBlue(pixel(n,80,80)));}
 assert.ok(isBlue(pixel(20,45,80)));assert.ok(isBlue(pixel(29,45,80)));
});
test("real ffmpeg full-only and crop-only graph deliver every source frame",(t)=>{
 if (!hasFfmpeg()) return t.skip("ffmpeg is not installed");
 for(const z of [p([]),p([shot("a",10,13)])]){
  const bytes=execFileSync("ffmpeg",["-v","error","-filter_complex_threads","1","-f","lavfi","-i","color=c=red:s=320x180:r=10:d=3","-filter_complex",narrationFramingGraph(z),"-map","[framed]","-an","-pix_fmt","rgb24","-c:v","rawvideo","-threads","1","-f","rawvideo","pipe:1"],{maxBuffer:90*160*3*31});
  assert.equal(bytes.length,90*160*3*30);
 }
});

test("full fallback respects non-square display aspect (foreground, not blurred fill)",(t)=>{
 if (!hasFfmpeg()) return t.skip("ffmpeg is not installed");
 const z=p([shot("a",10,13)],undefined,{source:{...geom,sar:"2:1"}});
 assert.equal(z.layout,"full");
 const b=execFileSync("ffmpeg",["-v","error","-filter_complex_threads","1","-f","lavfi","-i","color=c=red:s=320x180:r=10:d=0.1,setsar=2/1","-filter_complex",narrationFramingGraph(z),"-map","[framed]","-frames:v","1","-an","-pix_fmt","rgb24","-c:v","rawvideo","-threads","1","-f","rawvideo","pipe:1"]);
 const px=(y)=>b[(y*90+45)*3];
 // 320x180 SAR2:1 gives 3.556 display aspect, hence 24px high foreground in 90x160 (y=68..91).
 assert.ok(px(80)>235,px(80));assert.ok(px(65)<215,px(65));assert.ok(px(95)<215,px(95));
});

test("narration hook uses a single safely wrapped ASS event, not multiline drawtext",()=>{
  const hook="Houses were lifted\noff their foundations";
  const ass=narrationHookAss(hook,{width:1080,height:1920,font:"Inter"});
  assert.match(ass,/Style: Hook,Inter,84,/);
  assert.match(ass,/Dialogue: 0,0:00:00\.00,0:00:02\.40,Hook,,0,0,0,,\{\\fad\(0,250\)\}Houses were lifted off their foundations/);
  assert.equal(ass.split("\n").filter(l=>l.startsWith("Dialogue:")).length,1);
  const f=shortFilter({mode:"crop",seconds:3,hookFile:"/tmp/old-multiline.txt",hookAss:"/tmp/hook.ass",fontFile:"/tmp/font.ttf",ass:"/tmp/cap.ass"});
  assert.doesNotMatch(f,/old-multiline/);
  assert.match(f,/subtitles='\/tmp\/hook\.ass'/);
  assert.match(f,/subtitles='\/tmp\/cap\.ass'/);
  assert.match(f,/Full film on the channel/);
});
test("three actual replay hook texts rasterize in the phone-safe area with no late hook",t=>{
  if(!hasFfmpeg())return t.skip("ffmpeg not available");
  const dir=mkdtempSync(join(tmpdir(),"short-hook-"));
  try{
    const font=findFont();if(!font)return t.skip("font not available");
    const fontDir=dirname(font);
    for(const [i,hook] of ["the crest of the dam sagged","The project moved forward","Houses were lifted off their foundations"].entries()){
      const ass=join(dir,`hook-${i}.ass`);
      writeFileSync(ass,narrationHookAss(hook,{font:/Inter/i.test(font)?"Inter":"DejaVu Sans"}));
      const read=(time)=>execFileSync("ffmpeg",["-v","error","-filter_threads","1","-f","lavfi","-i","color=c=black@0:s=1080x1920:r=10:d=3,format=rgba","-vf",`subtitles='${ass}':fontsdir='${fontDir}':alpha=1,alphaextract`,"-ss",String(time),"-frames:v","1","-pix_fmt","gray","-c:v","rawvideo","-threads","1","-f","rawvideo","pipe:1"],{maxBuffer:1080*1920+1024,env:{...process.env,XDG_CACHE_HOME:dir}});
      const bitmap=read(0);
      assert.equal(bitmap.length,1080*1920);
      let x0=1080,x1=0,y0=1920,y1=0,visible=0;
      for(let j=0;j<bitmap.length;j++)if(bitmap[j]){const x=j%1080,y=Math.floor(j/1080);x0=Math.min(x0,x);x1=Math.max(x1,x);y0=Math.min(y0,y);y1=Math.max(y1,y);visible++;}
      assert.ok(visible>500,`hook missing: ${hook}`);
      assert.ok(x0>=Math.ceil(1080*.12)&&1080-x1-1>=Math.ceil(1080*.12),`unsafe hook bounds x${x0}..${x1}`);
      assert.ok(y0>=120&&y1<720,`hook outside intended top area ${y0}..${y1}`);
      assert.ok(read(2.6).every(v=>v===0),"hook survives past declared hold");
    }
  }finally{rmSync(dir,{recursive:true,force:true});}
});

test("actual MP4 with truncated video and full-duration silence fails narration stream gate",async(t)=>{
  if(!hasFfmpeg())return t.skip("ffmpeg not available");
  const dir=mkdtempSync(join(tmpdir(),"short-truncated-"));
  try{
    const file=join(dir,"truncated.mp4");
    // Deliberately pathological media fixture: 12 frames, 2s silent audio.
    execFileSync("ffmpeg",["-v","error","-y","-f","lavfi","-i","color=c=red:s=320x180:r=30:d=0.4,setsar=1","-f","lavfi","-i","anullsrc=r=48000:cl=mono:d=2","-c:v","libx264","-preset","ultrafast","-pix_fmt","yuv420p","-c:a","aac",file]);
    const p=await probeShort(file);
    assert.ok(p.seconds>=1.9);
    assert.equal(p.videoFrames,12);
    await assert.rejects(assertNarrationShortStreams(file,2,true),/stream coverage incomplete/);
    const q=await measureShortEvidence({file,span:{start:0,end:2},rawWords:null,ass:null,master:null});
    assert.ok(q.failedChecks.includes("video-stream-coverage"));
    const r=await shortsFromRun({run:dir,film:file,out:join(dir,"out"),kind:"narration",shorts:[{id:"short-1",start:0,end:2,hook:"A safe diagnostic example"}]});
    assert.equal(r.count,0);
    assert.equal(r.shorts[0].failed,"requested span extends beyond source video");
  }finally{rmSync(dir,{recursive:true,force:true});}
});

test("source opening proxy rejects dense text, near-static and flat pictures without claiming event truth",()=>{
  const f=Uint8Array.from({length:480*270},(_,i)=>i%250);
  const g=Uint8Array.from(f,x=>(x+70)%256);
  assert.equal(classifyOpeningFrames([f,f,f],null).status,"reject");
  assert.equal(classifyOpeningFrames([f,g,f],{wordCount:30,lineCount:5,creditLike:false}).status,"reject");
  assert.equal(classifyOpeningFrames([f,g,f],null).status,"unknown");
  assert.equal(classifyOpeningFrames([f,g,f],{wordCount:2,lineCount:1,creditLike:false}).status,"candidate");
  assert.match(classifyOpeningFrames([f,g,f],{wordCount:2,lineCount:1,creditLike:false}).reason,/unverified/);
});
test("real ffmpeg source opening observation rejects a flat title fixture without audio",async(t)=>{
  if(!hasFfmpeg())return t.skip("ffmpeg not available");
  const dir=mkdtempSync(join(tmpdir(),"short-opening-"));
  try{
    const f=join(dir,"flat.mp4");
    execFileSync("ffmpeg",["-v","error","-y","-f","lavfi","-i","color=c=black:s=320x180:r=30:d=2","-an","-c:v","libx264","-preset","ultrafast","-pix_fmt","yuv420p",f]);
    const r=inspectSourceOpening({film:f,start:.25});
    assert.equal(r.status,"reject");
    assert.match(r.reason,/dark|flat/);
  }finally{rmSync(dir,{recursive:true,force:true});}
});

test("joined timeline plain card and black intervals are distinguishable from explanatory diagram",()=>{
 const timeline={video:[{start:0,end:.6,type:"card",text:"dedication"},{start:.6,end:1,type:"clip"},{start:1,end:2,type:"card",chart:{title:"Water flow"}}]};
 assert.deepEqual(timelineOpening(timeline,0),{available:true,plainCardSeconds:.6,heldSeconds:0});
 assert.equal(timelineOpening(timeline,1).plainCardSeconds,0);
 assert.equal(timelineOpening(timeline,3).available,false);
});

test("early rhythm and coarse hashes report planned held picture repetition, not semantic identity",()=>{
 const timeline={video:[{start:0,end:5,type:"clip",held:true,url:"same"},{start:5,end:8,type:"clip",still:true,url:"same"}]};
 assert.deepEqual(earlyRhythm(timeline,0),{available:true,sourceChanges:0,longestHeldSeconds:8,coveredSeconds:8});
 const f=Uint8Array.from({length:480*270},(_,i)=>Math.floor(i/480)%250);
 assert.match(openingFingerprint(f),/^[0-9a-f]{16}$/);
 assert.equal(openingFingerprint(f),openingFingerprint(f));
});


test("reviewed opening topic is a separate bounded ASS event, legacy hook remains unchanged",()=>{
 const legacy=narrationHookAss("The dam gave way",{seconds:3});assert.doesNotMatch(legacy,/Style: Topic/);
 const reviewed=narrationHookAss("The dam gave way",{seconds:3,topic:"Teton Dam 1976"});assert.match(reviewed,/Style: Topic/);assert.match(reviewed,/Topic,,0,0,0,,.*Teton Dam 1976/);assert.match(reviewed,/Hook,,0,0,0,,.*The dam gave way/);
});

test("a plain picture is shown large; a card, a drawing and words on a picture keep the whole frame",()=>{
  const v=[{type:"clip",start:8,end:12},{type:"clip",start:12,end:14},{type:"clip",start:14,end:15,moment:{id:"ON"}},{type:"card",start:15,end:17},{type:"clip",start:17,end:18,text:"67 workers"},{type:"clip",start:18,end:30}];
  assert.deepEqual(largePictureSpans(v,{start:10,end:20}),[[0,4],[8,10]]);
  assert.deepEqual(largePictureSpans([],{start:0,end:5}),[]);
  const g=largePictureGraph([[0,4],[8,10]]);
  assert.match(g,/enable='gte\(t,0\.000000\)\*lt\(t,4\.000000\)\+gte\(t,8/);
  assert.match(g,/\[framed\]$/);
});
