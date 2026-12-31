import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { opensOnItsEvent } from "../src/own-opening.mjs";
import { pickTeaser } from "../src/teaser-voice.mjs";

const words = (/** @type {string} */ text) => text.split(/\s+/).filter(Boolean).map((t, i) => ({ text: t, start: i * 0.4, end: i * 0.4 + 0.36 }));
const v5 = (/** @type {string} */ name) => words(readFileSync(new URL(`../../docs/voices/v5/${name}-v5.txt`, import.meta.url), "utf8"));

test("the Deepwater script tells its event at once, so nothing is lifted in front of it", () => {
  const w = v5("26-deepwater-horizon");
  assert.equal(opensOnItsEvent(w), true);
  assert.ok(pickTeaser(w, { totalSeconds: w.at(-1)?.end }), "without this rule a line from the middle would open the film");
});

test("all five v5 scripts keep their own opening", () => {
  for (const name of ["22-old-river-control", "23-teton-dam", "24-johnstown-flood", "25-st-francis-dam", "26-deepwater-horizon"]) assert.equal(opensOnItsEvent(v5(name)), true, name);
});

test("a slow start still gets its teaser", () => {
  assert.equal(opensOnItsEvent(words("The Teton River flows out of the mountains near the Wyoming border. For years, farmers wanted a dam there.")), false);
  assert.equal(opensOnItsEvent([]), false);
});

test("a denial, a supposing and an event told too late do not count", () => {
  assert.equal(opensOnItsEvent(words("The rig never broke loose. The dam could have failed.")), false);
  assert.equal(opensOnItsEvent(words(`${"One quiet word after another came along. ".repeat(10)} The dam failed.`)), false);
});


test("a relative clause or a question is not by itself a stated opening event", () => {
  for (const text of [
    "Before the dam collapsed, the gauge recorded a reading.",
    "Why did the tower that collapsed attract attention?",
    "Two hours after the bridge collapsed, the report was written."
  ]) assert.equal(opensOnItsEvent(words(text)),false,text);
  assert.equal(opensOnItsEvent(words("Before the inspection finished, the dam collapsed.")),true);
});

const spoken = (/** @type {[string, number, number][]} */ parts) => parts.flatMap(([text, from, to]) => { const w = text.split(" "), d = (to - from) / w.length; return w.map((x, i) => ({ text: x, start: from + i * d, end: from + (i + 0.95) * d })); });

test("the real openings of 30 and 31 Dec are kept: 'the St. Francis Dam collapsed', and a shuttle that began to disintegrate", () => {
  assert.equal(opensOnItsEvent(spoken([["He looked, he listened to his team, and he declared the dam safe.", 11, 16.1], ["Less than 12 hours later, two and a half minutes before midnight, the St.", 17.2, 21.9], ["Francis Dam collapsed.", 22.2, 23.5]]).map((w) => ({ ...w, start: w.start - 11 + 11 }))), true);
  assert.equal(opensOnItsEvent(spoken([["On a crisp winter morning the countdown ticked down to zero.", 0, 8.4], ["The seven-person crew of Challenger felt the familiar surge of acceleration.", 9, 19.9], ["Seventy-three seconds after liftoff, the vehicle began to disintegrate.", 20.8, 28.4]])), true);
  assert.equal(opensOnItsEvent(spoken([["In concrete, this failure is called punching shear.", 0, 2.8], ["Nobody worried about the pool deck.", 3, 6]])), false);
});
