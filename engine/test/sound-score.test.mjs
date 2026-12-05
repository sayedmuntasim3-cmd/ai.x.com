import assert from "node:assert/strict";
import test from "node:test";
import { SOUND_RULES, sfxViolations, soundGate, soundLine, soundScore, syncOffsets } from "../src/sound-score.mjs";

const words = [
  { start: 10, end: 10.4, text: "In" }, { start: 10.4, end: 10.9, text: "1981," }, { start: 20, end: 20.5, text: "114" }, { start: 20.5, end: 21, text: "died" },
  { start: 40, end: 40.5, text: "forty" },
];

test("box 10: an effect on a spoken number or two effects under 8 s apart break the rules", () => {
  const bad = sfxViolations([{ start: 5, end: 6, token: "BOOM", kind: "hit" }, { start: 9, end: 9.5, token: "CLICK", kind: "hit" }, { start: 20.1, end: 20.4, token: "HIT", kind: "hit" }, { start: 30, end: 31, token: "BED", kind: "bed" }], words);
  assert.equal(bad.length, 2, JSON.stringify(bad));
  assert.match(bad[0].why, /4 s after the last effect/);
  assert.ok(bad.some((b) => /spoken number "114"/.test(b.why)));
  assert.equal(sfxViolations([{ start: 5, end: 6, token: "A", kind: "hit" }, { start: 14, end: 15, token: "B", kind: "hit" }], words).length, 0);
});

test("box 10: a graphic number is matched to its spoken word and a miss over 0.3 s fails the release", () => {
  const off = syncOffsets([{ at: 20.1, number: "114", id: "SC1" }, { at: 11.5, number: "1981", id: "SC2" }], words);
  assert.deepEqual(off.map((o) => o.id), ["SC1", "SC2"]);
  assert.ok(Math.abs(off[0].offset - 0.1) < 1e-6);
  const fine = soundScore({ master: { integratedLufs: -14.2, truePeakDbtp: -1.5 }, duckingDb: 20, sfx: [{ start: 5, end: 6, token: "BOOM", kind: "hit" }], words, graphics: [{ at: 20.1, number: "114", id: "SC1" }] });
  assert.equal(fine.score, 10);
  assert.equal(soundGate(fine).ok, true);
  const late = soundScore({ master: { integratedLufs: -14.2, truePeakDbtp: -1.5 }, duckingDb: 20, sfx: [], words, graphics: [{ at: 20.9, number: "114", id: "SC1" }] });
  assert.equal(soundGate(late).ok, false);
  assert.match(soundGate(late).problems[0], /off by more than 0.3 s/);
});

test("box 10: a part with no data says not measured and adds no points; the fixture film scores 3.6/10 on its two measured parts", () => {
  const card = soundScore({ master: { integratedLufs: -16.5, truePeakDbtp: -0.2 }, duckingDb: 15, sfx: null, words: null, graphics: null });
  assert.equal(card.measuredParts, 2);
  assert.equal(card.parts.find((p) => p.id === "effects").measured, false);
  assert.match(card.parts.find((p) => p.id === "effects").reason, /^not measured/);
  assert.equal(card.parts.find((p) => p.id === "loudness").score, 1.6); // 2.0 LU past the 0.5 allowance (-6) and 0.8 dB over the true-peak limit (-2.4)
  assert.equal(card.parts.find((p) => p.id === "voice-over-music").score, 5.5); // 3 dB short of the 18 dB gap
  assert.equal(card.score, 3.6, "the mean of the two measured parts only");
  assert.equal(soundScore({}).score, null);
  assert.equal(SOUND_RULES.gapMin, 18);
  assert.match(soundLine(card), /^sound: /);
});
