import test from "node:test";
import assert from "node:assert/strict";
import { ATTENTION, attentionCurve, retentionCurve, sceneRetention, timelineHoldEvents } from "../src/retention-proxy.mjs";

test("the old per-scene proxy is untouched", () => {
  assert.equal(sceneRetention({ start: 0, end: 4, hasDesigned: true, hasNumber: true }), 100);
  assert.equal(retentionCurve([{ start: 0, end: 4 }, { start: 40, end: 90 }]).dropPoints[0], 1);
});

test("a film that cuts every three seconds passes the first-30 rule, a film on one picture does not", () => {
  const fast = attentionCurve({
    video: Array.from({ length: 40 }, (_, i) => ({ start: i * 3, end: i * 3 + 3, type: "clip" })),
    disasterAt: 6,
    firstNumberAt: 9,
    durationSeconds: 120,
  });
  assert.equal(fast.first30.ok, true);
  assert.equal(fast.first30.changes, 10);
  assert.equal(fast.gaps.length, 0);
  assert.equal(fast.pass, true);

  const slow = attentionCurve({ video: [{ start: 0, end: 60, type: "clip" }], durationSeconds: 60 });
  assert.equal(slow.first30.ok, false);
  assert.equal(slow.gaps.length, 1);
  assert.equal(slow.gaps[0].seconds, 60);
  assert.equal(slow.pass, false);
  assert.ok(slow.findings.some((f) => f.code === "attention.gap"));
});

test("windows are five seconds and count the five things that hold attention", () => {
  const curve = attentionCurve({
    video: [
      { start: 0, end: 4, type: "clip" },
      { start: 4, end: 8, type: "stat", text: "1,600 homes" },
      { start: 8, end: 12, type: "clip" },
      { start: 12, end: 16, type: "clip" },
    ],
    sfx: [{ start: 4.2, kind: "hit" }],
    loops: [{ openAt: 0, paidAt: 14, question: "why did it fail?" }],
    disasterAt: 4,
    firstNumberAt: 4,
    durationSeconds: 16,
  });
  assert.equal(curve.windows.length, 4);
  assert.deepEqual(curve.windows.map((w) => w.start), [0, 5, 10, 15]);
  const second = curve.windows[1];
  assert.ok(curve.windows[0].reasons.includes("a figure"), "the stat card at 4 s is in the first window");
  assert.ok(curve.windows[0].reasons.includes("an open question") && curve.windows[1].reasons.includes("an open question"), "the question holds the windows up to the one it is paid in");
  assert.ok(curve.score > 0 && curve.score <= 100);
  assert.equal(curve.curve.length, 4, "the chart has a point per window");
});

test("the disaster by 10 s and the number by 20 s are rules, and a miss is a finding", () => {
  const late = attentionCurve({
    video: Array.from({ length: 30 }, (_, i) => ({ start: i * 2, end: i * 2 + 2, type: "clip" })),
    disasterAt: 24,
    firstNumberAt: null,
    durationSeconds: 60,
  });
  assert.ok(late.findings.some((f) => f.code === "attention.disaster"));
  assert.ok(late.findings.some((f) => f.code === "attention.number"));
  assert.equal(late.first30.disasterAt, 24);
});

test("a weak window carries the re-plan advice for the Boss round", () => {
  const curve = attentionCurve({
    video: [{ start: 0, end: 5, type: "clip" }, { start: 5, end: 30, type: "clip" }, { start: 30, end: 35, type: "clip" }, { start: 35, end: 40, type: "clip" }, { start: 40, end: 45, type: "clip" }, { start: 45, end: 50, type: "clip" }, { start: 50, end: 55, type: "clip" }, { start: 55, end: 60, type: "clip" }],
    durationSeconds: 60,
  });
  assert.ok(curve.weak.length > 0);
  for (const w of curve.weak) assert.match(w.fix, /Boss round/);
  assert.ok(curve.windows.every((w) => w.points >= 0 && w.points <= 5));
});

test("an empty film is reported as empty, never as a pass", () => {
  const curve = attentionCurve({});
  assert.equal(curve.windows.length, 0);
  assert.equal(curve.score, 0);
  assert.equal(curve.pass, undefined, "nothing measured is not a pass");
});

test("the rules are the task's own and frozen", () => {
  assert.equal(ATTENTION.windowSeconds, 5);
  assert.equal(ATTENTION.maxGapSeconds, 15);
  assert.equal(ATTENTION.disasterBy, 10);
  assert.equal(ATTENTION.numberBy, 20);
  assert.ok(Object.isFrozen(ATTENTION));
});

test("a planned pre-explosion brief, repeated shot and 0.2s card cannot masquerade as opening visual variety",()=>{
  const video=[
    {start:0,end:.2,type:"diagram",subject:"Two minutes later",move:"graphic",sound:"whoosh"},
    {start:.2,end:5,type:"live-video",subject:"Teton reservoir historic photograph",move:"slow push-in"},
    {start:5,end:10,type:"live-video",subject:"Teton reservoir historic photograph",move:"slow push-in"},
    {start:10,end:20,type:"photo-2.5D",subject:"Monitoring wells",move:"slow pan left"},
    {start:20,end:30,type:"photo-2.5D",subject:"Monitoring wells",move:"slow pan left"}
  ];
  const a=attentionCurve({video,durationSeconds:30,loops:[{openedAt:0,paid:false,paidAt:null}]});
  assert.equal(a.basis,"planned-brief-proxy");
  assert.equal(a.first30.changes,2);
  assert.equal(a.plannedIntents.motionRequests,4);
  assert.equal(a.plannedIntents.soundRequests,1);
  assert.equal(a.first30.ok,false);
  assert.ok(a.windows.every(w=>!w.reasons.includes("an open question")&&!w.reasons.includes("a sound event")));
});
test("a crowded cluster of 10 cuts cannot hide a long opening hold",()=>{
  const video=Array.from({length:10},(_,i)=>({start:i*.6,end:i===9?30:(i+1)*.6,type:"clip"}));
  const a=attentionCurve({video,durationSeconds:30});
  assert.equal(a.first30.changes,10);
  assert.ok(a.first30.maxGap>20);
  assert.equal(a.first30.ok,false);
});
test("rendered split still, black frame and invalid loop receive no motion or repeated picture credit",()=>{
  let a=attentionCurve({video:[
    {start:0,end:5,type:"clip",shotType:"live-video",still:true,url:"same.jpg"},
    {start:5,end:10,type:"clip",shotType:"live-video",still:true,url:"same.jpg"},
    {start:10,end:15,type:"black"}
  ],durationSeconds:15,loops:[{openedAt:0,paid:true,paidAt:80},{openedAt:0,paid:false,paidAt:10}]});
  assert.equal(a.first30.changes,1);
  assert.ok(a.windows.every(w=>!w.reasons.includes("movement")&&!w.reasons.includes("an open question")));
});

test("a rejected moving source earns no picture or motion credit; reviewed source and clock must match",()=>{
  const video=Array.from({length:12},(_,i)=>({id:"shot"+i,start:i*5,end:i*5+5,type:"clip",url:"https://example.org/"+i+".mp4",still:false}));
  video[1].eyes={fits:false};
  video[2].eyes={fits:true};
  const rejected={id:"shot2",source:video[2].url,start:10,end:15,verdict:"rejected",reason:"later response rig shown during the pre-incident safety test"};
  const stale={...rejected,id:"shot3",source:video[3].url,start:16,end:20};
  const curve=attentionCurve({video,visualReviews:[rejected,stale],durationSeconds:60});
  assert.equal(curve.visualReview.rejectedCount,2);
  assert.equal(curve.visualReview.rejectedSeconds,10);
  assert.equal(curve.visualReview.hold,true);
  assert.equal(curve.pass,false);
  assert.deepEqual(curve.windows[1].reasons,[]);
  assert.deepEqual(curve.windows[2].reasons,[]);
  assert.ok(curve.windows[3].reasons.includes("picture change"));
  assert.equal(curve.findings.filter(f=>f.code==="attention.rejectedPicture").length,2);
  assert.equal(curve.visualReview.rejected[1].basis,"independent-frame-review");
  const events=timelineHoldEvents(video,[rejected,stale]);
  assert.ok(!events.some(e=>(e.at===5||e.at===10)&&["new-picture","motion","still-move"].includes(e.kind)));
  assert.ok(events.some(e=>e.at===15&&e.kind==="motion"));
});
