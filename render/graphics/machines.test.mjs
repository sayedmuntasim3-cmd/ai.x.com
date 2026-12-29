import {test} from "node:test";
import assert from "node:assert/strict";
import {voiceScenes,directScenes} from "./voice-scenes.mjs";
import {machineKinds} from "./machines.mjs";
import {graphicFor} from "./from-shot.mjs";
test("equipment requires a spoken operation and leaves locked shots intact",()=>{
  for(const [i,text] of ["Water turns the turbine.","The centrifugal pump moves water.",
    "The sluice gate lifted.","The crane hoisted a load.","The rocket engine ignited.",
    "A bulldozer pushed soil."].entries()){
    const captions=[{text,start:0,end:4}];
    const t={video:[{start:0,end:6,type:"clip",still:true,locked:true}],captions};
    assert.deepEqual(directScenes(t),[]);
    t.video[0].locked=false;
    assert.equal(directScenes(t).length,1);
    assert.equal(graphicFor(t.video[0]).data.simulation,machineKinds[i]);
  }
  for(const text of ["The crane stood idle.","Was the turbine spinning?","The rocket engine never fired."]){
    assert.deepEqual(voiceScenes([{text,start:0,end:5}]),[]);
  }
});

import {readFileSync} from "node:fs";
import {processEvents} from "./machines.mjs";
import {MECHANISM} from "./motion-kit.mjs";
import {loadPlaywright} from "./render-graphic.mjs";

test("well processes come from full narrated clauses with no project preset",()=>{
  const script=readFileSync(new URL("../../docs/voices/v5/26-deepwater-horizon-v5.txt",import.meta.url),"utf8");
  const captions=script.split(/(?<=[.!?])\s+/).map((text,i)=>({text,start:i*6,end:i*6+6}));
  const kinds=voiceScenes(captions).map(e=>e.kind);
  for(const [kind] of processEvents)assert.ok(kinds.includes(kind),kind);
  assert.equal(kinds.filter(k=>k==="fluid-change").length,2);
  for(const text of [
    "Gas expands as it rises?", "Gas never expanded as it rose.",
    "The drill pipe could have moved off center.", "Oil was not gushing from the broken pipe.",
    "The crew replaced seawater with heavy mud.", "The pipe was straight.",
    "Investigators disputed that the drill pipe moved off center.",
    "Cement was pumped down to seal the bottom and the gap around the casing but failed."
  ])assert.deepEqual(voiceScenes([{text,start:0,end:5}]),[],text);
});

test("spoken clock tolerates ASR spacing, protects denials and respects the shot budget",()=>{
  const captions=[{words:[{text:" The drill ",start:0},{text:" pipe",start:.5}]},
    {words:[{text:" had",start:1},{text:" buckled and",start:1.2},{text:" moved",start:1.6},{text:" off center. ",start:2}]}];
  const shot={type:"clip",still:true,start:0,end:6};
  const video=[shot];
  assert.equal(directScenes({video,captions})[0].actionAt,1.6);
  assert.equal(video[0].graphic.data.simulation,"pipe-offset");
  assert.deepEqual(directScenes({video,captions}),[]);
  for(const flags of [{end:3},{still:false},{licence:"owner"},{coldOpen:true},{locked:true},{map:{}},{graphic:{template:"chart"}}]){
    const original={...shot,...flags},list=[original];
    assert.deepEqual(directScenes({video:list,captions}),[]);
    assert.equal(list[0],original);
  }
  for(const visualPlan of [{never:["pipe-offset"]},{most:{"pipe-offset":0}}])
    assert.deepEqual(directScenes({video:[shot],captions,visualPlan}),[]);
  const words=[{text:" Never ",start:0},{text:"the bridge collapsed. ",start:1}];
  assert.deepEqual(voiceScenes([{words}]),[]);
});

test("browser: all process frames move on cue and reproduce after rewind",{skip:!loadPlaywright()},async()=>{
  const browser=await loadPlaywright().chromium.launch();
  try{
    for(const [kind,,title,outcome] of processEvents){
      const page=await browser.newPage({viewport:{width:960,height:540}});
      const errors=[];
      page.on("pageerror",error=>errors.push(error.message));
      const data={title,steps:["Reconstruction",outcome],simulation:kind,eventAt:1};
      await page.setContent(MECHANISM.html(data,{width:960,height:540,seconds:6,fps:30}));
      const frame=t=>page.evaluate(time=>{
        window.__seek(time);
        const canvas=document.querySelector("canvas");
        return canvas.toDataURL();
      },t);
      const start=await frame(.5);
      assert.equal(await frame(.8),start,kind);
      const mid=await frame(3);
      assert.notEqual(mid,start,kind);
      assert.notEqual(await frame(5.5),mid,kind);
      assert.equal(await frame(3),mid,kind);
      assert.deepEqual(errors,[],kind);
      await page.close();
    }
  }finally{await browser.close()}
});

test("process cues describe an action without guessing a failure or reading",()=>{
  for(const text of [
    "Did the pressure build back up?", "The pressure built back up to 400 psi.",
    "The pressure never built back up.", "The pressure might have built back up.",
    "If oil and gas flowed into the well, the crew would know.",
    "Oil and gas were flowing out of the well.", "Centralizers failed to keep the casing in the middle of the hole."
  ]) assert.deepEqual(voiceScenes([{text,start:0,end:5}]),[],text);
  for(const [text,kind] of [
    ["The pressure built back up.","pressure-return"],
    ["Oil and gas flowed into the well.","well-entry"],
    ["Centralizers keep the casing in the center of the hole.","casing-ring"]
  ]){
    const video=[{id:"a",type:"clip",still:true,start:0,end:6}];
    const cues=directScenes({video,captions:[{text,start:0,end:3}]});
    assert.equal(cues[0].kind,kind);
    assert.equal(video[0].graphic.data.eventAt,cues[0].at);
  }
});
