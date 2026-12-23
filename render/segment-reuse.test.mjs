import assert from "node:assert/strict";
import { mkdtempSync, readdirSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import { changedShots, dropSegments } from "./segment-reuse.mjs";

test("a fix round keeps the drawn shots it did not change, and drops changed and re-picked ones", () => {
  const video = [0, 1, 2, 3, 4].map((i) => ({ id: `S${i}`, url: `u${i}` }));
  const after = video.map((v, i) => (i === 1 ? { ...v, url: "new" } : v));
  assert.deepEqual([...changedShots({ video }, { video: after }, ["S3"])].sort(), [1, 2, 3, 4]);
  const dir = mkdtempSync(join(tmpdir(), "seg-"));
  for (const n of ["00000-aa.mp4", "00001-bb.mp4", "00001-bb.mp4.note.json", "00003-cc.mp4"]) writeFileSync(join(dir, n), "x");
  assert.equal(dropSegments(dir, new Set([1, 2])), 2);
  assert.deepEqual(readdirSync(dir).sort(), ["00000-aa.mp4", "00003-cc.mp4"]);
  assert.equal(changedShots({ video }, { video: video.slice(1) }).size > 4, true);
});
