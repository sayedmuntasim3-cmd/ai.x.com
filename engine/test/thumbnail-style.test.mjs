import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { checkThumbnailPlan, checkThumbnailSet, checkThumbnailWords, contrastRatio, curiosityDevice } from "../src/thumbnail-style.mjs";

const style = JSON.parse(readFileSync(new URL("../data/thumbnail-style.json", import.meta.url), "utf8"));
const good = { words: "THE TEST SAID SAFE", wordHeightPct: 22, subjectPct: 60, focalPoints: 1, ringCount: 1, textPairs: [{ fg: "#F7F3EA", bg: "#0B1220" }, { fg: "#35E0D2", bg: "#0B1220" }], title: "How one misread pressure check sank a rig", datum: { text: "11 LOST", source: "Presidential Commission" }, phone: { words: true, seam: true, ring: true },
  // The hero measurements (BIG-7 PART 2): subject box 62 % of the frame, words beside it, cap 16 %, ring on the failure.
  frame: { w: 1280, h: 720 }, subjectBox: { x0: 480, y0: 0, x1: 1280, y1: 720 }, wordsBox: { x0: 0, y0: 300, x1: 450, y1: 690 }, capHeightPct: 16,
  ring: { x: 800, y: 300 }, failureBox: { x0: 700, y0: 200, x1: 900, y1: 400 }, edgeDrawing: false, sourcePx: 1600, pictureKind: "photo" };

test("palette contrast matches the research numbers", () => {
  assert.ok(Math.abs(contrastRatio("#F7F3EA", "#0B1220") - 16.9) < 0.3);
  assert.ok(Math.abs(contrastRatio("#FF6A1A", "#0B1220") - 6.5) < 0.3);
});
test("a plan that follows The Seam passes", () => {
  const r = checkThumbnailPlan(good, style);
  assert.deepEqual(r.broken, []); assert.equal(r.score, 100);
});
test("every broken rule is listed with its measured reason", () => {
  const r = checkThumbnailPlan({ ...good, words: "THE TEST SAID SAFE TONIGHT", wordHeightPct: 8, subjectPct: 20, focalPoints: 3, ringCount: 2, textPairs: [{ fg: "#777777", bg: "#888888" }], title: "the test said safe tonight", datum: { text: "9 LOST" }, phone: { words: true, seam: false, ring: true }, redYellowText: true, face: true, addedFx: true }, style);
  const ids = r.broken.map((b) => b.id).sort();
  assert.deepEqual(ids, ["added-fx", "contrast-min", "no-datum-without-source", "one-focal-point", "one-ring", "phone-test", "red-yellow-text", "shock-face", "subject-min", "title-differs", "words-large", "words-max"]);
  assert.ok(r.broken.every((b) => b.reason.length > 10));
  assert.equal(r.ok, false);
});

test("the hero rules fail what the owner rejected on 5 Dec: small subject, words on it, small caps, empty ring, edge drawing, map, soft source", () => {
  const r = checkThumbnailPlan({ ...good, layout: "hero", subjectBox: { x0: 500, y0: 200, x1: 900, y1: 600 }, wordsBox: { x0: 0, y0: 400, x1: 700, y1: 700 }, capHeightPct: 11, ring: { x: 100, y: 100 }, edgeDrawing: true, mapFrame: true, sourcePx: 480 }, style);
  const ids = r.broken.map((b) => b.id).sort();
  assert.deepEqual(ids, ["cap-height", "edge-drawing", "map-frame", "ring-on-failure", "source-sharp", "subject-box", "words-off-subject"]);
});
test("a hero rule nobody measured fails instead of passing", () => {
  const { subjectBox, wordsBox, capHeightPct, ring, failureBox, edgeDrawing, sourcePx, pictureKind, ...bare } = good;
  const ids = checkThumbnailPlan({ ...bare, layout: "hero" }, style).broken.map((b) => b.id).sort();
  assert.deepEqual(ids, ["ai-or-render-picture", "cap-height", "edge-drawing", "ring-on-failure", "source-sharp", "subject-box", "words-off-subject"]);
  assert.ok(checkThumbnailPlan({ ...good, layout: "hero", phone: { words: true, seam: false, ring: true } }, style).ok, "a hero has no seam to survive");
});
test("three thumbnails need three different pictures", () => {
  assert.equal(checkThumbnailSet([{ ...good, picture: "a" }, { ...good, picture: "a" }, { ...good, picture: "b" }], style).ok, false);
  assert.equal(checkThumbnailSet([{ ...good, picture: "a" }, { ...good, picture: "b" }], style).ok, false);
  assert.equal(checkThumbnailSet([{ ...good, picture: "a" }, { ...good, picture: "b" }, { ...good, picture: "c" }], style).ok, true);
});

test("market study 15 Dec: the words' click device; a bare label of the subject opens nothing", () => {
  const topic = "Hyatt Regency walkway collapse, Kansas City, 1981";
  assert.equal(curiosityDevice("114 DEAD", topic), "number");
  assert.equal(curiosityDevice("1,400 vs 0", topic), "number");
  assert.equal(curiosityDevice("WHAT FAILED?", topic), "question");
  assert.equal(curiosityDevice("WHY IT FAILED", topic), "question");
  assert.equal(curiosityDevice("A SMALL CHANGE", topic), "turn");
  assert.equal(curiosityDevice("ONLY 60%", topic), "number");
  assert.equal(curiosityDevice("THEY CAME TO DANCE", topic), "claim");
  assert.equal(curiosityDevice("HYATT 1981", topic), null, "the name and the year are a label");
  assert.equal(curiosityDevice("KANSAS CITY 1981", topic), null, "the place and the year are a label");
  assert.equal(curiosityDevice("WALKWAY COLLAPSE", topic), null);
  assert.equal(curiosityDevice("DISASTER 1981"), null, "generic words and a year are a label even without a topic");
  assert.equal(curiosityDevice("THE WELL PASSED"), "claim");
  assert.equal(curiosityDevice(""), null);
});
test("market study 15 Dec: 2-4 words, a click device, checked on the words alone and inside the plan", () => {
  const title = "How one small change killed 114 people";
  const topic = "Hyatt Regency walkway collapse, Kansas City, 1981";
  assert.deepEqual(checkThumbnailWords("114 DEAD", style, { title, topic }).broken, []);
  assert.deepEqual(checkThumbnailWords("WHY?", style, { title, topic }).broken.map((b) => b.id), ["words-min"]);
  assert.deepEqual(checkThumbnailWords("KANSAS CITY 1981", style, { title, topic }).broken.map((b) => b.id), ["curiosity-gap"]);
  assert.deepEqual(checkThumbnailWords("A B C D E", style, { title }).broken.map((b) => b.id), ["words-max"]);
  assert.ok(checkThumbnailWords("ONE SMALL CHANGE", style, { title }).broken.some((b) => b.id === "title-differs"));
  for (const w of style.hero.lastResortWords) assert.deepEqual(checkThumbnailWords(w, style, { title, topic }).broken, [], `last resort "${w}" passes every words rule`);
  const label = checkThumbnailPlan({ ...good, words: "HYATT 1981", topic }, style);
  assert.deepEqual(label.broken.map((b) => b.id), ["curiosity-gap"]);
  assert.ok(label.broken[0].reason.length > 10);
});
test("truth rule 15 Dec: an AI scene, a render or an illustration is never the thumbnail picture", () => {
  for (const kind of ["ai", "render", "illustration"]) assert.deepEqual(checkThumbnailPlan({ ...good, pictureKind: kind }, style).broken.map((b) => b.id), ["ai-or-render-picture"], kind);
  assert.ok(checkThumbnailPlan({ ...good, pictureKind: "film-frame" }, style).ok);
  const { pictureKind, ...noKind } = good;
  assert.ok(checkThumbnailPlan(noKind, style).ok, "a Seam plan from a brief is not required to say its picture kind");
  assert.equal(Array.isArray(style.prefer), true);
  assert.ok(style.prefer.every((/** @type {any} */ p) => p.id && p.reason.length > 20));
});
