import assert from "node:assert/strict";
import { test } from "node:test";
import { keepNamesTrue, peopleNamed, quietRank, recordNames, sentencesOf, showingsOf, showsPeople } from "../src/named-people.mjs";
import { namedCheck, peopleCheck, peopleEyes } from "../../render/last-look.mjs";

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

const reply = (/** @type {string} */ token, /** @type {number} */ p) => ({ choices: [{ message: { content: "a woman" }, logprobs: { content: [{ top_logprobs: [{ token, logprob: Math.log(p) }, { token: token === "Yes" ? "No" : "Yes", logprob: Math.log(1 - p) }] }] } }] });
/** A server that says yes about every picture, and notes who was asked. @param {string[]} asked */
const server = (asked) => /** @type {any} */ (async (/** @type {string} */ url) => { asked.push(new URL(url).port); return { ok: true, json: async () => reply("Yes", 0.99) }; });
const PIXEL = "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==";
const film = () => ({ captions, video: [{ id: "S1", type: "clip", start: 4, end: 8, url: "https://x.test/a.jpg", sourceTitle: "RA overflight" }] });
/** @param {Record<string, string>} env @param {string[]} asked @param {string[]} said */
async function check(env, asked, said) {
  const log = console.log;
  console.log = (/** @type {any} */ m) => said.push(String(m));
  try { return await namedCheck(film(), { eyes: peopleEyes(env, server(asked), async (url) => url), frame: async () => PIXEL, bank: [] }); } finally { console.log = log; }
}

test("the 2B eyes answer when they are there", async () => {
  /** @type {string[]} */ const asked = [], said = [];
  await check({ ZUPONA_OWN_VISION_URL: "http://127.0.0.1:8091/v1", ZUPONA_JUDGE_SEE_URL: "http://127.0.0.1:8095/v1" }, asked, said);
  assert.ok(asked.length && asked.every((p) => p === "8091"), asked.join());
  assert.match(said.join("\n"), /our own 2B eyes\): 1 shot\(s\) under a name, 1 picture\(s\) looked at, 1 showed a person/);
});

test("without them the picture judge answers", async () => {
  /** @type {string[]} */ const asked = [], said = [];
  await check({ ZUPONA_JUDGE_SEE_URL: "http://127.0.0.1:8095/v1" }, asked, said);
  assert.deepEqual(asked, ["8095"]);
  assert.match(said.join("\n"), /picture judge \(Gemma 4\)\): 1 shot.*1 showed a person/);
});

test("with neither, the job says how many shots nobody looked at", async () => {
  /** @type {string[]} */ const asked = [], said = [];
  assert.deepEqual(await check({}, asked, said), []);
  assert.equal(asked.length, 0);
  assert.match(said.join("\n"), /^::warning::Named people: 1 shot\(s\) .* not looked at/);
});

test("another first name before the surname is another person", () => {
  const who = ["Mike Williams"];
  assert.equal(recordNames({ sourceTitle: "Astronauts Mike Barratt, Butch Wilmore, and Suni Williams" }, who), false);
  for (const title of ["Mike Williams testifies", "Technician Williams", "Williams at the hearing"]) assert.equal(recordNames({ sourceTitle: title }, who), true, title);
  assert.equal(recordNames({ sourceTitle: "President Barack Obama speaks" }, ["President Obama"]), true);
});

test("an office-holder's picture leaves a line that does not speak of them", () => {
  const captions = (t) => [{ words: t.split(" ").map((w, i) => ({ text: w, start: i * 0.4, end: i * 0.4 + 0.4 })) }];
  const bank = [{ url: "o.jpg", title: "P050210PS-0167", caption: "President Barack Obama listens during a briefing." }, { url: "s.jpg", title: "Sunset over calm water", caption: "" }];
  const run = (line) => {
    const video = [{ id: "a", type: "clip", url: "o.jpg", sourceTitle: "P050210PS-0167", start: 0, end: 2 }];
    keepNamesTrue(video, { captions: captions(line), bank, put: (v, e) => { v.url = e.url; v.sourceTitle = e.title; } });
    return video[0].url;
  };
  assert.equal(run("What failed was the willingness to believe them."), "s.jpg");
  assert.equal(run("The President came to the coast that week."), "o.jpg");
  assert.equal(run("Obama came to the coast that week."), "o.jpg");
});

test("a bank with few quiet pictures: none past the limit while the neighbour can stay on", () => {
  const who = say(["Jason Anderson said no.", "Anderson said it again.", "Anderson told him once more."]);
  const entry = (/** @type {string} */ id, /** @type {string} */ title, /** @type {object} */ more = {}) => ({ url: `https://x.test/${id}.jpg`, title, caption: "", ...more });
  // A hand-picked full-size photograph the bank marks as a small document is still a photograph; a small one is not.
  assert.ok(quietRank(entry("fire", "Fire boats and the burning drilling rig", { document: true, width: 1920 })) >= 0);
  assert.equal(quietRank(entry("small", "A drilling platform", { document: true, width: 640 })), -1);
  assert.equal(quietRank(entry("tanks", "Tanks help oil and water separate")), -1, "people at work, though the title says none");
  assert.ok(showsPeople(entry("medics", "Medics run to the helicopter")));
  const bank = [entry("rig", "A drilling platform"), entry("sea", "Calm sea")];
  const others = (/** @type {number} */ n, /** @type {number} */ from) => Array.from({ length: n }, (_, i) => [{ id: `O${i}`, type: "clip", start: from + i * 100, end: from + i * 100 + 3, url: bank[0].url, sourceTitle: bank[0].title }, { id: `C${i}`, type: "card", start: from + i * 100 + 3, end: from + i * 100 + 6 }]).flat();
  const shot = (/** @type {number} */ n) => ({ id: `S${n}`, type: "clip", start: n * 4, end: n * 4 + 4, url: `https://x.test/own${n}.jpg`, sourceTitle: "ASPECT team members" });
  // Both quiet pictures are on screen already: the rig five times, the sea once.
  const video = [shot(0), shot(1), ...others(5, 100), { id: "Z", type: "clip", start: 900, end: 903, url: bank[1].url, sourceTitle: bank[1].title }];
  keepNamesTrue(video, { captions: who, bank, put: (v, e) => { v.url = e.url; v.sourceTitle = e.title; } });
  assert.deepEqual([video[0].url, video[1].url], [bank[1].url, bank[1].url], "one takes the sea, the next holds it");
  assert.equal(showingsOf(video, bank[0].url), 5, "no sixth showing");
});
