import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { CATEGORIES, asks, scoreThumbnail } from "../src/thumb-score.mjs";
import { MOST, categoryWeights, recordTest } from "../src/thumb-winners.mjs";

const refs = JSON.parse(readFileSync(new URL("../data/thumb-references.json", import.meta.url), "utf8"));
const range = refs.range;
const clean = { dead: 0, empty: 0.02, clip: 0.03, crunch: 0.7, punch: 0.4, cast: 20, hues: 30, spread: 60, luma: 95, colour: 35, points: 3, wordsContrast: 9 };
const good = { id: "TH-A", words: "THE TEST SAID NO", device: "test", wordsProof: "the test said no.", phonePx: 15, pictureClear: 1, failureSeen: 0.95, coversPct: 5, source: "hero", look: clean };

test("a clean, readable, true thumbnail with a question passes nine; every fault takes it down", () => {
  assert.ok(scoreThumbnail(good, { range }).score >= 9.5);
  const worse = (/** @type {any} */ x) => scoreThumbnail({ ...good, ...x }, { range }).score;
  assert.ok(worse({ words: "15 MINUTES", device: "line" }) < 5, "a number with nothing to hold on to");
  assert.ok(worse({ look: { ...clean, dead: 0.17, empty: 0.2, clip: 0.15, crunch: 1.1, punch: 0.78 } }) < 5, "the over-processed look of 25-31 Dec");
  assert.ok(worse({ phonePx: 8 }) < 6, "too small on a phone");
  assert.ok(worse({ pictureClear: 0.06 }) < 5, "a field of rubble");
  assert.ok(worse({ failureSeen: 0.5 }) < 7, "the failure cropped away");
  assert.ok(worse({ onTopicChecked: false }) < 5, "another subject");
  assert.ok(worse({ marker: { kind: "ring", sure: 0.2 } }) < 8, "a ring on a guess");
});

test("the same line on two of a film's thumbnails halves what it asks, also when the thumbnail is read from a copy", () => {
  const b = { ...good, id: "TH-B" }, c = { ...good, id: "TH-C", words: "WIRED WRONG" };
  assert.ok(scoreThumbnail({ ...good }, { range, others: [good, b] }).score < 8);
  assert.equal(scoreThumbnail({ ...good }, { range, others: [good, c] }).score, scoreThumbnail(good, { range }).score);
});

test("nothing measured is never a nine", () => {
  const r = scoreThumbnail({ ...good, look: undefined }, { range });
  assert.equal(r.measured, false);
  assert.ok(r.score < 7);
  assert.ok(asks("ONLY 60%") < 0.3 && asks("WARNED 3 YEARS BEFORE", "ahead") === 1);
});

test("the reference file holds numbers and ids, no picture, and says how little they tell", () => {
  assert.equal(refs.rows.filter((/** @type {any} */ r) => r.side === "hit").length, 24);
  assert.equal(refs.rows.filter((/** @type {any} */ r) => r.side !== "hit").length, 20);
  assert.ok(refs.rows.every((/** @type {any} */ r) => /^[\w-]{11}$/.test(r.id) && !JSON.stringify(r).includes("base64")));
  assert.ok(refs.scorer.withinChannel.picture < 0.6, "kept honest: near a coin");
});

test("Test & Compare moves the weights a little, and only a little", () => {
  assert.deepEqual(categoryWeights({ tests: [] }), {});
  let r = { tests: /** @type {any[]} */ ([]) };
  r = recordTest(r, { video: "abcdefghij1", categories: ["whole", "spot", "verdict"], winner: "b" });
  const one = categoryWeights(r);
  assert.ok(one.spot > 0 && one.spot <= 0.3 && one.whole < 0 && one.whole > -0.2, JSON.stringify(one));
  for (let i = 0; i < 60; i += 1) r = recordTest(r, { video: `abcdefg${String(i).padStart(4, "0")}`, categories: ["whole", "spot", "verdict"], winner: "B" });
  assert.equal(categoryWeights(r).spot, MOST);
  assert.equal(recordTest(r, { video: "abcdefghij1", categories: ["whole", "spot"], winner: null }).tests.length, r.tests.length, "one film once");
  assert.throws(() => recordTest(r, { video: "https://youtu.be/x", categories: ["whole", "spot"], winner: "A" }), /video id/);
  assert.throws(() => recordTest(r, { video: "abcdefghij1", categories: ["whole", "spot"], winner: "C" }), /winner/);
  assert.deepEqual(categoryWeights({ tests: [{ video: "abcdefghij1", categories: ["whole", "whole", "whole"], winner: "A" }] }), {}, "three of a kind teach nothing");
  assert.ok(Object.keys(CATEGORIES).length >= 4);
});
