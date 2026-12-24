// npm test enumerates suites explicitly. Include structural motion in this entry point.
import "./structural-motion.test.mjs";
import test from "node:test";
import assert from "node:assert/strict";
import {breach} from "./reconstruction.mjs";
import {voiceScenes,directScenes} from "./voice-scenes.mjs";

test("finite-volume dam release conserves water at reflecting boundaries",()=>{
  const mass=t=>breach(t).h.reduce((a,b)=>a+b,0);
  for (let i=1;i<=32;i++){
    const t=i/20;
    assert.ok(Math.abs(mass(t)-mass(0))<1e-8);
    assert.ok(breach(t).h.every(h=>h>0&&Number.isFinite(h)));
  }
  assert.ok(breach(.8).q[16]>0);
});

test("failure verb aligns across captions without rewiring a video source",()=>{
  const captions=[{start:0,end:1,text:"The dam"},{start:1,end:3,text:"gave way.",words:[{text:"gave",start:1.25},{text:"way.",start:1.6}]}];
  const t={captions,video:[{type:"clip",id:"a",start:0,end:3,still:true}]};
  assert.equal(directScenes(t)[0].actionAt,1.25);
  assert.deepEqual(directScenes(t),[]);
  assert.equal(t.video[0].graphic.data.simulation,"dam");
  assert.deepEqual(directScenes({captions,video:[{type:"clip",start:0,end:3}]}),[]);
  for(const text of ["The bridge never collapsed.","What if the tower fell?","The dam could have failed."])
    assert.deepEqual(voiceScenes([{text,start:0,end:4}]),[]);
});
