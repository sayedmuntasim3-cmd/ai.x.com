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
