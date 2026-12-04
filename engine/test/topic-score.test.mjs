import assert from "node:assert/strict";
import { test } from "node:test";
import { scoreTopic, rankTopics } from "../src/topic-score.mjs";

test("scoreTopic: high-scoring disaster topic", () => {
  const r = scoreTopic({ topic: "Deepwater Horizon: how a misread test sank the rig", description: "11 men died, 87 days, billions in damage" });
  assert.ok(r.score >= 60, `score ${r.score}`);
  assert.ok(r.breakdown.conflict > 0);
  assert.ok(r.breakdown.stakes > 0);
});

test("scoreTopic: low-scoring vague topic", () => {
  const r = scoreTopic({ topic: "A nice day", description: "Everything was fine" });
  assert.ok(r.score < 40);
  assert.ok(r.problems.length > 0);
});

test("scoreTopic: no topic returns 0", () => {
  const r = scoreTopic({});
  assert.equal(r.score, 0);
  assert.equal(r.ok, false);
});

test("scoreTopic: uniqueness penalised for close titles", () => {
  const r1 = scoreTopic({ topic: "Deepwater Horizon disaster", existingTitles: [] });
  const r2 = scoreTopic({ topic: "Deepwater Horizon disaster", existingTitles: ["Deepwater Horizon disaster film"] });
  assert.ok(r2.breakdown.uniqueness <= r1.breakdown.uniqueness);
});

test("rankTopics: sorts by score descending", () => {
  const topics = [
    { topic: "A nice day" },
    { topic: "Deepwater Horizon: how a misread test sank the rig", description: "11 men died" },
  ];
  const ranked = rankTopics(topics);
  assert.ok(ranked[0].score >= ranked[1].score);
});

test("rankTopics: empty list returns empty", () => {
  assert.deepEqual(rankTopics([]), []);
  assert.deepEqual(rankTopics(null), []);
});