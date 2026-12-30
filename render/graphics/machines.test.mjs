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

import {voiceAction,narratedActionClauses,trainActions} from "./voice-router.mjs";
import {approvedCorrections,reviewedVocabulary} from "./action-feedback.mjs";
import {initialActions} from "./voice-actions.mjs";
import {fitPartViews} from "../visual-plan.mjs";
import {animationLedger,frameSurvey,inspectAnimationMaster} from "../animation-evidence.mjs";
import {machineExamples} from "./plant-motion.mjs";
import {MOTION_TEMPLATES} from "./motion-kit.mjs";

const timedPlant=(s,t=60.1,step=.35)=>s.split(" ").map((text,i)=>({text,start:t+i*step}));
const cases=[
 ["sluice","spillway gate","rose","descended","The reservoir was at its seasonal high."],
 ["liftGate","vertical lift gates","went up","went down","The shift supervisor watched from the control room."],
 ["bascule","bascule bridge","opened","closed","A vessel approached the crossing."],
 ["bore","tunnel borer","moved forward","backed up","The crew watched the cutting face."],
 ["reactorRod","reactor control rods","moved down","moved up","An operator checked the position indicators."],
 ["flap","aircraft flaps","were lowered","were raised","The flight crew checked the hydraulics."],
 ["gearLeg","nose gear","was lowered","was raised","The aircraft circled the airport."],
 ["ram","blind rams","moved inward","retracted","The crew monitored the wellhead."],
 ["gateValve","isolation gate valve","was opened","was closed","A signal arrived from the pump station."],
 ["breaker","grid breaker","tripped","reclosed","The substation recorded a voltage transient."],
 ["piston","hydraulic ram","moved outward","moved inward","The press reached operating pressure."],
 ["hookLift","hoist hook","moved up","moved down","A crane operator checked the clearance."],
 ["lockLevel","canal lock","filled with water","emptied","A barge waited upstream."],
 ["ballast","ballast tanks","filled with seawater","drained","The vessel was alongside the jetty."],
 ["railPoints","switch rails","moved left","moved right","The train stopped outside the station."]
];

test("120 synthetic microstories preserve each operation, direction and order, plus 120 denials",()=>{
  const unique=new Set();
  for(const [kind,subject,a,b,setup] of cases)for(const [x,y] of [[a,b],[b,a]]){
    const ref=subject.endsWith("s")?"They":"It";
    for(const [predicate,n] of [[x,1],[x+" and then "+y,2],[x+". "+ref+" "+y,2],[x+" then "+y+" then "+x,3]]){
      const s=setup+" The "+subject+" "+predicate+".";
      unique.add(s);
      const rows=[...narratedActionClauses(timedPlant(s))].filter(r=>r.event);
      assert.equal(rows.length,1,s);
      const e=rows[0].event;
      assert.deepEqual([e.kind,e.object,e.beats.length],[kind,subject,n],s);
      const first=voiceAction(timedPlant("The "+subject+" "+x+"."));
      assert.deepEqual(e.drawing.parts,first.drawing.parts,s);
      assert.ok(e.beats.every((v,i)=>!i||v.at>e.beats[i-1].at));
      const deny=setup+" The "+subject+" never "+predicate+".";
      assert.ok(![...narratedActionClauses(timedPlant(deny))].some(r=>r.event),deny);
    }
    const one=voiceAction(timedPlant("The "+subject+" "+x+"."));
    const two=voiceAction(timedPlant("The "+subject+" "+y+"."));
    const moving=one.drawing.parts.filter(p=>p.to);
    assert.ok(moving.length);
    assert.deepEqual(moving.map(p=>p.d),two.drawing.parts.filter(p=>p.to).map(p=>p.to.d));
  }
  assert.equal(unique.size,120);
});
test("real planner reserves both sides of an equipment reversal and records missing, changed and shifted deliveries",()=>{
  for(const [kind,subject,a,b] of cases){
    const words=timedPlant("The "+subject+" "+a+" and then "+b+".",60.1,.32);
    const t={captions:[{words:words.slice(0,4)},{words:words.slice(4)}],
      video:[{start:0,end:60},...[60,62].map(start=>({id:"v"+start,start,end:start+2,type:"clip",url:"file",held:true,still:true})),{start:64,end:180}]};
    const req=[];
    fitPartViews(t.video,t.captions,req);
    assert.ok(req.length,kind);
    assert.equal(req[0].data.kind,kind);
    assert.equal(req[0].data.beatTimes.length,2);
    assert.ok(req.every(r=>r.data.offset===r.at-req[0].at));
    const stats={drawingReceipts:req.map(({id,template,data,seconds})=>({id,template,data,seconds}))};
    assert.deepEqual(animationLedger(t,stats).issues,[],kind);
    assert.equal(animationLedger(t).rows[0].status,"unverified");
    const changed=structuredClone(stats);
    changed.drawingReceipts[0].data.kind="other";
    assert.equal(animationLedger(t,changed).rows[0].status,"changed");
    for(const r of req)r.data.beatTimes[1]+=.4;
    assert.ok(animationLedger(t,stats).issues.some(i=>i.reason==="cue drift"));
  }
  for(const s of ["The sluice gate opened then closed.","The sluice gate opened. It closed."])
    assert.deepEqual(voiceScenes([{words:timedPlant(s)}]),[]);
  const drawing=voiceAction(timedPlant("The circuit breaker opened then closed.")).drawing;
  assert.throws(()=>MOTION_TEMPLATES.voiceMechanism.html({drawing,actionAt:1,offset:0,span:5,beatTimes:[1,.5]},{}),/equipment beats/);
});
test("reviewed feedback learns only supported predicates, with counterexamples and no mutations",()=>{
  const prior=trainActions(initialActions);
  for(const r of approvedCorrections){
    const words=timedPlant(r.positive);
    assert.equal(prior(words),undefined);
    assert.equal(voiceAction(words)?.kind,r.label);
    assert.equal(voiceAction(timedPlant(r.negative)),undefined);
  }
  assert.throws(()=>reviewedVocabulary(initialActions,[{label:"invent"}]));
  assert.throws(()=>reviewedVocabulary(initialActions,[{...approvedCorrections[0],negative:""}]));
  assert.throws(()=>trainActions(reviewedVocabulary(initialActions,[...approvedCorrections,approvedCorrections[0]])));
  assert.equal(voiceAction(timedPlant("Rainwater is dripping from the pipe.")).kind,"leave");
});
test("master evidence distinguishes movement, black, held and truncated intervals and an unreadable file",async()=>{
  const rows=[0,2,4,6].map(start=>({id:String(start),start,end:start+2}));
  const q=frameSurvey(rows);
  for(let i=0;i<48;i++)q.ingest(Buffer.alloc(64*36,i<16?(i%2?100:160):i<32?0:45));
  const windows=q.finish().windows;
  assert.deepEqual(windows[0].flags,[]);
  assert.ok(windows[1].flags.includes("dark frames"));
  assert.ok(windows[2].flags.includes("static window"));
  assert.ok(windows[3].flags.includes("missing samples"));
  const out=await inspectAnimationMaster("missing.mp4",{video:[{...rows[0],graphic:{template:"mechanism"}}]},{},"missing-ffmpeg");
  assert.equal(out.measurement,"decode failed");
});
test("all 30 equipment paths move on their verb, reverse and rewind on a shared clock",{skip:!loadPlaywright()},async()=>{
  const browser=await loadPlaywright().chromium.launch();
  try{
    const page=await browser.newPage();
    for(const s of machineExamples){
      const e=voiceAction(timedPlant(s));
      const drawing={...e.drawing,steps:[...e.drawing.steps,"Return"]};
      const view=async offset=>{await page.goto("about:blank");return page.setContent(MOTION_TEMPLATES.voiceMechanism.html(
        {drawing,span:6,beatTimes:[1,3],actionAt:1,offset},{width:640,height:360,fps:30,seconds:6-offset}));};
      const sample=t=>page.evaluate(time=>{
        window.__seek(time);
        return [...document.querySelectorAll(".p[data-d1]")].map(el=>el.getAttribute("d"));
      },t);
      await view(0);
      const before=await sample(.99),after=await sample(2.95);
      assert.ok(before.length,s);
      assert.notDeepEqual(before,after,s);
      assert.deepEqual(await sample(5.8),before,s);
      assert.deepEqual(await sample(2.95),after,s);
      await view(2);
      assert.deepEqual(await sample(.95),after,s);
    }
  }finally{await browser.close();}
});

test("reported support damage only marks the named components and counts",()=>{
  for(const [s,n,kind] of [
    ["In early June twenty twenty-one, two connections between columns in the garage and the pool deck failed.",2,"jointFailure"],
    ["Two supporting columns in the middle of the tower, already damaged by their connection to the pool deck, failed.",2,"supportFailure"],
    ["Three piers failed.",3,"supportFailure"],
    ["Four joints between girders and the platform failed.",4,"jointFailure"]
  ]){
    const w=timedPlant(s),e=voiceAction(w);
    assert.equal(e?.kind,kind,s);
    assert.equal(e.at,w.at(-1).start);
    assert.equal(e.drawing.parts.filter(p=>p.kind==="circle"&&p.step===1).length,n);
    assert.ok(!e.drawing.parts.some(p=>p.to||p.failAt));
  }
  for(const s of ["Two piers nearly failed.","Two columns failed to align.","Two support crews failed.","Two columns might have failed.","One piers failed."])
    assert.equal(voiceAction(timedPlant(s)),undefined,s);
  const gates=voiceAction(timedPlant("The gates went up and the gates went down."));
  assert.deepEqual(gates.beats.map(x=>x.action),["up","down"]);
  assert.ok(!gates.drawing.flows);
});
