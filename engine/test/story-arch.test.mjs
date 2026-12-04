import assert from "node:assert/strict";
import { test } from "node:test";
import { checkArc, checkChapters, checkDeadSpots } from "../src/story-arch.mjs";

test("checkArc: complete arc passes", () => {
  const scenes = [
    { sc: "S1", start: 0, end: 30, narration: "The well was deep and dangerous." },
    { sc: "S2", start: 30, end: 60, narration: "Things were fine at first." },
    { sc: "S3", start: 60, end: 120, narration: "But then the cement failed and everything changed." },
    { sc: "S4", start: 120, end: 180, narration: "But then the pressure built up and everything changed." },
    { sc: "S5", start: 180, end: 240, narration: "The rig exploded." },
    { sc: "S6", start: 240, end: 270, narration: "Afterwards, 11 men were gone." },
    { sc: "S7", start: 270, end: 300, narration: "The investigation began." },
  ];
  const r = checkArc({ scenes });
  assert.equal(r.hasSetup, true);
  assert.equal(r.hasMidpoint, true);
  assert.equal(r.hasClimax, true);
  assert.equal(r.hasResolution, true);
});

test("checkArc: no scenes returns all false", () => {
  const r = checkArc({ scenes: [] });
  assert.equal(r.hasSetup, false);
  assert.equal(r.ok, false);
});

test("checkChapters: 3+ chapters pass", () => {
  const r = checkChapters({ chapters: [{ start: 0 }, { start: 60 }, { start: 120 }] });
  assert.equal(r.ok, true);
  assert.equal(r.count, 3);
});

test("checkChapters: too few chapters fail", () => {
  const r = checkChapters({ chapters: [{ start: 0 }, { start: 60 }] });
  assert.equal(r.ok, false);
});

test("checkChapters: too close chapters fail", () => {
  const r = checkChapters({ chapters: [{ start: 0 }, { start: 10 }, { start: 120 }] });
  assert.equal(r.ok, false);
  assert.ok(r.problems.some((p) => /apart/i.test(p)));
});

test("checkDeadSpots: no gaps passes", () => {
  const scenes = [{ start: 0, end: 60 }, { start: 60, end: 120 }];
  const r = checkDeadSpots({ scenes, shots: [], maxGap: 60 });
  assert.equal(r.ok, true);
  assert.equal(r.deadSpots.length, 0);
});

test("checkDeadSpots: gap found", () => {
  const scenes = [{ start: 0, end: 30 }, { start: 120, end: 150 }];
  const r = checkDeadSpots({ scenes, shots: [], maxGap: 60 });
  assert.equal(r.ok, false);
  assert.ok(r.deadSpots.length > 0);
});

test("checkDeadSpots: empty inputs", () => {
  const r = checkDeadSpots({});
  assert.equal(r.ok, true);
});