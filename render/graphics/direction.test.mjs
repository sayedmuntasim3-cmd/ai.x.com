import test from "node:test";
import assert from "node:assert/strict";
import {directCamera,light} from "./direction.mjs";
import {animationAudit} from "./animation-plan.mjs";
import {graphicFor} from "./from-shot.mjs";
test("camera avoids consecutive and same-subject repeats and seeks deterministically",()=>{
  const video=["dam","bridge","dam","dam","surge","bridge"].map((signature,i)=>({
    id:String(i),animationPlanned:true,type:"card",start:i*4,end:i*4+4,
    graphic:{template:"mechanism",signature,data:{simulation:signature,steps:["Before","After"]}}
  }));
  directCamera(video);
  const names=video.map(v=>v.graphic.data.look.name);
  assert.notEqual(names[0],names[2]);
  for(let i=1;i<names.length;i++)assert.notEqual(names[i-1],names[i]);
  const copy=structuredClone(video);
  directCamera(video);
  assert.deepEqual(video,copy);
  const el={tagName:"CANVAS",style:{}};
  const seek=t=>{light(el,video[0].graphic.data.look,t,4);return {...el.style}};
  const a=seek(1);
  assert.notDeepEqual(a,seek(3));
  assert.deepEqual(a,seek(1));
  assert.equal(animationAudit({video},[],graphicFor).shots.length,6);
});
