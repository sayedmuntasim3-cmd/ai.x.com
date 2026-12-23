import test from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdtempSync, rmSync, statSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { encodeShot } from "./safe-encode.mjs";

const opts = (/** @type {string} */ vf, /** @type {any[]} */ told) => ({ vf, frame: "scale=64:36", ground: ["-f", "lavfi", "-i", "color=c=black:s=64x36:r=30"], onPlain: (/** @type {string} */ how) => { told.push(how); } });

test("the filter chain that killed two films costs one shot, and it is told", { skip: spawnSync("ffmpeg", ["-version"]).status !== 0 && "ffmpeg is not installed" }, async () => {
  const dir = mkdtempSync(join(tmpdir(), "shot-"));
  const file = join(dir, "s.mp4");
  const encode = async (/** @type {string} */ vf, input = ["-f", "lavfi", "-i", "testsrc=s=640x480:r=30"]) => {
    const r = spawnSync("ffmpeg", ["-v", "error", "-y", ...input, "-frames:v", "6", "-vf", vf, "-pix_fmt", "yuv420p", file], { encoding: "utf8" });
    if (r.status !== 0) throw new Error(r.stderr);
  };
  try {
    /** @type {string[]} */ const told = [];
    await encodeShot(encode, opts("crop=iw*0.76:ih*0.76:iw*0.24:ih*0.24,crop=622:478:6:2,scale=64:36", told));
    assert.deepEqual(told, ["plain"]);
    assert.ok(statSync(file).size > 500);
    told.length = 0;
    await encodeShot(encode, opts("scale=64:36", told));
    assert.deepEqual(told, [], "a good shot is drawn as asked");
  } finally { rmSync(dir, { recursive: true, force: true }); }
});

test("an unreadable picture becomes the dark ground; a full disk still stops", async () => {
  /** @type {string[]} */ const told = [];
  await encodeShot(async (vf) => { if (vf !== "null") throw new Error("moov atom not found"); }, opts("x", told));
  assert.deepEqual(told, ["ground"]);
  await assert.rejects(encodeShot(async () => { throw new Error("No space left on device"); }, opts("x", told)));
});
