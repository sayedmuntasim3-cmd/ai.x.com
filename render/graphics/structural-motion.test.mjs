import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {composeMechanism} from "./compose-mechanism.mjs";
import {planAnimations} from "./animation-plan.mjs";
import {normMechanism} from "./motion-kit.mjs";
import {directScenes, voiceScenes} from "./voice-scenes.mjs";
import {reconstruction} from "./reconstruction.mjs";

test("clearance moves one face without changing member length or inventing contact",()=>{
  for(const [text,from,to] of [
    ["The gap between the girders widened.",77,99],
    ["The clearance between two rails narrowed.",99,77],
    ["The expansion joint closed.",99,64],
    ["The gap at the expansion joint opened.",77,99]
  ]){
    const {parts}=normMechanism(composeMechanism(text).data);
    const [fixed,moving,,marker]=parts;
    assert.equal(fixed.x+fixed.width,64);
    assert.equal(moving.d,'M'+from+' 32h38v19h-38Z');
    assert.equal(moving.to.d,'M'+to+' 32h38v19h-38Z');
    assert.equal(marker.to.d,'M'+to+' 28V55');
  }
  for(const text of ["The gap narrowed.","The joint investigation closed.",
    "The expansion joint almost closed.","The expansion joint closed partially.",
    "The gap between rails widened and then narrowed.","The expansion joint never closed."])
    assert.equal(composeMechanism(text),null,text);
});

test("clearance uses spoken time and respects owner and timed holds",()=>{
  const text="The gap between rails widened.";
  const words=text.split(" ").map((text,i)=>({text,start:10+i*.7}));
  for(const flags of [{},{owner:true},{timed:true}]){
    const video=[{type:"clip",start:10,end:16,still:true,said:text,...flags}];
    const [row]=planAnimations({video,captions:[{text,words,start:10,end:15}]});
    if(flags.owner||flags.timed) assert.equal(row.reason,"protected");
    else assert.ok(Math.abs(row.actionAt-2.8)<1e-8);
  }
});

test("Tacoma narration cues growing oscillation on twist, separate from collapse",()=>{
  const {beats}=JSON.parse(readFileSync(new URL("../../engine/data/shot-scripts/tacoma-narrows.json",import.meta.url)));
  const captions=beats.map(({text},i)=>({text,start:i*6,end:i*6+6}));
  const events=voiceScenes(captions);
  assert.ok(events.some(e=>e.kind==="deck-oscillation"));
  assert.ok(events.some(e=>e.kind==="bridge"));
  const split=[{text:"The deck began to",start:0,end:1},
    {text:"twist, with one side rising while the other fell.",start:1,end:4}];
  const shot={type:"clip",start:0,end:5,still:true,timed:true};
  const video=[shot];
  assert.equal(directScenes({captions:split,video})[0].actionAt,1);
  assert.equal(video[0].graphic.data.simulation,"deck-twist");
  for(const flags of [{owner:true},{locked:true},{still:false},{coldOpen:true},{end:2.4}])
    assert.deepEqual(directScenes({captions:split,video:[{...shot,...flags}]}),[]);
  assert.deepEqual(directScenes({captions:split,video:[shot,{start:5,end:1500,type:"clip"}]}),[]);
  for(const text of ["The deck twists.","The deck never twisted, one side rose and the other fell.",
    "The deck twisted, one side rose and the other fell in a simulation."])
    assert.deepEqual(voiceScenes([{text,start:0,end:5}]),[]);
});

test("deck mesh stays in frame, keeps its ends fixed and rewinds deterministically",()=>{
  for(const kind of ["deck-twist","deck-oscillation"]){
    function frame(t,at=1){
      const xy=[];
      const point=(x,y)=>{
        assert.ok(x>0 && x<960 && y>0 && y<540);
        xy.push([x,y]);
      };
      const noop=()=>{};
      const ctx={clearRect:noop,beginPath:noop,moveTo:point,lineTo:point,closePath:noop,fill:noop,stroke:noop};
      reconstruction({getContext:()=>ctx,width:960,height:540},kind,t,6,at);
      return xy;
    }
    const early=frame(.5);
    assert.ok(early.length>100);
    assert.deepEqual(early,frame(.5,5));
    // Compare at identical camera time so a moving camera cannot pass for twist.
    const level=frame(4,5), moving=frame(4);
    assert.notDeepEqual(moving,level);
    const fixed=new Set(level.map(p=>p.join(",")));
    assert.ok(moving.filter(p=>fixed.has(p.join(","))).length>=8);
    assert.deepEqual(frame(.5),early);
  }
});
