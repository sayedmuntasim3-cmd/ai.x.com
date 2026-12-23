import test from "node:test";
import assert from "node:assert/strict";
import { secondReading, secondReadingMarkdown, srtLines, titleSignals } from "../src/second-reading.mjs";
import { calibrate } from "../../tools/research/calibrate-second-reading.mjs";

const c = calibrate();

test("held-back channels: titles with more shapes sit higher, and no-shape titles are weak more often", () => {
  const h = c.titles.held.bySignals;
  assert.ok(h[0].median < h[1].median && h[1].median < h[2].median);
  assert.ok(h[0].weak > h[2].weak && h[0].winners < h[2].winners);
});

test("but two single titles cannot be ranked: the reading must not pretend they can", () => {
  assert.ok(c.titles.held.orderedRight < 60, `${c.titles.held.orderedRight} % would justify a score; rewrite the reading`);
});

test("packaging: chapter labels do not separate on held-back channels, so it is never judged", () => {
  for (const m of Object.values(c.packaging.held)) assert.ok(m.orderedRight < 60);
});

test("held-back winners mostly pass the script timing limits (false alarms stay low)", () => {
  assert.ok(c.script.numberPass / c.script.held >= 0.75 && c.script.stakePass / c.script.held >= 0.6);
});

const kit = (/** @type {string} */ title, labels = ["The Canyon", "The First Leak", "The Breach"]) => ({ "upload-kit.json": { title, chapters: labels.map((t) => ({ title: t })), thumbnails: [] } });
const weakIds = (/** @type {any[]} */ r) => r.filter((x) => x.verdict === "weak").map((x) => x.id);

test("plainly weak work is called weak; strong-looking work is only counted", () => {
  const late = [{ start: 0, end: 200, text: "A river flows through a valley in the west and people have long wondered about it." }, { start: 200, end: 210, text: "In 1976 the dam collapsed and eleven people died." }];
  assert.deepEqual(weakIds(secondReading(kit("The Teton Valley Project", ["Intro", "Part 2", "Outro"]), late)), ["title", "script"]);
  const early = [{ start: 0, end: 8, text: "At 11.55 the dam collapsed, and eleven people died." }];
  const r = secondReading(kit("Why the Teton Dam Collapsed in 1976"), early);
  assert.deepEqual(weakIds(r), []);
  assert.ok(r.every((x) => x.verdict === "counted, not judged"));
  assert.match(secondReadingMarkdown(r), /changes no score[\s\S]*counted, not judged[\s\S]*শুধু গোনা/);
});

test("retention is never judged, and missing inputs do not invent a verdict", () => {
  assert.deepEqual(secondReading({}).map((x) => [x.id, x.verdict]), [["title", "counted, not judged"], ["script", "counted, not judged"], ["retention", "counted, not judged"]]);
});

test("srt times and title shapes are read", () => {
  assert.deepEqual(srtLines("1\n00:00:01,500 --> 00:00:03,000\nThe dam\nfailed.\n"), [{ start: 1.5, end: 3, text: "The dam failed." }]);
  assert.deepEqual(titleSignals("Why the Teton Dam Collapsed in 1976"), ["failure", "number", "question"]);
});
