import assert from "node:assert/strict";
import { test } from "node:test";
import { inDigits } from "../src/spoken-digits.mjs";
import { thumbClaims } from "../src/thumb-claims.mjs";

test("stake lines: a distance left, a wrong verdict, a first filling, a counted toll, spelled numbers", () => {
  const said = (text) => thumbClaims(text).map((c) => c.words);
  assert.deepEqual(said("Between the two holes there were about 150 feet left."), ["150 FEET LEFT"]);
  assert.deepEqual(said("And he declared the dam safe."), ["DECLARED SAFE"]);
  assert.deepEqual(said("The test said it was not."), ["THE TEST SAID NO"]);
  assert.ok(said("They built a dam that failed the first time it held water.").includes("FAILED FIRST FILLING"));
  assert.ok(said("In the end, two thousand two hundred and nine people were counted dead.").includes("2,209 DEAD"));
  assert.ok(!said("In twenty-four hours, six inches of rain fell on the mountains.").some((w) => w.startsWith("GONE")));
  assert.equal(inDigits("in eighteen eighty-nine, one man"), "in 1889, one man");
});

test("a wall of a stated size that fell is a claim about it", () => {
  assert.deepEqual(thumbClaims("In April of 1973, a 67-foot concrete wall fell into the river.").map((c) => c.words), ["67-FOOT WALL FELL"]);
});
