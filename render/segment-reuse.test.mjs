import assert from "node:assert/strict";
import { mkdtempSync, readdirSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import { changedShots, dropSegments, pinPlan } from "./segment-reuse.mjs";

test("a fix round keeps the drawn shots it did not change, and drops changed and re-picked ones", () => {
  const video = [0, 1, 2, 3, 4].map((i) => ({ id: `S${i}`, url: `u${i}` }));
  const after = video.map((v, i) => (i === 1 ? { ...v, url: "new" } : v));
  assert.deepEqual([...changedShots({ video }, { video: after }, ["S3"])].sort(), [1, 2, 3, 4]);
  const dir = mkdtempSync(join(tmpdir(), "seg-"));
  for (const n of ["00000-aa.mp4", "00001-bb.mp4", "00003-cc.mp4"]) writeFileSync(join(dir, n), "x");
  assert.equal(dropSegments(dir, new Set([1, 2])), 1);
  assert.deepEqual(readdirSync(dir).sort(), ["00000-aa.mp4", "00003-cc.mp4"]);
  assert.equal(changedShots({ video }, { video: video.slice(1) }).size > 4, true);
});

test("a repair changes only the re-picked shot's picture, however much the new plan moved", () => {
  const shot = (/** @type {string} */ id, /** @type {string} */ url, extra = {}) => ({ id, scene: "SC1", start: 0, end: 2, frames: 60, url, ...extra });
  const before = { sfx: [1], video: [shot("SC1-1", "a"), shot("SC1-2", "b", { transition: "whip", punchIns: [0] }), shot("SC1-2.2", "b2"), shot("SC1-3", "c")] };
  const after = { sfx: [2], video: [shot("SC1-1", "moved"), shot("SC1-2", "new", { start: 9, frames: 10, colour: "x.jpg", moment: {} }), shot("SC1-3", "moved too")] };
  const pinned = pinPlan(before, after, ["SC1-2"]);
  assert.deepEqual(pinned.video.map((v) => v.url), ["a", "new", "new", "c"]);
  assert.deepEqual(pinned.video[1], shot("SC1-2", "new", { transition: "whip", punchIns: [0], colour: "x.jpg" }));
  assert.equal(pinned.video[2].id, "SC1-2.2");
  assert.deepEqual(pinned.sfx, [1]);
  assert.deepEqual([...changedShots(before, pinned, ["SC1-2"])].sort(), [1, 2, 3]);
});
