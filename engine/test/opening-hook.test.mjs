import assert from "node:assert/strict";
import { test } from "node:test";
import { OPENING, openingRulesOfSentences, checkOpening, suggestOpening } from "../src/opening-hook.mjs";

test("checkOpening: strong opening passes", () => {
  const shots = [{ id: "SC1-1", type: "title", subject: "The well that failed", start: 0, end: 3, sound: "boom" }];
  const scenes = [{ sc: "SC1", start: 0, end: 5, narration: "At 9:49 PM, the rig exploded. 11 men died." }];
  const r = checkOpening({ shots, scenes });
  assert.equal(r.ok, true);
  assert.equal(r.visualBeat, true);
  assert.equal(r.hasEvent, true);
});

test("checkOpening: no shots fails", () => {
  const r = checkOpening({ shots: [], scenes: [] });
  assert.equal(r.ok, false);
  assert.ok(r.problems.some((p) => /no shots/i.test(p)));
});

test("checkOpening: late first shot fails", () => {
  const shots = [{ id: "SC1-1", type: "photo-2.5D", subject: "rig", start: 2, end: 5 }];
  const scenes = [{ sc: "SC1", start: 0, end: 5, narration: "The rig was tall." }];
  const r = checkOpening({ shots, scenes });
  assert.equal(r.ok, false);
  assert.ok(r.problems.some((p) => /starts at/i.test(p)));
});

test("checkOpening: weak visual type fails", () => {
  const shots = [{ id: "SC1-1", type: "diagram", subject: "well", start: 0, end: 3 }];
  const scenes = [{ sc: "SC1", start: 0, end: 5, narration: "The well was deep." }];
  const r = checkOpening({ shots, scenes });
  assert.equal(r.visualBeat, false);
});

test("checkOpening: no event fails", () => {
  const shots = [{ id: "SC1-1", type: "title", subject: "Hello", start: 0, end: 3, sound: "boom" }];
  const scenes = [{ sc: "SC1", start: 0, end: 5, narration: "Welcome to this film." }];
  const r = checkOpening({ shots, scenes });
  assert.equal(r.hasEvent, false);
});

test("suggestOpening: already strong", () => {
  const shots = [{ id: "SC1-1", type: "title", start: 0, end: 3 }];
  const r = suggestOpening({ shots });
  assert.ok(r.suggestion.includes("already strong"));
});

test("suggestOpening: no strong shot", () => {
  const shots = [{ id: "SC1-1", type: "diagram", start: 5, end: 8 }];
  const r = suggestOpening({ shots });
  assert.ok(r.suggestion.includes("no strong shot"));
});

test("checkOpening: empty inputs", () => {
  const r = checkOpening({});
  assert.equal(r.ok, false);
  assert.equal(r.firstShot, null);
});
test("a number or disaster is not required for a non-disaster opening", () => {
  const shots = [{ id:"A",type:"live-video",start:0,end:3 }];
  for (const narration of [
    "How do fish survive in eternal darkness?",
    "The researchers discovered a new species.",
    "The city grew from a remote settlement.",
    "The rock looks ordinary, but it holds a surprising record.",
  ]) {
    const r = checkOpening({ shots, scenes:[{start:0,end:5,narration}] });
    assert.equal(r.hasEvent,true,narration);
    assert.equal(r.hasSound,true);
  }
  for (const narration of ["In 2025.","Welcome to this documentary.","Did you know?"]) {
    assert.equal(checkOpening({shots,scenes:[{start:0,end:5,narration}]}).hasEvent,false,narration);
  }
});

test("a title card or empty scene is not evidence of sound", () => {
  const shots = [{id:"T",type:"title",start:0,end:3}];
  assert.equal(checkOpening({shots,scenes:[]}).hasSound,false);
  assert.equal(checkOpening({shots,scenes:[{start:0,end:4,narration:""}]}).hasSound,false);
  assert.equal(checkOpening({shots,scenes:[{start:0,end:4,narration:"A fish survived.",words:[{start:2}]}]}).hasSound,false);
});

test("openingRulesOfSentences: a question by 20 s, a named person by 60 s, no lecture over 15 s in the first two minutes", () => {
  const good = openingRulesOfSentences([
    { at: 0, end: 4, text: "The warning arrived one day late." },
    { at: 4, end: 8, text: "On June 5, 1976, the dam failed." },
    { at: 8, end: 12, text: "Robert Curry saw the crack that morning." },
  ]);
  assert.ok(good.questionAt === null || good.questionAt <= OPENING.questionBy);
  assert.equal(good.personAt, 8);
  assert.ok(good.lecture.seconds <= OPENING.lectureMax);

  const bad = openingRulesOfSentences([
    { at: 0, end: 8, text: "The plan was signed in April." },
    { at: 8, end: 16, text: "The fill was packed in layers." },
    { at: 16, end: 24, text: "The layers were rolled flat." },
    { at: 24, end: 28, text: "Who was watching?" },
  ]);
  assert.equal(bad.questionAt, 24);
  assert.ok(bad.questionAt > OPENING.questionBy);
  assert.equal(bad.lecture.seconds, 24);
  assert.ok(bad.lecture.seconds > OPENING.lectureMax);
  assert.equal(bad.personAt, null);
});

test("opening named person must not be the venue or building in a disaster introduction", () => {
  const r = openingRulesOfSentences([
    { at: 0, end: 6.25, text: "Two walkways fell onto a crowded dance floor at the Hyatt Regency in Kansas City." },
    { at: 6.25, end: 12, text: "The hotel was barely a year old." },
    { at: 12, end: 18, text: "How did the connection fail?" },
    { at: 26.67, end: 31, text: "Project engineer Daniel Duncan had seen the drawings." },
  ]);
  assert.equal(r.personAt, 26.67);
  const onlyVenue = openingRulesOfSentences([
    { at: 0, end: 8, text: "The team met at the Crown Center in Kansas City." },
  ]);
  assert.equal(onlyVenue.personAt, null);
});
