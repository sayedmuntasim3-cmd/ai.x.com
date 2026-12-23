import assert from "node:assert/strict";
import { test } from "node:test";
import { thumbnailText, thumbnailVariants, thumbnailCheck } from "../src/thumb-variants.mjs";
import { alsoNames, rankThumbPictures } from "../src/thumb-variants.mjs";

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

test("thumbnailCheck: one word is too few (2-4 huge words, 15 Dec market study)", () => {
  assert.ok(thumbnailCheck({ text: "WHY?", hasContrast: true }).problems.some((p) => /at least 2/.test(p)));
  assert.ok(!thumbnailVariants({ title: "x" }).variants.some((v) => /red/i.test(v.style)), "no red-accent variant: red headline text is banned");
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
  // Every variant is The Seam (THUMBNAIL-STYLE.md section 4), one ring each, the seam's lean inside 640-720.
  assert.ok(concepts.every((c) => c.layout === "seam" && c.ring && c.seamTop >= 640 && c.seamTop <= 720));
  assert.equal(new Set(concepts.map((c) => c.picture.url)).size, 3, "three different real pictures");
  // A chart or a document is never the left of the seam (the Deepwater redo picked an organisational chart).
  const docs = rankThumbPictures([{ title: "Deepwater Horizon Organizational Chart", url: "o", width: 1600, height: 1200 }, { title: "Deepwater Horizon location map", url: "m", width: 1600, height: 1200 }], "Deepwater Horizon, 2010");
  assert.equal(docs.event.length + docs.detail.length + docs.place.length, 0);
});

test("the Seam's read-out is one fact the film says, never a repeat of the words", async () => {
  const { seamReadout } = await import("../src/thumb-variants.mjs");
  const narration = "On the evening of July 17, 1981, about 1 ,600 people packed the lobby. In the end, 114 people died.";
  const topic = "Hyatt Regency walkway collapse, Kansas City, 1981";
  assert.deepEqual(seamReadout({ narration, topic, words: "114 DEAD" }), { text: "17 JUL 1981 · KANSAS CITY", source: "said in the film's narration" });
  assert.equal(seamReadout({ narration, topic, words: "A SMALL CHANGE" })?.text, "114 LOST · 17 JUL 1981");
  assert.equal(seamReadout({ narration: "No dates here.", topic: "X", words: "A B" }), null, "nothing said, nothing shown");
});

test("Deepwater redo, 4 Dec: the event's own date (ordinal 'April 20th'), and a NOAA closure map is never a picture", async () => {
  const { rankThumbPictures, seamReadout } = await import("../src/thumb-variants.mjs");
  const said = "On the night of April 20th, 2010, the rig exploded. Eleven men died. On July 15, 2010, the well was capped.";
  assert.equal(seamReadout({ narration: said, topic: "Deepwater Horizon, 2010", words: "11 DEAD" })?.text, "20 APR 2010");
  const r = rankThumbPictures([
    { title: "Deepwater Horizon Oil Spill Fishing Closure 2010-05-25", url: "map", width: 1650, height: 1275, tags: ["Maps of the Deepwater Horizon oil spill"] },
    { title: "Figure 5.30 a - NARA - 70172364", description: "Deepwater Horizon wreckage", url: "fig", width: 3019, height: 2384 },
    { title: "Deepwater Horizon offshore drilling unit on fire 2010", url: "fire", width: 1600, height: 1200 },
  ], "Deepwater Horizon, 2010");
  assert.deepEqual(r.event.map((p) => p.url), ["fire", "fig"], "the map is out; a photo ranks above a report scan");
});

test("15 Dec: a render, an AI image or an artwork is never a thumbnail picture; a true scale cue ranks first among equals", async () => {
  const { pictureKind, pictureRole, rankThumbPictures } = await import("../src/thumb-variants.mjs");
  assert.equal(pictureKind({ title: "Hyatt Regency collapse 1981" }), "photo");
  assert.equal(pictureKind({ title: "frame", source: "film" }), "film-frame");
  assert.equal(pictureKind({ title: "frame", source: "film", licence: "AI-generated scene (disclosed in YouTube Studio)" }), "ai");
  assert.equal(pictureKind({ title: "x", aiGenerated: true }), "ai");
  assert.equal(pictureKind({ title: "Artist's impression of the Hyatt walkway" }), "illustration");
  assert.equal(pictureKind({ title: "3D render of the Hyatt Regency atrium" }), "render");
  const topic = "Hyatt Regency walkway collapse, Kansas City, 1981";
  assert.equal(pictureRole({ title: "Hyatt Regency collapse, rescuers in the lobby" }, topic).scale, true);
  assert.equal(pictureRole({ title: "Hyatt Regency collapse" }, topic).scale, false);
  const r = rankThumbPictures([
    { title: "Hyatt Regency collapse 1981", url: "plain", width: 1600, height: 1200 },
    { title: "Hyatt Regency collapse 1981, firefighters and rescuers", url: "scale", width: 1600, height: 1200 },
    { title: "Hyatt Regency collapse 1981 3D render", url: "render", width: 1920, height: 1080 },
    { title: "Hyatt Regency collapse 1981", url: "ai", width: 1920, height: 1080, ai: true },
  ], topic);
  assert.deepEqual(r.event.map((p) => p.url), ["scale", "plain"], "the render and the AI picture are out; the scale cue leads");
});

test("the event of its own time comes first: no meeting room, no later meadow, the named spillway counts", () => {
  const pic = (title, extra = {}) => ({ title, url: title, width: 3000, height: 2000, ...extra });
  const ranked = rankThumbPictures([
    pic("Old River Control Complex tour - meeting"),
    pic("Old River Control Structure", { date: "2009-04-23" }),
    pic("Morganza Spillway open", { date: "17 April 1973" }),
  ], "Old River Control Structure", { year: 1973, also: ["Morganza Spillway"] });
  assert.deepEqual([...ranked.event, ...ranked.detail, ...ranked.place].map((p) => p.title), ["Morganza Spillway open", "Old River Control Structure"]); // the structure itself is kept, from any year
  assert.deepEqual(alsoNames("Old River Control Structure", "The Morganza Spillway waited. Morganza had gates. Morganza opened."), ["Morganza Spillway"]);
});
