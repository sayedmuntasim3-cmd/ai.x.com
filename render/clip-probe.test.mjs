// B2's ffmpeg half: the probe reads the clip in its own clock, and a window with black inside is moved
// before the shot is cut. A probe that cannot run is reported, never treated as clean.
import test from "node:test";
import assert from "node:assert/strict";
import { probeClipWindow, safeClipWindow } from "./clip-probe.mjs";

test("the probe walks the clip in its own clock and moves a dirty in-point", async () => {
  const seen = [];
  const exec = async (_bin, args) => {
    seen.push(args);
    return { stdout: "pts_time:0.0\nlavfi.signalstats.YAVG=70\n", stderr: "black_start:2.0 black_end:3.4 black_duration:1.4\nDuration: 00:00:30.00, start: 0" };
  };
  const win = await safeClipWindow({ file: "clip.webm", at: 5, need: 3, exec });
  assert.equal(win.probed, true);
  assert.equal(win.clean, true);
  assert.ok(win.start >= 8.4, `moved past 5+3.4, got ${win.start}`);
  assert.ok(seen[0].includes("-ss"), "the probe starts at the in-point, not at the clip's head");
  assert.ok(seen[0].some((a) => String(a).includes("blackdetect")), "blackdetect is the measurement, not a guess");
});

test("the probe reports absolute clip times (the -ss offset is added back)", async () => {
  const exec = async () => ({ stdout: "pts_time:1.0\nlavfi.signalstats.YAVG=3\n", stderr: "black_start:1.0 black_end:2.0 black_duration:1.0\n" });
  const p = await probeClipWindow({ file: "c.webm", at: 12, span: 10, exec });
  assert.deepEqual(p.regions, [{ start: 13, end: 14, duration: 1 }]);
  assert.deepEqual(p.frames, [{ t: 13, luma: 3 }]);
});

test("a clip that cannot be probed is reported, never passed as clean", async () => {
  const exec = async () => { throw new Error("ffmpeg exited 1: Invalid data"); };
  const win = await safeClipWindow({ file: "broken.mp4", at: 0, need: 3, exec });
  assert.equal(win.probed, false);
  assert.equal(win.clean, false);
  assert.match(win.problem, /could not be probed/);
});

test("a fully black clip is refused, so the shot takes a card instead of a black frame", async () => {
  // Black for the whole stretch the probe could see (and the probe may not walk past it).
  const exec = async () => ({ stdout: "", stderr: "black_start:0 black_end:35 black_duration:35\n" });
  const win = await safeClipWindow({ file: "dark.mp4", at: 0, need: 3, span: 30, exec });
  assert.equal(win.probed, true);
  assert.equal(win.clean, false);
  assert.match(win.problem, /black stretch/);
});
