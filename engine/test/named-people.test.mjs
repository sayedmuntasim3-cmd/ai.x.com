import assert from "node:assert/strict";
import { test } from "node:test";
import { keepNamesTrue, peopleNamed, quietRank, sentencesOf, showsPeople } from "../src/named-people.mjs";
import { peopleCheck } from "../../render/last-look.mjs";

const say = (/** @type {string[]} */ lines) => lines.map((text, i) => ({ text, start: i * 4, end: i * 4 + 4 }));
const captions = say([
  "A tool pusher named Jason Anderson told the man on the floor to eat.",
  "Anderson told him not to worry.",
  "Eleven men were missing.",
  "Jason Anderson, Dale Burkeen, Donald Clark and Adam Weise.",
  "They were never found near the Teton Dam in South Korea.",
  "He swam for the Damon Bankston and climbed onto the Bankston.",
]);

test("people are found by name, ships and places are not", () => {
  const p = peopleNamed(sentencesOf(captions));
  assert.ok(p.people.includes("Jason Anderson") && p.people.includes("Adam Weise"));
  assert.ok(!p.people.some((n) => /Bankston|Teton|Korea/.test(n)), p.people.join());
  assert.deepEqual(p.named[1], ["Jason Anderson"], "the surname alone is him");
  assert.equal(p.roll[3], true, "three or more names beside the missing");
});

test("no picture of other people stands under a name; the dead get a quiet one", () => {
  const entry = (/** @type {string} */ id, /** @type {string} */ title) => ({ url: `https://x.test/${id}.jpg`, title, caption: "", sourcePageUrl: `https://x.test/${id}`, creator: "NOAA" });
  const bank = [entry("rig", "A drilling platform at sunset"), entry("sea", "Calm sea"), entry("crew", "Crew members on deck"), entry("sat", "TerraSAR-X image of the sea")];
  const shot = (/** @type {number} */ n, /** @type {string} */ title) => ({ id: `S${n}`, type: "clip", start: n * 4, end: n * 4 + 4, url: `https://x.test/own${n}.jpg`, sourceTitle: title });
  const video = [shot(0, "Jason Anderson at work"), shot(1, "Sam Gibbs, John Schmerfeld and others"), shot(2, "ASPECT team members"), shot(3, "Jason Anderson and Sam Gibbs, John Schmerfeld")];
  const r = keepNamesTrue(video, { captions, bank, put: (v, e) => { v.url = e.url; v.sourceTitle = e.title; } });
  assert.equal(video[0].sourceTitle, "Jason Anderson at work", "the record names him");
  assert.equal(video[2].sourceTitle, "ASPECT team members", "no name is spoken there");
  for (const i of [1, 3]) assert.ok(!showsPeople(video[i]) && quietRank(video[i]) >= 0, video[i].sourceTitle);
  assert.equal(r.changed.length, 2);
  assert.equal(r.rollShots, 1);
  assert.equal(keepNamesTrue(video, { captions, bank, put: () => assert.fail("a second pass changes nothing") }).changed.length, 0);
});

test("the eyes catch a person the record does not mention", async () => {
  const timeline = { captions, video: [{ id: "S1", type: "clip", start: 4, end: 8, url: "https://x.test/overflight.jpg", sourceTitle: "RA overflight" }] };
  const bank = [{ url: "https://x.test/also.jpg", title: "Calm sea one", caption: "" }, { url: "https://x.test/sea.jpg", title: "Calm sea two", caption: "" }];
  const r = await peopleCheck(timeline, { bank, frame: async (v) => v.url, look: async (_q, url) => (/sea\.jpg/.test(url) ? "No, water" : "Yes, a woman") });
  assert.equal(timeline.video[0].url, "https://x.test/sea.jpg");
  assert.equal(r.stats.changed, 1);
  assert.equal(r.swaps[0].from, "https://x.test/overflight.jpg");
});
