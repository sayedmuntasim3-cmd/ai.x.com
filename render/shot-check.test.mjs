import test from "node:test";
import assert from "node:assert/strict";
import { buildQuestion, parseVerdict, checkShots } from "./shot-check.mjs";

test("the verdict is read from a model's JSON, in prose or fenced", () => {
  assert.deepEqual(parseVerdict('Sure: {"fits":"no","saw":"a cat on a sofa"}'), { fits: "no", saw: "a cat on a sofa" });
  assert.equal(parseVerdict("I cannot tell"), null);
  assert.equal(parseVerdict('{"fits":"maybe"}'), null);
  assert.match(buildQuestion("the walkway fell", "Hyatt"), /the walkway fell/);
});
test("a shot whose frame does not fit its words is reported with what the frame shows", async () => {
  const timeline = { captions: [], video: [
    { id: "A", type: "clip", url: "u1", start: 0, end: 3, text: "the walkway fell into the lobby" },
    { id: "B", type: "clip", url: "u2", start: 3, end: 6, text: "inspectors measured the rods" },
    { id: "C", type: "card", start: 6, end: 9, text: "x" },
  ] };
  const r = await checkShots({ timeline, frame: async () => "data:x", look: async (q) => (/walkway/.test(q) ? '{"fits":"no","saw":"a beach at noon"}' : '{"fits":"yes","saw":"steel rods"}') });
  assert.equal(r.checked, 2);
  assert.deepEqual(r.failing.map((f) => [f.id, f.saw]), [["A", "a beach at noon"]]);
});

test("the self-check stops at its time budget", async () => {
  const { checkShots } = await import("./shot-check.mjs");
  const video = Array.from({ length: 5 }, (_, i) => ({ type: "clip", url: "u" + i, id: "S" + i, start: i, end: i + 1 }));
  const captions = video.map((v) => ({ start: v.start, end: v.end, text: "the walkway fell at the hotel lobby" }));
  let t = 0, looked = 0;
  const r = await checkShots({ timeline: { video, captions }, budgetMs: 1500, now: () => t, frame: async () => "f", look: async () => { looked += 1; t += 1000; return '{"fits":"yes","saw":"x"}'; } });
  assert.ok(looked < 5 && r.yes === looked);
});

test("the shots checked are the most at-risk ones, not the first ones", async () => {
  const { atRiskShots } = await import("./shot-check.mjs");
  const shots = [
    { id: "a", start: 10, relevance: 0.9 }, { id: "b", start: 100, relevance: 0.8 }, { id: "c", start: 200, relevance: 0.2 },
    { id: "d", start: 300 }, { id: "e", start: 400, relevance: 0.5 }, { id: "f", start: 500, relevance: 0.95 },
  ];
  assert.deepEqual(atRiskShots(shots, 3).map((s) => s.id), ["a", "c", "d"], "opening shot, the weakest score, the unscored one; in film order");
  assert.equal(atRiskShots(shots, 99).length, 6);
});
