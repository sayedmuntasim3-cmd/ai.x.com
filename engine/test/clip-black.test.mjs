// B2 — black inside a source clip. The film's worst picture defect (two black stretches at 39.5 s and
// 64 s inside Wikimedia WebM clips) must be found before the clip is used: the exact trimmed window is
// probed with blackdetect and the B1 luma rule, and a dirty window moves the in-point or takes the next
// candidate. Never a black frame. The ffmpeg half is render/clip-probe.mjs (this engine folder is pure).
import test from "node:test";
import assert from "node:assert/strict";
import { DARK_LUMA, blackInWindow, darkShare, darkStill, isToned, ONE_TINT, colourBesidesTint, tooDark, parseBlackdetect, parseLuma, planStart, windowProblem } from "../src/clip-black.mjs";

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


test("a text slate (white words on a flat black ground) is not a picture; footage and night scenes are", async () => {
  const { isSlateFrame, slateShare } = await import("../src/clip-black.mjs");
  // Measured with ffmpeg signalstats: a DVIDS-style slate, a lit scene, a dark scene with mid tones.
  const slate = { t: 0, luma: 21.5, min: 3, low: 16, high: 16, max: 249, dif: 9.2 };
  const scene = { t: 0, luma: 144.9, min: 19, low: 102, high: 170, max: 240, dif: 1.7 };
  const night = { t: 0, luma: 45.6, min: 0, low: 0, high: 120, max: 130, dif: 2.2 };
  const blackOnWhite = { t: 0, luma: 225, min: 10, low: 233, high: 235, max: 235 };
  assert.equal(isSlateFrame(slate), true);
  assert.equal(isSlateFrame(blackOnWhite), true);
  assert.equal(isSlateFrame(scene), false);
  assert.equal(isSlateFrame(night), false);
  assert.equal(isSlateFrame({ t: 0, luma: 20 }), false, "no spread readings, never called a slate");
  assert.equal(slateShare([slate, scene]), 0.5);
  // A window opening on a 4 s slate moves past it.
  const frames = Array.from({ length: 200 }, (_, i) => ({ ...(i < 100 ? slate : scene), t: i * 0.04 }));
  const plan = planStart({ regions: [], frames, duration: 8 }, { from: 0, need: 3 });
  assert.equal(plan.clean, true);
  assert.ok(plan.start >= 4, `moved past the slate, got ${plan.start}`);
  assert.match(windowProblem({ regions: [], frames }, 0, 3), /text slate/);
});

test("a drawing on white paper is not a still's text slate; a dark title card still is", async () => {
  const { stillSlateShare } = await import("../src/clip-black.mjs");
  const drawing = { t: 0, luma: 247, min: 16, low: 235, high: 235, max: 235 };
  const plate = { t: 0, luma: 21.5, min: 3, low: 16, high: 16, max: 249 };
  assert.equal(stillSlateShare([{ ...drawing, low: 233 }]), 0);
  assert.equal(stillSlateShare([plate]), 1);
});

test("a toned black-and-white print is told from a colour photo (measured with ffmpeg signalstats)", () => {
  const text = "frame:0 pts:0 pts_time:0\nlavfi.signalstats.YAVG=120\nlavfi.signalstats.SATAVG=17.34\nlavfi.signalstats.SATHIGH=29\n";
  const [f] = parseLuma(text);
  assert.equal(f.sat, 17.34);
  assert.equal(isToned(f), true, "a sepia print (17/29)");
  assert.equal(isToned({ sat: 39.4, satHigh: 42 }), false, "a muted colour photo keeps its colour");
  assert.equal(isToned({ sat: 112.6, satHigh: 119 }), false, "a colour photo");
  assert.equal(isToned({}), false, "unmeasured is never toned");
});

test("one tint, however strong, is a print; two faint colours are a photograph", () => {
  const picture = (/** @type {(y: number, i: number) => number[]} */ of) => Uint8Array.from(Array.from({ length: 64 * 64 }, (_, i) => of(30 + ((i * 37) % 200), i)).flat().map((v) => Math.max(0, Math.min(255, Math.round(v)))));
  assert.ok(colourBesidesTint(picture((y) => [y, y, y])) < 0.1, "black and white");
  assert.ok(colourBesidesTint(picture((y) => [y * 1.1, y * 0.95, y * 0.72])) < ONE_TINT, "a strong sepia print");
  // Brown water below, a pale blue sky above: hardly any colour, but two of them.
  assert.ok(colourBesidesTint(picture((y, i) => (i < 2048 ? [y - 6, y, y + 10] : [y + 8, y, y - 10]))) > ONE_TINT, "a faint colour photograph");
  assert.ok(Number.isNaN(colourBesidesTint(new Uint8Array(0))), "nothing read is not a verdict");
});

test("a night window (mostly black around one light) is too dark; a dusk or day picture is not", () => {
  assert.equal(tooDark(28), true);
  assert.equal(tooDark(62), false);
  assert.equal(tooDark(null), false, "unmeasured is never too dark");
});

test("W3 r2: an unexposed film-negative frame is a dark still; a night photograph with lamps or a bright sky is not", () => {
  assert.equal(darkStill({ luma: 22, high: 30 }), true);
  assert.equal(darkStill({ luma: 30, high: 140 }), false, "a lit part carries the picture");
  assert.equal(darkStill({ luma: 90, high: 120 }), false, "not dark");
  assert.equal(darkStill({ luma: 20 }), false, "unmeasured spread is never called dark");
  assert.equal(darkStill(null), false);
});

test("a print's colour is faint or warm; a sea seen from the air is neither", async () => {
  const { printTint } = await import("../src/clip-black.mjs");
  const flat = (r, g, b) => new Uint8Array(3 * 4096).map((_, i) => [r, g, b][i % 3]);
  assert.ok(printTint(flat(120, 120, 120)), "black and white");
  assert.ok(printTint(flat(110, 122, 118)), "a faintly tinted scan");
  assert.ok(printTint(flat(150, 120, 80)), "a strong sepia print");
  assert.ok(!printTint(flat(70, 110, 140)), "a blue sea is a colour photograph");
});

test("a shot as long as its clip, to a hundredth, is clean, not refused with no reason (Deepwater run 51662354523)", () => {
  // 4.97 s clip, 145 frames: the renderer asks for (4.97 - 4.8333) rounded to 0.14, past 4.97 - 4.8333.
  const probe = { regions: [], frames: [], duration: 4.97, span: 30 };
  const at = planStart(probe, { from: 0.14, need: 145 / 30 });
  assert.deepEqual([at.clean, at.start, at.problem], [true, 0.14, ""]);
  const past = planStart(probe, { from: 3, need: 145 / 30 });
  assert.equal(past.clean, false);
  assert.ok(past.problem, "a refusal always says why");
  const black = planStart({ ...probe, regions: [{ start: 1, end: 2 }] }, { from: 0.14, need: 145 / 30 });
  assert.equal(black.clean, false, "black inside is still refused");
});
