import {test} from "node:test";
import assert from "node:assert/strict";
import {solidGeometry,modelSilhouette} from "./solid-motion.mjs";
import {physicalFamilies,compilePhysics} from "./physical-cues.mjs";
import {voiceAction,narratedActionClauses,trialActions} from "./voice-router.mjs";
import {geometryReviewer,continuityIssues,freezeAttribution} from "./visual-verification.mjs";
import {captureShotPlan,shotFates} from "../shot-fates.mjs";
import {fitPartViews} from "../visual-plan.mjs";
import {loadPlaywright} from "./render-graphic.mjs";
import {MOTION_TEMPLATES} from "./motion-kit.mjs";
const words=(s,from=60.1)=>s.split(" ").map((text,i)=>({text,start:from+.31*i}));
const variants=physicalFamilies.flatMap(([kind,nouns,verbs])=>nouns.split("|").flatMap(subject=>
  verbs.split("|").map(marked=>({kind,subject,predicate:marked.replace(/[\[\]]/g,""),verb:marked.match(/\[([a-z]+)\]/)[1]}))));
test("all reviewed physical combinations match the subject, direction and audible verb, no risk or denial",()=>{
  assert.ok(variants.length>=313);
  for(const {kind,subject,predicate,verb} of variants){
    const s=subject+" "+predicate+".",line=words("In 2019, "+s);
    const e=voiceAction(line);
    assert.equal(e?.drawing?.solid,kind,s);
    assert.equal(e.object,subject);
    assert.equal(e.at,line.find(w=>w.text.replace(".","")===verb).start);
    for(const denial of ["never ","almost ","might have ","did not "])
      assert.equal(voiceAction(words(subject+" "+denial+predicate+".")),undefined,s);
    assert.equal(voiceAction(words("If "+s)),undefined);
    assert.equal(voiceAction(words(s),"It was a simulation."),undefined);
  }
});
test("physical context resolves one recent subject but never an ambiguous observer or a stale one",()=>{
  const events=w=>[...narratedActionClauses(w)].filter(r=>r.event).map(r=>r.event);
  const actual=events(words("The suspended load was at rest. Moments later, it started swinging."));
  assert.equal(actual[0]?.drawing.solid,"pendulum");
  assert.equal(actual[0].basis,"previous subject");
  assert.deepEqual(events(words("The tower and the crane stood still. It began to sway.")),[]);
  assert.deepEqual(events(words("The tower stood still.").concat(words("It began to sway.",80))),[]);
  assert.deepEqual(events(words("A simulation was shown. The tower began to sway.")),[]);
  assert.equal(voiceAction(words("Video showed that the bridge span gradually sagged at midspan.")).drawing.solid,"deflection");
});
test("two corrections transfer within a family and a contradictory control vetoes the proposal",()=>{
  const records=["tower","building"].map(subject=>({kind:"sway",subject,marked:"[rocked] sideways",
    positive:"The "+subject+" rocked sideways.",negative:"The "+subject+" did not rock sideways."}));
  const w=words("The steel frame rocked sideways.");
  assert.equal(voiceAction(w),undefined);
  assert.equal(trialActions(w,{physics:records.slice(0,1)}).added.length,0);
  assert.equal(trialActions(w,{physics:records}).added[0]?.kind,"physical-sway");
  assert.equal(voiceAction(w),undefined);
  assert.throws(()=>compilePhysics([{...records[0],negative:"The steel frame rocked sideways."},records[1]]),/Contrast/);
  assert.throws(()=>compilePhysics([records[0],records[0]]),/Ambiguous/);
  assert.throws(()=>compilePhysics([{...records[0],subject:"tank"}]),/domain/);
  assert.throws(()=>compilePhysics([{...records[0],marked:"never [rocked]"}]),/Qualified/);
});
test("every mesh is finite, three dimensional and stationary before the action, even after seeking back",()=>{
  for(const [kind] of physicalFamilies){
    const initial=solidGeometry(kind,0,1,5),end=solidGeometry(kind,3.2,1,5);
    assert.deepEqual(initial,solidGeometry(kind,.97,1,5),kind);
    assert.notDeepEqual(end,initial,kind);
    assert.ok(new Set(end.flatMap(f=>f.v.map(v=>v[2]))).size>=2,kind);
    assert.ok(end.every(f=>f.v.flat().every(Number.isFinite)),kind);
  }
});
test("the cantilever stays anchored, a swinging load holds line length and the tank empties monotonically",()=>{
  const mesh=(kind,t,c)=>solidGeometry(kind,t,1,5).filter(f=>f.color===c).flatMap(f=>f.v);
  const minY=v=>Math.min(...v.map(p=>p[1]));
  const beam=t=>mesh("cantilever",t,2);
  assert.equal(minY(beam(1).filter(v=>v[0]===-3)),minY(beam(4).filter(v=>v[0]===-3)));
  assert.ok(minY(beam(4))<minY(beam(1)));
  let last=Infinity;
  for(const t of [1,1.3,1.7,2,2.6,3]){
    const load=mesh("pendulum",t,2).filter(v=>v[1]<.5);
    const x=(Math.max(...load.map(v=>v[0]))+Math.min(...load.map(v=>v[0])))/2;
    const y=Math.max(...load.map(v=>v[1]));
    assert.ok(Math.abs(Math.hypot(x,1.45-y)-2.32)<.001);
    const h=Math.max(...mesh("drain",t,3).map(v=>v[1]));
    assert.ok(h<last);last=h;
  }
});
test("actual multi-cut planner honors protection and catches a lost continuation after the verb",()=>{
  const run=locked=>{
    const video=[{start:0,end:60},...[60,62].map(start=>({id:"v"+start,start,end:start+2,type:"clip",url:"bank",still:true,held:true,locked})),{start:64,end:200}];
    const requests=[],captions=[{words:words("The bridge span gradually sagged in the middle.")}];
    fitPartViews(video,captions,requests);
    return {video,requests};
  };
  assert.equal(run(true).requests.length,0);
  const t=run(false);
  assert.deepEqual(t.requests.map(r=>r.data.drawing.solid),["deflection","deflection"]);
  assert.deepEqual(continuityIssues(t,{drawingReceipts:t.requests}),[]);
  const missing=continuityIssues(t,{drawingReceipts:t.requests.slice(0,1)});
  assert.ok(missing.some(i=>i.reason==="animation ends early"));
  const gap=structuredClone(t.requests);
  gap[0].seconds-=.4;
  assert.ok(continuityIssues(t,{drawingReceipts:gap}).some(i=>i.reason==="gap across cuts"));
});
test("a master with the wrong moving section cannot pass just by having activity",()=>{
  for(const kind of ["inundation","drain","pendulum"]){
    const d={drawing:{solid:"inundation"},span:4,actionAt:1,offset:0};
    const r=geometryReviewer({video:[{id:1,moment:{at:0,data:d}}]},{drawingReceipts:[{id:1,template:"voiceMechanism"}]},64,36);
    assert.equal(r.result()[0].verdict,"insufficient");
    for(let i=0;i<32;i++){
      const mask=modelSilhouette(kind,i/8,1,4,64,36);
      r.observe(1,i/8,Buffer.from(mask.map(v=>Math.min(255,42+v))));
    }
    assert.equal(r.result()[0].verdict,kind==="inundation"?"consistent silhouette":"check geometry");
  }
});
test("the shot ledger retains all requests including refusals and unverified receipts",()=>{
  const input=Array.from({length:6},(_,id)=>({id,start:id,end:id+1,type:"clip",url:"private"}));
  const plan=captureShotPlan(input);
  input[0].end=2;input[2].type="black";input[3].end-=.25;input[4].url="changed";input[5].type="card";
  const result=shotFates(plan,input.filter(x=>x.id!==1),{drawingFates:[{fate:"refused",why:"protected"}]},[{},{}]);
  assert.deepEqual(result.shots.map(x=>x.fate),["retained","merged","black","trimmed","replaced","text-only"]);
  assert.deepEqual(result.drawings.map(x=>x.fate),["refused","unverified"]);
  assert.equal(result.summary.accounted,2);
  assert.ok(!JSON.stringify(result).includes("private"));
});
test("browser renders all physical families at the same phase across cuts and seeks",{skip:!loadPlaywright()},async()=>{
  const b=await loadPlaywright().chromium.launch();
  try{
    const page=await b.newPage({viewport:{width:640,height:360}});
    for(const [kind] of physicalFamilies){
      const v=variants.find(x=>x.kind===kind);
      const e=voiceAction(words(v.subject+" "+v.predicate+"."));
      const open=async offset=>{
        await page.goto("about:blank");
        await page.setContent(MOTION_TEMPLATES.voiceMechanism.html({drawing:e.drawing,actionAt:1,span:5,offset},{width:640,height:360,seconds:5-offset,fps:24},true));
      };
      const snap=time=>page.evaluate(t=>{
        window.__seek(t);
        const c=document.querySelector("canvas"),pixels=c.getContext("2d").getImageData(0,0,c.width,c.height).data;
        return [document.querySelector(".state").textContent,pixels.reduce((a,b)=>a+b,0)];
      },time);
      await open(0);const after=await snap(3);
      assert.ok(after[1]>0);
      assert.notEqual((await snap(.99))[0],after[0]);
      assert.deepEqual(await snap(3),after);
      await open(2);assert.deepEqual(await snap(1),after);
    }
  }finally{await b.close();}
});

test("confirmed freezes are attributed across cuts independently of low activity",()=>{
  const v=[{id:"left",start:0,end:2,moment:{at:1,seconds:1}},{id:"right",start:2,end:5}];
  const result=freezeAttribution(v,[{start:1.25,end:4},{start:5,end:5}]);
  assert.deepEqual(result,[{start:1.25,end:4,shots:[{id:"left",seconds:.75,overlay:true},{id:"right",seconds:2,overlay:false}]}]);
});

test("similar dam sections are compared with an unchanged camera reference",()=>{
  for(const [expected,actual] of [["seep","uplift"],["uplift","seep"],["seep","seep"],["uplift","uplift"]]){
    const d={drawing:{solid:expected},span:4,actionAt:1,offset:0};
    const check=geometryReviewer({video:[{id:5,moment:{at:0,data:d}}]},{drawingReceipts:[{id:5,template:"voiceMechanism"}]},64,36);
    for(let i=0;i<32;i++){
      const mask=modelSilhouette(actual,i/8,1,4,64,36);
      check.observe(5,i/8,Buffer.from(mask.map(v=>Math.min(255,42+v))));
    }
    assert.equal(check.result()[0].verdict,expected===actual?"consistent silhouette":"check geometry");
  }
});
test("descriptive project language preserves the exact verb without changing the failure stage",()=>{
  for(const [text,kind,verb] of [
    ["Visitors noticed water seeping through the face of the dam.","seep","seeping"],
    ["The deck is being twisted by the very wind it is twisting in.","deckTwist","twisted"],
    ["Water seeping under a dam pushes upward and makes the dam effectively lighter.","uplift","pushes"],
    ["The erosion cuts a channel.","channel","cuts"],
    ["Over the years, the dam crest settled lower in the middle than at the ends.","crest","settled"]
  ]){
    const e=voiceAction(words(text));
    assert.deepEqual([e?.drawing?.solid,e?.action],[kind,verb],text);
  }
  for(const text of ["The deck twisted apart and fell into the river.","If the crest settled lower in the middle than at the ends.",
    "Visitors thought they saw water seeping through the face of the dam.","The crest of the dam sagged and collapsed."])
    assert.equal(voiceAction(words(text))?.drawing?.solid,undefined,text);
});
