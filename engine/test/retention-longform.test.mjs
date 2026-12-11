import assert from "node:assert/strict";
import { test } from "node:test";
import { applyHolding, rehookEvents, longestWithoutRehook, HOUSE_HOLD } from "../src/holding.mjs";
import { longformReport } from "../src/retention-planner.mjs";

// A 10-minute film of plain pictures: one scene a minute, the owner's words, one question, no graphics.
const scenes = Array.from({ length: 10 }, (_, i) => ({ sc: `SC${i + 1}`, start: i * 60, end: (i + 1) * 60, narration: i === 3 ? "Why did the rod give way? The plate was half as thick." : i === 9 ? "The walkway fell because a bolt was moved. Check the change." : `In part ${i + 1} the crew worked on the atrium. It took ${i + 3} months.` }));
const plain = () => Array.from({ length: 60 }, (_, i) => ({ id: `SC${Math.floor(i / 6) + 1}-${(i % 6) + 1}`, scene: `SC${Math.floor(i / 6) + 1}`, start: i * 10, end: (i + 1) * 10, seconds: 10, type: "photo-2.5D", rung: "R3", subject: "the atrium", move: "push-in", sound: "" }));
const chapters = [{ at: 120, title: "The Plate" }, { at: 300, title: "The Rod" }, { at: 480, title: "The Fall" }];

test("a film with long stretches and no re-hook gets the owner's own lines on screen, at least every 90 s", () => {
  const before = longformReport({ shots: plain(), scenes, chapters, duration: 600 });
  assert.ok(before.rehook.longestSeconds > 2 * HOUSE_HOLD.rehookEvery, `before: ${before.rehook.longestSeconds}`);
  assert.equal(before.ok, false, "a hole this long stops the film");
  const r = applyHolding({ shots: plain(), scenes, chapters, durationSeconds: 600, promise: "x" });
  const after = longformReport({ shots: r.shots, scenes, chapters, duration: 600 });
  assert.ok(after.rehook.longestSeconds <= HOUSE_HOLD.rehookEvery, `after: ${after.rehook.longestSeconds}`);
  assert.equal(after.ok, true);
  assert.ok(after.score > before.score);
  // Every card says only what the owner said.
  const spoken = scenes.map((s) => s.narration).join(" ");
  for (const c of r.shots.filter((s) => s.boss === "hold-rehook" || s.boss === "hold-takeaway")) assert.ok(spoken.includes(c.subject), `"${c.subject}" is the owner's sentence`);
  // The clock is untouched.
  assert.equal(Math.max(...r.shots.map((s) => s.end)), 600);
});

test("the takeaway is the owner's closing sentence, before the end-screen area", () => {
  const r = applyHolding({ shots: plain(), scenes, chapters, durationSeconds: 600, promise: "x" });
  const t = r.shots.find((s) => s.boss === "hold-takeaway");
  assert.ok(t);
  assert.equal(t.subject, "Check the change.");
  assert.ok(t.end <= 600 - HOUSE_HOLD.endScreenSeconds + 0.01, `ends at ${t.end}`);
});

test("chapters without a how-it-failed picture are reported, not invented; one with a diagram counts", () => {
  const shots = plain();
  shots[35] = { ...shots[35], type: "diagram", subject: "rod and box beam" };
  const r = applyHolding({ shots, scenes, chapters, durationSeconds: 600, promise: "x" });
  assert.deepEqual(r.mechanism.map((m) => m.covered), [false, true, false]);
  assert.ok(r.notes.some((n) => n.rule === "mechanism"));
  const rep = longformReport({ shots: r.shots, scenes, chapters, duration: 600 });
  assert.deepEqual(rep.mechanism, { chapters: 3, covered: 1 });
  assert.ok(rep.advice.some((a) => /how-it-failed/.test(a)));
});

test("re-hook events and the longest stretch", () => {
  const ev = rehookEvents([{ start: 30, type: "diagram" }, { start: 70, type: "photo-2.5D" }], [{ sc: "A", start: 100, end: 110, narration: "Why?" }]);
  assert.deepEqual(ev.map((e) => e.kind), ["graphic", "question"]);
  assert.deepEqual(longestWithoutRehook(ev, 400), { seconds: 300, from: 100 });
});

import { teaserOpens } from "../src/retention-planner.mjs";

test("teaserOpens: the film opens on a line the owner says again later; loops and value moments come from the words", () => {
  const sc = [
    { sc: "SC1", start: 0, end: 7, narration: "Both walkways fell onto the crowded lobby floor." },
    { sc: "SC2", start: 8, end: 60, narration: "In 1981 a hotel opened in Kansas City. Why did it fall? Both walkways fell onto the crowded lobby floor. Nobody knew." },
    { sc: "SC3", start: 60, end: 120, narration: "The answer was a box beam. It failed because the load doubled. That means the design was never checked." },
  ];
  assert.equal(teaserOpens(sc), true);
  assert.equal(teaserOpens(sc.slice(1)), false);
  const r = longformReport({ shots: plain(), scenes: sc, chapters: [], duration: 120 });
  assert.equal(r.teaser, true);
  assert.ok(r.valueMoments.count >= 2, JSON.stringify(r.valueMoments));
  assert.ok(r.loops.opened >= 1 && r.loops.paid >= 1, JSON.stringify(r.loops));
});
