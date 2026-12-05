import assert from "node:assert/strict";
import { test } from "node:test";
import { sceneRetention, retentionCurve, retentionRisks } from "../src/retention-proxy.mjs";

test("sceneRetention: short scene with designed moment scores high", () => {
  const score = sceneRetention({ start: 0, end: 5, hasDesigned: true, hasNumber: true }, { index: 0, totalScenes: 5 });
  assert.ok(score >= 70, `got ${score}`);
});

test("sceneRetention: long scene without designed moment scores low", () => {
  const score = sceneRetention({ start: 60, end: 90, hasDesigned: false }, { index: 2, totalScenes: 5 });
  assert.ok(score < 50, `got ${score}`);
});

test("sceneRetention: hook bonus in first 30s", () => {
  const a = sceneRetention({ start: 0, end: 5 }, { index: 0, totalScenes: 5 });
  const b = sceneRetention({ start: 60, end: 65 }, { index: 1, totalScenes: 5 });
  assert.ok(a > b);
});

test("retentionCurve: calculates average", () => {
  const scenes = [
    { start: 0, end: 5, hasDesigned: true },
    { start: 5, end: 15 },
    { start: 15, end: 25, hasNumber: true },
  ];
  const r = retentionCurve(scenes);
  assert.ok(r.avgRetention > 0);
  assert.ok(r.totalScore > 0);
});

test("retentionCurve: empty scenes", () => {
  const r = retentionCurve([]);
  assert.equal(r.avgRetention, 0);
});

test("retentionRisks: identifies low-retention scenes", () => {
  const scenes = [
    { start: 0, end: 5, hasDesigned: true },
    { start: 60, end: 95, hasDesigned: false },
  ];
  const risks = retentionRisks(scenes);
  assert.ok(risks.length >= 1);
  assert.ok(risks[0].suggestion.length > 0);
});
/* ---- BIG-8 part 3: the predicted holding curve, every 5 s, on the same module ---- */
import { HOLD_STANDARD, holdEvents, holdFindings, holdingCurve, holdingVerdict } from "../src/retention-proxy.mjs";

const busy = Array.from({ length: 24 }, (_, i) => ({ id: `s${i}`, scene: i < 2 ? "SC0001" : "SC0002", start: i * 5, end: i * 5 + 5, type: i % 2 ? "stat" : "photo-2.5D", sound: i % 3 === 0 ? "hit" : "", subject: "a picture" }));
const quiet = [{ id: "s1", scene: "SC0001", start: 0, end: 120, type: "photo-2.5D", sound: "", subject: "a wall" }];

test("the curve has one point every 5 s for the whole film", () => {
  const c = holdingCurve({ shots: busy, durationSeconds: 120 });
  assert.equal(c.windowSeconds, 5);
  assert.equal(c.points.length, 24);
  assert.equal(c.points[c.points.length - 1].at, 120);
  assert.equal(holdingCurve({ shots: [], durationSeconds: 0 }).points.length, 0, "no film, no curve");
});

test("a film that keeps a fact and a cut in every window holds above one long quiet picture", () => {
  const c = holdingCurve({ shots: busy, durationSeconds: 120 });
  const q = holdingCurve({ shots: quiet, durationSeconds: 120 });
  assert.ok(c.first30 > q.first30, `${c.first30} > ${q.first30}`);
  assert.ok(c.midpoint > q.midpoint);
  assert.ok(c.min >= q.min, "the quiet film is the one that bleeds");
  assert.ok(q.points.some((p) => p.delta < -1), "a window with nothing new loses viewers");
});

test("the verdict fails a film below the floor and passes one above it, with its numbers", () => {
  const ok = holdingVerdict(holdingCurve({ shots: busy, durationSeconds: 120 }));
  const bad = holdingVerdict(holdingCurve({ shots: quiet, durationSeconds: 120 }));
  assert.equal(ok.ok, true);
  assert.equal(bad.ok, false);
  assert.equal(bad.reason.code, "hold.below");
  assert.equal(bad.target.first30, HOLD_STANDARD.first30);
  assert.equal(ok.reason.code, "hold.pass");
  assert.ok(bad.below.length >= 1, "the failing windows are named");
});

test("the events are the pictures the film really has, and the worst windows map to their scene", () => {
  const events = holdEvents(busy);
  assert.ok(events.some((e) => e.kind === "designed"));
  assert.ok(events.some((e) => e.kind === "sound"));
  assert.ok(events.some((e) => e.kind === "new-picture"));
  const scenes = [{ sc: "SC0001", start: 0, end: 60 }, { sc: "SC0002", start: 60, end: 120 }];
  const findings = holdFindings(holdingCurve({ shots: quiet, durationSeconds: 120 }), scenes);
  assert.ok(findings.length >= 1);
  assert.equal(findings[0].code, "holding-gap");
  assert.ok(["SC0001", "SC0002"].includes(findings[0].scene));
});
