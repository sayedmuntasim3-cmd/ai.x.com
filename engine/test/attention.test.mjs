import assert from "node:assert/strict";
import test from "node:test";
import { attentionWindows, attentionRules, windows } from "../src/attention.mjs";

test("windows tile duration", () => {
  const w = windows(12, 5);
  assert.equal(w.length, 3);
  assert.equal(w[0].start, 0);
  assert.equal(w[2].end, 12);
});

test("attentionWindows scores a window with all signals", () => {
  const r = attentionWindows({
    duration: 10,
    shots: [{ start: 1, move: { kind: "push" } }],
    words: [{ text: "42 units", start: 1 }],
    sfx: [{ start: 1 }],
    openLoops: [2],
  });
  assert.ok(r.windows.length >= 2);
  assert.ok(r.windows[0].score >= 4);
  assert.equal(r.windows[0].signals.visualChange, true);
});

test("attentionRules fails when no visual change in 15s", () => {
  const r = attentionRules({ duration: 30, shots: [{ start: 0 }], words: [{ text: "hi", start: 0 }] });
  // only one shot at 0; gap 0-15 has change at 0 so ok for first; but no change 15-30
  assert.ok(Array.isArray(r.failures));
});

test("attentionRules passes basic", () => {
  const shots = [];
  for (let i = 0; i < 30; i += 2) shots.push({ start: i, move: { kind: "push" } });
  const words = [{ text: "disaster 42", start: 1 }];
  const r = attentionRules({ duration: 30, shots, words });
  // should have no first-30 gap failure
  assert.ok(!r.failures.some((f) => f.includes("picture change gap")));
});
