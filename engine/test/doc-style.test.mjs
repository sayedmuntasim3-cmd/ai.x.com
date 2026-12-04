import assert from "node:assert/strict";
import { test } from "node:test";
import { shotsPerMinute, visualVariety, infoDensity, designedFrequency, avgShotDuration, analyzeStyle } from "../src/doc-style.mjs";

test("shotsPerMinute: calculates correctly", () => {
  const shots = Array.from({ length: 20 }, (_, i) => ({ start: i * 3, end: (i + 1) * 3, seconds: 3 }));
  assert.equal(shotsPerMinute(shots, 60), 20);
});

test("visualVariety: counts distinct types", () => {
  const shots = [{ type: "photo-2.5D" }, { type: "title" }, { type: "photo-2.5D" }, { type: "quote" }];
  const v = visualVariety(shots);
  assert.equal(v.count, 3);
  assert.ok(v.types.includes("title"));
});

test("infoDensity: words per minute", () => {
  const scenes = [{ start: 0, end: 60, narration: Array(150).fill("word").join(" ") }];
  assert.equal(infoDensity(scenes), 150);
});

test("designedFrequency: designed per minute", () => {
  const shots = [{ type: "title", start: 0, end: 3, seconds: 3 }, { type: "photo-2.5D", start: 3, end: 6, seconds: 3 }];
  assert.equal(designedFrequency(shots, 60), 1);
});

test("avgShotDuration: average", () => {
  const shots = [{ seconds: 3 }, { seconds: 5 }];
  assert.equal(avgShotDuration(shots), 4);
});

test("analyzeStyle: well-paced film scores high", () => {
  const shots = [];
  for (let i = 0; i < 20; i++) {
    shots.push({ type: i % 4 === 0 ? "title" : "photo-2.5D", start: i * 3, end: (i + 1) * 3, seconds: 3 });
  }
  const scenes = [{ start: 0, end: 60, narration: Array(150).fill("word").join(" ") }];
  const r = analyzeStyle({ shots, scenes });
  assert.ok(r.score >= 60, `score ${r.score}`);
});

test("analyzeStyle: empty inputs", () => {
  const r = analyzeStyle({});
  assert.equal(r.score, 0);
});