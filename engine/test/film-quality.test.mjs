import assert from "node:assert/strict";
import { test } from "node:test";
import { aggregateQuality, isWorldClass } from "../src/film-quality.mjs";

test("aggregateQuality: all 100 scores = 100", () => {
  const scores = { voice: { score: 100 }, story: { score: 100 }, hook: { score: 100 }, retention: { score: 100 }, packaging: { score: 100 }, accessibility: { score: 100 }, license: { score: 100 }, style: { score: 100 } };
  const r = aggregateQuality(scores);
  assert.equal(r.overallScore, 100);
  assert.equal(r.grade, "S");
  assert.equal(r.readyForRelease, true);
  assert.equal(r.blockers.length, 0);
});

test("aggregateQuality: low voice score creates blocker", () => {
  const scores = { voice: { score: 40 }, story: { score: 90 }, hook: { score: 90 }, retention: { score: 90 }, packaging: { score: 90 }, accessibility: { score: 90 }, license: { score: 90 }, style: { score: 90 } };
  const r = aggregateQuality(scores);
  assert.ok(r.blockers.length > 0);
  assert.equal(r.readyForRelease, false);
});

test("aggregateQuality: top improvements from lowest", () => {
  const scores = { voice: { score: 50, improvements: ["Fix SNR"] }, story: { score: 90 }, hook: { score: 90 }, retention: { score: 90 }, packaging: { score: 90 }, accessibility: { score: 90 }, license: { score: 90 }, style: { score: 90 } };
  const r = aggregateQuality(scores);
  assert.ok(r.topImprovements.length > 0);
  assert.ok(r.topImprovements[0].includes("Voice Quality"));
});

test("isWorldClass: 100 = world class", () => {
  const r = isWorldClass({ overallScore: 100 });
  assert.equal(r.is10, true);
});

test("isWorldClass: 85 = not world class", () => {
  const r = isWorldClass({ overallScore: 85 });
  assert.equal(r.is10, false);
  assert.equal(r.gap, 15);
});