import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { eventName, storyTitles } from "../src/story-packaging.mjs";
import { uploadKit } from "../src/upload-kit.mjs";

const script = (/** @type {string} */ f) => readFileSync(new URL(`../../docs/voices/v5/${f}.txt`, import.meta.url), "utf8");
const titles = (/** @type {string} */ topic, /** @type {string} */ f) => {
  let at = 0;
  const scenes = script(f).split(/(?<=[.!?])\s+/).map((narration) => { const start = at; at += narration.split(/\s+/).length / 2.4; return { start, end: at, narration }; });
  return uploadKit({ topic, scenes, structure: {}, durationSeconds: at }).titles;
};

test("a year typed beside the name is not part of the name", () => {
  assert.equal(eventName("Teton Dam collapse 1976"), "Teton Dam Collapse");
  assert.equal(eventName("Old River Control Structure 1973 flood"), "Old River Control Structure Flood");
  assert.equal(eventName("Teton Dam collapse (1976), Idaho"), "Teton Dam Collapse");
  assert.equal(eventName("The Johnstown Flood of 1889"), "Johnstown Flood");
  assert.equal(eventName("1976"), "1976");
});

test("every v5 film typed with its year gets five titles or more, none with the year in the name", () => {
  for (const [topic, f] of [["Old River Control Structure 1973 flood", "22-old-river-control-v5"], ["Teton Dam collapse 1976", "23-teton-dam-v5"], ["Johnstown Flood 1889", "24-johnstown-flood-v5"], ["St. Francis Dam failure 1928", "25-st-francis-dam-v5"], ["Deepwater Horizon explosion 2010", "26-deepwater-horizon-v5"]]) {
    const t = titles(topic, f);
    assert.ok(t.length >= 5, `${topic}: ${t.length}`);
    for (const x of t) assert.ok(!/(?:Flood|Collapse|Failure|Explosion|Dam) (?:18|19|20)\d\d/.test(x), x);
  }
});

test("a toll or a time of another event is never the film's own", () => {
  const rig = storyTitles({ topic: "Deepwater Horizon explosion 2010", narration: script("26-deepwater-horizon-v5") }).map((x) => x.title);
  assert.ok(rig.some((x) => /Eleven People Died/.test(x)) && !rig.some((x) => /\b(?:15|Fifteen)\b/.test(x)), "15 died in Texas City in 2005");
  const dam = storyTitles({ topic: "St. Francis Dam failure 1928", narration: script("25-st-francis-dam-v5") }).map((x) => x.title);
  assert.ok(!dam.some((x) => /Two Weeks/.test(x)), "the inquest lasted two weeks, not the dam");
  assert.ok(dam.some((x) => /More Than 400/.test(x)));
});

test("a structure that nearly failed is told by how close it came", () => {
  const t = storyTitles({ topic: "Old River Control Structure 1973 flood", narration: script("22-old-river-control-v5") }).map((x) => x.title);
  assert.ok(t.includes("A Hole the Size of a Football Field Under the Dam"));
  assert.ok(t.includes("Why the Old River Control Structure Almost Failed"));
  assert.ok(!t.some((x) => /Really (?:Failed|Collapsed|Exploded)|Structure (?:Failed|Exploded)/.test(x)));
});
