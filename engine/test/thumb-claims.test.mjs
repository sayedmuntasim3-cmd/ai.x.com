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

test("the strange fact and the amount only this event has come before a line any disaster could wear", () => {
  const said = (text) => thumbClaims(text).map((c) => c.words);
  assert.deepEqual(said("Around 11:30, both bulldozers were swallowed by the growing hole."), ["BULLDOZERS SWALLOWED"]);
  assert.deepEqual(said("Around 80 billion gallons of water poured out over the next few hours."), ["80 BILLION GALLONS"]);
  assert.deepEqual(said("Around eighty billion gallons of water poured out."), ["80 BILLION GALLONS"]);
  assert.equal(inDigits("around 80 billion gallons, $2 billion and five point five million"), "around 80 billion gallons, $2 billion and five point five million");
  assert.equal(said("There was a problem with the site, and the engineers knew about it. Both bulldozers were swallowed by the hole.")[0], "BULLDOZERS SWALLOWED");
  // People are never a strange fact; a plan, a guess, a rate or a denial is no amount that got loose.
  for (const no of ["Two workers were swallowed by the hole.", "The reservoir would hold 80 billion gallons.", "Up to 80 billion gallons poured out.", "It leaked 9,000 gallons a minute.", "No bulldozers here: the trucks were not swept away.", "If the wall broke, 2 million tons fell."])
    assert.ok(!said(no).some((w) => /SWALLOWED|SWEPT|GALLONS|TONS/.test(w)), no);
});
