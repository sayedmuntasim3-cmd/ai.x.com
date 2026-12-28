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
