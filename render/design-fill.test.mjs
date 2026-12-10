import test from "node:test";
import assert from "node:assert/strict";
import { designFor, designFill, isPlainCard } from "./design-fill.mjs";

test("two years become a timeline, one date a date stamp, a stated number a callout, a cited report a document; nothing else is invented", () => {
  assert.equal(designFor("In 1980 the hotel opens, and in 1981 a tea dance fills the atrium.")?.template, "timeline");
  assert.equal(designFor("The walkways fell on July 17, 1981 during the dance.")?.template, "datestamp");
  assert.equal(designFor("One hundred fourteen people died and 216 more were hurt badly.")?.template, "callout");
  assert.equal(designFor("The investigation report found the change was never checked.")?.template, "document");
  assert.equal(designFor("It was a very long and difficult night."), null);
});
test("designFill turns plain cards into graphics and leaves the rest", () => {
  const video = [
    { id: "A", type: "card", shotType: "kinetic-type", start: 0, end: 3, text: "In 1980 the hotel opens, and in 1981 a tea dance fills the atrium." },
    { id: "B", type: "card", shotType: "kinetic-type", start: 3, end: 6, text: "It was a long night." },
    { id: "C", type: "clip", start: 6, end: 9, url: "x" },
  ];
  const r = designFill(video, { captions: [] });
  assert.deepEqual([r.before, r.after], [2, 1]);
  assert.ok(video[0].graphic && isPlainCard(video[1]) && !isPlainCard(video[0]));
});
