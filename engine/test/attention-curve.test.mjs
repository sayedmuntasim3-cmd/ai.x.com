import test from "node:test";
import assert from "node:assert/strict";
import { ATTENTION, attentionCurve, retentionCurve, sceneRetention } from "../src/retention-proxy.mjs";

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
