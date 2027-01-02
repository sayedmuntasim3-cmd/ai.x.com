import test from "node:test";
import assert from "node:assert/strict";
import { GENERAL_CLIPS, generalFor, generalOnCards } from "../src/general-clips.mjs";
import { PEOPLE_CLIPS } from "../src/general-people.mjs";

const clips = PEOPLE_CLIPS.map((c) => ({ url: `u/${c[0]}.mp4`, sourcePageUrl: `${c[2]}#t=${c[4]}`, title: c[6], seconds: c[5] }));

test("the people rows are all in the general bank, free, and four to eight seconds long", () => {
  assert.ok(PEOPLE_CLIPS.length >= 50);
  assert.equal(new Set(PEOPLE_CLIPS.map((c) => c[0])).size, PEOPLE_CLIPS.length);
  for (const c of PEOPLE_CLIPS) assert.ok(GENERAL_CLIPS.includes(c) && c[5] >= 4 && c[5] <= 8 && c[9].licence === "PIXABAY" && c[9].general.people, c[0]);
});

test("a line about unnamed people or their work may show them", () => {
  for (const line of ["The crew kept working through the shift.", "Engineers studied the drawings again.", "The night shift came on.", "Somebody picked up the phone."])
    assert.ok(generalFor(line, clips, { year: 2010 }).length, line);
});

test("never under a name, a quote or the dead: a stranger must not pass for a real person", () => {
  for (const line of ["Then Jason Anderson told the crew to wait.", "The engineers \"were sure\" of it.", "The engineer said the crew was safe.",
    "Eleven workers were missing.", "Families of the crew waited.", "The eleven crew members never came home.", "The crew died in the fire."])
    assert.deepEqual(generalFor(line, clips, { year: 2010 }), [], line);
  // Before these cameras: an older story shows none of them.
  assert.deepEqual(generalFor("The crew kept working.", clips, { year: 1961 }), []);
});

test("no people while a name stands on screen", () => {
  const card = (o) => ({ id: "SC0001-1", type: "card", kinetic: true, text: "The crew kept working", start: 0, end: 4, ...o });
  assert.equal(generalOnCards([card({})], clips, { year: 2010 }).length, 1);
  assert.equal(generalOnCards([card({ title: "Toolpusher on watch" })], clips, { year: 2010 }).length, 0);
});
