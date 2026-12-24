import { test } from "node:test";
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { STEPS, coverEnlarge, detailClass, detailOf, effFromStack } from "./detail.mjs";
import { lookAt, mustGo, sharpSwap, spareGood } from "./swap.mjs";

/** A stack of gray planes: a sharp frame, then copies that keep `kept[i]` of its edges. */
function stack(w, h, keptAt) {
  const plane = w * h;
  const buf = new Uint8Array(plane * STEPS.length);
  for (let i = 0; i < STEPS.length; i += 1) {
    const amp = i === 0 ? 1 : Math.sqrt(keptAt(STEPS[i]));
    for (let y = 0; y < h; y += 1) for (let x = 0; x < w; x += 1) buf[i * plane + y * w + x] = 128 + Math.round(30 * amp * (((x * 7 + y * 3) % 5) - 2));
  }
  return buf;
}

test("detail: a picture that loses nothing until 960 px reads 960; a flat frame reads null", () => {
  const r = effFromStack(stack(64, 36, (f) => (f >= 0.5 ? 1 : 0.3)), 64, 36);
  assert.equal(r.eff, Math.round(64 * 0.5));
  assert.equal(effFromStack(new Uint8Array(64 * 36 * STEPS.length).fill(90), 64, 36).eff, null);
  assert.equal(detailClass(1920), "sharp");
  assert.equal(detailClass(1152), "soft");
  assert.equal(detailClass(768), "blurry");
  assert.equal(detailClass(null), "flat");
  assert.equal(coverEnlarge(234, 233), 1920 / 234);
  assert.equal(coverEnlarge(1920, 1080), 1);
});

test("swap rules: a tiny still or a blurred clip must go; spares must be sharp", () => {
  assert.match(mustGo({ still: true, m: { enlarge: 8.2, eff: 384 } }), /too small/);
  assert.equal(mustGo({ still: true, m: { enlarge: 1.17, eff: 672 } }), "", "a soft scan stays: the upscaler sharpens it");
  assert.match(mustGo({ still: false, m: { enlarge: 1, eff: 672 } }), /blurred clip/);
  assert.equal(mustGo({ still: false, m: { enlarge: 1, eff: 1056 } }), "", "a slightly soft clip keeps its motion");
  assert.equal(mustGo({ still: false, m: { enlarge: 1, eff: 1344 } }), "");
  assert.equal(spareGood({ still: true, m: { enlarge: 1.5, eff: 900 } }), true);
  assert.equal(spareGood({ still: true, m: { enlarge: 2.6, eff: 700 } }), false);
  assert.equal(spareGood({ still: false, m: { enlarge: 1, eff: 1100 } }), false);
  assert.equal(lookAt({ frames: 90, sourceIn: 2 }, 30), 3.5);
});

test("sharpSwap: a blurred clip takes its sharp spare, a tiny still with no spare is refused, a sharp shot stays", async () => {
  const sizes = { "https://x/blur.mp4": { w: 1920, h: 1080, enlarge: 1, eff: 600 }, "https://x/sharp.mp4": { w: 1920, h: 1080, enlarge: 1, eff: 1920 },
    "https://x/soft-spare.mp4": { w: 1920, h: 1080, enlarge: 1, eff: 900 }, "https://x/tiny.jpg": { w: 234, h: 233, enlarge: 8.2, eff: 384 }, "https://x/ok.jpg": { w: 2400, h: 1600, enlarge: 1, eff: 1700 } };
  sizes["https://x/sharp.jpg"] = { w: 2400, h: 1600, enlarge: 1, eff: 1900 };
  const video = [
    { id: "A", type: "clip", url: "https://x/blur.mp4", frames: 90, spares: [{ url: "https://x/sharp.jpg", still: true }, { url: "https://x/soft-spare.mp4" }, { url: "https://x/sharp.mp4" }] },
    { id: "B", type: "clip", url: "https://x/tiny.jpg", still: true, frames: 90 },
    { id: "C", type: "clip", url: "https://x/ok.jpg", still: true, frames: 90 },
    { id: "D", type: "card" },
    { id: "E", type: "clip", url: "https://x/soft.mp4", frames: 90, spares: [{ url: "https://x/ok.jpg", still: true }, { url: "https://x/sharp2.mp4" }] },
  ];
  sizes["https://x/soft.mp4"] = { w: 1920, h: 1080, enlarge: 1, eff: 1152 };
  sizes["https://x/sharp2.mp4"] = { w: 1920, h: 1080, enlarge: 1, eff: 1700 };
  sizes["https://x/bank-tiny.jpg"] = { w: 350, h: 263, enlarge: 5.5, eff: 384 };
  const bad = new Set(), why = new Map();
  const bank = [{ url: "https://x/bank-tiny.jpg" }, { url: "https://x/ok.jpg" }];
  const r = await sharpSwap(video, { fps: 30, bank, fetch: async (u) => u, measure: async (f) => /** @type {any} */ (sizes)[f], bad, why });
  assert.equal(video[0].url, "https://x/sharp.mp4", "the sharp moving spare, before a sharp still and never the soft one");
  assert.equal(r.swapped.length, 2);
  assert.ok(bad.has("https://x/tiny.jpg"));
  assert.match(String(why.get("https://x/tiny.jpg")), /too small/);
  assert.equal(video[2].url, "https://x/ok.jpg");
  assert.equal(r.before.blurry, 2);
  assert.equal(video[4].url, "https://x/sharp2.mp4", "a soft clip is upgraded to a sharp moving spare, never to a still");
  assert.ok(bad.has("https://x/bank-tiny.jpg") && !bad.has("https://x/ok.jpg"), "a tiny bank picture is refused before the fill");
  assert.deepEqual(bank.map((e) => e.url), ["https://x/ok.jpg"], "and leaves the bank list, so no later pass brings it back");
});

test("sharpSwap: shots measured side by side do not all take the same spare", async () => {
  const video = ["a", "b", "c", "d"].map((id) => ({ id, type: "clip", url: `https://x/${id}.mp4`, frames: 90, spares: [{ url: "https://x/one.jpg", still: true }] }));
  const measure = async (/** @type {string} */ f) => { await new Promise((r) => setTimeout(r, 5)); return { w: 1920, h: 1080, enlarge: 1, eff: /one/.test(f) ? 1900 : 480 }; };
  await sharpSwap(/** @type {any} */ (video), { fps: 30, bank: [], fetch: async (/** @type {string} */ u) => u, measure: /** @type {any} */ (measure), bad: new Set(), why: new Map() });
  assert.equal(video.filter((v) => v.url === "https://x/one.jpg").length, 2);
});

test("sharpSwap: a bank's small clip of the event stays on screen, any other blurred clip still goes", async () => {
  const bank = "https://site.test/api/banks/deepwater-horizon/files/";
  const sizes = /** @type {any} */ ({ [`${bank}event.mp4`]: { w: 640, h: 480, enlarge: 3, eff: 384 }, [`${bank}big.mp4`]: { w: 1280, h: 720, enlarge: 1.5, eff: 600 },
    "https://archive.org/download/a/a.mp4": { w: 640, h: 480, enlarge: 3, eff: 384 }, "https://x/sharp.jpg": { w: 2400, h: 1600, enlarge: 1, eff: 1900 }, "https://x/sharp2.jpg": { w: 2400, h: 1600, enlarge: 1, eff: 1900 } });
  const spares = () => [{ url: "https://x/sharp.jpg", still: true }, { url: "https://x/sharp2.jpg", still: true }];
  const video = [`${bank}event.mp4`, `${bank}big.mp4`, "https://archive.org/download/a/a.mp4"].map((url, i) => ({ id: `S${i}`, type: "clip", url, frames: 90, spares: spares() }));
  const r = await sharpSwap(video, { fps: 30, fetch: async (u) => u, measure: async (f) => sizes[f], bad: new Set(), why: new Map() });
  assert.equal(video[0].url, `${bank}event.mp4`);
  assert.ok(video.slice(1).every((v) => /** @type {any} */ (v).still));
  assert.equal(r.eventClips, 1);
});

test("detailOf: a picture blown up 2x reads about 1056 px; the original reads 1920 (needs ffmpeg)", { skip: (() => { try { execFileSync("ffmpeg", ["-version"]); return false; } catch { return "no ffmpeg"; } })() }, async () => {
  const dir = mkdtempSync(join(tmpdir(), "sharp-"));
  const sharp = join(dir, "sharp.png"), small = join(dir, "small.png");
  execFileSync("ffmpeg", ["-v", "error", "-y", "-f", "lavfi", "-i", "mandelbrot=size=1920x1080:end_pts=1,format=rgb24", "-frames:v", "1", sharp]);
  execFileSync("ffmpeg", ["-v", "error", "-y", "-i", sharp, "-vf", "scale=960:540:flags=lanczos", small]);
  const a = await detailOf(sharp), b = await detailOf(small);
  assert.ok(a.eff === null || a.eff >= b.eff, `sharp ${a.eff} >= small ${b.eff}`);
  assert.ok(b.eff !== null && b.eff <= 1200, `small reads ${b.eff}`);
  assert.equal(b.enlarge, 2);
  writeFileSync(join(dir, "done"), "");
});

test("two shots of one picture at once: it is enlarged once, and both get the whole file", async () => {
  const { mkdirSync, readFileSync, chmodSync } = await import("node:fs");
  const dir = mkdtempSync(join(tmpdir(), "sharp-"));
  const src = join(dir, "a.jpg"); writeFileSync(src, "one picture");
  const count = join(dir, "runs");
  // A stand-in for python: it writes the enlarged file slowly, in two halves.
  const py = join(dir, "py"); writeFileSync(py, `#!/bin/sh\necho x >> ${count}\nprintf half > "$5"\nsleep 0.4\nprintf whole >> "$5"\necho '{"done":true,"seconds":0}'\n`); chmodSync(py, 0o755);
  writeFileSync(join(dir, "realesr-general-x4v3.onnx"), Buffer.alloc(1_100_000)); mkdirSync(join(dir, "o"));
  const before = { s: process.env.ZUPONA_SHARPEN, m: process.env.ZUPONA_SHARPEN_DIR };
  process.env.ZUPONA_SHARPEN = "on"; process.env.ZUPONA_SHARPEN_DIR = dir;
  try {
    const { sharpenStill } = await import(`./sharpen.mjs?race=${Date.now()}`);
    const o = { dir: join(dir, "o"), width: 10, height: 10, python: py };
    const got = await Promise.all([sharpenStill(src, o), sharpenStill(src, o)]);
    assert.equal(got[0], got[1]);
    assert.equal(readFileSync(got[0], "utf8"), "halfwhole");
    assert.equal(readFileSync(count, "utf8").trim().split("\n").length, 1, "made once");
  } finally {
    for (const [k, v] of [["ZUPONA_SHARPEN", before.s], ["ZUPONA_SHARPEN_DIR", before.m]]) if (v === undefined) delete process.env[k]; else process.env[k] = v;
  }
});
