/**
 * BIG-8 part 2: the holding rules. Pure: a plan in, a plan out, and the voice never moves.
 */
import assert from "node:assert/strict";
import { test } from "node:test";
import { applyHolding, holdMarkdown, holdTargets, HOUSE_HOLD } from "../src/holding.mjs";

const scenes = [
  { sc: "SC0001", start: 0, end: 30, narration: "A walkway hung over a lobby in Kansas City." },
  { sc: "SC0002", start: 30, end: 70, narration: "But why did it fall at 7:05 that evening?" },
  { sc: "SC0003", start: 70, end: 120, narration: "The answer was a plate half as thick." },
];

/** A plan of plain pictures, the shape the shot plan makes. */
const shots = () => [
  { id: "SC0001-1", scene: "SC0001", start: 0, end: 10, seconds: 10, type: "photo-2.5D", rung: "R3", subject: "Kansas City hotel lobby", move: "push-in", sound: "" },
  { id: "SC0001-2", scene: "SC0001", start: 10, end: 30, seconds: 20, type: "photo-2.5D", rung: "R3", subject: "The atrium in 1981", move: "push-in", sound: "" },
  { id: "SC0002-1", scene: "SC0002", start: 30, end: 50, seconds: 20, type: "live-video", rung: "R3", subject: "the collapsed walkway under debris", move: "push-in", sound: "" },
  { id: "SC0002-2", scene: "SC0002", start: 50, end: 70, seconds: 20, type: "photo-2.5D", rung: "R3", subject: "the lobby after the collapse", move: "pull-out", sound: "" },
  { id: "SC0003-1", scene: "SC0003", start: 70, end: 120, seconds: 50, type: "photo-2.5D", rung: "R3", subject: "the hanger rod", move: "push-in", sound: "" },
];

const span = (/** @type {any[]} */ list) => list.reduce((a, s) => [Math.min(a[0], s.start), Math.max(a[1], s.end)], [Infinity, -Infinity]);

test("the holding rules add pictures but never move a shot: the film's own clock is untouched", () => {
  const before = span(shots());
  const r = applyHolding({ shots: shots(), scenes, promise: "The Hyatt Walkway Collapse", chapters: [], durationSeconds: 120 });
  assert.deepEqual(span(r.shots), before, "the first start and the last end are the same");
  const sorted = [...r.shots].sort((a, b) => a.start - b.start);
  assert.deepEqual(r.shots.map((s) => s.id).sort(), sorted.map((s) => s.id).filter((id) => r.shots.some((s) => s.id === id)).sort(), "ids stay unique");
  assert.equal(new Set(r.shots.map((s) => s.id)).size, r.shots.length, "no two shots share an id");
  // Every second of the film still has a picture.
  for (let t = 0; t < 120; t += 0.5) assert.ok(r.shots.some((s) => s.start <= t && s.end > t), `a picture covers ${t} s`);
});

test("the thumbnail's promise is on screen by 15 s when it was not", () => {
  const r = applyHolding({ shots: shots(), scenes, promise: "The Plate That Broke", durationSeconds: 120 });
  const card = r.shots.find((s) => s.boss === "hold-promise");
  assert.ok(card, "a promise card was added");
  assert.ok(card.start < 15, `it starts at ${card.start}`);
  assert.match(String(card.subject), /The Plate That Broke/);
  assert.ok(r.changes.some((c) => c.rule === "promise"));
  // A search brief with one shared noun is not actual title/promise words.
  const already = shots();
  already[0].subject = "the Hyatt walkway";
  const again = applyHolding({ shots: already, scenes, promise: "The Hyatt Walkway Collapse", durationSeconds: 120 });
  assert.ok(again.changes.some((n) => n.rule === "promise"));
  assert.ok(again.shots.some((s) => s.boss === "hold-promise"), "a picture query is not the promised title");
  // A genuine designated visible title needs no duplicate card.
  const visible=shots();visible[1].type="title";visible[1].subject="The Hyatt Walkway Collapse";
  const covered=applyHolding({shots:visible,scenes,promise:"The Hyatt Walkway Collapse",durationSeconds:120});
  assert.ok(covered.notes.some(n=>n.rule==="promise"&&n.at===visible[1].start));
  assert.equal(covered.shots.some(s=>s.boss==="hold-promise"),false);
});

test("the flash-forward opens on the disaster's true picture when the opening lines tell the backstory", () => {
  const r = applyHolding({ shots: shots(), scenes, promise: "The Hyatt Walkway Collapse", durationSeconds: 120 });
  const flash = r.shots.find((s) => s.boss === "flash-forward");
  assert.ok(flash, "the cold open was put on the disaster");
  assert.match(String(flash.subject), /collapse/);
  assert.ok(flash.start < 1 && flash.seconds <= HOUSE_HOLD.flashForward + 0.01, "3-8 s at the very start");
  // An opening line that already reports the event needs no flash-forward.
  const opening = [{ ...scenes[0], narration: "In 1981, the walkway collapsed and killed 114 people." }, scenes[1], scenes[2]];
  const direct = applyHolding({ shots: shots(), scenes: opening, durationSeconds: 120 });
  assert.equal(direct.shots.some((s) => s.boss === "flash-forward"), false);
});

test("paid questions get an extra marker; unanswered ones are named for the script coach", () => {
  const r = applyHolding({ shots: shots(), scenes, durationSeconds: 120 });
  assert.ok(r.loops.length >= 1, "the question opens a loop");
  const markers = r.shots.filter((s) => s.boss === "hold-loop");
  assert.equal(markers.length, r.loops.filter(l=>l.paid).length);
  const unanswered = applyHolding({ shots: shots(), scenes: [{ ...scenes[0], narration: "A walkway hung over a lobby." }, { ...scenes[1], narration: "But why did it fall?" }, { ...scenes[2], narration: "A plate half as thick." }], durationSeconds: 120 });
  assert.ok(unanswered.unpaid.length >= 1, "a loop the film never pays is named");
  assert.equal(unanswered.shots.filter(s=>s.boss==="hold-loop").length,0);
  assert.match(holdMarkdown(unanswered), /go to the script coach/);
});

test("an on-screen clock when the narration counts time, and a chapter card at every chapter", () => {
  const r = applyHolding({ shots: shots(), scenes, chapters: [{ at: 70, title: "The Plate" }], durationSeconds: 120 });
  const clock = r.shots.find((s) => s.boss === "hold-clock");
  assert.ok(clock, "the clock was drawn");
  assert.match(String(clock.subject), /7:05/);
  const chapter = r.shots.find((s) => s.boss === "hold-chapter");
  assert.ok(chapter);
  assert.equal(chapter.type, "title");
  assert.equal(chapter.subject, "The Plate");
});

test("no slow zone: no timed fact means editorial review, not a repeated card; a long quiet picture gets a sound hit", () => {
  const r = applyHolding({ shots: shots(), scenes: [{ sc: "SC0001", start: 0, end: 120, narration: "The lobby." }], durationSeconds: 120 });
  assert.ok(!r.shots.some((s) => s.boss === "hold-fact"), "generic words are not a new fact");
  assert.ok(r.skipped.some(s=>s.rule==="no-slow-zone"));
  assert.ok(r.shots.some((s) => s.boss === "hold-interrupt" && s.sound), "a sound hit lands after the quiet run");
  assert.ok(r.changes.some((c) => c.rule === "interrupt"));
});

test("the targets are the stricter of the house floor and the measured ledger", () => {
  assert.equal(holdTargets({}).noFactMax, HOUSE_HOLD.noFactMax);
  assert.equal(holdTargets({ longestNoFactSeconds: 12 }).noFactMax, 12, "a measured number can only tighten");
  assert.equal(holdTargets({ longestNoFactSeconds: 60 }).noFactMax, HOUSE_HOLD.noFactMax, "never looser");
  assert.equal(holdTargets({ rehookSpacingSeconds: { value: 9, source: "learned" } }).interruptEvery, 9, "a { value } descriptor reads too");
  assert.equal(holdTargets({ longestNoFactSeconds: 12 }).source, "house and the ledger");
});

test("a plan with nothing to work with does nothing and says why", () => {
  const r = applyHolding({ shots: [], scenes: [], durationSeconds: 0 });
  assert.equal(r.shots.length, 0);
  assert.ok(r.skipped.length >= 1);
  assert.ok(r.changes.length === 0);
});

test("actual 728 scenario: don't promote a pre-event safety test or create a 0.4s front sliver",()=>{
  const p=shots();p[0].type="kinetic-type";p[2].subject="crew running safety test before explosion";p[3].subject="actual collapsed walkway under debris";
  const a=applyHolding({shots:p,scenes,durationSeconds:120});
  const f=a.shots.find(s=>s.boss==="flash-forward");
  assert.equal(f.start,0);assert.equal(f.subject,p[3].subject);
  assert.ok(a.shots.every(s=>s.end-s.start>=.499));
  const q=[...a.shots].sort((x,y)=>x.start-y.start);
  for(let i=1;i<q.length;i++)assert.ok(Math.abs(q[i].start-q[i-1].end)<.0011);
});
test("actual 741 scenario: an unintroduced relative opening clock is not a new graphic",()=>{
  const a=applyHolding({shots:shots(),scenes:[{...scenes[0],narration:"Two minutes later, the reservoir broke through."},...scenes.slice(1)],durationSeconds:120});
  assert.ok(a.skipped.some(s=>s.rule==="clock"&&s.at===0));
  assert.ok(!a.shots.some(s=>s.boss==="hold-clock"&&s.start<1));
});


test("a later fact card must use the complete actual spoken sentence near its own time",()=>{
  const text="The beam weighed twenty tonnes.";
  const words=text.split(" ").map((text,i)=>({text,start:30+i*.4,end:30+i*.4+.35}));
  const r=applyHolding({shots:shots(),scenes:[{sc:"SC0001",start:0,end:30,narration:"The lobby."},{sc:"SC0002",start:30,end:70,narration:text,words},{sc:"SC0003",start:70,end:120,narration:"The work continued."}],durationSeconds:120});
  const fact=r.shots.find(s=>s.boss==="hold-fact");
  assert.ok(fact);assert.equal(fact.subject,text);assert.equal(fact.start,30);
});
