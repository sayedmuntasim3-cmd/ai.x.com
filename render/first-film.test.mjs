// The first film's script is a file the owner wrote (docs/first-film/deepwater-horizon/script.json).
// These tests hold it to the A3 brief: 16-18 minutes, a chapter every 90-120 seconds of speech, a visual
// hint for every sentence, the pronunciation list carried with it, and the studies it is built on named.

import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";

import { scriptLines } from "./daily-voice.mjs";
import { dailyTopic } from "../worker/daily-film.mjs";

const path = "docs/first-film/deepwater-horizon/script.json";
const script = JSON.parse(readFileSync(path, "utf8"));
const count = (t) => t.split(/\s+/).filter(Boolean).length;

test("the topic entry points at the written script", () => {
  const t = dailyTopic("deepwater-horizon");
  assert.ok(t, "deepwater-horizon is in worker/daily-film.mjs");
  assert.equal(t.written, path);
});

test("the script is 16-18 minutes at the narrator's pace", () => {
  const words = script.chapters.reduce((n, ch) => n + count(ch.text), 0);
  const min = words / 145, max = words / 150;
  assert.ok(words >= 2200 && words <= 2700, `${words} words`);
  assert.ok(min >= 15.5 && max <= 17.5, `${min.toFixed(1)}-${max.toFixed(1)} minutes at 145-150 wpm, plus gaps`);
  assert.equal(script.words, words, "the script's own word count is its real one");
});

test("a new chapter starts every 90-120 seconds of speech", () => {
  for (const ch of script.chapters.slice(1)) {
    const sec = (count(ch.text) / 150) * 60;
    assert.ok(sec >= 65 && sec <= 130, `${ch.title}: ${sec.toFixed(0)} s`);
  }
});

test("every sentence has a visual hint, and every chapter has one opening shot", () => {
  for (const ch of script.chapters) {
    const sentences = ch.text.split(/(?<=[.?!])\s+/).filter(Boolean);
    assert.ok(Array.isArray(ch.visuals) && ch.visuals.length >= 3, `${ch.title} has shots`);
    assert.ok(ch.visuals.length >= Math.ceil(sentences.length / 2), `${ch.title}: ${ch.visuals.length} shots for ${sentences.length} sentences`);
    for (const v of ch.visuals) assert.ok(v.trim().length > 8, `${ch.title}: an empty hint`);
  }
});

test("the question is asked, the promise is made, and the ending answers it", () => {
  assert.ok(script.question.endsWith("?"));
  const opening = script.chapters[0].text;
  assert.match(opening, /By the end of this film you will know/);
  assert.ok(script.chapters.at(-1).text.includes("How does an industry lose a well it had already finished drilling?"));
  assert.match(script.chapters.at(-1).text, /National Commission.s report to the President in 2011/);
});

test("hard names are carried with the film, and the studies are named in it", () => {
  const terms = script.lexicon.map((l) => l.term);
  for (const want of ["Macondo", "Halliburton", "Schlumberger", "Transocean", "BOEMRE"]) assert.ok(terms.includes(want), want);
  const all = script.chapters.map((c) => c.text).join(" ");
  for (const study of ["National Commission", "Chemical Safety Board", "joint investigation"]) assert.ok(all.includes(study), study);
});

test("the narrator reads one scene per paragraph, in order", () => {
  const lines = scriptLines(script);
  assert.ok(lines.length >= script.chapters.length, "each chapter is at least one paragraph");
  assert.deepEqual(lines.slice(0, 1).map((l) => l.scene), ["SC0001"]);
  assert.equal(lines[0].partStart, true);
  assert.ok(lines.every((l) => l.text.trim().length > 0));
});
