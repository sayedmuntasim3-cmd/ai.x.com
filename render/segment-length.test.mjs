import { test } from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { lengthFault, pictureLength, trueSegments } from "./segment-length.mjs";

const skip = spawnSync("ffmpeg", ["-version"]).status !== 0;
const enc = ["-c:v", "libx264", "-preset", "ultrafast", "-pix_fmt", "yuv420p", "-video_track_timescale", "90000"];
const ff = (/** @type {string[]} */ args) => { const r = spawnSync("ffmpeg", ["-v", "error", "-y", ...args], { encoding: "utf8" }); assert.equal(r.status, 0, r.stderr); };
const joinAll = (/** @type {string} */ dir, /** @type {string[]} */ files) => {
  writeFileSync(join(dir, "l.txt"), files.map((f) => `file '${f}'`).join("\n"));
  ff(["-f", "concat", "-safe", "0", "-i", join(dir, "l.txt"), "-c", "copy", join(dir, "all.mp4")]);
  return pictureLength(join(dir, "all.mp4"));
};

test("Old River: an empty shot and a short map no longer move the picture off the voice", { skip }, async () => {
  const dir = mkdtempSync(join(tmpdir(), "len-"));
  const shots = [["a", 30, 30], ["empty", 0, 0], ["b", 45, 45], ["map", 60, 18], ["c", 30, 36]].map(([id, frames, drawn]) => ({ id: String(id), frames: Number(frames), drawn: Number(drawn) }));
  const files = shots.map((s) => join(dir, `${s.id}.mp4`));
  shots.forEach((s, i) => ff(["-f", "lavfi", "-i", "testsrc=s=160x90:r=30", "-frames:v", String(s.drawn), ...enc, files[i]]));
  const want = shots.reduce((n, s) => n + s.frames, 0);
  assert.match(String(lengthFault(await joinAll(dir, files), want, 30)), /out of step/);
  const held = await trueSegments({ files, shots, fps: 30, enc });
  assert.equal(held.files.length, 4);
  assert.deepEqual(held.notes.map((n) => n.split(":")[0]), ["map", "c"]);
  const got = await joinAll(dir, held.files);
  assert.equal(got.frames, want);
  assert.equal(lengthFault(got, want, 30), null);
});

test("lengthFault: the film's own numbers", () => {
  assert.match(String(lengthFault({ frames: 64736, seconds: 2061.4 }, 64835, 30)), /2061\.4 s .* 2161\.2 s/);
  assert.equal(lengthFault({ frames: 64835, seconds: 2161.167 }, 64835, 30), null);
});
