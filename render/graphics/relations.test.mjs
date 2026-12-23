import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync,readdirSync} from "node:fs";
import {planAnimations} from "./animation-plan.mjs";
const examples=[
  "A rockslide entered the reservoir.",
  "The bridge span fell.",
  "Concrete ceiling panels fell.",
  "The launcher veered off course.",
  "Water flowed from the river through a tunnel to the channel."
];
test("unseen mini scripts generate five distinct mechanisms from narration alone",()=>{
  const signatures=new Set();
  for(const text of examples){
    const video=[{id:"1",start:0,end:6,type:"clip",still:true,said:text}];
    const [d]=planAnimations({video,captions:[{text,start:0,end:4}]});
    assert.equal(d.reason,"added");
    assert.ok(video[0].graphic.data.parts?.length || video[0].graphic.data.simulation);
    signatures.add(d.signature);
  }
  assert.equal(signatures.size,5);
  for(const text of ["No rockslide entered the reservoir.","The courts reached a settlement.","The rocket might have veered off course."]){
    assert.equal(planAnimations({video:[{start:0,end:6,type:"clip",still:true,said:text}]}).length,0);
  }
});
test("regression corpus resolves engineering gaps with the editorial holds intact",()=>{
  const dir=new URL("../../engine/data/shot-scripts/",import.meta.url);
  let total=0,added=0;
  for(const file of readdirSync(dir).filter(f=>f.endsWith(".json"))){
    const s=JSON.parse(readFileSync(new URL(file,dir)));
    if(!s.beats)continue;
    const video=s.beats.map((b,i)=>({id:String(i),start:6*i,end:6*i+6,type:b.graphic?"card":"clip",
      still:!b.graphic,graphic:b.graphic,said:b.text,filmTopic:s.title}));
    const d=planAnimations({video});
    assert.deepEqual(d.filter(x=>x.reason==="unresolved"),[],file);
    total+=video.length;
    added+=d.filter(x=>x.reason==="added").length;
  }
  assert.ok(total>=893 && added>=21,JSON.stringify({total,added}));
});
