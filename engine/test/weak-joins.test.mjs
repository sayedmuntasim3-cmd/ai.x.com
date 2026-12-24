import { test } from "node:test";
import assert from "node:assert/strict";
import { joinWeakShots } from "../src/weak-joins.mjs";

const shot = (id, start, end, over = {}) => ({ id, type: "clip", url: `${id}.mp4`, start, end, frames: Math.round((end - start) * 30), ...over });
const ids = (r) => r.video.map((v) => v.id);

test("a weak picture and a repeated one give their seconds to the shot before", () => {
  const video = [shot("a", 40, 43, { relevance: 0.3 }), shot("b", 43, 45, { relevance: 0.2, punchIns: [0.5] }), shot("c", 45, 48), shot("d", 48, 50, { url: "c.mp4" })];
  const r = joinWeakShots(video);
  assert.deepEqual(ids(r), ["a", "c"]);
  assert.deepEqual([r.video[0].end, r.video[0].frames, r.video[0].punchIns], [45, 150, [3.5]]);
  assert.deepEqual(r.joined.map((j) => j.why), ["weak", "repeat"]);
  assert.equal(video[0].end, 43, "the input is not changed");
});

test("a repeat that fits neither neighbour alone is shared between them, on a spoken word, no still past 6 s", () => {
  const video = [shot("a", 40, 44, { still: true, url: "a" }), shot("b", 44, 48, { still: true, url: "a2", relevance: 0.1 }), shot("c", 48, 52, { still: true, url: "c", punchIns: [1] })];
  const r = joinWeakShots(video, { captions: [{ start: 46, end: 46.2, text: "water" }, { start: 47.5, end: 47.9, text: "water" }] });
  assert.deepEqual(r.video.map((v) => [v.id, v.start, v.end, v.frames, v.punchIns ?? null]), [["a", 40, 46, 180, null], ["c", 46, 52, 180, [3]]]);
  assert.equal(video[2].start, 48, "the input is not changed");
});

test("the cold open, a shot with its own words, and a hold past the limit stay", () => {
  assert.deepEqual(ids(joinWeakShots([shot("a", 5, 8), shot("b", 8, 10, { relevance: 0.1 })])), ["a", "b"]);
  assert.deepEqual(ids(joinWeakShots([shot("a", 40, 43), shot("b", 43, 45, { relevance: 0.1, chapterTitle: "2" })])), ["a", "b"]);
  assert.deepEqual(ids(joinWeakShots([shot("a", 40, 45, { still: true }), shot("b", 45, 48, { relevance: 0.1 })])), ["a", "b"]);
  assert.deepEqual(ids(joinWeakShots([shot("a", 40, 44, { url: "x" }), shot("b", 44, 48, { url: "x" }), shot("c", 48, 50, { relevance: 0.1 })])), ["a", "b", "c"]);
  assert.deepEqual(ids(joinWeakShots([shot("a", 40, 43, { relevance: 0.1 }), shot("b", 43, 45, { relevance: 0.1 })])), ["a", "b"], "a weak picture is not held longer");
});

test("a re-picked shot is never taken over, so the repair's new picture is in the plan", () => {
  const shot = (/** @type {string} */ id, /** @type {number} */ start, /** @type {string} */ url) => ({ id, type: "clip", url, start, end: start + 3, frames: 90, relevance: 0.4 });
  const video = [shot("SC1-1", 30, "a"), shot("SC1-2", 33, "a"), shot("SC1-2.2", 36, "a")];
  assert.ok(joinWeakShots(video).joined.length);
  assert.deepEqual(joinWeakShots(video, { keep: ["SC1-2"] }).joined, []);
});

test("a joined still never passes the proof's 6 s, moving or not", () => {
  const at = (move, end) => ids(joinWeakShots([shot("a", 40, 44, { still: true, move }), shot("b", 44, end, { relevance: 0.1 })]));
  assert.deepEqual(at({ kind: "push", amount: 0.06 }, 46.8), ["a", "b"]);
  assert.deepEqual(at({ kind: "push", amount: 0.06 }, 45.9), ["a"]);
  assert.deepEqual(at({ kind: "hold", amount: 0 }, 46.8), ["a", "b"]);
});
