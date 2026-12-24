import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync,readdirSync} from "node:fs";
import {normMechanism} from "./motion-kit.mjs";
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

test("coordinate-backed diagrams draw the supplied place and preserve unavailable mechanisms",()=>{
  const shot={type:"card",shotType:"diagram",text:"Site",start:0,end:5,id:"a",map:{lat:42,lon:-112}};
  const t={video:[shot]};
  assert.equal(planAnimations(t)[0].signature,"geomap");
  assert.equal(t.video[0].graphic.data.lat,42);
  assert.equal(t.video[0].graphic.data.label,"Site");
  assert.equal(planAnimations(t).filter(x=>x.reason==="added").length,0);
  for(const map of [{lat:0,lon:0},{lat:112,lon:52},{lat:3,lon:5,to:{lat:1,lon:3}}]){
    const v={...shot,map};
    assert.equal(planAnimations({video:[v]})[0].reason,"unresolved");
  }
});
test("seepage and slumping are distinguished from protected fracture descriptions",()=>{
  const plan=(said,props={})=>planAnimations({video:[{type:"clip",still:true,said,start:0,end:5,...props}]})[0];
  assert.equal(plan("Some seepage is normal in an earth dam.").signature,"Earth dam seepage");
  assert.equal(plan("The face of the dam began to slump.").signature,"Slope movement");
  const rock=plan("The rock was fractured.",{still:false});
  assert.equal(rock.reason,"protected");
  assert.equal(rock.signature,"Rock discontinuities");
  assert.equal(plan("The rock was not fractured."),undefined);
});

test("lock and tank levels move with the spoken direction and keep the same bottom",()=>{
  for(const [text,verb,rising] of [
    ["The water level in the lock chamber rose.","rose",true],
    ["The water level in the tank fell.","fell",false],
    ["Water in the lock chamber rises.","rises",true],
    ["The water level in the tank had fallen.","fallen",false],
    ["The tank's water level dropped.","dropped",false]
  ]){
    const video=[{type:"clip",still:true,start:8,end:14,said:text}];
    const words=text.split(" ").map((text,i)=>({text,start:8+i*.4,end:8+i*.4+.3}));
    const [d]=planAnimations({video,captions:[{text,start:8,end:13,words}]});
    assert.equal(d?.reason,"added",text);
    const data=normMechanism(video[0].graphic.data);
    assert.equal(data.actionAt,words.find(w=>w.text===verb+".").start-8);
    const water=data.parts.find(p=>p.to);
    const coords=d=>d.match(/\d+/g).map(Number);
    const a=coords(water.d),b=coords(water.to.d);
    assert.equal(b[1]<a[1],rising);
    assert.notEqual(a[1],b[1]);
    assert.deepEqual(a.slice(2),b.slice(2));
    assert.equal(data.steps[1],rising?"Level rises":"Level falls");
  }
});
test("do not infer a level change from pressure, a prediction or a disputed account",()=>{
  for(const said of ["The water pressure in the tank rose.","The water level in the tank never rose.",
    "The water level in the tank rose?","The water level in the tank rose and fell.",
    "Reports wrongly claimed that the water level in the lock chamber rose.",
    "The water level in the lock chamber might rise.","The water level in the tank rose by ten feet."]){
    const video=[{type:"clip",still:true,start:8,end:14,said}];
    assert.equal(planAnimations({video}).some(d=>d.reason==="added"),false,said);
  }
});
