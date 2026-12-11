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
