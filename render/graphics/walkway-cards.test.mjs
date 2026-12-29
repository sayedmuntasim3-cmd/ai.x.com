import test from "node:test";
import assert from "node:assert/strict";
import {planAnimations} from "./animation-plan.mjs";
import {graphicFor} from "./from-shot.mjs";

function pair() {
  return [
    {id:"SC0069-1", scene:"SC0069", type:"card", shotType:"diagram", start:503.46666666666664, end:504.98, frames:45,
      text:"The second-floor and fourth-floor walkways fell.", filmTopic:"Hyatt Regency walkway collapse", transition:"whip"},
    {id:"SC0069-1-V37", scene:"SC0069", type:"card", shotType:"chart", visualPlan:true, start:504.98, end:509.58, frames:138,
      graphic:{template:"collapse", data:{walkwayPair:true}}},
  ];
}

test("Hyatt 52224064637: no second drop on the first word of the planned cue", () => {
  const video=pair();
  const t={video, captions:[], stats:{cards:2}};
  planAnimations(t,0);
  assert.equal(video.length,1);
  const v=video[0];
  assert.deepEqual([v.id,v.start,v.end,v.frames,v.transition],["SC0069-1-V37",503.46666666666664,509.58,183,"whip"]);
  assert.equal(t.stats.cards,1);
  assert.equal(graphicFor(v)?.data.walkwayPair,true);
  planAnimations(t,0);
  assert.equal(video[0].frames,183);
});

test("separate cues, protected shots and other diagrams stay separate",()=>{
  for(const patch of [{locked:true},{owner:true},{text:"The third floor stayed up."},{scene:"other"},{end:503.8},{id:"another"}]){
    const video=pair();
    Object.assign(video[0],patch);
    planAnimations({video},0);
    assert.equal(video.length,2);
  }
});

function fill(preset,text,designFill=true) {
  const v={id:"v",type:"card",filmTopic:"Hyatt Regency walkway",shotType:"kinetic-type",start:110,end:115,
    designFill,text,kinetic:true,graphic:{template:"mechanism",preset}};
  const video=[v];
  planAnimations({video},0);
  return graphicFor(video[0]);
}

test("an independent hanger is not the shared suspension, and support is not pull-through",()=>{
  for(const line of ["Its hangers were separate from the other two walkways.","One drawing was numbered thirty. It showed the hanger"])
    assert.equal(fill("hanger-rod-single",line)?.template,"kinetic");
  assert.equal(fill("hanger-rod-single","One continuous rod carried both walkways.")?.template,"mechanism");
  assert.equal(fill("hanger-rod-single","The drawing",false)?.template,"mechanism");
  assert.equal(fill("rod-nut-pull","Under each beam, a nut and a washer hold the beam up on the threaded rod.")?.data.title,"Beam support");
  assert.equal(fill("rod-nut-pull","The nut slipped through the opening.")?.data.title,"Nut through the beam");
});

import {designFill} from "../design-fill.mjs";
test("late design fills cannot bring the rejected animation back",()=>{
  const video=["Its hangers were separate from the other two walkways.","The drawing showed the hanger.","Under each beam, a nut and a washer hold the beam up on the threaded rod.","The nut slipped through the opening."].map((text,i)=>({
    id:String(i),start:100+i*6,end:105+i*6,type:"card",shotType:"kinetic-type",text,filmTopic:"Hyatt Regency walkway",kinetic:true
  }));
  const pass=()=>designFill(video,{film:{structure:"suspended-walkway"}});
  assert.equal(pass().designed.length,2);
  assert.equal(pass().designed.length,0);
  assert.deepEqual(video.map(v=>graphicFor(v)?.template),["kinetic","kinetic","mechanism","mechanism"]);
  assert.equal(graphicFor(video[2])?.data.title,"Beam support");
});

import {acceptedMoments, unrelatedWalkwaySource} from "./walkway-sources.mjs";
test("a late cold open cannot restore a rejected source or unrelated walkway sketch",()=>{
  const sketch={url:"https://example.com/Digital_sketch_of_Skywalk_design_with_curving_footpath.jpg"};
  const real={url:"https://example.com/archive.jpg",title:"Hyatt Kansas City Collapse"};
  const pack={moments:[{url:"bad"},sketch,real]};
  assert.deepEqual(acceptedMoments(pack,new Set(["bad"]),"Hyatt Regency").moments,[real]);
  assert.equal(pack.moments.length,3);
  assert.equal(unrelatedWalkwaySource(sketch,"Dutch architecture"),false);
  assert.equal(unrelatedWalkwaySource({title:"Postage stamp Kansas City"},"Hyatt walkway"),true);
  assert.equal(unrelatedWalkwaySource({title:"The Old Hospital, Fort Scott, Kansas"},"Hyatt walkway"),true);
  assert.equal(unrelatedWalkwaySource({...sketch,locked:true},"Hyatt walkway"),false);
});

test("52329050440: late repair follows the drawing number, not the next sentence's hanger rods",()=>{
  const card = {id:"generic",type:"card",shotType:"kinetic-type",start:964.733,end:967.067,
    text:"ninth. One drawing was numbered thirty.",filmTopic:"Hyatt Regency walkway"};
  const captions=[{start:965,end:967,text:"numbered thirty. It showed the hanger rods"}];
  const video=[{...card}];
  designFill(video,{captions});
  assert.equal(graphicFor(video[0]).template,"document");
  assert.equal(graphicFor(video[0]).data.highlight,"30");
  assert.equal(designFill(video,{captions}).designed.length,0);
  for(const text of ["A drawing was numbered thirteen.","The drawing was numbered thirty-one.","The drawing showed the hanger rods."]){
    const other=[{...card,text}];
    designFill(other,{captions});
    assert.equal(graphicFor(other[0]).template,"kinetic");
  }
  assert.equal(fill("hanger-rod-single","The hanger rods. One drawing showed two walkways.")?.template,"kinetic");
  assert.equal(fill("hanger-rod-double","Two hanger rods might have failed.")?.template,"kinetic");
  assert.equal(fill("hanger-rod-double","Two hanger rods replaced it.")?.template,"mechanism");
  assert.equal(fill("rod-nut-pull","A washer. The building failed.")?.template,"kinetic");
});
