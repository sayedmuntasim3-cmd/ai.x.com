/** The faster join measures the same: a picture read once, and read from the joined picture, equals reading the finished film. */
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { mkdtempSync, readFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import { measurePicture } from "./critic.mjs";
import { measureAgents } from "./film-agents.mjs";
import { measureTaste } from "./picture-taste.mjs";
import { measureMaster, renderFilm } from "./render-film.mjs";

const hasFfmpeg = (() => { try { execFileSync("ffmpeg", ["-version"], { stdio: "ignore" }); return true; } catch { return false; } })();
const FPS = 30;
const json = (/** @type {any} */ x) => JSON.parse(JSON.stringify(x));

test("a joined film's report equals a fresh reading of the finished file", { skip: !hasFfmpeg && "ffmpeg is not installed" }, async () => {
  const dir = mkdtempSync(join(tmpdir(), "fast-join-"));
  const ff = (/** @type {string[]} */ ...a) => execFileSync("ffmpeg", ["-v", "error", "-y", ...a]);
  const clip = join(dir, "clip.mp4"), voice = join(dir, "voice.wav");
  // Black and a frozen stretch inside the clip, so the master has something to report.
  ff("-f", "lavfi", "-i", `testsrc2=s=640x360:r=${FPS}:d=2`, "-f", "lavfi", "-i", `color=black:s=640x360:r=${FPS}:d=3`, "-filter_complex", "[0][1]concat=n=2", "-pix_fmt", "yuv420p", clip);
  ff("-f", "lavfi", "-i", "sine=frequency=220:duration=20", "-af", "volume=-30dB", voice);
  const video = Array.from({ length: 4 }, (_, i) => ({ id: `SC0001-${i + 1}`, scene: "SC0001", shot: i + 1, start: i * 5, end: (i + 1) * 5, frames: 5 * FPS, ...(i === 2 ? { type: "black" } : { type: "clip", url: "https://x/c.mp4" }), motion: "none" }));
  const timeline = () => structuredClone({ title: "Fast join", notes: [], fps: FPS, width: 640, height: 360, durationSeconds: 20, video, narration: [], captions: [{ start: 0, end: 2, text: "A wall." }], music: [], sfx: [] });
  const o = { oneTrack: { file: voice }, graphics: false, guard: false, fetchClip: async () => clip };
  const parts = [1, 2].map((i) => join(dir, `part-${i}.mp4`));
  for (const i of [0, 1]) await renderFilm({ ...o, timeline: timeline(), workDir: join(dir, "wp"), outFile: parts[i], part: { index: i, count: 2 } });
  const out = join(dir, "film.mp4");
  const t = timeline();
  await renderFilm({ ...o, timeline: t, workDir: join(dir, "w"), outFile: out, joinParts: parts });
  const report = JSON.parse(readFileSync(join(dir, "film.report.json"), "utf8"));
  const fate=JSON.parse(readFileSync(join(dir,"film.fate.json"),"utf8"));
  assert.equal(fate.shots.length,video.length);
  assert.equal(fate.summary.accounted,fate.summary.planned);
  const { channels, ...master } = report.master;
  assert.deepEqual(master, json(await measureMaster(out)));
  assert.ok(master.black.length, "the black stretch is seen");
  assert.deepEqual(report.taste, json(await measureTaste(out, t)));
  assert.deepEqual(report.agents.results, json((await measureAgents(out, t)).results));
  const picture = await measurePicture(out, t);
  assert.equal(report.picture.samples, picture.samples);
  // The same sound at another level: the picture half handed on is not read again and nothing changes.
  const gained = join(dir, "gained.mp4");
  ff("-i", out, "-map", "0", "-c:v", "copy", "-af", "volume=-6dB", "-c:a", "aac", gained);
  assert.deepEqual(json(await measureMaster(gained, "ffmpeg", await measureMaster(out))), json(await measureMaster(gained)));
});
