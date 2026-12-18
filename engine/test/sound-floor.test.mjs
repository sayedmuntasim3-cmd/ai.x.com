import test from "node:test";
import assert from "node:assert/strict";
import { fillSoundGaps } from "../src/timeline.mjs";

const words = Array.from({ length: 150 }, (_, i) => ({ text: i === 4 ? "began." : i === 60 ? "1928" : "word", start: i * 0.4, end: i * 0.4 + 0.3 }));
const video = Array.from({ length: 13 }, (_, i) => ({ start: i * 4.6, end: i * 4.6 + 4.6, scene: "SC1" }));

test("a long stretch with only the voice gets whooshes into its cuts, about every 9 s", () => {
  const out = fillSoundGaps([], words, video, { duration: 60 });
  assert.ok(out.length >= 4, `only ${out.length}`);
  const t = out.map((e) => e.start);
  for (let i = 1; i < t.length; i += 1) assert.ok(t[i] - t[i - 1] >= 8, "8 s between loud hits");
  assert.ok(t[0] > 2, "never in the first spoken line");
  for (const e of out) assert.ok(!(e.start < 24.3 && e.end > 24), "never on a spoken number");
});

test("a film already full of sound gets nothing new", () => {
  const sfx = Array.from({ length: 8 }, (_, i) => ({ token: "AUTO-IMPACT", kind: "hit", scene: "SC1", start: 3 + i * 8, end: 4 + i * 8 }));
  assert.equal(fillSoundGaps(sfx, words, video, { duration: 60 }).length, sfx.length);
});
