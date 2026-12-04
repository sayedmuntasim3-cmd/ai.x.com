import assert from "node:assert/strict";
import { test } from "node:test";
import { thumbnailText, thumbnailVariants, thumbnailCheck } from "../src/thumb-variants.mjs";

test("thumbnailText: extracts 2-4 impactful words", () => {
  const text = thumbnailText("The Bridge That Fell in Tacoma");
  assert.ok(text.length <= 26);
  assert.ok(text.length > 0);
});

test("thumbnailText: empty title", () => {
  assert.equal(thumbnailText(""), "");
});

test("thumbnailVariants: returns 2 variants", () => {
  const r = thumbnailVariants({ title: "The Bridge That Fell" });
  assert.equal(r.variants.length, 2);
  assert.equal(r.variants[0].name, "object-only");
  assert.equal(r.variants[1].name, "face-style");
});

test("thumbnailCheck: passes valid thumbnail", () => {
  const r = thumbnailCheck({ text: "BRIDGE FELL", wordCount: 2, hasContrast: true });
  assert.equal(r.ok, true);
});

test("thumbnailCheck: fails too many words", () => {
  const r = thumbnailCheck({ text: "THE BRIDGE THAT FELL IN TACOMA WASHINGTON", wordCount: 6, hasContrast: true });
  assert.equal(r.ok, false);
  assert.ok(r.problems.length > 0);
});
test("a thumbnail picture must name its subject; roles and three different concepts", async () => {
  const { pictureRole, rankThumbPictures, thumbConcepts, topicKeys } = await import("../src/thumb-variants.mjs");
  const topic = "Hyatt Regency walkway collapse, Kansas City, 1981";
  assert.deepEqual(topicKeys(topic), { name: ["hyatt", "regency"], place: ["kansas", "city"] });
  assert.equal(pictureRole({ title: "Hyatt Regency collapse support", description: "failed box beam hanger rod connection", width: 477, height: 330 }, topic).role, "detail");
  assert.equal(pictureRole({ title: "Hyatt Kansas City Collapse", width: 481, height: 334 }, topic).role, "event");
  assert.equal(pictureRole({ title: "Hyatt Regency Crown Center Kansas City MO", width: 587, height: 853 }, topic).role, "place");
  const pics = [
    { title: "Aerial view of a village under construction", url: "v", width: 1920, height: 1080 },
    { title: "Hyatt Kansas City Collapse", url: "a", width: 481, height: 334 },
    { title: "Hyatt Regency collapse support rod", url: "b", width: 477, height: 330 },
    { title: "Hyatt Regency Crown Center Kansas City MO", url: "c", width: 587, height: 853 },
    { title: "Hyatt Regency tiny icon", url: "t", width: 120, height: 90 },
  ];
  const ranked = rankThumbPictures(pics, topic);
  assert.deepEqual([...ranked.event, ...ranked.detail, ...ranked.place].map((p) => p.url).sort(), ["a", "b", "c"], "off-topic and tiny pictures are never used");
  const concepts = thumbConcepts({ pictures: ranked, words: ["114 DEAD", "A SMALL CHANGE", "THEY CAME TO DANCE"] });
  assert.deepEqual(concepts.map((c) => c.concept), ["stake", "mechanism", "story"]);
  assert.equal(concepts[0].picture.url, "a");
  assert.equal(concepts[1].picture.url, "b");
  assert.equal(concepts[1].layout, "seam");
  // Before | after needs two pictures; with one left it is drawn full, never with an off-topic one.
  assert.ok(["split", "full"].includes(concepts[2].layout));
  assert.equal(concepts.filter((c) => c.ring).length, 2, "one ring each on the stake and the mechanism, none on the story");
});
