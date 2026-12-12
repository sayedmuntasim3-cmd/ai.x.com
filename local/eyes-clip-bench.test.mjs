import assert from "node:assert/strict";
import test from "node:test";
import { assignImageFolds, crossValidate, fitThreshold, measure } from "./eyes-clip-bench.mjs";

test("threshold selection maximizes true-yes while respecting the training false-yes cap", () => {
  const rows = [];
  for (let i = 0; i < 20; i += 1) rows.push({ truth: true, score: i < 16 ? 0.5 : 0.3 });
  for (let i = 0; i < 20; i += 1) rows.push({ truth: false, score: i === 0 ? 0.51 : 0.4 });
  const chosen = fitThreshold(rows, 0.05);
  assert.ok(chosen.threshold > 0.4 && chosen.threshold <= 0.5);
  assert.equal(chosen.train.trueYes, 16);
  assert.equal(chosen.train.falseYesPct, 5, "one false-yes out of 20 is the allowed 5% cap");
});

test("pairs for one image always share one fold; different images are spread", () => {
  const rows = [];
  for (let i = 0; i < 25; i += 1) {
    rows.push({ imageUrl: `https://example.test/${i}.jpg`, truth: true });
    rows.push({ imageUrl: `https://example.test/${i}.jpg`, truth: false });
  }
  const folded = assignImageFolds(rows, 5);
  for (let i = 0; i < 25; i += 1) {
    const own = folded.filter((r) => r.imageUrl.endsWith(`/${i}.jpg`));
    assert.equal(new Set(own.map((r) => r.fold)).size, 1);
  }
  assert.deepEqual([...new Set(folded.map((r) => r.fold))].sort(), [0, 1, 2, 3, 4]);
});

test("grouped CV never tests a picture with a threshold trained on the same picture", () => {
  const rows = [];
  for (let i = 0; i < 25; i += 1) {
    rows.push({ imageUrl: `image-${i}`, truth: true, score: 0.35 + (i % 5) * 0.01 });
    rows.push({ imageUrl: `image-${i}`, truth: false, score: 0.12 + (i % 4) * 0.01 });
  }
  const cv = crossValidate(rows, { folds: 5, maxFalseRate: 0.05 });
  assert.equal(cv.outOfFold.pairs, 50);
  assert.equal(cv.outOfFold.trueYesPct, 100);
  assert.equal(cv.outOfFold.falseYesPct, 0);
  assert.ok(cv.foldReports.every((f) => f.testPairs === 10 && f.trainPairs === 40));
  for (const row of cv.rows) {
    const sameImageFold = cv.foldReports[row.fold];
    assert.equal(row.threshold, sameImageFold.threshold);
  }
});

test("unread pairs are not counted as correct no answers", () => {
  const rows = [
    { truth: true, score: null },
    { truth: false, score: null },
  ];
  const result = measure(rows, () => false);
  assert.equal(result.unread, 2);
  assert.equal(result.accuracyPct, 0, "unread is not evidence of a correct no");
});

test("unread images are not accepted as verified yes", () => {
  const rows = [
    { truth: true, score: null },
    { truth: false, score: 0.2 },
    { truth: true, score: 0.95 },
    { truth: false, score: 0.9 },
  ];
  const chosen = fitThreshold(rows, 0.05);
  const result = measure(rows, (r) => Number.isFinite(r.score) && r.score >= chosen.threshold);
  assert.equal(result.unread, 1);
  assert.equal(result.trueYes, 1);
  assert.equal(result.falseYes, 0);
});
