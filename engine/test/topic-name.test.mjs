import { test } from "node:test";
import assert from "node:assert/strict";
import { cleanTopic, fileLikeTopic, topicName } from "../src/topic-name.mjs";
import { cleanTopic as kitCleanTopic, kitMarkdown, uploadKit } from "../src/upload-kit.mjs";
import { eventName, eventTruth, storyTitles } from "../src/story-packaging.mjs";
import { plateSubject } from "../src/cold-open.mjs";
import { subjectOf } from "../src/picture-ladder.mjs";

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
