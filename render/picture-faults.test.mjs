// The critic's own picture rules asked before the film is finished (render/picture-faults.mjs): no black or empty
// picture, no tilted picture on a flat ground, no picture small inside a border, no cut inside a clip's window; and the
// critic's samplers stamp each sample on the frame shown at that time.
import { test } from "node:test";
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { mkdtempSync, readFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { clipJumps, emptySample, filledShare, jumpsOf, pictureVerdict, segmentFaults, stillFaults, READ_W, READ_H } from "./picture-faults.mjs";
import { measureAgents } from "./film-agents.mjs";
import { CLIP_STRETCH_MIN, dropFraming } from "./render-film.mjs";

const hasFfmpeg = (() => { try { execFileSync("ffmpeg", ["-version"], { stdio: "ignore" }); return true; } catch { return false; } })();
const dir = mkdtempSync(join(tmpdir(), "picture-faults-"));
/** @param {string[]} args */
const ff = (args) => execFileSync("ffmpeg", ["-v", "error", "-y", ...args], { stdio: ["ignore", "ignore", "pipe"] });
const PHOTO = "nullsrc=s=1280x720,geq=lum='128+60*sin(X/23)*cos(Y/17)+40*random(1)':cb=128:cr=128";

test("emptySample: the master gate's own numbers (dark card, dark aerial with lights, white flash)", () => {
  assert.equal(emptySample({ entropy: 0.6, brightness: 20, low: 16, high: 30 }), true, "a dark drawn card is empty");
  assert.equal(emptySample({ entropy: 0.628, brightness: 47.8, low: 30, high: 70 }), true, "Key Bridge 153.5 s: a night photograph with no real light");
  assert.equal(emptySample({ entropy: 0.67, brightness: 51, low: 18, high: 125 }), false, "Teton's dark aerial with a real bright part is a picture");
  assert.equal(emptySample({ entropy: 0.006, brightness: 235, low: 235, high: 235 }), true, "a flat white frame is empty at any brightness");
  assert.equal(emptySample({ entropy: 0.9, brightness: 120, low: 40, high: 200 }), false);
});

/** A grey frame (rgb) with a bright noisy rectangle turned by `deg` on a flat black ground. @param {number} deg */
function turnedCard(deg, w = READ_W, h = READ_H) {
  const rgb = new Uint8Array(w * h * 3);
  const a = (deg * Math.PI) / 180, cx = w / 2, cy = h / 2;
  for (let y = 0; y < h; y += 1) for (let x = 0; x < w; x += 1) {
    const dx = x - cx, dy = y - cy;
    const u = dx * Math.cos(a) + dy * Math.sin(a), v = -dx * Math.sin(a) + dy * Math.cos(a);
    const inside = Math.abs(u) < w * 0.36 && Math.abs(v) < h * 0.36;
    const g = inside ? 90 + ((x * 37 + y * 91) % 120) : 0;
    rgb.set([g, g, g], (y * w + x) * 3);
  }
  return rgb;
}

test("pictureVerdict: a picture turned 15 degrees on black is tilted and small; a full noisy frame is neither", () => {
  const tilted = pictureVerdict({ samples: [], rgb: turnedCard(15) });
  assert.ok(tilted.tilted, "the critic's tiltOf finds the slanted edge");
  assert.match(String(tilted.why), /tilted/);
  const full = new Uint8Array(READ_W * READ_H * 3).map((_, i) => 60 + ((i * 53) % 150));
  const ok = pictureVerdict({ samples: [{ entropy: 0.93, brightness: 120, low: 50, high: 200 }], rgb: full });
  assert.equal(ok.why, null);
  assert.equal(ok.filled, 1);
  const dark = pictureVerdict({ samples: [{ entropy: 0.33, brightness: 36, low: 30, high: 44 }], rgb: full });
  assert.match(String(dark.why), /dark or empty/, "Key Bridge SC0299-2's posterised near-black frame");
});

test("filledShare: a picture in a drawn black frame fills its box; with no drawn border the frame is all picture", () => {
  const w = READ_W, h = READ_H;
  const g = new Uint8Array(w * h);
  for (let y = 0; y < h; y += 1) for (let x = 0; x < w; x += 1) g[y * w + x] = x >= 32 && x < 96 && y >= 18 && y < 54 ? 80 + ((x * 13 + y * 7) % 100) : 0;
  assert.ok(filledShare(g, w, h) < 0.5);
  const night = new Uint8Array(w * h).map((_, i) => (i % 7 === 0 ? 40 : 2 + (i % 5)));
  assert.equal(filledShare(night, w, h), 1, "a noisy night sky is content, never border");
});

test("jumpsOf: a cut between two takes is found; a calm run and a beam in a night shot are not", () => {
  const n = READ_W * READ_H * 3;
  const frame = (/** @type {number} */ base, /** @type {number} */ k) => new Uint8Array(n).map((_, i) => Math.min(255, base + ((i * 7 + k) % 9)));
  const take = [frame(40, 0), frame(40, 1), frame(40, 2), frame(40, 3), frame(170, 0), frame(170, 1), frame(170, 2)];
  assert.deepEqual(jumpsOf(take), [4]);
  assert.deepEqual(jumpsOf([frame(90, 0), frame(90, 1), frame(91, 2), frame(90, 3), frame(92, 4)]), []);
  const night = (/** @type {boolean} */ lit) => new Uint8Array(n).map((_, i) => (lit && i < n * 0.2 ? 250 : 12));
  assert.deepEqual(jumpsOf([night(false), night(false), night(true), night(false), night(false)]), [], "a beam over a fifth of a night frame is content");
});

test("dropFraming: a framing goes with the picture it was measured on", () => {
  const v = { url: "b.jpg", crop: { x: 0.1 }, cropOf: "a.jpg", docMoment: true, framing: "detail", highlight: { x: 1 }, frame: "print", style: "paper", move: { kind: "push" } };
  dropFraming(v);
  assert.deepEqual(v, { url: "b.jpg", move: { kind: "push" } });
  const other = { url: "c.jpg", frame: "full", style: "plain" };
  dropFraming(other);
  assert.deepEqual(other, { url: "c.jpg", frame: "full", style: "plain" }, "only the print frame and the paper look are framings");
  assert.ok(CLIP_STRETCH_MIN > 0.5 && CLIP_STRETCH_MIN < 1);
});

test("stillFaults on real files: a photo passes; a turned picture, a near-black night frame are refused; a white mat is cut away", { skip: !hasFfmpeg }, async () => {
  ff(["-f", "lavfi", "-i", PHOTO, "-frames:v", "1", join(dir, "photo.png")]);
  ff(["-i", join(dir, "photo.png"), "-vf", "scale=900:506,rotate=15*PI/180:ow=1280:oh=720:c=black", join(dir, "tilt.png")]);
  ff(["-f", "lavfi", "-i", "nullsrc=s=1280x720,geq=lum='18+if(lt(random(1),0.01),200,0)+3*random(2)':cb=128:cr=128", "-frames:v", "1", join(dir, "dark.jpg")]);
  ff(["-i", join(dir, "photo.png"), "-vf", "scale=600:338,pad=1280:720:(ow-iw)/2:(oh-ih)/2:color=white", join(dir, "mat.png")]);
  assert.equal((await stillFaults(join(dir, "photo.png"))).why, null);
  const tilt = await stillFaults(join(dir, "tilt.png"));
  assert.ok(tilt.tilted, JSON.stringify(tilt));
  const dark = await stillFaults(join(dir, "dark.jpg"));
  assert.ok(dark.empty, JSON.stringify(dark));
  assert.equal((await stillFaults(join(dir, "mat.png"))).why, null, "a straight white mat is trimmed like the renderer trims it");
  assert.equal((await stillFaults(join(dir, "missing.png"))).why, null, "an unreadable file is the decode check's to report");
});

test("segmentFaults: a drawn night shot is empty; a white flash's first frames are not counted; a photo shot passes", { skip: !hasFfmpeg }, async () => {
  ff(["-loop", "1", "-i", join(dir, "dark.jpg"), "-t", "3", "-r", "30", "-pix_fmt", "yuv420p", join(dir, "dark.mp4")]);
  ff(["-loop", "1", "-i", join(dir, "photo.png"), "-t", "3", "-r", "30", "-vf", "fade=t=in:st=0:d=0.2:color=white", "-pix_fmt", "yuv420p", join(dir, "flash.mp4")]);
  const dark = await segmentFaults(join(dir, "dark.mp4"), { seconds: 3 });
  assert.ok(dark.empty, JSON.stringify(dark));
  const flash = await segmentFaults(join(dir, "flash.mp4"), { seconds: 3, fadeIn: 0.3 });
  assert.equal(flash.why, null, JSON.stringify(flash));
  const bare = await segmentFaults(join(dir, "flash.mp4"), { seconds: 3 });
  assert.ok(bare.empty, "without the settle the white first frame is read, as the master gate reads it");
});

test("clipJumps: a splice between two takes is found at its time; one take is clean", { skip: !hasFfmpeg }, async () => {
  ff(["-f", "lavfi", "-i", "nullsrc=s=320x180:r=30:d=2,geq=lum='40+10*random(1)':cb=128:cr=128", "-f", "lavfi", "-i", "nullsrc=s=320x180:r=30:d=2,geq=lum='200+10*random(1)':cb=128:cr=128", "-filter_complex", "[0][1]concat=n=2:v=1", "-pix_fmt", "yuv420p", join(dir, "splice.mp4")]);
  const at = await clipJumps({ file: join(dir, "splice.mp4"), at: 0, need: 4 });
  assert.ok(at && at.length === 1 && Math.abs(at[0] - 2) <= 0.5, JSON.stringify(at));
  assert.deepEqual(await clipJumps({ file: join(dir, "splice.mp4"), at: 2.2, need: 1.7 }), []);
});

test("the critic's sampler stamps each sample on its own frame: a flash cut's white first frame is not the short shot before it", { skip: !hasFfmpeg }, async () => {
  // Challenger SC0161-1.r: a 0.93 s still before a flash cut read "burnt out: 100% of the frame is pure white".
  ff(["-f", "lavfi", "-i", "nullsrc=s=320x180:r=30:d=1.2333333,geq=lum='110+60*sin(X/9)*cos(Y/7)':cb=128:cr=128",
    "-f", "lavfi", "-i", "color=c=white:s=320x180:r=30:d=0.2", "-f", "lavfi", "-i", "nullsrc=s=320x180:r=30:d=1.6,geq=lum='90+50*cos(X/5)':cb=128:cr=128",
    "-filter_complex", "[0]format=yuv420p[a];[1]format=yuv420p[b];[2]format=yuv420p[c];[a][b][c]concat=n=3:v=1", "-pix_fmt", "yuv420p", join(dir, "flashcut.mp4")]);
  const t = { video: [
    { id: "A.r", type: "clip", url: "a.jpg", still: true, start: 0, end: 1.2333 },
    { id: "B", type: "clip", url: "b.jpg", still: true, transition: "flash", start: 1.2333, end: 3.0333 },
  ] };
  const r = await measureAgents(join(dir, "flashcut.mp4"), t);
  const burnt = JSON.stringify(r.results).includes("burnt out");
  assert.equal(burnt, false, "the shot before the flash is read on its own frames");
});

test("the guard and the draw ask the critic's rules (wiring)", () => {
  const src = readFileSync(new URL("./render-film.mjs", import.meta.url), "utf8");
  const guard = src.slice(src.indexOf("export async function guardTimeline"), src.indexOf("const neighbourPicture"));
  assert.match(guard, /await stillFaults\(f, \{ ffmpeg, gray: small \}\)/, "every planned still is asked at plan time");
  assert.match(src, /await stillFaults\(shot\.plate, \{ ffmpeg \}\)/, "a spare or held still is asked on its framed plate");
  assert.match(src, /await segmentFaults\(segments\[i\]/, "every drawn picture segment is asked before the join");
  assert.match(src, /neighbourPicture\(t\.video, i, new Set\(\[String\(v\.url\), \.\.\.faultyUrls\]\)/, "a refused picture is never the donor");
  assert.match(src, /\.\.\.\(short \? \[\] : \["-stream_loop", "-1"\]\)/, "a clip shorter than its shot is never looped");
  assert.match(src, /dropFraming\(v\);\n      wearRecord\(v, s\);/, "a spare drops the old picture's framing");
  assert.match(src, /for \(let pass = 0; pass < 3; pass \+= 1\)/, "a held picture that is refused too gets a third draw");
  assert.match(src, /const donor = pass === 0 \? neighbourPicture/, "the third draw is a designed card of the words, never another held picture");
  assert.match(src, /pass === 1 && !blank\.every\(\(i\) => heldAfterFault\.has\(i\)\)/, "only a refused held picture earns the third draw");
  assert.doesNotMatch(src, /const paper = v\.style === "paper" \|\| Boolean\(v\.smallDocument\)/, "a small document is read by the critic like any photograph");
});
