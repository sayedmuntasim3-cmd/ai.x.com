import assert from "node:assert/strict";
import { test } from "node:test";
import { scoreVoiceQuality, voiceConsistency, topImprovements } from "../src/voice-quality.mjs";

test("scoreVoiceQuality: world-class voice scores A+", () => {
  const r = scoreVoiceQuality({
    snrDb: 50, lufs: -14, truePeakDb: -1.5, lra: 6,
    sibilanceDb: -18, crestDb: 12, noiseFloorDb: -65,
    paceWpm: 150, pauseMedianSeconds: 0.4, sustainedShare: 0.1,
  });
  assert.ok(r.score >= 90, `got ${r.score}`);
  assert.equal(r.grade, "A+");
  assert.equal(r.problems.length, 0);
});

test("scoreVoiceQuality: poor voice scores low", () => {
  const r = scoreVoiceQuality({
    snrDb: 20, lufs: -20, truePeakDb: 0, lra: 2,
    sibilanceDb: -5, crestDb: 6, noiseFloorDb: -30,
    paceWpm: 200, pauseMedianSeconds: 0.1, sustainedShare: 0.4,
  });
  assert.ok(r.score < 60, `got ${r.score}`);
  assert.ok(r.problems.length > 0);
});

test("voiceConsistency: consistent scenes", () => {
  const r = voiceConsistency([
    { snrDb: 45, lufs: -14, paceWpm: 150 },
    { snrDb: 46, lufs: -14, paceWpm: 152 },
  ]);
  assert.equal(r.consistent, true);
});

test("voiceConsistency: inconsistent scenes", () => {
  const r = voiceConsistency([
    { snrDb: 30, lufs: -14, paceWpm: 150 },
    { snrDb: 50, lufs: -10, paceWpm: 180 },
  ]);
  assert.equal(r.consistent, false);
  assert.ok(r.issues.length > 0);
});

test("topImprovements: returns top 3", () => {
  const q = scoreVoiceQuality({ snrDb: 20 });
  const tips = topImprovements(q);
  assert.ok(tips.length <= 3);
});