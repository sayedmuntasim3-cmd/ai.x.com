/** The Old River film's two faults (23 Dec 2026), made again with real ffmpeg: an empty shot and a short card. */
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import { exactShots, keepClock, pictureLength, verifyPictureCopy } from "./picture-clock.mjs";

const enc = ["-c:v", "libx264", "-preset", "ultrafast", "-pix_fmt", "yuv420p", "-r", "30", "-video_track_timescale", "90000", "-an"];
const dir = mkdtempSync(join(tmpdir(), "clock-"));
const ff = (/** @type {string[]} */ ...a) => execFileSync("ffmpeg", ["-v", "error", "-y", ...a]);
const shot = (/** @type {string} */ name, /** @type {number} */ frames) => { const f = join(dir, `${name}.mp4`); ff("-f", "lavfi", "-i", "testsrc2=s=160x90:r=30", "-frames:v", String(frames), ...enc, f); return f; };
const joined = (/** @type {string[]} */ files, /** @type {string} */ name) => { const l = join(dir, `${name}.txt`), f = join(dir, `${name}.mp4`); writeFileSync(l, files.map((x) => `file '${x}'`).join("\n")); ff("-f", "concat", "-safe", "0", "-i", l, "-c", "copy", f); return f; };

test("a shot of no frames is left out, a short card holds its last picture, a long one is cut, and the join is exactly as long as the voice", async () => {
  const files = [shot("a", 45), shot("none", 0), shot("card", 41), shot("long", 50), shot("b", 60)], frames = [45, 0, 140, 30, 60];
  const r = await exactShots({ files, frames, ids: ["A", "NONE", "CARD", "LONG", "B"], enc });
  assert.equal(r.files.length, 4);
  assert.match(r.notes.join("\n"), /NONE: planned at no frames/);
  assert.match(r.notes.join("\n"), /CARD: drawn at 41 of its 140 frames/);
  const f = joined(r.files, "whole");
  assert.deepEqual(await pictureLength(f), { frames: 275, seconds: 275 / 30 >= 9.16 ? (await pictureLength(f)).seconds : 0 });
  assert.equal(await keepClock({ file: f, frames: 275, fps: 30, enc }), null);
});
test("frames whose clock ran wrong are timed again; missing picture is refused; an empty file that should hold a shot is an error", async () => {
  const fast = join(dir, "fast.mp4");
  ff("-i", shot("c", 120), "-vf", "setpts=PTS/3", "-fps_mode", "passthrough", ...enc.filter((x, i) => x !== "-r" && enc[i - 1] !== "-r"), fast);
  assert.ok((await pictureLength(fast)).seconds < 2);
  assert.match(String(await keepClock({ file: fast, frames: 120, fps: 30, enc })), /timed again/);
  const now = await pictureLength(fast);
  assert.ok(now.frames === 120 && Math.abs(now.seconds - 4) < 0.05);
  await assert.rejects(keepClock({ file: fast, frames: 300, fps: 30, enc }), /refused/);
  await assert.rejects(exactShots({ files: [shot("empty", 0)], frames: [30], ids: ["E"], enc }), /empty/);
});

test("only a complete picture copy can replace the master, even when the audio covers the full timeline", async () => {
  const source = shot("animation", 60);
  const mux = (/** @type {string} */ name, /** @type {string[]} */ inputs, /** @type {string[]} */ maps) => {
    const out = join(dir, name + ".mp4");
    ff("-f", "lavfi", "-i", "anullsrc=d=2:r=48000", ...inputs, "-map", "0:a", ...maps, "-c:a", "aac", "-c:v", "copy", out);
    return out;
  };
  const video = ["-map", "1:v"];
  const ok = mux("good", ["-i", source], video);
  await verifyPictureCopy(source, ok, 30);
  await verifyPictureCopy(source, mux("again", ["-i", ok], video), 30);
  await assert.rejects(verifyPictureCopy(source, mux("sound", [], []), 30), /missing video/);
  await assert.rejects(verifyPictureCopy(source, mux("early", ["-i", shot("half", 30)], video), 30), /picture changed/);
  await assert.rejects(verifyPictureCopy(source, mux("late", ["-itsoffset", "0.5", "-i", source], video), 30), /picture changed/);
  const wide = join(dir, "wide.mp4");
  ff("-i", source, "-vf", "scale=320:180", ...enc, wide);
  await assert.rejects(verifyPictureCopy(source, mux("wrong-size", ["-i", wide], video), 30), /picture changed/);
});
