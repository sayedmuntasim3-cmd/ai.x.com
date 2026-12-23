import test from "node:test";
import assert from "node:assert/strict";
import {planAnimations,animationAudit} from "./animation-plan.mjs";
import {planExplanations,sectionKinds} from "./explanation-plan.mjs";
import {hydraulicView} from "./hydraulic-view.mjs";
import {TONE,MECHANISM} from "./motion-kit.mjs";
import {graphicFor} from "./from-shot.mjs";
import {filmRecipe} from "../../engine/src/film-recipe.mjs";

function timeline(lines){
  const video=Array.from({length:16},(_,i)=>({id:"s"+i,type:"clip",still:true,start:i*5,end:i*5+5,frames:150}));
  const captions=[...lines,"The dam stood in the valley."].map((text,i)=>({text,words:text.split(" ").map((text,j)=>({text,start:5*i+j*.3})),start:i*5,end:i*5+5}));
  return {captions,video};
}
test("a section requires timed evidence and an appropriate subject",()=>{
  assert.deepEqual(planExplanations(timeline(["In 2004 a library opened."])),[]);
  assert.deepEqual(planExplanations(timeline(["The bridge crossed water.","At the joints steel plates took the load."])),[]);
  const spill=timeline(["The dam stored water.","The main spillway carried the overflow."]);
  planExplanations(spill);
  assert.equal(spill.video[1].graphic.data.sectionView,"spill");
  const t=timeline(["Water entered the reservoir near a dam.","The pressure could open a crack.","The wall did not slide into the opening."]);
  const old=structuredClone(t);
  const d=planAnimations(t);
  assert.equal(t.video[1].graphic.data.mode,"Possible mechanism");
  assert.equal(t.video[2].animationPlanned,undefined);
  assert.deepEqual(animationAudit(t,d,graphicFor).gaps,[]);
  const saved=structuredClone(t);planAnimations(t);assert.deepEqual(t,saved);
  old.captions.forEach(c=>delete c.words);
  assert.deepEqual(planExplanations(old),[]);
});
test("preserve moving media, manual cards, owned pictures, locks and timed overlays",()=>{
  for(const attrs of [{still:false},{type:"card"},{owner:"owner"},{locked:true},{moment:{}},{kit:{}},{chip:"Source"},{title:"Title"},{graphic:{template:"callout"}},{map:{}},{shotType:"document"}]){
    const t=timeline(["A dam stores water in a reservoir."]);Object.assign(t.video[0],attrs);
    const before=structuredClone(t);planExplanations(t);assert.deepEqual(t,before);
  }
});
test("use stated quantities only, and stop at the shared recipe budget",()=>{
  const t=timeline(["Water passed the dam.","Five out of eight houses were damaged.","The filling rate rose from two feet per day to six.",
    "An unknown number out of five homes were damaged.","The reservoir was full.","The core was packed tight.","They drilled into the rock.",
    "A whirlpool formed.","The trench walls were steep.","The inspection took place.","The filters blocked the soil."]);
  const cuts=planExplanations(t);
  assert.deepEqual(t.video[1].graphic.data.values,[5,8]);
  assert.deepEqual(t.video[2].graphic.data.values,[2,6]);
  assert.equal(t.video[3].graphic,undefined);
  assert.ok(cuts.length>2 && cuts.length/t.video.length<=filmRecipe().graphics.median);
});
test("each registered view seeks deterministically, escapes labels and changes geometry",()=>{
  for(const sectionView of sectionKinds){
    const data={title:"<script>",sectionView,mode:"Schematic",year:1982,values:[2,3],actionAt:.7};
    const draw=t=>hydraulicView(data,t,4,640,360,TONE);
    const a=draw(.1),b=draw(3.6);
    assert.notEqual(a,b,sectionView);assert.equal(draw(.1),a);
    assert.doesNotMatch(b,/NaN|undefined|Infinity|<SCRIPT>/);
    const html=MECHANISM.html(data,{width:640,height:360,seconds:4,fps:30});
    assert.ok(html.includes("__seek"));
  }
});
