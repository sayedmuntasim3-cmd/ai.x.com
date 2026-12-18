import { test } from "node:test";
import assert from "node:assert/strict";
import { GATES, judgeVoice, passage, POOL } from "./voice-library-bench.mjs";
import { CANDIDATE_VOICES } from "../engine/src/voice-candidates.mjs";

const good = { wer: 0.04, pitchMovement: 9, wpm: 150, peakDb: -1.8, lufs: -16.5 };

test("a good read passes; flat, slow, clipped, misheard or quiet reads fail with the reason", () => {
  assert.equal(judgeVoice(good).pass, true);
  assert.match(judgeVoice({ ...good, pitchMovement: 5 }).fails.join(), /pitch movement/);
  assert.match(judgeVoice({ ...good, wpm: 131 }).fails.join(), /pace/);
  assert.match(judgeVoice({ ...good, wer: 0.12 }).fails.join(), /WER/);
  assert.match(judgeVoice({ ...good, peakDb: -0.2 }).fails.join(), /peak/);
  assert.match(judgeVoice({ ...good, lufs: -20 }).fails.join(), /loudness/);
});

test("a livelier read at the same pace and accuracy scores higher", () => {
  assert.ok(judgeVoice({ ...good, pitchMovement: 10 }).score > judgeVoice(good).score);
  assert.ok(judgeVoice({ ...good, wpm: 150 }).score > judgeVoice({ ...good, wpm: 158 }).score);
});

test("the passage is the 60-second opening and the pool has every candidate", () => {
  assert.equal(passage().join(" ").split(/\s+/).length, 167);
  assert.ok(POOL.length >= CANDIDATE_VOICES.length + 3);
  assert.equal(GATES.minWpm, 140);
});
