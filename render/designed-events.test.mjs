import assert from "node:assert/strict";
import { test } from "node:test";
import { designedEventNear } from "./designed-events.mjs";
import { blurAndFlicker, parsePicture } from "./critic.mjs";

const shots = [
  { id: "A", start: 0, end: 4, url: "u1", type: "clip", shakes: [2] },
  { id: "B", start: 4, end: 8, url: "u2", type: "clip", transition: "flash" },
  { id: "C", start: 8, end: 12, url: "u2", type: "clip" },
];

test("W3 r2: drawn events explain a jump near them, nothing else does", () => {
  assert.equal(designedEventNear(shots, 0, 2.2), true, "a shake");
  assert.equal(designedEventNear(shots, 0, 3.7), true, "the next shot's flash begins at 4");
  assert.equal(designedEventNear(shots, 1, 4.3), true, "its own flash");
  assert.equal(designedEventNear(shots, 1, 7.8), true, "a new framing of the same picture at 8");
  assert.equal(designedEventNear(shots, 0, 0.9), false);
  assert.equal(designedEventNear(shots, 1, 6), false);
});

test("W3 r2: a brightness jump at a camera shake is not flicker; the same jump mid-shot still is", () => {
  const text = (/** @type {number} */ t) => ["frame:0 pts_time:4.8", "lavfi.blur=5", "lavfi.signalstats.YAVG=80", `frame:2 pts_time:${t}`, "lavfi.blur=5", "lavfi.signalstats.YAVG=150", "frame:4 pts_time:9", "lavfi.blur=5", "lavfi.signalstats.YAVG=150"].join("\n");
  const video = [{ id: "A", start: 0, end: 4, type: "clip" }, { id: "B", start: 4, end: 10, type: "clip", shakes: [1.5] }];
  assert.equal(blurAndFlicker(parsePicture(text(5.6)), video).flicker.length, 0, "at the shake");
  assert.ok(blurAndFlicker(parsePicture(text(7.6)), video).flicker.length >= 1, "mid-shot");
});
