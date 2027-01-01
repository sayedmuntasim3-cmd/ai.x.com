import test from "node:test";
import assert from "node:assert/strict";
import { isReplacement, ownNames, replacedStory } from "../src/replaced-thing.mjs";

const said = [
  { start: 0, text: "On May ninth, nineteen eighty, a ship hit a bridge in Tampa Bay, Florida. Thirteen hundred feet of roadway fell." },
  { start: 20, text: "The bridge was the Sunshine Skyway." }, { start: 60, text: "It is a cantilever, and it works by balance." }, { start: 120, text: "The column broke." },
  { start: 220, text: "Today a new Sunshine Skyway crosses the bay. It opened in nineteen eighty-seven." },
];
const names = ownNames("Sunshine Skyway Bridge collapse (Tampa Bay, 1980)");

test("a bridge that fell: its later pictures are its replacement until the voice speaks of today", () => {
  const story = replacedStory(said);
  assert.deepEqual(story, { year: 1980, nowFrom: 220 });
  assert.deepEqual(names, ["sunshine", "skyway"]);
  const late = (title, at = 60, licence = "CC BY 2.0") => isReplacement({ sourceTitle: title, licence }, story, at, names);
  assert.ok(late("Cables of Sunshine Skyway Bridge - panoramio"));
  assert.ok(late("2016 Sunshine Skyway Bridge gf463", 60, "Public domain"));
  assert.ok(late("Sunshine Skyway from Tampa Bay"));
  assert.ok(!late("Sunshine Skyway from Tampa Bay", 230), "under the line about today it is right");
  assert.ok(!late("Sunshine Skyway Bridge Disaster Aerial View"));
  assert.ok(!late("Sunshine Skyway, Tampa Bay, Florida", 60, "Open archive: No known restrictions"), "an archive's undated print may be the old bridge");
  assert.ok(!late("Sunshine Skyway Bridge, 1957"));
  assert.ok(!late("Cargo ship in a storm"), "another thing");
  assert.ok(!isReplacement({ title: "ship, storm, sea", date: "2021-05-01", licence: "Pixabay Content License" }, story, 60, names), "the day stock was sent in says nothing");
});

test("a dam's ruins and a hotel that still stands are no replacement", () => {
  assert.equal(replacedStory([{ start: 0, text: "In nineteen twenty-eight the St. Francis Dam collapsed in the night." }, { start: 9, text: "Its ruins lie there." }]), null);
  assert.equal(replacedStory([{ start: 0, text: "In nineteen eighty-one two walkways fell in a Kansas City hotel." }]), null);
  assert.ok(replacedStory([{ start: 0, text: "In nineteen twenty-eight the dam collapsed." }, { start: 9, text: "A new dam was built downstream; the new dam stands today." }]));
});
