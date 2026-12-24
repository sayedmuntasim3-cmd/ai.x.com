import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { execFileSync } from "node:child_process";
import { mkdtempSync,readFileSync,rmSync,symlinkSync } from "node:fs";
import {tmpdir} from "node:os";
import {join} from "node:path";
import {test} from "node:test";
import {validateEditorialEntry,renderEditorialPicture} from "./shorts-editorial.mjs";
import {findFont} from "./shorts.mjs";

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
