// Item 3 (story-sound): designed moments must carry a sound cue (critic floor 70 %, the real film had 50 %).
// When speech is continuous there is no gap to put a cue in, so the cue plays under the line instead —
// marked `under: true`, levelled down by the mix — and never in the opening line.
import test from "node:test";
import assert from "node:assert/strict";
import { missingCues, settleSound } from "../src/timeline.mjs";

/** Continuous speech with no gap at all (a period every five words still ends a sentence). */
const DENSE = Array.from({ length: 40 }, (_, i) => ({ text: i % 5 === 4 ? "w." : "w", start: i * 0.6, end: i * 0.6 + 0.58 }));

test("a designed moment under continuous speech is marked under the line, not left bare", () => {
  const video = [
    { start: 0, end: 6, type: "clip" },
    { start: 6, end: 12, type: "card", kinetic: true, scene: "SC2" },
  ];
  const cues = missingCues([], DENSE, video);
  assert.equal(cues.length, 1);
  assert.equal(cues[0].under, true, "no gap was near, so the cue is an under-the-line one");
  assert.ok(Math.abs(cues[0].start - 6) < 0.01, `the cue sits on the moment, got ${cues[0].start}`);
  assert.ok(cues[0].end > cues[0].start);
});

test("every designed moment is covered, so coverage is 100 % of them", () => {
  const video = Array.from({ length: 6 }, (_, i) => ({ start: 3 + i * 8, end: 10 + i * 8, type: i % 2 ? "card" : "clip", ...(i % 2 ? { counter: true } : {}) }));
  const cues = settleSound([], DENSE, video).clear.sounds;
  const designed = video.filter((v) => v.counter);
  assert.equal(designed.length, 3);
  for (const v of designed) assert.ok(cues.some((c) => Math.abs(c.start - v.start) <= 1.5), `moment at ${v.start} has a cue`);
});

test("the opening line stays clean: a moment inside the first sentence is not cued", () => {
  const video = [{ start: 0.4, end: 4, type: "card", kinetic: true }];
  assert.equal(missingCues([], [{ text: "First line.", start: 0, end: 3 }], video).length, 0);
});

test("a moment inside an existing cue is left alone: no second sound on the same beat", () => {
  const video = [{ start: 6, end: 12, type: "card", kinetic: true }];
  const existing = [{ token: "AUTO-BOOM", kind: "hit", scene: "", start: 5.4, end: 6.6 }];
  assert.equal(missingCues(existing, DENSE, video).length, 0);
});
