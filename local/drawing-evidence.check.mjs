// node --test local/drawing-evidence.check.mjs
import test from "node:test";
import assert from "node:assert/strict";
import {validatePair,summarizeDrawingPairs,drawingReviewPage} from "./drawing-evidence.mjs";

const video=Array.from({length:20},(_,i)=>({id:"s"+i,start:i,end:i+1}));
const timeline={durationSeconds:20,video,captions:[{words:[{text:"pipe",start:.5}]}]};
const stats={drawingFates:video.map(()=>({fate:"drawn"})),
  drawingReceipts:video.map(v=>({id:v.id,seconds:1,template:"span"}))};
const report={durationSeconds:20,stats};
const sample=video.map(({start,end})=>({start,end}));
const review={sample,shortfall:0,delivered:20,requested:20};

test("a saved sample needs the same words, timing and twenty distinct delivered drawings",()=>{
  const check=(b=timeline,r=report,s=review)=>validatePair(timeline,b,r,s);
  assert.deepEqual(check(),sample);
  for(const word of [{text:"pipes",start:.5},{text:"pipe",start:.8}])
    assert.throws(()=>check({...timeline,captions:[{words:[word]}]}),/Narration/);
  assert.throws(()=>check(timeline,{...report,durationSeconds:21}),/duration/);
  assert.throws(()=>check(timeline,{...report,stats:{...stats,drawingReceipts:stats.drawingReceipts.slice(1)}}),/disagree/);
  for(const change of [{shortfall:1},{sample:sample.slice(1)},{sample:[sample[1],...sample.slice(1)]},
    {sample:[{start:0,end:1.1},...sample.slice(1)]},{sample:[{start:-1,end:0},...sample.slice(1)]}])
    assert.throws(()=>check(timeline,report,{...review,...change}));
});

test("decode per-pair orientation, keep ties and report uncertain evidence",()=>{
  const id="316479ab-efed-4531-92a5-85fb18987b60";
  const key={id,rows:sample.map((s,i)=>({...s,candidate:i%2?"A":"B"}))};
  const rows=sample.map((_,i)=>({number:i+1,A:"clear",B:"clear",note:"",choice:"A"}));
  rows[0].choice="tie";rows[1].choice="neither";rows[3].A="uncertain";rows[4].A="wrong";
  const result=summarizeDrawingPairs(key,{id,rows});
  assert.deepEqual(result.preference,{candidate:9,main:9,tie:1,neither:1});
  assert.equal(result.candidateFlags,1);
  assert.deepEqual(result.flags.map(f=>[f.start,f.version]),[[3,"candidate"],[4,"main"]]);
  for(const invalid of [{id:"other",rows},{id,rows:rows.slice(1)},{id,rows:[{...rows[0],A:""},...rows.slice(1)]},
    {id,rows:[rows[1],...rows.slice(1)]}]) assert.throws(()=>summarizeDrawingPairs(key,invalid));
  assert.doesNotMatch(drawingReviewPage(id),/candidate|film\.mp4|drawingReceipts|key\.json/);
});
