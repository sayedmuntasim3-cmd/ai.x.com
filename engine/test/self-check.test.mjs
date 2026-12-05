import assert from "node:assert/strict";
import test from "node:test";
import { selfCheck, extractNames, extractNumbers } from "../src/self-check.mjs";
import { fewShotBlock, withFewShot } from "../src/few-shot.mjs";
import { majorityVote, majorityVoteStrings } from "../src/majority-vote.mjs";

test("selfCheck flags invented name/number", () => {
  const r = selfCheck("Ramesh Babu built 42 bridges", "the bridge failed in 1981");
  assert.ok(r.names.includes("Ramesh") || r.names.includes("Babu"));
  assert.ok(r.numbers.includes("42"));
});

test("selfCheck passes when all present", () => {
  const r = selfCheck("42 units failed", "42 units failed today");
  assert.equal(r.invented.length, 0);
});

test("fewShotBlock renders examples", () => {
  const b = fewShotBlock([{ input: "a", output: "b" }]);
  assert.ok(b.includes("Examples"));
  assert.ok(b.includes("a"));
});

test("withFewShot includes schema", () => {
  const p = withFewShot("base", [{ input: "a", output: "b" }], { schema: { type: "object" } });
  assert.ok(p.includes("base"));
  assert.ok(p.includes("JSON"));
});

test("majorityVote picks winner", () => {
  const r = majorityVote([{ x: 1 }, { x: 1 }, { x: 2 }]);
  assert.deepEqual(r.winner, { x: 1 });
  assert.equal(r.agreed, true);
});

test("majorityVoteStrings", () => {
  const r = majorityVoteStrings(["picA", "picA", "picB"]);
  assert.equal(r.winner, "picA");
});
