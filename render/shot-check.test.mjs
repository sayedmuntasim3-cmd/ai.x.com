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
