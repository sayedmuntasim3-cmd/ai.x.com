import test from "node:test";
import assert from "node:assert/strict";
import {planAnimations,animationAudit} from "./animation-plan.mjs";
import {planExplanations,sectionKinds} from "./explanation-plan.mjs";
import {hydraulicView} from "./hydraulic-view.mjs";
import {TONE,MECHANISM} from "./motion-kit.mjs";
import {graphicFor} from "./from-shot.mjs";
import {filmRecipe} from "../../engine/src/film-recipe.mjs";

function timeline(lines){
  const video=Array.from({length:16},(_,i)=>({id:"s"+i,type:"clip",still:true,start:15+i*5,end:20+i*5,frames:150}));
  const captions=[...lines,"The dam stood in the valley."].map((text,i)=>({text,words:text.split(" ").map((text,j)=>({text,start:15+5*i+j*.3})),start:15+i*5,end:20+i*5}));
  return {captions,video,structure:"earth-dam"};
}
test("a section requires timed evidence and an appropriate subject",()=>{
  assert.deepEqual(planExplanations(timeline(["In 2004 a library opened."])),[]);
  assert.deepEqual(planExplanations(timeline(["The bridge crossed water.","At the joints steel plates took the load."])),[]);
  const spill=timeline(["The dam stored water.","The main spillway carried the overflow."]);
  planExplanations(spill);
  assert.equal(spill.video[1].graphic.data.sectionView,"spill");
  const t=timeline(["Water entered the reservoir near a dam.","The pressure could open a crack.","The wall did not slide into the opening."]);
  t.video[0].still=false;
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
  const t=timeline(["Water passed the dam.","Five out of eight houses were damaged.","The river ran on.","The filling rate rose from two feet per day to six.",
    "An unknown number out of five homes were damaged.","The reservoir was full.","The core was packed tight.","They drilled into the rock.",
    "A whirlpool formed.","The trench walls were steep.","The inspection took place.","The filters blocked the soil."]);
  const cuts=planExplanations(t);
  assert.deepEqual(t.video[1].graphic.data.values,[5,8]);
  assert.deepEqual(t.video[3].graphic.data.values,[2,6]);
  assert.equal(t.video[4].graphic,undefined);
  assert.ok(t.video.every((v,i)=>!(v.graphic&&t.video[i+1]?.graphic)),"two cards side by side");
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
test("no dam section without an earth dam, and no three circles or bare year cards at all",()=>{
  const lines=["Water filled the reservoir behind the dam.","The core of the dam was packed tight.","Five out of eight houses were damaged.","The dam was finished in 1957."];
  for(const structure of [undefined,"concrete-gravity","concrete-sill","offshore-well"]){
    const t={...timeline(lines),structure};
    planExplanations(t);
    assert.deepEqual(t.video.filter(v=>v.graphic).map(v=>v.graphic.data.sectionView),["ratio"],String(structure));
  }
  for(const k of ["plan","risk","monitor","alert","delivery","barrier","calendar"])assert.ok(!sectionKinds.has(k),k);
});
test("a planned drawing keeps its seconds and its line, and the three-of-a-kind window holds",()=>{
  const lines=["The reservoir behind the dam rose.","The core of the dam was packed tight.","They drilled into the rock under the dam.",
    "A whirlpool formed in the reservoir.","The trench walls were steep.","The filters blocked the soil.","Muddy water left the dam.",
    "The spillway carried water.","The breach in the dam grew.","The wet spot near the base of the dam spread."];
  const free=timeline(lines);
  assert.ok(planExplanations(free).length<=3);
  const t={...timeline(lines),visualPlan:{moments:[{quote:"The core of the dam was packed tight.",graphic:{template:"mechanism"}}]}};
  const cuts=planExplanations(t);
  assert.ok(cuts.length<=2);
  assert.equal(t.video[1].graphic,undefined);
  assert.ok(cuts.every(c=>!/core of the dam/.test(c.evidence)));
});
test("the planner's earth-bank cutaways stay out of a film about another structure",()=>{
  const lines=["The design was an earth fill dam with a clay core."];
  const run=structure=>{const t={...timeline(lines),structure,filmTopic:"dam"};t.video.forEach(v=>v.filmTopic="dam");planAnimations(t,5);return t.video.filter(v=>v.graphic?.data?.section).length;};
  assert.equal(run("earth-dam"),1);
  assert.equal(run(undefined),1);
  assert.equal(run("concrete-gravity"),0);
});
test("no drawing chosen by rule in a film's opening",()=>{
  const film=at=>{const video=Array.from({length:16},(_,i)=>({id:"s"+i,type:"clip",still:true,url:"u"+i,start:i*5,end:i*5+5,frames:150}));
    const text="The girder sagged.";
    const captions=[{text,start:at,end:at+4,words:text.split(" ").map((w,j)=>({text:w,start:at+j*.3}))}];
    planAnimations({video,captions});return video.filter(v=>v.graphic).map(v=>v.start);};
  assert.deepEqual(film(0),[]);
  assert.deepEqual(film(5),[]);
  assert.deepEqual(film(20),[20]);
});
test("two plain boxes never replace a picture",()=>{
  const run=url=>{const text="The floor slab settled.";
    const video=[{id:"a",type:url?"clip":"card",still:true,url,start:0,end:5,frames:150,said:text,text}];
    planAnimations({video,captions:[{text,start:0,end:4,words:text.split(" ").map((w,j)=>({text:w,start:j*.3}))}]});
    return video[0].graphic?.data?.title;};
  assert.equal(run(undefined),"Vertical movement");
  assert.equal(run("u"),undefined);
});
test("the earth-bank breach drawing is for an earth dam only",()=>{
  const run=structure=>{const t={...timeline(["The dam collapsed."]),structure};planAnimations(t,5);return t.video.filter(v=>v.graphic?.data?.simulation==="dam").length;};
  assert.equal(run("earth-dam"),1);
  assert.equal(run("concrete-gravity"),0);
});
test("a view the script's plan calls untrue is never drawn",()=>{
  const run=never=>{const t={...timeline(["The dam stored water.","The main spillway carried the overflow.","The wind was calm.","The wind was calm.","The dam collapsed."]),structure:"earth-dam",visualPlan:{moments:[],never}};
    // a long film: the breach drawing alone must not use up the drawings' share
    for(let i=16;i<60;i++)t.video.push({id:"s"+i,type:"clip",still:true,start:15+i*5,end:20+i*5,frames:150});
    planAnimations(t);return t.video.map(v=>v.graphic?.data?.simulation??v.graphic?.data?.sectionView).filter(Boolean);};
  assert.deepEqual(run([]).sort(),["dam","spill"]);
  assert.deepEqual(run(["dam","spill"]),[]);
});
test("a script's plan can hold one cutaway to fewer uses",()=>{
  const run=most=>{const t={...timeline([]),visualPlan:{moments:[],most}};
    t.captions=[0,1,2].map(i=>({text:"The workers dug a key trench with steep walls.",start:15+i*60,end:19+i*60,words:"The workers dug a key trench with steep walls.".split(" ").map((text,j)=>({text,start:15+i*60+j*.3}))}));
    t.video=Array.from({length:40},(_,i)=>({id:"s"+i,type:"clip",still:true,start:15+i*5,end:20+i*5,frames:150,filmTopic:"Teton Dam"}));
    planAnimations(t,5);return t.video.filter(v=>v.graphic?.preset==="key-trench").length;};
  assert.equal(run(undefined),3);
  assert.equal(run({"key-trench":2}),2);
});
test("a season called spring draws no seepage",()=>{
  for(const line of ["The dam failed the following spring.","In the spring the reservoir was full."]){
    const t=timeline(["The dam held water.",line]);
    assert.equal(planExplanations(t).some((d)=>d.signature==="section/spring"),false,line);
  }
});

test("a rejected cut does not consume the next spoken spillway explanation",()=>{
  const t=timeline(["The dam held water.","The main spillway carried the overflow.","The sky was blue.","The main spillway carried the overflow."]);
  t.video[0].type="card";
  const cuts=planExplanations(t);
  assert.deepEqual(cuts.map(c=>[c.id,c.signature]),[["s3","section/spill"]]);
});
test("automated sections preserve licensed owner pictures and explicit cold opens",()=>{
  for(const attrs of [{licence:"Owner supplied"},{coldOpen:true}]){
    const t=timeline(["The dam held water.","The main spillway carried the overflow."]);
    Object.assign(t.video[1],attrs);
    const before=structuredClone(t.video[1]);
    planExplanations(t);
    assert.deepEqual(t.video[1],before);
  }
});

test("a mechanism displaced by a picture is visible to review, a timed section only covers its actual span",()=>{
  const v={id:"a",start:72,end:77,type:"clip",still:true,url:"image"};
  const audit=()=>animationAudit({video:[v]},[{id:v.id,reason:"existing",signature:"mechanism"}],graphicFor);
  assert.equal(audit().gaps[0].reason,"replaced");
  v.graphic={template:"sectionStudy",data:{kind:"joint"}};
  v.moment={...v.graphic,id:"ON-a",at:74,seconds:3};
  assert.equal(audit().plannedSeconds,3);
  assert.deepEqual(audit().gaps,[]);
  v.moment.failed=true;
  assert.equal(audit().plannedSeconds,0);
  assert.equal(audit().gaps[0].reason,"replaced");
});
