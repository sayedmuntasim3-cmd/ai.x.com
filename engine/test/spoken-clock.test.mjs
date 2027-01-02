import test from "node:test";
import assert from "node:assert/strict";
import { inDigits } from "../src/spoken-digits.mjs";

test("a time of day is never added up", () => {
  assert.equal(inDigits("Then, at about nine forty-nine, it ignited."), "Then, at about 9:49, it ignited.");
  assert.equal(inDigits("At about nine forty-one, they closed it."), "At about 9:41, they closed it.");
  assert.equal(inDigits("by eleven oh five"), "by 11:05");
  assert.equal(inDigits("about five hundred and twenty people"), "about 520 people");
  assert.equal(inDigits("after two thirty million dollar repairs").includes(":"), false);
});
