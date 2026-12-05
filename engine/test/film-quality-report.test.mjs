import assert from "node:assert/strict";
import test from "node:test";
import { filmQuality } from "../../local/film-quality-report.mjs";

test("box 15: the style, arc and licence checks run on a fixture film and say 'not measured' with no data", () => {
  const scenes = Array.from({ length: 10 }, (_, i) => ({ sc: `SC${i}`, start: i * 12, end: i * 12 + 12, narration: "The walkway hung from steel rods and nobody tested the rods the way the drawings said they had to be tested before the night of the dance." }));
  const types = ["live-video", "photo-2.5D", "title", "diagram", "kinetic-type"];
  const video = Array.from({ length: 30 }, (_, i) => ({ start: i * 4, end: i * 4 + 4, type: "clip", url: `https://p/${i}.jpg`, licence: i % 10 === 0 ? "" : "Public domain", shotType: types[i % 5] }));
  const q = filmQuality({ timeline: { video }, scenes });
  assert.equal(q.style.measured, true);
  assert.equal(typeof q.style.score, "number");
  assert.equal(q.licence.measured, true);
  assert.equal(q.licence.total, 30);
  assert.equal(q.licence.unsafe, 3, "three pictures with no licence text are unsafe, not assumed fine");
  assert.equal(q.arc.measured, true);
  const none = filmQuality({});
  assert.deepEqual([none.style.measured, none.arc.measured, none.licence.measured], [false, false, false]);
});
