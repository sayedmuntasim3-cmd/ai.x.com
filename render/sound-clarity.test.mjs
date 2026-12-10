import test from "node:test";
import assert from "node:assert/strict";
import { CLARITY, clarityCard, speechWindows } from "./sound-clarity.mjs";

test("words closer than the gap are one speech window; the rest are pauses", () => {
  const w = speechWindows([{ start: 1, end: 1.4 }, { start: 1.6, end: 2 }, { start: 4, end: 4.5 }], 6);
  assert.deepEqual(w.speech, [{ start: 1, end: 2 }, { start: 4, end: 4.5 }]);
  assert.deepEqual(w.pauses, [{ start: 0, end: 1 }, { start: 2, end: 4 }, { start: 4.5, end: 6 }]);
});

test("a bed 14 LU under the voice is clear; 8 LU under is a gate problem", () => {
  const good = clarityCard({ voiceLufs: -16, bedSpeechLufs: -30, bedPauseLufs: -24, sfxCount: 40 });
  assert.equal(good.ok, true); assert.equal(good.marginLu, 14); assert.equal(good.pauseLiftLu, 6); assert.equal(good.musicPresent, true);
  const bad = clarityCard({ voiceLufs: -16, bedSpeechLufs: -24, bedPauseLufs: -22 });
  assert.equal(bad.ok, false); assert.match(bad.problems[0], /only 8 LU under/);
});

test("no voice measurement is not measured, never a pass or a guess", () => {
  assert.equal(clarityCard({ voiceLufs: null, bedSpeechLufs: -30, bedPauseLufs: -30 }).measured, false);
  assert.equal(CLARITY.minMarginLu, 12);
});
