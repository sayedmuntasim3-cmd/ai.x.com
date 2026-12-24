import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { execFileSync } from "node:child_process";
import { mkdirSync,mkdtempSync,readFileSync,rmSync,symlinkSync,writeFileSync,existsSync } from "node:fs";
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
  mkdirSync(opts.out,{recursive:true});
  writeFileSync(join(opts.out,"short-1.mp4"),"obsolete prior output");
  writeFileSync(join(opts.out,"standalone-delivery.json"),JSON.stringify({ready:true,downloads:[{name:"short-1.mp4"}]}));
  const wrong=await shortsFromRun(opts);assert.equal(wrong.count,0);assert.match(wrong.reason,/differs/);
  const delivery=JSON.parse(readFileSync(join(opts.out,"standalone-delivery.json"),"utf8"));
  assert.equal(delivery.state,"render-failed");assert.equal(delivery.ready,false);assert.deepEqual(delivery.downloads,[]);
  assert.equal(readFileSync(join(opts.out,"short-1.mp4"),"utf8"),"obsolete prior output","never deletes old review media");
  const terms=compileShortsFirstBrief(example).narration.split(/\s+/);
  writeFileSync(join(dir,"words.json"),JSON.stringify({estimated:false,words:terms.map((text,i)=>({text,start:i*.4,end:(i+1)*.4}))}));
  const missing=await shortsFromRun(opts);assert.equal(missing.count,0);assert.match(missing.reason,/reviewed portrait visual coverage/);
  assert.equal(JSON.parse(readFileSync(join(opts.out,"standalone-delivery.json"),"utf8")).state,"render-failed");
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

test("standalone visual catalog compiles real word boundaries and refuses ambiguous, mistimed or unrelated reviewed assets",async()=>{
 const {compileShortsFirstBrief,validateShortsFirstNarration,compileStandaloneVisualCatalog}=await import("./shorts-editorial.mjs");
 const brief=JSON.parse(readFileSync(new URL("../docs/missions/SHORTS-STFRANCIS-STANDALONE-BRIEF.json",import.meta.url),"utf8"));const b=compileShortsFirstBrief(brief),raw={estimated:false,words:b.narration.split(/\s+/).map((text,i)=>({text,start:i*.4,end:(i+1)*.4}))};const proof=validateShortsFirstNarration(brief,raw);
 const entries=brief.beats.map((beat,i)=>{const f=brief.facts.find(f=>beat.factIds.includes(f.id));return {reviewed:true,startAnchor:beat.spoken.split(/\s+/).slice(0,4).join(" "),factIds:f?[f.id]:[],questionReview:!f&&beat.kind==="question",visual:{kind:"photo",anchor:f?.anchor??beat.spoken.split(/\s+/).slice(0,4).join(" "),asset:`source-${i}.jpg`}};});
 const catalog={version:1,basis:"reviewed-shorts-first-visual-catalog",reviewed:true,topic:brief.topic,hook:brief.beats[0].spoken,entries};
 const compiled=compileStandaloneVisualCatalog(catalog,proof,raw);assert.equal(compiled.ready,false);assert.equal(compiled.entries[0].beats[0].start,0);assert.equal(compiled.entries[0].beats.at(-1).end,proof.end);assert.equal(compiled.entries[0].beats.length,entries.length);
 for(let i=1;i<compiled.entries[0].beats.length;i++)assert.equal(compiled.entries[0].beats[i-1].end,compiled.entries[0].beats[i].start);
 const fake=structuredClone(catalog);fake.entries[1].visual.start=0;assert.throws(()=>compileStandaloneVisualCatalog(fake,proof,raw),/invented time/);
 const unrelated=structuredClone(catalog);unrelated.entries[1].factIds=entries[0].factIds;assert.throws(()=>compileStandaloneVisualCatalog(unrelated,proof,raw),/cited reviewed story fact/);
 const wrong=structuredClone(catalog);wrong.entries[1].startAnchor="this quote does not occur";assert.throws(()=>compileStandaloneVisualCatalog(wrong,proof,raw),/missing or ambiguous/);
 const overlap=structuredClone(catalog);overlap.entries[1].startAnchor=overlap.entries[0].startAnchor;assert.throws(()=>compileStandaloneVisualCatalog(overlap,proof,raw),/strictly ordered/);
 const spoof=structuredClone(catalog);spoof.entries[1].visual.generatedNative={};assert.throws(()=>compileStandaloneVisualCatalog(spoof,proof,raw),/render receipts/);
});

test("standalone catalog cannot fall back to legacy picker without a measured brief",async t=>{
 if(!hasFfmpeg())return t.skip("ffmpeg unavailable");const dir=mkdtempSync(join(tmpdir(),"short-catalog-without-brief-"));
 try{const {words}=fixture(dir);writeFileSync(join(dir,"words.json"),JSON.stringify(words));writeFileSync(join(dir,"shorts-first-visual-catalog.json"),JSON.stringify({version:1}));const r=await shortsFromRun({run:dir,film:join(dir,"a.jpg"),kind:"narration",out:join(dir,"output")});assert.equal(r.count,0);assert.match(r.reason,/requires a measured standalone brief/);assert.equal(existsSync(join(dir,"output","short-1.mp4")),false);}finally{rmSync(dir,{recursive:true,force:true});}
});

test("free-form source licence is never worldwide commercial clearance; explicit restriction blocks",async()=>{
 const {assessShortVisualRights}=await import("./shorts-editorial.mjs");const b={sha256:"a".repeat(64),sourcePage:"https://example.org/source",licence:"Public domain US"};
 const r=assessShortVisualRights([b,{...b,licence:"Archival rights pending review"}]);assert.equal(r.total,2);assert.equal(r.unreviewed,1);assert.equal(r.blocked,1);assert.equal(r.ready,false);
 const review={status:"declared-commercial",reviewed:true,territory:"worldwide",basis:"commercial-license",sourcePage:b.sourcePage,assetSha256:b.sha256,evidence:"Reviewed rights record for this source asset"};
 assert.equal(assessShortVisualRights([{...b,rightsReview:review}]).declaredCommercial,1);assert.equal(assessShortVisualRights([{...b,rightsReview:{...review,territory:"US"}}]).blocked,1);assert.equal(assessShortVisualRights([{...b,rightsReview:{...review,assetSha256:"b".repeat(64)}}]).blocked,1);assert.equal(assessShortVisualRights([{...b,licence:"Review only; rights pending",rightsReview:review}]).blocked,1);
});

test("an encoded still or unreviewed video cannot earn moving-source action credit",async t=>{
 if(!hasFfmpeg())return t.skip("ffmpeg unavailable");const dir=mkdtempSync(join(tmpdir(),"short-source-action-"));
 try{const {words,entry}=fixture(dir);const b=entry.beats[0],o=join(dir,"encoded.mp4");
 const create=(source)=>execFileSync("ffmpeg",["-v","error","-y","-f","lavfi","-i",source,"-t","1","-c:v","libx264","-threads","1","-pix_fmt","yuv420p",o]);
 create("color=c=red:s=320x180:r=30");Object.assign(b,{kind:"video",asset:"encoded.mp4",sha256:createHash("sha256").update(readFileSync(o)).digest("hex"),sourceIn:0});
 const opts={words,assetRoot:dir,allowShortFixture:true};assert.equal((await validateEditorialEntry(entry,opts)).sourceMotionShare,0);
 b.motionReview={status:"independent-action-reviewed",reviewed:true,sourcePage:b.sourcePage,assetSha256:b.sha256,review:"Test declaration; encoded static raster must not gain credit",intervals:[{start:0,end:1,action:"fixture"}]};
 assert.equal((await validateEditorialEntry(entry,opts)).sourceMotionShare,0);
 create("testsrc2=size=320x180:rate=30");b.sha256=createHash("sha256").update(readFileSync(o)).digest("hex");b.motionReview.assetSha256=b.sha256;
 const actual=await validateEditorialEntry(entry,opts);assert.equal(actual.sourceMotionShare,.5);assert.equal(actual.beats[0].sourceMotion.intervals[0].credited,true);assert.equal(actual.ready,false);
 }finally{rmSync(dir,{recursive:true,force:true});}
});

test("standalone download manifest binds exact current files, keeps rights/motion blockers, and never marks review as ready",async()=>{
 const {writeStandaloneDelivery,standaloneDeliveryState}=await import("./shorts-standalone-delivery.mjs");
 const dir=mkdtempSync(join(tmpdir(),"short-delivery-review-"));
 try{
  const voice=[..."The dam gave way. Eleven people died.".split(" ").map((text,i)=>({text,start:i*.3,end:i*.3+.24})),..."The first alarm was credited to a patrolman.".split(" ").map((text,i)=>({text,start:34+i*.4,end:34+i*.4+.36})),..."That gave people downstream time to escape.".split(" ").map((text,i)=>({text,start:46+i*.4,end:46+i*.4+.36}))];
  const words={estimated:false,words:voice};
  const topic="Example Dam 1928",beats=[{kind:"photo",start:0,end:1.4,anchor:"the dam gave way",sourcePage:"https://example.org/after"},{start:34,end:38,anchor:"first alarm",sourcePage:"https://example.org/alarm"}];
  const packaging={version:1,reviewed:true,subject:"Example Dam",phrase:"The First Alarm",phraseKind:"named-event",openingAnchor:"The dam gave way",answerAnchor:"people downstream time to escape",topicSourcePage:beats[0].sourcePage,phraseSourcePage:beats[1].sourcePage,coverFrame:10};
  // These are serialization fixtures only, not media or evidence of rendering.
  const file=join(dir,"short-1.mp4"),cover=join(dir,"short-1.cover.jpg");
  writeFileSync(file,"test MP4 placeholder");writeFileSync(cover,"test JPEG placeholder");
  const sha=f=>createHash("sha256").update(readFileSync(f)).digest("hex");
  const row={id:"short-1",file,width:1080,height:1920,start:0,end:49,seconds:49,editorial:{topic,beats,packaging,coverProof:{frame:10,width:1080,height:1920,sha256:sha(cover)},rights:{total:2,blocked:1,unreviewed:1,ready:false},sourceMotionShare:.53},quality:{ready:false,score:null,failedChecks:["source-rights-review","premium-motion-floor"],unknownChecks:["general-audience-review","/workspace/private"]}};
  const report={count:1,shorts:[row]},read=()=>JSON.parse(readFileSync(join(dir,"standalone-delivery.json"),"utf8"));
  standaloneDeliveryState(dir,"rendering");assert.deepEqual(read().downloads,[]);
  await writeStandaloneDelivery(dir,report,words);
  let d=read();assert.equal(d.state,"review-only");assert.equal(d.ready,false);assert.equal(d.quality.ready,false);assert.equal(d.quality.score,null);assert.equal(d.kit.title,"Example Dam: The First Alarm");assert.equal(d.kit.coverFrame,10);
  assert.deepEqual(d.downloads.map(x=>x.sha256),[sha(file),sha(cover)]);assert.equal(d.evidence.sourceRights,"blocked");assert.equal(d.evidence.independentMotionShare,.53);assert.deepEqual(d.quality.failedChecks,["source-rights-review","premium-motion-floor"]);assert.deepEqual(d.quality.unknownChecks,["general-audience-review"]);assert.doesNotMatch(JSON.stringify(d),/\/workspace\/|\/tmp\/|example\.org/);
  writeFileSync(cover,"wrong prior frame");await writeStandaloneDelivery(dir,report,words);d=read();assert.equal(d.downloads.length,1);assert.equal(d.kit.coverFrame,null);
  await writeStandaloneDelivery(dir,{count:0,shorts:[{...row,failed:"/workspace/private"}]},words);assert.equal(read().state,"render-failed");assert.deepEqual(read().downloads,[]);
  const other=join(dir,"other.mp4");writeFileSync(other,"outside fixed slot");await writeStandaloneDelivery(dir,{count:1,shorts:[{...row,file:other}]},words);assert.deepEqual(read().downloads,[]);
 }finally{rmSync(dir,{recursive:true,force:true});}
});

test("actual decoded cover extraction rejects a zero-frame success instead of certifying stale JPEG",async t=>{
 if(!hasFfmpeg())return t.skip("ffmpeg unavailable");
 const {extractShortCover}=await import("./shorts.mjs");
 const dir=mkdtempSync(join(tmpdir(),"short-cover-current-"));
 try{
  const video=join(dir,"two-frames.mp4"),coverFile=join(dir,"short-1.cover.jpg");
  execFileSync("ffmpeg",["-v","error","-y","-f","lavfi","-i","color=c=blue:s=1080x1920:r=30","-frames:v","2","-an","-c:v","libx264","-threads","1","-pix_fmt","yuv420p",video]);
  const proof=await extractShortCover({video,coverFile,frame:1});
  assert.equal(proof.frame,1);assert.equal(proof.width,1080);assert.equal(proof.height,1920);
  const old=readFileSync(coverFile);
  assert.equal(proof.sha256,createHash("sha256").update(old).digest("hex"));
  // ffmpeg exits 0 when no selected frame exists; old code then probed
  // the old cover at the fixed path and incorrectly reported frame 10.
  await assert.rejects(extractShortCover({video,coverFile,frame:10}));
  assert.deepEqual(readFileSync(coverFile),old);
  await assert.rejects(extractShortCover({video,coverFile,frame:30}),/outside first second/);
 }finally{rmSync(dir,{recursive:true,force:true});}
});

test("standalone alternates require exact reviewed anchors, actual local digest and 9:16, never stock fallback",async t=>{
 if(!hasFfmpeg())return t.skip("ffmpeg unavailable");
 const {compileShortsFirstBrief,validateShortsFirstNarration,compileStandaloneVisualCatalog,selectStandaloneVisualCandidates}=await import("./shorts-editorial.mjs");
 const dir=mkdtempSync(join(tmpdir(),"short-reviewed-alternates-"));
 try{
  const brief=JSON.parse(readFileSync(new URL("../docs/missions/SHORTS-STFRANCIS-STANDALONE-BRIEF.json",import.meta.url),"utf8")),b=compileShortsFirstBrief(brief);
  const raw={estimated:false,words:b.narration.split(/\s+/).map((text,i)=>({text,start:i*.4,end:(i+1)*.4}))},proof=validateShortsFirstNarration(brief,raw);
  for(const [name,color,size] of [["good","blue","90x160"],["other","red","90x160"],["wide","green","160x90"]]){
   execFileSync("ffmpeg",["-v","error","-y","-f","lavfi","-i",`color=c=${color}:s=${size}`,"-frames:v","1","-threads","1",join(dir,name+".jpg")]);
  }
  const digest=name=>createHash("sha256").update(readFileSync(join(dir,name+".jpg"))).digest("hex");
  const entries=brief.beats.map((beat,i)=>{
   const f=brief.facts.find(f=>beat.factIds.includes(f.id)),anchor=f?.anchor??beat.spoken.split(/\s+/).slice(0,4).join(" ");
   const visual={kind:"photo",anchor,asset:"good.jpg",sha256:digest("good"),sourcePage:"https://example.org/photo",review:"Test review fixture"};
   const candidates=[{id:"wrong-digest",reviewed:true,visual:{...visual,sha256:"0".repeat(64)}},{id:"not-portrait",reviewed:true,visual:{...visual,asset:"wide.jpg",sha256:digest("wide")}},{id:"good",reviewed:true,visual},{id:"other",reviewed:true,visual:{...visual,asset:"other.jpg",sha256:digest("other")}}];
   return {reviewed:true,startAnchor:beat.spoken.split(/\s+/).slice(0,4).join(" "),factIds:f?[f.id]:[],questionReview:!f&&beat.kind==="question",candidates};
  });
  const input={version:1,basis:"reviewed-shorts-first-visual-candidates",reviewed:true,topic:brief.topic,hook:brief.beats[0].spoken,entries};
  const opts={assetRoot:dir},selected=await selectStandaloneVisualCandidates(input,proof,raw,opts);
  assert.equal(selected.ready,false);assert.equal(selected.selection[0].selected,"good");assert.equal(selected.selection[1].selected,"other");assert.ok(selected.selection.every(r=>r.eligible===2));
  assert.equal(compileStandaloneVisualCatalog(selected.catalog,proof,raw).entries[0].beats.length,entries.length);
  const missing=structuredClone(input);missing.entries[0].candidates=missing.entries[0].candidates.slice(0,2);
  await assert.rejects(selectStandaloneVisualCandidates(missing,proof,raw,opts),/no reviewed local visual candidate for slot 1/);
  const bad=structuredClone(input);bad.entries[0].candidates[0].reviewed=false;await assert.rejects(selectStandaloneVisualCandidates(bad,proof,raw,opts),/individually reviewed alternatives/);
  const unrelated=structuredClone(input);unrelated.entries[1].candidates[3].visual.anchor="unrelated fabricated anchor";
  await assert.rejects(selectStandaloneVisualCandidates(unrelated,proof,raw,opts),/anchor not uniquely present/);
 }finally{rmSync(dir,{recursive:true,force:true});}
});
