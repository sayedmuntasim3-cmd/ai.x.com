import { test } from "node:test";
import assert from "node:assert/strict";
import { cleanTopic, fileLikeTopic, fullTopic, topicName } from "../src/topic-name.mjs";
import { cleanTopic as kitCleanTopic, kitMarkdown, uploadKit } from "../src/upload-kit.mjs";
import { eventName, eventTruth, storyTitles } from "../src/story-packaging.mjs";
import { plateSubject } from "../src/cold-open.mjs";
import { subjectOf } from "../src/picture-ladder.mjs";
import { thumbClaims } from "../src/thumb-claims.mjs";

// Finish runs 52900391215 and 52928834042 (31 Dec 2026): the St. Francis film's topic was its voice file's name, and the kit
// offered "What Caused the Zupona-F1-St-Francis-Dam--Full (2) of 1928?".
const SLUG = "zupona-f1-st-francis-dam-1928-full (2)";
const NARRATION = [
  "Just before midnight on March 12, 1928, the St. Francis Dam failed.",
  "Twelve billion gallons of water raced down San Francisquito Canyon toward the sea.",
  "Why did a dam built by the most famous engineer in Los Angeles give way?",
  "William Mulholland had inspected the dam that same morning and called it safe.",
  "Less than twelve hours later, the St. Francis Dam collapsed.",
  "At least 431 people died in the flood that followed.",
  "The inquest found the dam stood on rock that softened when it was wet.",
  "Nobody had checked the rock under the eastern abutment.",
  "California wrote new laws for every dam in the state after 1929.",
];
const SCENES = NARRATION.map((narration, i) => ({ sc: `S${i + 1}`, start: i * 20, end: i * 20 + 20, narration }));

test("a file-name topic is the event's name, the year kept apart; a typed topic is untouched", () => {
  assert.deepEqual(topicName(SLUG), { name: "St. Francis Dam", year: 1928, fileLike: true });
  assert.equal(cleanTopic(SLUG), "St. Francis Dam, 1928");
  assert.equal(cleanTopic(`${SLUG}.mp3`), "St. Francis Dam, 1928");
  assert.equal(cleanTopic("zupona f1 teton dam 1976 v5 take2"), "Teton Dam, 1976", "the Worker turns underscores into spaces first");
  assert.equal(cleanTopic("oroville-dam-spillway-2017 - Copy"), "Oroville Dam Spillway, 2017");
  assert.equal(cleanTopic("i-35w-bridge-collapse"), "I-35W Bridge Collapse");
  assert.equal(cleanTopic("new-river-gorge-bridge"), "New River Gorge Bridge", "a name's own words stay");
  assert.equal(cleanTopic("apollo-13"), "Apollo 13", "a number in the name stays");
  assert.equal(cleanTopic("zupona-full (2).mp3"), "", "a file name with no words of its own names nothing");
  // unchanged from before
  assert.equal(cleanTopic("10-johnstown-flood"), "Johnstown Flood");
  assert.equal(cleanTopic("02_tacoma_narrows.mp3"), "Tacoma Narrows");
  for (const typed of ["Hyatt Regency walkway collapse, Kansas City, 1981", "Johnstown", "Gold rush", "From $40 to a Lamborghini", "Apollo 13 (1970)", "Deepwater Horizon: the blowout", "St. Francis Dam, 1928"]) {
    assert.equal(fileLikeTopic(typed), false, typed);
    assert.equal(cleanTopic(typed), typed);
  }
  assert.equal(cleanTopic(cleanTopic(SLUG)), cleanTopic(SLUG), "idempotent");
  assert.equal(kitCleanTopic, cleanTopic, "upload-kit exports the one helper");
});

test("every viewer-facing reader of the topic sees the name: titles, the opening plate, the picture subject", () => {
  assert.equal(eventName(SLUG), "St. Francis Dam");
  assert.equal(eventTruth(SLUG, NARRATION.join(" ")).year, 1928);
  assert.equal(plateSubject({ topic: SLUG }), "St. Francis Dam");
  assert.equal(plateSubject({ topic: cleanTopic(SLUG) }), "St. Francis Dam", "the cleaned topic's year never reaches the plate");
  assert.equal(plateSubject({ topic: "Hyatt Regency walkway collapse, Kansas City, 1981" }), "Hyatt Regency walkway collapse");
  assert.equal(subjectOf(SLUG), subjectOf("St. Francis Dam"), "the picture subject is the typed name's");
  const told = storyTitles({ topic: SLUG, narration: NARRATION.join(" ") }).map((t) => t.title);
  assert.ok(told.length > 0 && told.every((t) => !/zupona|\bf1\b|full|\(2\)/i.test(t)), told.join(" | "));
});

test("the St. Francis kit from its file-name topic is the kit of the typed name: no Zupona, F1, Full or (2) anywhere", () => {
  const kit = uploadKit({ topic: SLUG, scenes: SCENES, durationSeconds: 180 });
  const all = `${JSON.stringify(kit)}\n${kitMarkdown(kit)}`;
  assert.doesNotMatch(all, /zupona|\bf1\b|\bfull\b|\(2\)|francis-dam/i);
  assert.ok(kit.titles.some((t) => /\bSt\. Francis Dam\b/.test(t) && /\b(?:Collapsed|Failed|Failure|Died)\b/.test(t)), kit.titles.join(" | "));
  assert.ok(kit.titles.every((t) => !/\bof 1928\?$/.test(t) || /Failure|Collapse/.test(t)), "no 'What Caused the St. Francis Dam of 1928?'");
  assert.ok(kit.tags.includes("st. francis dam"), kit.tags.join(", "));
  assert.ok(kit.tags.every((t) => !t.includes(",") && !/^\d+$/.test(t)), "a tag holds no comma and is never a bare year");
  assert.match(kit.pinnedComment, /in the St\. Francis Dam would you/);
  const typed = uploadKit({ topic: "St. Francis Dam", scenes: SCENES, durationSeconds: 180 });
  assert.deepEqual(kit.titles, typed.titles, "same titles as the typed name");
  assert.deepEqual(kit.thumbnails.map((t) => t.words), typed.thumbnails.map((t) => t.words));
});

test("a typed topic's kit is unchanged by the helper", () => {
  const narration = "On July 17, 1981, the Hyatt Regency walkways collapsed. 114 people died in the lobby. The design change doubled the load.";
  const scenes = [{ sc: "S1", start: 0, end: 30, narration }, { sc: "S2", start: 30, end: 60, narration: "The walkways had been changed during construction." }];
  const kit = uploadKit({ topic: "Hyatt Regency walkway collapse, Kansas City, 1981", scenes, durationSeconds: 60 });
  assert.ok(kit.tags.includes("hyatt regency walkway collapse") && kit.tags.includes("kansas city"), kit.tags.join(", "));
  assert.ok(kit.titles.every((t) => !/Kansas City, 1981/.test(t) || /^Kansas City, 1981:/.test(t)), kit.titles.join(" | "));
});

test("a topic typed in a hurry becomes the event's full name, only when the film names that event (31 Dec 2026)", () => {
  const hyatt = "On July 17, 1981, at the Hyatt Regency hotel in Kansas City, two walkways fell. The Hyatt Regency was new.";
  assert.equal(fullTopic("hyatt", hyatt), "Hyatt Regency Collapse, 1981");
  assert.equal(fullTopic("boston molasses", "The Boston Molasses Flood began at noon. In 2016 Harvard studied it."), "Boston Molasses Flood, 1919");
  assert.equal(fullTopic("i35w bridge collapse", "The bridge fell in Minneapolis."), "I-35W Bridge Collapse");
  assert.match(fullTopic("halifax", "The Halifax Explosion was the largest of its age. Before the Halifax explosion two ships met."), /^Halifax Explosion/);
  assert.equal(fullTopic("hyatt", "This film is about a bridge in Ohio."), "Hyatt", "a film that never names the event is not given its name");
  const full = "Hyatt Regency walkway collapse, Kansas City, 1981";
  assert.equal(fullTopic(full, hyatt), full, "a full name is never changed");
});

const scenesOf = (/** @type {string} */ text) => { let t = 0; return text.split(/(?<=[.!?])\s+/).map((narration, i) => { const start = t; t += narration.split(" ").length / 2.4; return { sc: `S${i}`, start, end: t, narration }; }); };

test("no title counts the wrong dead: not the fire's 80, not a decade (Johnstown and St. Francis, 31 Dec 2026)", () => {
  const flood = scenesOf("In May 1889 the South Fork Dam gave way above Johnstown. More than 2,200 people died in the Johnstown Flood. At the stone bridge the wreckage caught fire. Around 80 people are believed to have died in it. The Johnstown Flood is still remembered.");
  const a = uploadKit({ topic: "Johnstown", scenes: flood, durationSeconds: 60 });
  assert.ok(a.titles.length && a.titles.every((t) => !/\b80\b/.test(t)), a.titles.join(" | "));
  const dam = scenesOf("The St. Francis Dam collapsed in March 1928. At least 431 people died. The remains lay in the canyon until the 1950s, and people died there climbing them. The St. Francis Dam was never rebuilt.");
  const b = uploadKit({ topic: "St. Francis Dam", scenes: dam, durationSeconds: 60 });
  assert.ok(b.titles.length && b.titles.every((t) => !/1,?950/.test(t)), b.titles.join(" | "));
  assert.ok(b.titles.some((t) => /\b431\b/.test(t)), b.titles.join(" | "));
});

test("the event's year is the event's, not a study's, also when it is spoken in words", () => {
  const kit = uploadKit({ topic: "boston molasses", scenes: scenesOf("In January of nineteen nineteen a steel tank burst in Boston. The Boston Molasses Flood killed 21 people. The tank groaned each time it filled, and those warnings were ignored. In 2016 researchers at Harvard studied the flood."), durationSeconds: 60 });
  assert.ok(kit.titles.every((t) => !/2016/.test(t)), kit.titles.join(" | "));
  assert.ok(kit.titles.includes("The Ignored Warnings Before the Boston Molasses Flood"), kit.titles.join(" | "));
});

test("the story's own strongest fact leads, and a cause the film denies is none", () => {
  const kit = uploadKit({ topic: "hyatt", scenes: scenesOf("On July 17, 1981, two walkways fell at the Hyatt Regency in Kansas City. 114 people died. It was a small change in how a few steel rods were arranged. The Hyatt Regency reopened later."), durationSeconds: 60 });
  assert.ok(kit.titles.includes("The Small Change Behind the Hyatt Regency Collapse"), kit.titles.join(" | "));
  const rig = storyTitles({ topic: "Deepwater Horizon, 2010", narration: "The Deepwater Horizon exploded in April 2010. 11 people died. The report said the disaster was not caused by a single mistake.", claims: thumbClaims("The Deepwater Horizon exploded in April 2010. 11 people died. The report said the disaster was not caused by a single mistake.") });
  assert.ok(rig.every((t) => !/Single Mistake/.test(t.title)), rig.map((t) => t.title).join(" | "));
});
