import test from "node:test";
import assert from "node:assert/strict";
import { holdingCurve, holdEvents, timelineHoldEvents, plainHold, midpointFloor } from "../src/retention-proxy.mjs";

const shots = (n, make) => Array.from({ length: n }, (_, i) => ({ id: `S${i}`, start: i * 4, end: i * 4 + 4, ...make(i) }));

test("the rendered film's hold: a film of plain word cards is not predicted to hold (the plan said 91 at 0:30)", () => {
  const cards = shots(60, () => ({ type: "card", text: "Four more were pulled from the rubble" }));
  const planView = holdingCurve({ shots: cards.map((c) => ({ ...c, type: "kinetic-type" })), durationSeconds: 240 });
  const seen = holdingCurve({ events: timelineHoldEvents(cards), durationSeconds: 240 });
  assert.ok(planView.first30 >= 90, `plan view ${planView.first30}`);
  assert.ok(seen.first30 < plainHold(30) * 0.8, `seen ${seen.first30}`);
  assert.ok(seen.midpoint < midpointFloor(240) / 2, `seen middle ${seen.midpoint}`);
});

test("footage, drawn graphics and words over pictures hold; the curve rewards what is really on screen", () => {
  const film = shots(60, (i) => (i % 5 === 4 ? { type: "card", graphic: { template: "timeline", data: {} } }
    : i % 5 === 2 ? { type: "card", text: "the line", backdrop: "https://x/p.jpg" }
    : { type: i % 2 ? "live-video" : "photo-2.5D", url: `https://x/${i}.mp4` }));
  const seen = holdingCurve({ events: timelineHoldEvents(film), durationSeconds: 240 });
  // Proportional model (HOLD_DECAY): a film with something new in every window holds above a plain film and its floor.
  assert.ok(seen.first30 > plainHold(30) && seen.midpoint >= midpointFloor(240), JSON.stringify({ a: seen.first30, m: seen.midpoint }));
  // The plan-time events are untouched.
  assert.equal(holdEvents([{ start: 0, type: "kinetic-type" }]).length, 2);
});

test("actual rendered still clips and split repeats are not moving footage or new content",()=>{
  const v=[{start:0,end:4,type:"clip",url:"https://x/a.jpg",still:true},
    {start:4,end:8,type:"clip",url:"https://x/a.jpg",still:true},
    {start:8,end:12,type:"clip",url:"https://x/b.mp4",still:false},
    {start:12,end:16,type:"clip",url:"https://x/b.mp4",still:false}];
  const e=timelineHoldEvents(v);
  assert.deepEqual(e.map(x=>[x.at,x.kind]),[[0,"new-picture"],[0,"still-move"],[8,"new-picture"],[8,"motion"]]);
});
