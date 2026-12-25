import test from "node:test";
import assert from "node:assert/strict";
import { attentionCurve, renderedAttention, winnerAttention, LOOP_HOLD_SECONDS } from "../src/retention-proxy.mjs";

const shots = (n, every, o = {}) => Array.from({ length: n }, (_, i) => ({ start: i * every, end: (i + 1) * every, type: "clip", ...o }));

test("the winners' own numbers score 10, and the scale has headroom below 100", () => {
  const w = winnerAttention();
  assert.ok(w.score > 50 && w.score < 90, `winners ${w.score}`);
});

test("a film of frozen word cards with no sound and no question scores low against the winners", () => {
  const r = renderedAttention({ video: shots(60, 10, { type: "card", shotType: "kinetic-type", still: true }), sfx: [], loops: [], durationSeconds: 600 });
  assert.ok(r.outOf10 < 3, `cards scored ${r.outOf10}`);
  assert.ok(r.lacking.includes("question") && r.lacking.includes("movement"));
  assert.ok(r.boring.length && r.boring[0].seconds >= 10);
});

test("moving footage cut every 4.5 s, hits and an open question reach the winners' level", () => {
  const video = shots(134, 4.5, { shotType: "live-video" });
  const sfx = Array.from({ length: 65 }, (_, i) => ({ start: 2 + i * 9.2, kind: "hit" }));
  const loops = [{ openedAt: 30, paidAt: 330 }, { openedAt: 335, paidAt: 600 }];
  const r = renderedAttention({ video, sfx, loops, durationSeconds: 600 });
  assert.ok(r.outOf10 >= 9.5, `scored ${r.outOf10}`);
});

test("the ledger's openedAt counts; an ambience bed is not a sound event; an unpaid question holds for a limited time", () => {
  const video = shots(20, 5, { shotType: "live-video" });
  const a = attentionCurve({ video, loops: [{ openedAt: 10, paidAt: 60 }], durationSeconds: 100 });
  assert.ok(a.windows.filter((w) => w.reasons.includes("an open question")).length >= 9);
  const b = attentionCurve({ video, sfx: [{ start: 3, kind: "bed" }], durationSeconds: 100 });
  assert.ok(!b.windows[0].reasons.includes("a sound event"));
  const c = attentionCurve({ video: shots(60, 5, { shotType: "live-video" }), loops: [{ openedAt: 0, paidAt: null }], durationSeconds: 300 });
  const open = c.windows.filter((w) => w.reasons.includes("an open question")).length * 5;
  assert.ok(open <= LOOP_HOLD_SECONDS, `unpaid loop held ${open} s`);
});

test("known rejected source veto is visible on the attention report even when every cut moves",()=>{
  const video=shots(20,3,{shotType:"live-video"}).map((v,i)=>({...v,id:"s"+i,url:"https://example.org/"+i+".mp4",eyes:{fits:i!==4}}));
  const r=renderedAttention({video,durationSeconds:60});
  assert.equal(r.visualReview.rejectedCount,1);
  assert.equal(r.visualReview.hold,true);
  assert.equal(r.pass,false);
  assert.equal(r.visualReview.basis,"known-rejections-only-not-complete-visual-audit");
});
