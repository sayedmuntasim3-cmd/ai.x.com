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

import { hookHeadings as hooksW7, headingFallback as fallbackW7, validHook as validHookW7 } from "../src/chapter-headings.mjs";
test("W7 no-brain hooks from the part's own facts, none starting alike", () => {
  const used = new Set();
  const out = [
    fallbackW7("Then the spillway failed and 188,000 people were told to leave.", { used }),
    fallbackW7("Behind the dam sat 20 million tons of water that nobody had counted.", { used }),
    fallbackW7("Investigators later found it would have supported only 60% of the load.", { used }),
    fallbackW7("Jack Smith signed the final drawings without a check.", { entities: ["Jack Smith"], used }),
    fallbackW7("The walkway collapsed and the dam failed too.", { used }),
  ];
  assert.deepEqual(out, ["Why the Spillway Failed", "The 20 Million Tons Behind the Dam", "What 60 Percent Meant", "Who Was Jack Smith?", "The Walkway That Collapsed"]);
  assert.equal(new Set(out.map((h) => h.split(" ").find((w) => !/^(the|a|an)$/i.test(w)).toLowerCase())).size, out.length, "no two start alike (an article does not count)");
  assert.ok(out.every(validHookW7));
});
test("W7 hooks claim only what the part says, and a part with no fact falls back to its plain phrase", () => {
  assert.deepEqual(hooksW7("The fourth floor walkway sat directly above the second floor walkway."), []);
  assert.ok(!hooksW7("At least 80 people died at the stone bridge.").some((h) => /Behind/.test(h)), "people are not 'behind' a bridge");
  assert.equal(fallbackW7("The fourth floor walkway sat directly above the second floor walkway.", { used: new Set() }), "Fourth Floor Walkway");
  assert.equal(hooksW7("In 1981 the building opened.").length, 0, "a year is not a figure");
});

import { readFileSync as readW7 } from "node:fs";
import { chaptersFor as chaptersW7 } from "../src/upload-kit.mjs";
import { grammarOk as grammarW7 } from "../src/chapter-headings.mjs";
test("W7 the real 47-minute Johnstown film (run 49056456068): ten grammatical hooks from the sections' own facts, first words distinct", () => {
  const f = JSON.parse(readW7(new URL("./fixtures/chapters-johnstown-47min.json", import.meta.url), "utf8"));
  const { chapters } = chaptersW7({ sections: f.sections }, [{ start: 0, end: f.total, narration: "x" }], f.total, { topic: f.topic, entities: f.entities });
  assert.equal(chapters.length, 10);
  const titles = chapters.map((c) => c.title);
  for (const bad of ["Inside the American", "Engineers Longer Rely Solely", "What 18 Foreign Meant", "Club's"]) assert.ok(!titles.some((t) => t.includes(bad)), bad);
  for (const t of titles) assert.ok(validHookW7(t) && (grammarW7(t) || /^(Why|What|Who|How|When|The|Inside)\b/.test(t)), t);
  assert.ok(titles.every((t) => !/\b(and|the|of|a|to|in)$/i.test(t)), "no heading ends on a joiner");
  const firsts = titles.map((t) => t.split(" ").find((w) => !/^(the|a|an)$/i.test(w)).toLowerCase());
  assert.equal(new Set(firsts).size, firsts.length, titles.join(" | "));
  assert.ok(titles.includes("The Deepest River Gorge") && titles.includes("Prevailing Practices") && titles.includes("Why the Dam Failed"), titles.join(" | "));
});
test("W7 grammarOk refuses fragments", () => {
  for (const bad of ["Engineers Longer Rely Solely", "Inside", "Club's Owners", "Dam Dam", "And Then Water", "Water Rising"]) assert.equal(grammarW7(bad), false, bad);
  for (const good of ["Garden Hose", "Lowered Crest", "Prevailing Practices"]) assert.equal(grammarW7(good), true, good);
});
