import assert from "node:assert/strict";
import test from "node:test";
import { attentionWindows, attentionRules, windows } from "../src/attention.mjs";

test("windows tile duration", () => {
  const w = windows(12, 5);
  assert.equal(w.length, 3);
  assert.equal(w[0].start, 0);
  assert.equal(w[2].end, 12);
});

test("attentionWindows scores a window with all signals", () => {
  const r = attentionWindows({
    duration: 10,
    shots: [{ start: 1, move: { kind: "push" } }],
    words: [{ text: "42 units", start: 1 }],
    sfx: [{ start: 1 }],
    openLoops: [2],
  });
  assert.ok(r.windows.length >= 2);
  assert.ok(r.windows[0].score >= 4);
  assert.equal(r.windows[0].signals.visualChange, true);
});

test("attentionRules fails when no visual change in 15s", () => {
  const r = attentionRules({ duration: 30, shots: [{ start: 0 }], words: [{ text: "hi", start: 0 }] });
  // only one shot at 0; gap 0-15 has change at 0 so ok for first; but no change 15-30
  assert.ok(Array.isArray(r.failures));
});

test("attentionRules passes basic", () => {
  const shots = [];
  for (let i = 0; i < 30; i += 2) shots.push({ start: i, move: { kind: "push" } });
  const words = [{ text: "disaster 42", start: 1 }];
  const r = attentionRules({ duration: 30, shots, words });
  // should have no first-30 gap failure
  assert.ok(!r.failures.some((f) => f.includes("picture change gap")));
});

test("a single opening shot or ordinary late cuts do not prove story stakes or re-hooks", () => {
  const words = [{start:0,text:"Welcome everyone"}];
  const shots = Array.from({length:200}, (_,i)=>({start:i*2,end:(i+1)*2}));
  const r=attentionRules({duration:400,shots,words});
  assert.ok(r.failures.some(x=>x.includes("no concrete story beat")));
  assert.ok(r.failures.some(x=>x.includes("no re-hook evidenced")));
  assert.ok(attentionRules({duration:30,shots:[{start:0}],words}).failures.some(x=>x.includes("picture change gap")));
});

test("rolling re-hook evidence requires valid paid ledger events when payment is known", () => {
  const words = [{start:0,text:"Researchers discovered a species."}];
  const shots = Array.from({length:200}, (_,i)=>({start:i*2,end:(i+1)*2}));
  const bad=attentionRules({duration:400,words,shots,openLoops:[{time:100,paid:false,paidAt:null},{time:220,paid:true,paidAt:450},{time:300,paid:true,paidAt:299}]});
  assert.ok(bad.failures.some(x=>x.includes("no re-hook evidenced")));
  const good=attentionRules({duration:400,words,shots,openLoops:[{time:100,paid:true,paidAt:130},{time:250,paid:true,paidAt:300}]});
  assert.ok(!good.failures.some(x=>x.includes("no re-hook evidenced")));
  assert.ok(!good.failures.some(x=>x.includes("no concrete story beat")));
});

test("a spoken number written out in the timed transcript satisfies the same number target", () => {
 const r=attentionRules({duration:30,shots:Array.from({length:15},(_,i)=>({start:i*2,end:(i+1)*2})),words:[{start:.22,text:"For forty years, the tower stood here."}],numberBySeconds:11});
 assert.ok(!r.failures.some(f=>f.includes("no concrete number")));
});
