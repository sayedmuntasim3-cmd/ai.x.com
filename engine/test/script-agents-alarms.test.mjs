import assert from "node:assert/strict";
import { test } from "node:test";
import { qualityHallucination, researchFreshness, researchPeerReview } from "../src/script-agents.mjs";

const one = (/** @type {string} */ s) => [{ sc: "1", narration: s }];

test("bare numbers: percent signs, road names and counts of a total are not bare", () => {
  for (const s of ["By 1900, it was 13%.", "Less than 10% went down.", "The bridges on Interstate 10.", "It runs along Louisiana Highway 15, on top.", "It reached under 7 of the dam's 11 gates."]) assert.deepEqual(qualityHallucination(one(s)), [], s);
});

test("bare numbers: mission and road codes are names (31 Dec films)", () => {
  for (const s of ["In November 1981, on STS\u20112, the right booster showed it.", "On STS-41-D, an inspection revealed soot.", "It was closed between the MD 173 and Route 695C interchanges.", "Traffic moved to I-35W again."]) assert.deepEqual(qualityHallucination(one(s)), [], s);
});

test("bare numbers are still caught", () => {
  for (const s of ["The new limit was 22.", "By 1950, it was 30.", "The road to 15 was closed.", "It took 7 of the worst."]) assert.equal(qualityHallucination(one(s)).length, 1, s);
});

test("peer review: an open question claims nothing", () => {
  for (const s of ["What did the investigators find in the wreckage?", "And what did the investigators say about the companies?"]) assert.deepEqual(researchPeerReview(one(s)), [], s);
});

test("peer review: a claim with no name is still caught, even as a question", () => {
  for (const s of ["Investigators later found a crack.", "Did you know scientists found a second leak?", "Why was it that experts said it was safe."]) assert.equal(researchPeerReview(one(s)).length, 1, s);
});

test("freshness: \"at the moment\" of a past event is not now; \"at the moment\" alone still is", () => {
  for (const s of ["At the moment the powerless ship's bow struck the pier, the concrete broke.", "Six workers on the roadway at the moment of collapse were killed."]) assert.deepEqual(researchFreshness(one(s), { now: new Date("2026-12-31") }), [], s);
  assert.equal(researchFreshness(one("At the moment, the bridge is being rebuilt."), { now: new Date("2026-12-31") }).length, 1);
});
