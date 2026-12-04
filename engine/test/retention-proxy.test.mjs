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