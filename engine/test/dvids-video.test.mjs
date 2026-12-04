import assert from "node:assert/strict";
import { test } from "node:test";
import { validateAsset, bestQuality, framePlan, downloadPlan, filterValid } from "../src/dvids-video.mjs";

test("validateAsset: valid asset passes", () => {
  const r = validateAsset({ id: "video:123", title: "Bridge construction", url: "https://x", width: 1920, height: 1080 });
  assert.equal(r.valid, true);
  assert.equal(r.problems.length, 0);
});

test("validateAsset: missing id fails", () => {
  const r = validateAsset({ title: "Bridge" });
  assert.equal(r.valid, false);
  assert.ok(r.problems.some((p) => /missing id/i.test(p)));
});

test("validateAsset: low resolution fails", () => {
  const r = validateAsset({ id: "v1", title: "Bridge", url: "https://x", width: 320, height: 240 });
  assert.equal(r.valid, false);
  assert.ok(r.problems.some((p) => /resolution/i.test(p)));
});

test("bestQuality: 1080p", () => {
  assert.equal(bestQuality(1920, 1080), "1080p");
});

test("bestQuality: 720p", () => {
  assert.equal(bestQuality(1280, 720), "720p");
});

test("bestQuality: low", () => {
  assert.equal(bestQuality(320, 240), "low");
});

test("framePlan: extracts frames at intervals", () => {
  const f = framePlan({ duration: 30, interval: 5, maxFrames: 10 });
  assert.ok(f.includes(0));
  assert.ok(f.includes(5));
  assert.ok(f.includes(30));
});

test("framePlan: empty for zero duration", () => {
  assert.deepEqual(framePlan({ duration: 0 }), []);
});

test("downloadPlan: full plan", () => {
  const p = downloadPlan({ id: "v1", title: "Bridge", url: "https://x", width: 1920, height: 1080, duration: 60 });
  assert.equal(p.valid, true);
  assert.equal(p.quality, "1080p");
  assert.ok(p.frames.length > 0);
  assert.equal(p.metadata.title, "Bridge");
});

test("filterValid: filters out invalid", () => {
  const assets = [
    { id: "v1", title: "Bridge", url: "https://x", width: 1920, height: 1080 },
    { id: "v2", title: "Low", url: "https://x", width: 320, height: 240 },
  ];
  const valid = filterValid(assets);
  assert.equal(valid.length, 1);
});