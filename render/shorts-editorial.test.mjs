import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { execFileSync } from "node:child_process";
import { mkdtempSync,readFileSync,rmSync,symlinkSync,writeFileSync,existsSync } from "node:fs";
import {tmpdir} from "node:os";
import {join} from "node:path";
import {test} from "node:test";
import {validateEditorialEntry,renderEditorialPicture} from "./shorts-editorial.mjs";
import {findFont,shortsFromRun} from "./shorts.mjs";

const hasFfmpeg=()=>{try{execFileSync("ffmpeg",["-version"]);return true;}catch{return false;}};
function fixture(dir){
 for(const [id,color] of [["a","red"],["b","blue"]]){
  execFileSync("ffmpeg",["-v","error","-y","-f","lavfi","-i",`color=c=${color}:s=320x180:d=0.1`,"-frames:v","1","-threads","1",join(dir,id+".jpg")]);
 }
 const words={estimated:false,words:[
  {text:"The",start:0,end:.28},{text:"river",start:.28,end:.62},{text:"rose.",start:.62,end:1},
  {text:"The",start:1,end:1.3},{text:"water",start:1.3,end:1.65},{text:"fell.",start:1.65,end:2},
 ]};
 const mk=(id,start,end,anchor)=>({start,end,asset:id+".jpg",sha256:createHash("sha256").update(readFileSync(join(dir,id+".jpg"))).digest("hex"),
  sourceTitle:"Synthetic visual-only fixture",sourcePage:"https://example.org/fixture",licence:"fixture",credit:"Test fixture",label:"TEST PHOTO",review:"reviewed fixture; no actual event claim",kind:"photo",anchor});
 const entry={id:"short-1",start:0,end:2,topic:"TEST ONLY",hook:"The river rose",basis:"reviewed-existing-source",beats:[mk("a",0,1,"The river rose"),mk("b",1,2,"The water fell")]};
 return {words,entry};
}
test("editorial plan binds complete frame grid, exact source words, digest, reviewed crop and local asset scope",async t=>{
 if(!hasFfmpeg())return t.skip("ffmpeg unavailable");
 const dir=mkdtempSync(join(tmpdir(),"short-editorial-"));
 try{
  const {words,entry}=fixture(dir), opts={words,assetRoot:dir,allowShortFixture:true};
  const p=await validateEditorialEntry(entry,opts);
  assert.equal(p.totalFrames,60);assert.equal(p.beats.length,2);assert.equal(p.ready,false);
  assert.deepEqual(p.beats.map(b=>b.frames),[30,30]);
  const bad=structuredClone(entry);bad.beats[1].start=1.1;
  await assert.rejects(validateEditorialEntry(bad,opts),/coverage/);
  const wrong=structuredClone(entry);wrong.beats[0].anchor="invented sentence";
  await assert.rejects(validateEditorialEntry(wrong,opts),/spoken anchor/);
  const digest=structuredClone(entry);digest.beats[0].sha256="0".repeat(64);
  await assert.rejects(validateEditorialEntry(digest,opts),/digest mismatch/);
  const crop=structuredClone(entry);crop.beats[0].crop={x:300,y:0,w:100,h:180};crop.beats[0].cropReview="reviewed";
  await assert.rejects(validateEditorialEntry(crop,opts),/outside original image/);
  const path=structuredClone(entry);path.beats[0].asset="../a.jpg";
  await assert.rejects(validateEditorialEntry(path,opts),/provenance/);
  symlinkSync(join(dir,"a.jpg"),join(dir,"link.jpg"));const symlink=structuredClone(entry);symlink.beats[0].asset="link.jpg";
  await assert.rejects(validateEditorialEntry(symlink,opts),/symlinks/);
  await assert.rejects(validateEditorialEntry(entry,{...opts,words:{...words,estimated:true}}),/measured source words/);
  await assert.rejects(validateEditorialEntry(entry,{...opts,allowShortFixture:false}),/length/);
 }finally{rmSync(dir,{recursive:true,force:true});}
});
test("actual clean-source portrait montage cuts exactly between existing visual assets, no source audio",async t=>{
 if(!hasFfmpeg()||!findFont())return t.skip("ffmpeg/font unavailable");
 const dir=mkdtempSync(join(tmpdir(),"short-editorial-render-"));
 try{
  const {words,entry}=fixture(dir);
  const p=await validateEditorialEntry(entry,{words,assetRoot:dir,allowShortFixture:true});
  const out=await renderEditorialPicture(p,{workDir:join(dir,"render"),fontFile:findFont()});
  const probe=JSON.parse(execFileSync("ffprobe",["-v","error","-show_entries","stream=codec_type,width,height,nb_frames","-of","json",out]));
  assert.equal(probe.streams.length,1);assert.equal(probe.streams[0].codec_type,"video");
  assert.equal(Number(probe.streams[0].nb_frames),60);assert.deepEqual([probe.streams[0].width,probe.streams[0].height],[1080,1920]);
  const pixel=ss=>execFileSync("ffmpeg",["-v","error","-ss",String(ss),"-i",out,"-frames:v","1","-an","-vf","crop=2:2:540:810,scale=1:1","-pix_fmt","rgb24","-f","rawvideo","-threads","1","pipe:1"]);
  const r=pixel(.4),b=pixel(1.4);assert.ok(r[0]>180&&r[2]<60);assert.ok(b[2]>180&&b[0]<60);
 }finally{rmSync(dir,{recursive:true,force:true});}
});

test("premium portrait cannot pass landscape matte or unsafe stretching; an explicit exact crop is allowed",async t=>{
 if(!hasFfmpeg())return t.skip("ffmpeg unavailable");
 const dir=mkdtempSync(join(tmpdir(),"short-full-presentation-"));
 try{
  const {words,entry}=fixture(dir);entry.presentation="full-screen";
  const opts={words,assetRoot:dir,allowShortFixture:true};
  await assert.rejects(validateEditorialEntry(entry,opts),/native 9:16/);
  for(const b of entry.beats){b.crop={x:110,y:10,w:90,h:160};b.cropReview="reviewed visual-only fixture";}
  const p=await validateEditorialEntry(entry,opts);
  assert.equal(p.presentation,"full-screen");
  assert.equal(p.sourceMotionShare,0);
  assert.equal(p.ready,false);
 }finally{rmSync(dir,{recursive:true,force:true});}
});

test("review can preserve a portrait archive image but cannot call an all-still edit a premium candidate",async t=>{
 if(!hasFfmpeg())return t.skip("ffmpeg unavailable");
 const dir=mkdtempSync(join(tmpdir(),"short-premium-motion-"));
 try{
  const {words,entry}=fixture(dir);entry.presentation="full-screen";entry.purpose="premium-candidate";
  for(const b of entry.beats){b.crop={x:110,y:10,w:90,h:160};b.cropReview="reviewed visual-only fixture";}
  await assert.rejects(validateEditorialEntry(entry,{words,assetRoot:dir,allowShortFixture:true}),/at least 80% moving/);
 }finally{rmSync(dir,{recursive:true,force:true});}
});

test("actual full-screen picture rejects the old matte: all corner pixels come from the reviewed source crop",async t=>{
 if(!hasFfmpeg()||!findFont())return t.skip("ffmpeg/font unavailable");
 const dir=mkdtempSync(join(tmpdir(),"short-portrait-pixels-"));
 try{
  const {words,entry}=fixture(dir);entry.presentation="full-screen";
  for(const b of entry.beats){b.crop={x:110,y:10,w:90,h:160};b.cropReview="reviewed visual-only fixture";}
  const p=await validateEditorialEntry(entry,{words,assetRoot:dir,allowShortFixture:true});
  const out=await renderEditorialPicture(p,{workDir:join(dir,"render"),fontFile:findFont()});
  for(const [at,channel] of [[.4,0],[1.4,2]]){
   const b=execFileSync("ffmpeg",["-v","error","-ss",String(at),"-i",out,"-frames:v","1","-an","-vf","scale=12:20","-pix_fmt","rgb24","-f","rawvideo","-threads","1","pipe:1"]);
   for(const [x,y] of [[0,0],[11,0],[0,19],[11,19]])assert.ok(b[(y*12+x)*3+channel]>170,"full-screen crop corner shows the actual source, not matte");
  }
 }finally{rmSync(dir,{recursive:true,force:true});}
});

test("shared reviewed visual timeline auto-compiles a complete portrait candidate; missing, still-only or unreviewed evidence does not become a premium cut",async()=>{
 const {compileReviewedEditorial}=await import("./shorts-editorial.mjs");
 // One measured word per second, twelve four-word sentences, 48 s.
 const lines=["The river rose quickly.","The old dam cracked.","Engineers saw the warning.","A hidden gate failed.","The river changed direction.","Water rushed through cracks.","The flood threatened homes.","Crews opened emergency gates.","The spillway redirected water.","The pressure slowly dropped.","The flood finally stopped.","Exactly 100 homes survived."];
 const words={estimated:false,words:lines.join(" ").split(" ").map((text,i)=>({text,start:i,end:i+1}))};
 const beats=Array.from({length:12},(_,i)=>({start:i*4,end:(i+1)*4,reviewed:true,presentation:"full-screen",kind:"graphic",review:"reviewed fixture",anchor:lines[i],reviewedHook:i===0?"The river rose":undefined}));
 const manifest={version:1,basis:"reviewed-visual-timeline",topic:"TEST ONLY",beats};
 const plan=compileReviewedEditorial(manifest,words,{count:3,duration:48});
 assert.equal(plan.entries.length,1);assert.equal(plan.entries[0].start,0);assert.equal(plan.entries[0].end,48);
 assert.equal(plan.entries[0].beats.length,12);assert.equal(plan.entries[0].purpose,"review");assert.equal(plan.ready,false);
 const gap=structuredClone(manifest);gap.beats.splice(6,1);assert.equal(compileReviewedEditorial(gap,words).entries.length,0);
 const still=structuredClone(manifest);still.beats.forEach(b=>b.kind="photo");assert.equal(compileReviewedEditorial(still,words).entries.length,0);
 const unknown=structuredClone(manifest);unknown.beats[0].reviewed=false;assert.throws(()=>compileReviewedEditorial(unknown,words),/invalid/);
 assert.equal(compileReviewedEditorial(manifest,words,{duration:40}).entries.length,0);
 const repetitive={estimated:false,words:Array.from({length:48},(_,i)=>({text:["The","river","rose","quickly."][i%4],start:i,end:i+1}))};
 assert.equal(compileReviewedEditorial(manifest,repetitive).entries.length,0);
});

 test("invalid reviewed editorial ID is rejected before any caption filename is written",async t=>{
 if(!hasFfmpeg())return t.skip("ffmpeg unavailable");
 const dir=mkdtempSync(join(tmpdir(),"short-editorial-id-"));
 try{
  const {words,entry}=fixture(dir);writeFileSync(join(dir,"words.json"),JSON.stringify(words));
  writeFileSync(join(dir,"shorts-editorial.json"),JSON.stringify({version:1,entries:[{...entry,id:"../escaped"}]}));
  await assert.rejects(shortsFromRun({run:dir,film:join(dir,"a.jpg"),kind:"narration",out:join(dir,"output")}),/invalid reviewed Shorts editorial entry/);
  assert.equal(existsSync(join(dir,"escaped.ass")),false);
 }finally{rmSync(dir,{recursive:true,force:true});}
});


test("upstream source verification alone cannot qualify irrelevant or ambiguous shots for portrait review",async()=>{
 const {auditReusableShortSources}=await import("./shorts-editorial.mjs");
 const shots=[{id:"s1",start:0,end:2},{id:"s2",start:2,end:4},{id:"s3",start:4,end:6}];
 const evidence=id=>({shot:id,status:"found",verified:true,review:{verdict:"VERIFIED"},rights:{verdict:"FREE",licenseId:"PDM-1.0"},source:{pageUrl:"https://example.org/source"}});
 const match=(id,namesLine)=>({id,namesLine,shows:true,held:false,kindMatch:"still"});
 const result=auditReusableShortSources({start:0,end:6,shots,matchRows:[match("s1",false),match("s2",true),match("s3",true)],mediaEvidence:[evidence("s1"),evidence("s2"),evidence("s3"),evidence("s3")]});
 assert.equal(result.ready,false);assert.equal(result.candidates,1);
 assert.ok(result.rows[0].reasons.includes("not-matched-to-this-spoken-line"));
 assert.ok(result.rows[2].reasons.includes("missing-or-ambiguous-joined-evidence"));
 assert.equal(result.rows[1].reviewCandidate,true);
 const duplicate=auditReusableShortSources({start:0,end:4,shots:[shots[1],shots[1]],matchRows:[match("s2",true)],mediaEvidence:[evidence("s2")]});assert.equal(duplicate.candidates,0);
});


test("audience story review requires a concrete reason to care and exact opening and payoff anchors; no automated success claim",async()=>{
 const {assessShortAudience}=await import("./shorts-editorial.mjs");
 const lines=["A wall looked safe.","A crack grew.","The wall failed."];
 const record={question:"Why did the wall fail?",whyCare:"People trust solid structures.",openingAnchor:"A wall looked safe",answerAnchor:"The wall failed",checks:{understandWithoutExpertise:true,curiosityInFirstSecond:false,concreteReasonToCare:true,answerDelivered:false,plainLanguage:true}};
 const a=assessShortAudience(record,lines);assert.equal(a.status,"needs-work");assert.equal(a.ready,false);assert.ok(a.rejected.includes("answerDelivered"));
 assert.equal(assessShortAudience({...record,answerAnchor:"An invented ending"},lines).status,"invalid");
 assert.equal(assessShortAudience(null,lines).status,"unreviewed");
});

test("Shorts-first source-grounded hook brief includes subject, stakes, question, turn and real payoff",async()=>{
 const {compileShortsFirstBrief}=await import("./shorts-editorial.mjs");
 const example=JSON.parse(readFileSync(new URL("../docs/missions/SHORTS-STFRANCIS-STANDALONE-BRIEF.json",import.meta.url),"utf8"));
 const b=compileShortsFirstBrief(example);assert.equal(b.ready,false);assert.equal(b.beats[0].spoken,"This dam broke. Hundreds died.");assert.ok(b.totalWords>=110);
 const vague=structuredClone(example);vague.beats[0].spoken="A piece fell apart.";assert.throws(()=>compileShortsFirstBrief(vague),/subject, stakes/);
 const fake=structuredClone(example);fake.facts[0].anchor="A fabricated claim";assert.throws(()=>compileShortsFirstBrief(fake),/exact reviewed fact/);
 const teaser=structuredClone(example);teaser.beats.at(-1).spoken="What will happen next?";teaser.facts.at(-1).anchor="What will happen next";assert.throws(()=>compileShortsFirstBrief(teaser),/compact answer/);
});

test("archive hook uses two digest-bound, uncropped-to-matte photographs and a silent 90-frame review",async t=>{
 if(!hasFfmpeg()||!findFont())return t.skip("ffmpeg/font unavailable");
 const {renderReviewedArchiveHook}=await import("./shorts-editorial.mjs");
 const dir=mkdtempSync(join(tmpdir(),"short-archive-hook-"));
 try{
  const {entry}=fixture(dir);
  const b=(k)=>({...entry.beats[k],reviewed:true,dateLabel:k===0?"BEFORE":"AFTER",cropReview:"reviewed fixture crops",portraitCrop:{x:110,y:10,w:90,h:160},comparisonCrop:{x:70,y:10,w:180,h:160}});
  const spec={reviewed:true,openingTitle:"TEST BEFORE",stakesTitle:"TEST AFTER",questionTitle:"WHY?",before:b(0),after:b(1)};
  const opts={assetRoot:dir,workDir:join(dir,"review"),fontFile:findFont()};
  const invalid=structuredClone(spec);invalid.after.portraitCrop.w=100;
  await assert.rejects(renderReviewedArchiveHook(invalid,opts),/preserve reviewed source geometry/);
  const wrong=structuredClone(spec);wrong.before.sha256="0".repeat(64);
  await assert.rejects(renderReviewedArchiveHook(wrong,opts),/digest mismatch/);
  await assert.rejects(renderReviewedArchiveHook({...spec,frameCounts:[1,30,30]},opts),/frame counts/);
  const actual=await renderReviewedArchiveHook(spec,opts);
  assert.equal(actual.frames,90);assert.equal(actual.seconds,3);assert.equal(actual.ready,false);assert.equal(actual.movingSourceShare,0);
  assert.deepEqual([actual.width,actual.height],[1080,1920]);
 }finally{rmSync(dir,{recursive:true,force:true});}
});

test("Shorts-first admission refuses substituted words, estimated voice, and a late hook",async()=>{
 const {compileShortsFirstBrief,validateShortsFirstNarration,validateShortsFirstVisualSpan}=await import("./shorts-editorial.mjs");
 const example=JSON.parse(readFileSync(new URL("../docs/missions/SHORTS-STFRANCIS-STANDALONE-BRIEF.json",import.meta.url),"utf8"));
 const b=compileShortsFirstBrief(example);
 const terms=b.narration.split(/\s+/),measured={estimated:false,words:terms.map((text,i)=>({text,start:i*.4,end:(i+1)*.4}))};
 const a=validateShortsFirstNarration(example,measured);assert.equal(a.ready,false);assert.equal(a.hookEnd,2);
 assert.ok(validateShortsFirstVisualSpan(a,[{start:a.start,end:a.end,hook:example.beats[0].spoken}]));
 assert.throws(()=>validateShortsFirstVisualSpan(a,[{start:a.start,end:a.end,hook:"more than fifty miles"}]),/actual opening hook/);
 assert.throws(()=>validateShortsFirstVisualSpan(a,[{start:4,end:a.end,hook:example.beats[0].spoken}]),/complete reviewed narration/);
 assert.throws(()=>validateShortsFirstNarration(example,{...measured,estimated:true}),/measured narration/);
 const wrong=structuredClone(measured);wrong.words[2].text="held";assert.throws(()=>validateShortsFirstNarration(example,wrong),/differs/);
 const late=structuredClone(measured);late.words[4].end=3.4;assert.throws(()=>validateShortsFirstNarration(example,late),/timing needs revision/);
});

test("explicit standalone brief blocks the legacy clip picker when voice or portrait coverage is missing",async t=>{
 if(!hasFfmpeg())return t.skip("ffmpeg unavailable");
 const dir=mkdtempSync(join(tmpdir(),"short-standalone-missing-"));
 try{
  const {compileShortsFirstBrief}=await import("./shorts-editorial.mjs");
  const example=JSON.parse(readFileSync(new URL("../docs/missions/SHORTS-STFRANCIS-STANDALONE-BRIEF.json",import.meta.url),"utf8"));
  const {words}=fixture(dir);writeFileSync(join(dir,"shorts-first-brief.json"),JSON.stringify(example));writeFileSync(join(dir,"words.json"),JSON.stringify(words));
  const opts={run:dir,film:join(dir,"a.jpg"),kind:"narration",out:join(dir,"output")};
  const wrong=await shortsFromRun(opts);assert.equal(wrong.count,0);assert.match(wrong.reason,/differs/);
  const terms=compileShortsFirstBrief(example).narration.split(/\s+/);
  writeFileSync(join(dir,"words.json"),JSON.stringify({estimated:false,words:terms.map((text,i)=>({text,start:i*.4,end:(i+1)*.4}))}));
  const missing=await shortsFromRun(opts);assert.equal(missing.count,0);assert.match(missing.reason,/reviewed portrait visual coverage/);
  assert.equal(existsSync(join(dir,"output","short-1.mp4")),false);
 }finally{rmSync(dir,{recursive:true,force:true});}
});

test("standalone existing audio is digest-bound to its measured ASR sidecar; a technical silent fixture is never ready",async t=>{
 if(!hasFfmpeg())return t.skip("ffmpeg unavailable");
 const {validateStandaloneVoiceReceipt}=await import("./shorts-editorial.mjs");
 const dir=mkdtempSync(join(tmpdir(),"short-voice-receipt-"));
 try{
  const audioFile=join(dir,"technical-silence.wav"),wordsFile=join(dir,"words.json");
  // Internal stream fixture only, never speech or deliverable audio.
  execFileSync("ffmpeg",["-v","error","-y","-f","lavfi","-i","anullsrc=r=16000:cl=mono","-t","1","-c:a","pcm_s16le",audioFile]);
  writeFileSync(wordsFile,JSON.stringify({estimated:false,words:[]}));
  const digest=f=>createHash("sha256").update(readFileSync(f)).digest("hex");
  const receipt={version:1,basis:"measured-voice-asr",estimated:false,audioSha256:digest(audioFile),wordsSha256:digest(wordsFile)};
  const opts={audioFile,wordsFile};const p=await validateStandaloneVoiceReceipt(receipt,opts);assert.equal(p.audioSeconds,1);assert.equal(p.ready,false);
  await assert.rejects(validateStandaloneVoiceReceipt(null,opts),/receipt required/);
  writeFileSync(wordsFile,JSON.stringify({estimated:true,words:[]}));
  await assert.rejects(validateStandaloneVoiceReceipt(receipt,opts),/digest mismatch/);
 }finally{rmSync(dir,{recursive:true,force:true});}
});

test("archival route annotation requires a reviewed approximate trace with exact endpoints",async()=>{
 const {validateArchiveRoute,archiveRouteFrame}=await import("./graphics/archive-route-short.mjs");
 const spec={version:1,reviewed:true,approximate:true,north:"left",asset:"map.png",sha256:"a".repeat(64),sourceTitle:"Technical map fixture",sourcePage:"https://example.org/map",licence:"Fixture",sourceCredit:"Source fixture",routeReview:"Test coordinate trace; not flood extent",distanceLabel:"50+ MILES",heading:"ROUTE",insetLabel:"River to ocean",crop:{x:0,y:0,w:90,h:160},points:[[100,500],[350,850],[700,1400]],labels:[{text:"DAM",pin:[100,500],label:[150,525]},{text:"OCEAN",pin:[700,1400],label:[715,1350]}]};
 assert.equal(validateArchiveRoute(spec),spec);
 const first=archiveRouteFrame(spec,0,6),last=archiveRouteFrame(spec,5.99,6);
 assert.ok(first.includes("Approximate route"));assert.ok(last.includes("700.0,1400.0"));assert.notEqual(first,last);
 assert.throws(()=>validateArchiveRoute({...spec,approximate:false}),/approximate trace/);
 assert.throws(()=>validateArchiveRoute({...spec,crop:{x:0,y:0,w:100,h:160}}),/9:16/);
 assert.throws(()=>validateArchiveRoute({...spec,labels:[spec.labels[0],{...spec.labels[1],pin:[90,90]}]}),/endpoints/);
});

test("generated stills remain identified illustrations, not historical photos or moving-source share",async t=>{
 if(!hasFfmpeg())return t.skip("ffmpeg unavailable");
 const dir=mkdtempSync(join(tmpdir(),"short-illustration-origin-"));
 try{
  const {words,entry}=fixture(dir),opts={words,assetRoot:dir,allowShortFixture:true};
  entry.presentation="full-screen";
  for(const b of entry.beats){b.crop={x:110,y:10,w:90,h:160};b.cropReview="reviewed crop";
    b.kind="illustration";b.assetOrigin="generated-illustration";b.illustrationFact=b.anchor;b.illustrationBasis="Illustrative scene based on reviewed fact, not archival footage";b.cameraReview={zoom:.06,note:"reviewed subject-safe camera movement"};
  }
  const p=await validateEditorialEntry(entry,opts);assert.equal(p.sourceMotionShare,0);assert.equal(p.ready,false);
  if(findFont()){const rendered=await renderEditorialPicture(p,{workDir:join(dir,"review"),fontFile:findFont()});assert.ok(existsSync(rendered));}
  const bad=structuredClone(entry);bad.beats[0].kind="photo";await assert.rejects(validateEditorialEntry(bad,opts),/cannot be labeled archival photo/);
  const wrong=structuredClone(entry);wrong.beats[0].illustrationFact="invented";await assert.rejects(validateEditorialEntry(wrong,opts),/source-grounded/);
  const zoom=structuredClone(entry);zoom.beats[0].cameraReview.zoom=.8;await assert.rejects(validateEditorialEntry(zoom,opts),/camera move/);
  entry.purpose="premium-candidate";await assert.rejects(validateEditorialEntry(entry,opts),/at least 80% moving/);
 }finally{rmSync(dir,{recursive:true,force:true});}
});

test("manually encoded graphics earn no native action credit even with forged matching receipt",async t=>{
 if(!hasFfmpeg())return t.skip("ffmpeg unavailable");
 const dir=mkdtempSync(join(tmpdir(),"short-native-motion-receipt-"));
 try{
  const {words,entry}=fixture(dir),p=join(dir,"graphic.mp4");
  execFileSync("ffmpeg",["-v","error","-y","-f","lavfi","-i","color=c=red:s=1080x1920:r=30:d=1","-an","-c:v","libx264","-threads","1","-pix_fmt","yuv420p",p]);
  const digest=createHash("sha256").update(readFileSync(p)).digest("hex"),b=entry.beats[0];
  Object.assign(b,{kind:"graphic",asset:"graphic.mp4",sha256:digest,sourceIn:0,graphicFact:b.anchor,graphicBasis:"Internal fixture; not actual movement",generatedNative:{key:"test-key",meaningfulMotionShare:.4}});
  const opts={words,assetRoot:dir,allowShortFixture:true};
  assert.equal((await validateEditorialEntry(entry,opts)).sourceMotionShare,0);
  writeFileSync(p+".verified.json",JSON.stringify({key:"test-key",sha256:digest,meaningfulMotionShare:.4}));
  const plan=await validateEditorialEntry(entry,opts);assert.equal(plan.sourceMotionShare,0);assert.equal(plan.ready,false);
  writeFileSync(p+".verified.json",JSON.stringify({key:"test-key",sha256:digest,meaningfulMotionShare:1}));
  assert.equal((await validateEditorialEntry(entry,opts)).sourceMotionShare,0);
 }finally{rmSync(dir,{recursive:true,force:true});}
});


test("archival document scans are source-grounded still evidence, not photos or moving source",async t=>{
 if(!hasFfmpeg())return t.skip("ffmpeg unavailable");
 const dir=mkdtempSync(join(tmpdir(),"short-doc-proof-"));
 try{
  const {words,entry}=fixture(dir),b=entry.beats[0];Object.assign(b,{kind:"document",assetOrigin:"archival-document",documentFact:b.anchor,documentExcerpt:"Reviewed report excerpt",documentBasis:"Original scanned report page, source evidence only"});
  const opts={words,assetRoot:dir,allowShortFixture:true};const p=await validateEditorialEntry(entry,opts);assert.equal(p.sourceMotionShare,0);assert.equal(p.beats[0].kind,"document");
  await assert.rejects(validateEditorialEntry({...entry,beats:[{...b,documentExcerpt:""},...entry.beats.slice(1)]},opts),/archival document/);
  await assert.rejects(validateEditorialEntry({...entry,beats:[{...b,kind:"photo"},...entry.beats.slice(1)]},opts),/cannot be labeled archival photo/);
 }finally{rmSync(dir,{recursive:true,force:true});}
});
