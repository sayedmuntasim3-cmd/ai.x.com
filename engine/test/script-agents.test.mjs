import assert from "node:assert/strict";
import { test } from "node:test";
import { researchFreshness, researchGeography, researchPeerReview, runScriptAgents, storyExposition } from "../src/script-agents.mjs";
import { crewMarkdown, packagingPack, runVoiceCrew } from "../src/voice-crew.mjs";

const L = (/** @type {string} */ sc, /** @type {string} */ narration, start = 0) => ({ sc, narration, start, end: start + 10 });

test("freshness: a claim true only today needs a year; a dated one passes", () => {
  const now = new Date("2026-11-28T00:00:00Z");
  assert.equal(researchFreshness([L("SC1", "It is currently the tallest dam in the world.")], { now }).length, 1);
  assert.equal(researchFreshness([L("SC1", "As of 2026 it is currently the tallest dam in the world.")], { now }).length, 0);
  assert.equal(researchFreshness([L("SC1", "The dam was finished in 1936.")], { now }).length, 0);
});

test("geography: a place in the wrong state is found with its scene; a right one is confirmed", () => {
  const r = researchGeography([L("SC1", "The launch left Cape Canaveral, Texas at dawn."), L("SC2", "Mission control sat in Houston, Texas and watched.")]);
  assert.equal(r.findings.length, 1);
  assert.equal(r.findings[0].scene, "SC1");
  assert.equal(r.verified, 1);
});

test("peer review: a study with no named source is found; one with a source is not", () => {
  assert.equal(researchPeerReview([L("SC1", "Scientists found that the steel fatigued early.")]).length, 1);
  assert.equal(researchPeerReview([L("SC1", "Scientists at NASA found that the steel fatigued early.")]).length, 0);
});

test("exposition: long sentences, number piles and unexplained acronyms", () => {
  const f = storyExposition([L("SC1", "The XQZ unit failed. " + "word ".repeat(45).trim() + "."), L("SC2", "It had 1, 2, 3, 4, 5 parts.")]);
  assert.deepEqual(f.map((x) => x.code).sort(), ["number-pile", "sentence-too-long", "unexplained-acronym"]);
  assert.equal(storyExposition([L("SC1", "NASA and the FBI watched.")]).length, 0);
});

test("packaging: a title, chapters from the structure and the YouTube rules", () => {
  const scenes = [L("SC1", "Apollo 11 left the pad on July 16, 1969. It carried three men.", 0), L("SC2", "Four days later they landed.", 100)];
  const structure = { entities: [{ name: "Apollo 11" }], topicWords: [{ word: "moon" }], sections: [{ start: 0, opening: "Apollo 11 left the pad." }, { start: 40, opening: "The long coast." }, { start: 100, opening: "They landed." }, { start: 104, opening: "Too close." }] };
  const p = packagingPack({ topic: "Apollo 11", scenes, structure, durationSeconds: 200 });
  assert.equal(p.title, "Apollo 11");
  assert.deepEqual(p.chapters.map((c) => c.stamp), ["0:00", "0:40", "1:40"]);
  assert.match(p.description, /Chapters\n0:00 /);
  assert.equal(packagingPack({ topic: "X", scenes, structure: { sections: [{ start: 0, opening: "a" }] } }).chapters.length, 0, "under three chapters: none listed");
});

test("the crew report says which agents ran and what each found", async () => {
  const scenes = [L("SC1", "Cape Canaveral, Texas. It is currently the largest rocket.", 0)];
  const crew = await runVoiceCrew({ scenes, structure: { sections: [], entities: [] }, shots: [], topic: "Test", brain: null });
  const ids = crew.agents.map((a) => a.role);
  for (const id of ["research-freshness", "research-geography", "research-peer-review", "story-exposition", "audience-title", "audience-metadata", "audience-panel-review"]) assert.ok(ids.includes(id), id);
  assert.equal(crew.agents.find((a) => a.role === "audience-panel-review").ran, false, "no free brain, no panel, said plainly");
  assert.match(crewMarkdown(crew), /research-geography \| yes \| FAIL/);
  assert.equal(runScriptAgents(scenes).results.length, 6);
});

test("the viewer panel runs on a free brain and is reported, not applied", async () => {
  const brain = { call: async () => ({ text: '```json\n{"stayScore": 4, "why": "slow start", "leaves": [{"viewer": "the 19-year-old", "scene": "SC1", "reason": "no hook"}], "kept": ["the number"]}\n```' }) };
  const crew = await runVoiceCrew({ scenes: [L("SC1", "Hello there.", 0)], structure: { sections: [], entities: [] }, shots: [], topic: "T", brain });
  const p = crew.agents.find((a) => a.role === "audience-panel-review");
  assert.equal(p.ran, true);
  assert.equal(p.pass, false);
  assert.equal(p.found, 1);
});

test("missingCues: a designed moment with no sound gets a cue in the nearest gap between words, never inside a word", async () => {
  const { missingCues, settleSound } = await import("../src/timeline.mjs");
  const words = [];
  for (let t = 0; t < 30; t += 1.5) words.push({ text: t === 0 ? "w." : "w", start: t, end: t + 0.4 });
  const video = [{ start: 0, end: 10, type: "clip" }, { start: 10, end: 20, type: "card", kinetic: true, scene: "SC2" }];
  const cues = missingCues([], words, video);
  assert.equal(cues.length, 1);
  assert.ok(Math.abs(cues[0].start - 10) <= 1.5);
  assert.ok(!words.some((w) => w.start < cues[0].end && w.end > cues[0].start - 0.05), "in a gap, not on a word");
  assert.equal(missingCues([{ token: "AUTO-IMPACT", kind: "hit", scene: "", start: 10.5, end: 11.6 }], words, video).length, 0, "already covered");
  assert.equal(settleSound([], words, video).clear.sounds.length, 1);
});


test("quality-hallucination: a date and a counted thing are not bare numbers; a lone figure still is", async () => {
  const { qualityHallucination } = await import("../src/script-agents.mjs");
  const line = (narration) => [{ sc: "SC0001", narration }];
  assert.deepEqual(qualityHallucination(line("On July 17, 1981, the walkways fell.")), []);
  assert.deepEqual(qualityHallucination(line("Within minutes, 114 people were dead.")), []);
  assert.equal(qualityHallucination(line("The final count was 114.")).length, 1);
  assert.deepEqual(qualityHallucination(line("6 of them drowned.")), []);
  assert.equal(qualityHallucination(line("The pump lost 6 of it.")).length, 1);
});

import { runScriptAgents as runW5 } from "../src/script-agents.mjs";
import { safetyAdvice as safetyW5 } from "../src/film-safety.mjs";
test("W5 round 2: clock times, past-tense 'still' and attributed figures are not findings; a present-tense 'Today' still is", () => {
  const L = (sc, narration) => ({ sc, narration });
  const lines = [
    L("a", "By about 8 o 'clock that night, the reservoir was empty."), L("b", "At 11.55 in the morning, the crest sagged."),
    L("c", "Between 930 and 10, a wet spot appeared."), L("d", "At about 10.30, the bulldozer began to slide."),
    L("e", "Other accounts say 16,000."), L("f", "More than two-thirds of the dam was still standing."),
    L("g", "Today, a new reservoir is raised in careful steps."), L("h", "The pump moved 5 and then stopped."),
  ];
  const r = runW5(lines, { now: new Date("2026-12-18") });
  const found = r.results.flatMap((x) => x.findings.map((f) => `${f.role}:${f.scene}`));
  assert.deepEqual(found.filter((f) => /hallucination|freshness/.test(f)).sort(), ["quality-hallucination:h", "research-freshness:g"]);
});
test("W5 round 2: a question or a 'will not' hypothetical with a superlative is not an absolute claim; a plain one is", () => {
  const f = (t) => safetyW5([{ sc: "s", start: 0, narration: t }], {}).findings.filter((x) => x.code === "absolute-claim").length;
  assert.equal(f("So how did the best dam engineers in America build a dam that failed?"), 0);
  assert.equal(f("The best core in the world will not save it."), 0);
  assert.equal(f("It was the biggest dam in the world."), 1);
});

test("31 Dec 2026 checker errors: a spoken year dates a claim, a rule and a chapter preview are not freshness claims, 'proved' + a quality cites no one, a split toll is one counted number; real ones still caught", async () => {
  const { qualityHallucination, researchFreshness, researchPeerReview, yearsIn } = await import("../src/script-agents.mjs");
  const now = new Date("2026-12-31T00:00:00Z");
  const fresh = (/** @type {string} */ t) => researchFreshness([L("SC1", t)], { now }).length;
  // Checker errors (Key Bridge, Challenger films):
  assert.equal(fresh("Today, we look back at that night with the clarity of a report released in November of twenty-twenty-five."), 0);
  assert.equal(fresh("Today the report from two thousand twenty-five still guides inspectors."), 0);
  assert.equal(fresh("If the first door fails, the second door still stands."), 0);
  assert.equal(fresh("The next chapter will examine how those reforms were put into practice, and what they mean today."), 0);
  assert.deepEqual(yearsIn("released in November of twenty-twenty-five").filter((y) => y === 2025), [2025]);
  // Real ones stay findings:
  assert.equal(fresh("Today, we look back at that night with the clarity of a report released in nineteen eighty-six."), 1);
  assert.equal(fresh("If you go there today, the wall still stands."), 1);
  assert.equal(fresh("Today, NASA still uses the same seals."), 1);
  assert.equal(fresh("The site of the dam is now part of the Johnstown Flood National Memorial, established in 1964."), 1);
  assert.equal(fresh("Today, you can still stand in the gap where the center gave way."), 1);
  assert.equal(fresh("Today the bridge carries 30,000 cars a day."), 1);

  const peer = (/** @type {string} */ t) => researchPeerReview([L("SC1", t)]).length;
  assert.equal(peer("The decision to proceed with launch, despite the temperature and the engineers’ warnings, proved catastrophic."), 0);
  assert.equal(peer("Engineers said the beam proved weak."), 1);
  assert.equal(peer("Engineers proved that the beam was weak."), 1);
  assert.equal(peer("Engineers later estimated that the entire lake emptied in about 40 minutes."), 1);

  const bare = (/** @type {string} */ t) => qualityHallucination([L("SC1", t)]).length;
  assert.equal(bare("When the water went down, 2,200 and nine people were counted dead."), 0);
  assert.equal(bare("The final count was 2,200 and nine."), 1);
  assert.equal(bare("The final count was 114."), 1);
});
