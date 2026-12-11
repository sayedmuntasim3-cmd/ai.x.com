import test from "node:test";
import assert from "node:assert/strict";
import { tagSentences } from "../src/sentence-tags.mjs";
import { extractSeeables } from "../src/research-crew.mjs";

const scenes = [
  { sc: "SC1", start: 0, end: 10, narration: "On July 17, 1981, 114 people died in Kansas City. The box beam split along the weld. It was not." },
  { sc: "SC2", start: 10, end: 20, narration: "Nothing here." },
];
const pack = { keyNumbers: [{ value: "114", text: "114 people were killed" }] };

test("each sentence gets people, places, dates, numbers, objects, mechanism, emotion", () => {
  const r = tagSentences(scenes, extractSeeables(scenes, { topic: "Hyatt" }), pack);
  const first = r.tags[0];
  assert.ok(first.places.includes("Kansas City"));
  assert.ok(first.dates.length);
  assert.ok(first.emotion.includes("died"));
  assert.ok(r.tags[1].objects.includes("box beam") || r.tags[1].objects.includes("weld"));
  assert.ok(r.tags[1].mechanism.includes("split"));
});

test("numbers are checked against the pack and a bare sentence inherits its scene's subject, flagged", () => {
  const r = tagSentences(scenes, extractSeeables(scenes, { topic: "Hyatt" }), pack);
  assert.ok(r.tags[0].facts.some((f) => f.number.startsWith("114") && f.status === "confirmed"));
  const it = r.tags.find((t) => t.sentence === "It was not.");
  assert.equal(it?.inherited, true);
  assert.ok(r.share >= r.directShare);
});

test("a sentence with nothing and no neighbour stays untagged, honestly", () => {
  const r = tagSentences(scenes, extractSeeables(scenes, {}), null);
  assert.equal(r.tags.at(-1)?.tagged, false);
});
