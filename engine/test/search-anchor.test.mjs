import { test } from "node:test";
import assert from "node:assert/strict";
import { searchAnchor, anchored } from "../src/search-anchor.mjs";
import { wordsPlan } from "../src/voice-visuals.mjs";

test("search anchor: the topic's name, else its last seeable noun", () => {
  assert.equal(searchAnchor("Fresnel lens and the lighthouse"), "lighthouse");
  assert.equal(searchAnchor("Hyatt Regency walkway collapse"), "Hyatt Regency");
  assert.equal(searchAnchor("The Tacoma Narrows Bridge Collapse"), "Tacoma Narrows Bridge");
  assert.equal(searchAnchor("Hoover Dam: how it was built"), "Hoover Dam");
  assert.equal(searchAnchor("Ramesh Babu: from barber to Rolls-Royce"), "Rolls-Royce");
  assert.equal(searchAnchor(""), "");
  assert.equal(anchored("storm", "lighthouse"), "storm lighthouse");
  assert.equal(anchored("lighthouse keepers", "lighthouse"), "lighthouse keepers");
});

test("Dec 17 self-test: no bare common noun and no glued topic in a shot's searches", () => {
  const said = "Keepers lived lonely lives on rocks and islands, cleaning the glass, winding the clockwork that turned the light, and writing every storm into their logbooks.";
  let t = 0;
  const words = said.split(" ").map((text) => { const w = { text, start: t, end: t + 0.4 }; t = Math.round((t + 0.5) * 10) / 10; return w; });
  const p = wordsPlan({ id: 1, sc: "SC0007", start: 0, end: t, from: 0, to: words.length - 1, words, narration: said }, null, "Fresnel lens and the lighthouse");
  const queries = [...p.SRC.matchAll(/Q\d "([^"]+)"/g)].map((m) => m[1]);
  assert.ok(queries.length, p.SRC);
  assert.ok(queries.every((q) => /lighthouse/i.test(q)), p.SRC);
  assert.ok(queries.every((q) => !/and the/.test(q)), p.SRC);
  assert.ok(queries.some((q) => /^(clockwork|keepers|logbooks|islands|rocks|glass) lighthouse$/.test(q)), p.SRC);
});

test("live shot searches (Dec 17 self-test): no sentence-opening word as a name, no topic glued twice, moods keep the subject", async () => {
  const { writeQueries } = await import("../../render/asset-rank/rerank.mjs");
  const { subjectOf, namedQueries } = await import("../src/picture-ladder.mjs");
  const topic = "Fresnel lens and the lighthouse";
  const lines = ["Sailors far out at sea could see its glow at night.", "Later, a French physicist named Augustin Fresnel found a better way."];
  const shots = lines.map((l, i) => ({ id: `SC000${i + 3}-1`, heard: l, sentence: l }));
  const brain = { call: async () => ({ text: "SC0003-1 | night sea ; ship lights\nSC0004-1 | glass lens ; old lab" }) };
  const w = await writeQueries({ brain, shots, world: {}, topic });
  const subject = subjectOf(topic, lines.join(" "));
  const all = shots.flatMap((s) => namedQueries({ sentence: s.sentence, subject, queries: w.queries.get(s.id).queries, transcript: lines.join(" ") }).queries);
  assert.equal(all.some((q) => /sailors|later/i.test(q)), false, all.join(" | "));
  assert.equal(all.some((q) => /and the/i.test(q)), false, all.join(" | "));
  assert.ok(all.includes("night sea lighthouse"), all.join(" | "));
  assert.ok(all.some((q) => /augustin fresnel/i.test(q)), all.join(" | "));
});

test("a phrase subject asks stock pictures for its noun only; a proper name stays whole", async () => {
  const { namedQueries } = await import("../src/picture-ladder.mjs");
  assert.deepEqual(namedQueries({ sentence: "Sailors could see its glow at night.", subject: "Fresnel lens lighthouse", queries: ["night sea"], transcript: "Sailors could see its glow at night." }).names, ["lighthouse"]);
  assert.deepEqual(namedQueries({ sentence: "The rocket lifted off.", subject: "Apollo 11", queries: [] }).names[0], "Apollo 11");
});
