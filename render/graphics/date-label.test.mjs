import assert from "node:assert/strict";
import test from "node:test";
import { dateLabel } from "./date-label.mjs";
import { designFill } from "../design-fill.mjs";

test("a date plate's label comes from the date's own sentence, whole and without the date's little words", () => {
  assert.equal(dateLabel("Then, in 1973, the rock showed its hand.", "1973"), "the rock showed its hand");
  assert.equal(dateLabel("they had thought. Then, in 1973, the rock showed", "1973"), "the rock showed");
  assert.equal(dateLabel("The walkways fell on July 17, 1981 during the dance.", "July 17, 1981"), "The walkways fell during the dance");
  assert.equal(dateLabel("Completed in 1926 by the St. Francis crew, it held.", "1926"), "Completed by the St. Francis crew, it held");
  assert.equal(dateLabel("17 March 1974 · The last inspection", "17 March 1974"), "The last inspection");
  assert.equal(dateLabel("1973", "1973"), "");
  assert.equal(dateLabel("no date here", "1973"), "");
  assert.doesNotMatch(dateLabel("In 1971, a construction contract worth about $39 million was awarded.", "1971"), /(about|\$39)$/);
});

test("designFill labels the plate from the shot's own sentence, not from a caption line that ends the one before (films 545, 570, 572)", () => {
  const video = [{ id: "SC0050-1", type: "card", shotType: "kinetic-type", start: 0, end: 4.8, text: "In 1973, the rock showed its hand.", said: "Then, in 1973, the rock showed its hand." }];
  designFill(video, { captions: [{ start: 0, end: 5, text: "than they had thought. Then, in 1973, the rock showed" }] });
  assert.deepEqual(video[0].graphic, { template: "datestamp", data: { date: "1973", label: "the rock showed its hand" } });
});
