// B2's ffmpeg half: the probe reads the clip in its own clock, and a window with black inside is moved
// before the shot is cut. A probe that cannot run is reported, never treated as clean.
import test from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { detectSceneCuts, firstSceneAfter, parseSceneCuts, probeClipWindow, safeClipWindow, heldWindow, smallEventClip } from "./clip-probe.mjs";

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

test("the window picker stops for good without open_clip or past its budget, and says it once", async () => {
  const { windowPicker } = await import("./clip-probe.mjs");
  const q = { file: "/x/a.mp4", seconds: 4, sentence: "a dam" };
  const lines = [];
  let calls = 0;
  const none = windowPicker({ log: (l) => lines.push(l), find: async () => { calls += 1; return { ok: false, reason: "No module named open_clip" }; } });
  assert.equal(await none(q), null);
  assert.equal(await none(q), null);
  assert.deepEqual([calls, lines.length], [1, 1]);
  let t = 0;
  const said = [];
  const slow = windowPicker({ budgetSeconds: 30, now: () => t, log: (l) => said.push(l), find: async () => { t += 20_000; return { ok: true, sourceIn: 7, score: 1, cutAt: null, framesRead: 60 }; } });
  assert.deepEqual([await slow(q), await slow(q), await slow(q), await slow(q)], [7, 7, null, null]);
  assert.equal(said.length, 1);
});

test("a clip that cannot be probed is reported, never passed as clean", async () => {
  const exec = async () => { throw new Error("ffmpeg exited 1: Invalid data"); };
  const win = await safeClipWindow({ file: "broken.mp4", at: 0, need: 3, exec });
  assert.equal(win.probed, false);
  assert.equal(win.clean, false);
  assert.match(win.problem, /could not be probed/);
});

test("scene cuts are read from ffmpeg's log, in order, without duplicates", () => {
  const log = ["[Parsed_showinfo_1] n:   0 pts:      0 pts_time:0.0", "[Parsed_showinfo_1] n:  12 pts:  96000 pts_time:4.0", "[Parsed_showinfo_1] n:  30 pts: 240000 pts_time:10.0", "[Parsed_showinfo_1] n:  31 pts: 240001 pts_time:10.0"].join("\n");
  assert.deepEqual(parseSceneCuts(log), [0, 4, 10]);
  assert.deepEqual(parseSceneCuts("no frames here"), []);
});

test("the in-point is the first scene cut after a short head, and 0 when there is none", () => {
  assert.equal(firstSceneAfter([0, 2, 11, 30]), 11);
  assert.equal(firstSceneAfter([0, 2, 4]), 0);
  assert.equal(firstSceneAfter([]), 0);
  assert.equal(firstSceneAfter([8, 20], { after: 10, before: 15 }), 0);
  assert.equal(firstSceneAfter([8, 20], { after: 10, before: 30 }), 20);
});

test("detectSceneCuts asks ffmpeg once and never guesses when the clip cannot be read", async () => {
  const seen = [];
  const exec = async (_bin, args) => {
    seen.push(args);
    return { stdout: "", stderr: "[Parsed_showinfo_1] pts_time:7.5" };
  };
  assert.deepEqual(await detectSceneCuts({ file: "newsreel.mp4", exec, span: 120 }), [7.5]);
  assert.ok(seen[0].some((a) => String(a).includes("gt(scene,0.3)")));
  assert.ok(seen[0].includes("-t") && seen[0].includes("120"));
  const broken = async () => { throw new Error("ffmpeg exited 1"); };
  assert.deepEqual(await detectSceneCuts({ file: "broken.mp4", exec: broken }), []);
});

test("a fully black clip is refused, so the shot takes a card instead of a black frame", async () => {
  // Black for the whole stretch the probe could see (and the probe may not walk past it).
  const exec = async () => ({ stdout: "", stderr: "black_start:0 black_end:35 black_duration:35\n" });
  const win = await safeClipWindow({ file: "dark.mp4", at: 0, need: 3, span: 30, exec });
  assert.equal(win.probed, true);
  assert.equal(win.clean, false);
  assert.match(win.problem, /black stretch/);
});

test("box 8: pickBestWindow starts on the scene cut inside the clip part that matches, and skips black", async () => {
  const { pickBestWindow } = await import("./clip-probe.mjs");
  const sims = [0.1, 0.1, 0.1, 0.1, 0.3, 0.3, 0.3, 0.3];
  const w = pickBestWindow({ sims, seconds: 3, cuts: [4.0], duration: 8 });
  assert.ok(w && w.sourceIn >= 4 && w.sourceIn <= 5, `starts inside the matching half, got ${w?.sourceIn}`);
  assert.equal(w?.cutAt, 4);
  const black = pickBestWindow({ sims, seconds: 3, regions: [{ start: 4, end: 8, duration: 4 }], duration: 8 });
  assert.ok(black && black.sourceIn < 1.5, "a window with black inside is dropped, so the first half is used");
  assert.equal(pickBestWindow({ sims: [], seconds: 3 }), null);
});

test("box 8: a synthetic clip (colour A 4 s, colour B 4 s) with a sentence that matches B starts inside B; an unreadable clip says why", async () => {
  const { mkdtempSync, rmSync } = await import("node:fs");
  const { join } = await import("node:path");
  const { tmpdir } = await import("node:os");
  const { execFileSync } = await import("node:child_process");
  const { bestWindow } = await import("./clip-probe.mjs");
  const dir = mkdtempSync(join(tmpdir(), "bw-"));
  try {
    const clip = join(dir, "ab.mp4");
    execFileSync("ffmpeg", ["-y", "-loglevel", "error", "-f", "lavfi", "-i", "color=c=red:s=320x180:r=10:d=4", "-f", "lavfi", "-i", "color=c=blue:s=320x180:r=10:d=4", "-filter_complex", "[0][1]concat=n=2:v=1:a=0", "-pix_fmt", "yuv420p", clip]);
    const asksBlue = async (/** @type {string[]} */ files) => files.map((_, i) => (i >= 4 ? 0.9 : 0.1));
    const got = await bestWindow({ file: clip, seconds: 3, sentence: "the blue part", score: asksBlue });
    assert.equal(got.ok, true);
    if (got.ok) { assert.ok(got.sourceIn >= 4 - 0.01 && got.sourceIn <= 5.01, `window starts in B, got ${got.sourceIn}`); assert.ok(got.framesRead >= 7); }
    const bad = await bestWindow({ file: join(dir, "missing.mp4"), seconds: 3, sentence: "x", score: asksBlue });
    assert.equal(bad.ok, false);
    if (!bad.ok) assert.ok(bad.reason.length > 0);
  } finally { rmSync(dir, { recursive: true, force: true }); }
});

test("stage 4: an archive film's own black matte is cut away; a full frame or a black frame is left alone", async () => {
  const { matteCrop, parseCropdetect } = await import("./clip-probe.mjs");
  assert.deepEqual(parseCropdetect("crop=640:368:0:56\ncrop=640:368:0:56\ncrop=640:480:0:0"), { w: 640, h: 368, x: 0, y: 56 });
  const said = (/** @type {string} */ crop) => async () => ({ stdout: "", stderr: `Stream #0:0(und): Video: h264 (High) (avc1 / 0x31637661), yuv420p(progressive), 640x480 [SAR 1:1 DAR 4:3]\n${crop}` });
  assert.equal(await matteCrop({ file: "x.mp4", at: 120, exec: said("crop=576:352:32:64\ncrop=576:352:32:64") }), "crop=576:352:32:64");
  assert.equal(await matteCrop({ file: "x.mp4", at: 0, exec: said("crop=640:480:0:0") }), "");
  assert.equal(await matteCrop({ file: "x.mp4", at: 0, exec: said("crop=96:64:270:200") }), "", "a nearly black frame is not a matte");
});

test("stage 4: a faded archive film's cast is taken back toward neutral, its matte cut, one read of the window", async () => {
  const { archiveFilmFix, chromaMeans } = await import("./clip-probe.mjs");
  assert.deepEqual(chromaMeans("lavfi.signalstats.UAVG=118\nlavfi.signalstats.VAVG=141\nlavfi.signalstats.UAVG=120\nlavfi.signalstats.VAVG=139\nlavfi.signalstats.UAVG=119\nlavfi.signalstats.VAVG=140\n"), { u: 119, v: 140 });
  const exec = async () => ({ stdout: "lavfi.signalstats.UAVG=118\nlavfi.signalstats.VAVG=140\n", stderr: "Stream #0:0: Video: h264, yuv420p, 640x480\ncrop=576:352:32:64" });
  const fix = await archiveFilmFix({ file: "x.mp4", at: 100, exec });
  assert.equal(fix[0], "crop=576:352:32:64");
  assert.equal(fix[1], "lutyuv=u='clip(val-(-8),16,240)':v='clip(val-(9.6),16,240)'");
  const neutral = await archiveFilmFix({ file: "x.mp4", at: 0, exec: async () => ({ stdout: "lavfi.signalstats.UAVG=127\nlavfi.signalstats.VAVG=130\n", stderr: "Stream #0:0: Video: h264, 640x480\ncrop=640:480:0:0" }) });
  assert.deepEqual(neutral, []);
  assert.deepEqual(await archiveFilmFix({ file: "x", at: 0, exec: async () => { throw new Error("no ffmpeg"); } }), []);
});

test("stage 4: an archive film's thin dark film edge (6 px left and right, 1976 Teton film) is trimmed", async () => {
  const { archiveFilmFix } = await import("./clip-probe.mjs");
  const fix = await archiveFilmFix({ file: "x.mp4", at: 700, exec: async () => ({ stdout: "", stderr: "Stream #0:0: Video: h264, yuv420p, 640x480\ncrop=624:478:4:2\ncrop=624:478:4:2" }) });
  assert.deepEqual(fix, ["crop=624:478:4:2"]);
});

test("a machine without the scoring model is asked once and no clip is decoded", async () => {
  const { bestWindow } = await import("./clip-probe.mjs");
  const calls = [];
  const exec = async (bin) => { calls.push(bin); throw new Error("exit 1"); };
  for (let i = 0; i < 3; i += 1) {
    const got = await bestWindow({ file: "newsreel.mp4", seconds: 3, sentence: "x", python: "python-none", exec });
    assert.equal(got.ok, false);
  }
  assert.deepEqual(calls, ["python-none"]);
});

test("a long archive film is never cut from its opening titles; a chosen later moment and a short clip are kept", async () => {
  const { pastTitles } = await import("./clip-probe.mjs");
  assert.equal(pastTitles(0, 1800), 90);
  assert.equal(pastTitles(3, 1800), 90);
  assert.equal(pastTitles(714, 1800), 714);
  assert.equal(pastTitles(0, 30), 0);
  assert.equal(pastTitles(2, null), 2);
});

test("the biggest frame step tells a strobe from a ramp", async () => {
  const { biggestStep, STROBE_STEP } = await import("./clip-probe.mjs");
  const dir = mkdtempSync(join(tmpdir(), "step-"));
  const make = (/** @type {string} */ name, /** @type {string} */ lum) => {
    const file = join(dir, name);
    spawnSync("ffmpeg", ["-v", "error", "-f", "lavfi", "-i", `nullsrc=s=64x36:r=30:d=2,format=gray,geq=lum='${lum}'`, "-pix_fmt", "yuv420p", file]);
    return file;
  };
  try {
    const ramp = await biggestStep({ file: make("ramp.mp4", "60+2*N"), at: 0, span: 2 });
    const flash = await biggestStep({ file: make("flash.mp4", "if(eq(mod(N,10),5),200,60)"), at: 0, span: 2 });
    assert.ok(Number(ramp) < 7, `ramp ${ramp}`);
    assert.ok(Number(flash) > STROBE_STEP, `flash ${flash}`);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test("footage that stands still is called held; moving or unmeasured footage is not", () => {
  const frames = (/** @type {number} */ dif) => Array.from({ length: 30 }, (_, i) => ({ t: i * 0.1, dif: i ? dif : 0 }));
  assert.equal(heldWindow(frames(0.02), 0, 3), true);
  assert.equal(heldWindow(frames(3), 0, 3), false);
  assert.equal(heldWindow(frames(0.02).map((f) => (f.t > 1.5 ? { ...f, dif: 4 } : f)), 0, 3), false);
  assert.equal(heldWindow([], 0, 3), false);
  assert.equal(heldWindow(frames(0.02).map(({ t }) => ({ t })), 0, 3), false);
});

test("only a bank's clip under 720 lines is shown as it is, with no closer frame", async () => {
  const exec = (/** @type {string} */ size) => async () => ({ stdout: "", stderr: `  Stream #0:0: Video: h264 (High) (avc1 / 0x31637661), yuv420p, ${size} [SAR 1:1 DAR 4:3], 29.97 fps` });
  const ask = (/** @type {string} */ url, /** @type {string} */ size) => smallEventClip({ url, file: "x.mp4", exec: /** @type {any} */ (exec(size)) });
  assert.equal(await ask("https://site.test/api/banks/deepwater-horizon/a.mp4", "640x480"), true);
  assert.equal(await ask("https://site.test/api/banks/deepwater-horizon/a.mp4", "1280x720"), false);
  assert.equal(await ask("https://archive.org/download/a/a.mp4", "640x480"), false);
});
