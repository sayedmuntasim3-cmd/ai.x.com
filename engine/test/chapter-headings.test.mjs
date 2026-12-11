import test from "node:test";
import assert from "node:assert/strict";
import { validHeading, headingFallback, askHeadings } from "../src/chapter-headings.mjs";
import { chaptersFor } from "../src/upload-kit.mjs";

const sections = [
  { start: 0, opening: "In the summer of 1981, two skywalks in the atrium of the Hyatt Regency Kansas City held a crowd above a dance floor", keywords: [] },
  { start: 60, opening: "The engineers changed the hanger rod design so the box beams would carry both walkways", keywords: [] },
  { start: 140, opening: "At 7:05 pm the fourth floor walkway fell onto the second floor walkway", keywords: [] },
  { start: 220, opening: "Investigators found the box beam connection had only half the strength of the original", keywords: [] },
];
const scenes = [{ start: 0, end: 260 }];

test("validHeading: 2-5 words, no flat labels, no sentences", () => {
  assert.ok(validHeading("The Hanger Rod Switch"));
  assert.ok(!validHeading("Intro"));
  assert.ok(!validHeading("Chapter 1"));
  assert.ok(!validHeading("In the summer of 1981, two skywalks in the atrium"));
  assert.ok(!validHeading("One"));
});
test("fallback headings are valid, never first-sentence clips, and differ", () => {
  const used = new Set();
  const hs = sections.map((s, i) => headingFallback(s.opening, { entities: ["Hyatt Regency"], topic: "Hyatt Regency walkway collapse", hook: i === 0, used }));
  for (const h of hs) assert.ok(validHeading(h), h);
  assert.equal(new Set(hs).size, hs.length);
  assert.notEqual(hs[0].toLowerCase(), "intro");
});
test("chaptersFor uses valid brain headings, falls back otherwise, keeps stamps", () => {
  const r = chaptersFor({ sections }, scenes, 260, { headings: { 0: "A Dance Floor Above", 60: "Intro" }, topic: "Hyatt walkway collapse" });
  assert.equal(r.chapters[0].title, "A Dance Floor Above");
  assert.equal(r.chapters[0].stamp, "0:00");
  assert.ok(validHeading(r.chapters[1].title));
  assert.notEqual(r.chapters[1].title, "Intro");
  for (const c of r.chapters) assert.ok(c.title.split(/\s+/).length <= 5, c.title);
});
test("no headings at all: still written headings (before: first-sentence clips)", () => {
  const r = chaptersFor({ sections }, scenes, 260, {});
  assert.ok(r.chapters.every((c) => validHeading(c.title)));
});
test("askHeadings keeps only valid answers, null on a bad brain", async () => {
  const brain = { call: async () => ({ text: "```json\n[\"A Dance Floor Above\",\"Intro\",\"Seven Oh Five\",\"Half The Strength\"]\n```" }) };
  const got = await askHeadings(brain, sections.map((s) => ({ at: s.start, opening: s.opening })), { topic: "x" });
  assert.deepEqual(got, { 0: "A Dance Floor Above", 140: "Seven Oh Five", 220: "Half The Strength" });
  assert.equal(await askHeadings({ call: async () => { throw new Error("quota"); } }, [{ at: 0, opening: "a" }]), null);
  assert.equal(await askHeadings(null, sections), null);
});

import { headingFallback as headingW7, validHeading as validW7 } from "../src/chapter-headings.mjs";
test("W7 fallback: one phrase the part says, never scattered words or a verb at its edge (real Hyatt run 48729529211)", () => {
  assert.equal(headingW7("The fourth floor walkway sat directly above the second floor walkway."), "Fourth Floor Walkway");
  assert.equal(headingW7("Investigators believe that first small drop was the nut pulling through the weld."), "First Small Drop");
  for (const t of ["Each person assumed someone else had checked.", "Investigators later found it would have supported only sixty percent of the load.", "On the evening of July 17, 1981, about 1,600 people packed the lobby of a brand new hotel in Kansas City, Missouri."]) assert.ok(validW7(headingW7(t, { topic: "Hyatt Regency walkway collapse" })), t);
});
