import assert from "node:assert/strict";
import { test } from "node:test";
import { curveFromReport, lessonsText, retentionReport, videoIdOf, watchingAt } from "../src/retention.mjs";

const line = (/** @type {number} */ n, /** @type {number} */ a, /** @type {number} */ b, /** @type {string} */ narr, shots = "R3 a street") => `**SC${String(n).padStart(4, "0")}** | 0:${String(Math.floor(a / 60)).padStart(2, "0")}:${String(a % 60).padStart(2, "0")}-0:${String(Math.floor(b / 60)).padStart(2, "0")}:${String(b % 60).padStart(2, "0")} | C1 | b | E | C01 | NARR: ${narr} | W 5/5 | ANCHOR: x | SHOTS: (1) ${shots} | LOOK: L`;

test("a retention curve laid over the scenes shows where viewers left and what was on screen", () => {
  const md = [
    line(1, 0, 30, "At nine he lost his father."),
    line(2, 30, 60, "He cut hair before school."),
    line(3, 60, 90, "The salon law of nineteen seventy-two set fees by district.", "R1 card \"Section 14(b)\""),
    line(4, 90, 120, "Then the Rolls-Royce arrived."),
  ].join("\n");
  // 100 points: steady loss, a cliff during the law scene, a flat stretch for the car.
  const rows = Array.from({ length: 101 }, (_, i) => {
    const t = i * 1.2;
    const watch = t < 60 ? 1 - t * 0.004 : t < 90 ? 0.76 - (t - 60) * 0.012 : 0.4 - (t - 90) * 0.0005;
    return [i / 100, watch, 0.5];
  });
  const curve = curveFromReport({ rows });
  assert.equal(curve.length, 101);
  assert.ok(Math.abs((watchingAt(curve, 30, 120) ?? 0) - 0.88) < 0.01);
  const r = retentionReport({ filmId: "f", title: "The Barber", videoId: "abcdefghijk", curve, durationSeconds: 120, chapters: [{ markdown: md }], learningEligible:true, at: "2026-11-05T00:00:00Z" });
  assert.equal(r.at30, 88);
  assert.deepEqual(r.drops.map((d) => d.scene), ["SC0003"], "the law scene lost viewers three times faster");
  assert.ok(r.drops[0].seen.includes("Section 14(b)"));
  assert.deepEqual(r.holds.map((h) => h.scene), ["SC0004"]);
  const text = lessonsText([r]);
  assert.match(text, /"The Barber": 88% watch ratio at 0:30/);
  assert.match(text, /DROP during 1:00–1:30 .*said "The salon law of nineteen seventy-two/);
  assert.match(text, /HOLD during 1:30–2:00: said "Then the Rolls-Royce arrived."/);
  assert.equal(lessonsText([]), "");
});

test("a video id is read from any YouTube link", () => {
  for (const s of ["dQw4w9WgXcQ", "https://www.youtube.com/watch?v=dQw4w9WgXcQ&t=10", "https://youtu.be/dQw4w9WgXcQ", "https://youtube.com/shorts/dQw4w9WgXcQ"]) assert.equal(videoIdOf(s), "dQw4w9WgXcQ", s);
  assert.equal(videoIdOf("not a video"), null);
});

test("aggregate-only 52s/25.1% cannot identify a first-minute drop or produce lessons",()=>{
  const r=retentionReport({filmId:"external",videoId:"0ccTTdJtPqA",durationSeconds:52/.251,curve:[],chapters:[{markdown:line(1,30,60,"A guess")}]});
  assert.equal(r.at30,null);assert.equal(r.at60,null);assert.equal(r.half,null);
  assert.deepEqual(r.drops,[]);assert.deepEqual(r.holds,[]);assert.equal(lessonsText([r]),"");
});
test("real API buckets: blanks/negatives/conflicting duplicates rejected; rewatches retained; no extrapolation through gaps",()=>{
  const c=curveFromReport({rows:[[0.01,1.2],[0.02,null],[0.03,-1],[0.04,0.9],[0.04,0.6],[0.05,0.8],[0.06,0.7],[0.07,""]]});
  assert.deepEqual(c,[{ratio:0.01,watch:1.2},{ratio:0.05,watch:.8},{ratio:0.06,watch:.7}]);
  assert.equal(watchingAt(c,0,200),null);assert.equal(watchingAt(c,6,200),null);
  assert.equal(watchingAt(c,2,200),1.2);assert.equal(watchingAt(c,11,200),.75);
  assert.equal(watchingAt(c,60,200),null);
});
test("long film 1% buckets do not localize a 4-second shot, and observed windows remain accessible",()=>{
  const curve=curveFromReport({rows:Array.from({length:100},(_,i)=>[(i+1)/100,1-i*.007])});
  const r=retentionReport({filmId:"long",videoId:"abcdefghijk",curve,durationSeconds:1980,chapters:[{markdown:line(1,40,44,"A short shot")}],learningEligible:true});
  assert.equal(r.sampleResolutionSeconds,19.8);assert.equal(r.observedWindows?.length,99);assert.deepEqual(r.drops,[]);assert.deepEqual(r.holds,[]);
  assert.equal(videoIdOf("https://studio.youtube.com/video/0ccTTdJtPqA/analytics"),"0ccTTdJtPqA");
});
