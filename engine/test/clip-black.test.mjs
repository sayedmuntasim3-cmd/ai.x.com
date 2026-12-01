// B2 — black inside a source clip. The film's worst picture defect (two black stretches at 39.5 s and
// 64 s inside Wikimedia WebM clips) must be found before the clip is used: the exact trimmed window is
// probed with blackdetect and the B1 luma rule, and a dirty window moves the in-point or takes the next
// candidate. Never a black frame. The ffmpeg half is render/clip-probe.mjs (this engine folder is pure).
import test from "node:test";
import assert from "node:assert/strict";
import { DARK_LUMA, blackInWindow, darkShare, parseBlackdetect, parseLuma, planStart, windowProblem } from "../src/clip-black.mjs";

const STDERR = [
  "  Duration: 00:01:12.40, start: 0.000000, bitrate: 812 kb/s",
  "[blackdetect @ 0x55] black_start:9.4 black_end:10.6 black_duration:1.2",
  "[blackdetect @ 0x55] black_start:0.2 black_end:0.24 black_duration:0.04",
].join("\n");

test("black stretches are read from blackdetect's own log, short blinks kept apart", () => {
  const r = parseBlackdetect(STDERR);
  assert.equal(r.length, 2);
  assert.deepEqual(r[0], { start: 9.4, end: 10.6, duration: 1.2 });
  assert.equal(parseBlackdetect("nothing here").length, 0);
});

test("the B1 luma rule reads signalstats frames, and a dark window is named", () => {
  const printed = [
    "frame:0 pts:0 pts_time:0.0",
    "lavfi.signalstats.YAVG=3.2",
    "frame:1 pts:1 pts_time:0.5",
    "lavfi.signalstats.YAVG=2.8",
    "frame:2 pts:2 pts_time:1.0",
    "lavfi.signalstats.YAVG=64.1",
  ].join("\n");
  const frames = parseLuma(printed);
  assert.equal(frames.length, 3);
  assert.equal(frames[0].t, 0);
  assert.equal(darkShare(frames), 2 / 3);
  assert.equal(darkShare(frames.filter((f) => f.t >= 0.9)), 0);
  assert.ok(DARK_LUMA === 12);
  assert.match(windowProblem({ regions: [], frames }, 0, 1.5), /66 %|67 %/);
});

test("a window over a black stretch is refused; the in-point moves to the next clean window", () => {
  const probe = { regions: [{ start: 9.4, end: 10.6, duration: 1.2 }], frames: [], duration: 72.4 };
  assert.equal(blackInWindow(probe.regions, 8, 4).length, 1, "8 s + 4 s runs into the black at 9.4");
  assert.match(windowProblem(probe, 8, 4), /1 black stretch/);
  const plan = planStart(probe, { from: 8, need: 4 });
  assert.equal(plan.clean, true);
  assert.equal(plan.moved, true);
  assert.ok(plan.start >= 10.6, `the new window starts after the black, at ${plan.start}`);
  assert.equal(windowProblem(probe, plan.start, 4), "");
});

test("a clip whose whole window is black reports the least-black start and stays unclean", () => {
  const probe = { regions: [{ start: 0, end: 60, duration: 60 }], frames: [], duration: 60 };
  const plan = planStart(probe, { from: 0, need: 5, limit: 6 });
  assert.equal(plan.clean, false);
  assert.ok(plan.tried > 1, "it looked further than the first window");
  assert.match(plan.problem, /black stretch/);
});

test("a short blink under 0.08 s is not a used black frame", () => {
  const probe = { regions: [{ start: 1.0, end: 1.04, duration: 0.04 }], frames: [], duration: 20 };
  assert.equal(blackInWindow(probe.regions, 0, 4).length, 0);
  assert.equal(windowProblem(probe, 0, 4), "");
});

