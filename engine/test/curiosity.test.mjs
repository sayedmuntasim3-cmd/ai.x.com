import test from "node:test";
import assert from "node:assert/strict";
import { plantQuestions, filmLoops, timedSentences, CURIOSITY } from "../src/curiosity.mjs";

const scenes = [
  { sc: "SC0001", start: 0, end: 40, narration: "In 1928 a concrete dam held back a reservoir above a sleeping valley. The town trusted it completely." },
  { sc: "SC0002", start: 40, end: 120, narration: "Engineers watched the water rise all spring. The dam keeper had reported a new leak at the west side." },
  { sc: "SC0003", start: 120, end: 200, narration: "Just before midnight the dam gave way. A wall of water swept down the canyon." },
  { sc: "SC0004", start: 200, end: 300, narration: "At least 431 people died that night. The failure was traced to the rock under the west abutment, which softened when wet." },
  { sc: "SC0005", start: 300, end: 420, narration: "Since then, new rules require a geologist to sign off on every dam site in California. The ruins still stand." },
];

test("every planted question is asked before the sentence that answers it and paid by it", () => {
  const q = plantQuestions(scenes, { duration: 420 });
  assert.ok(q.length >= 3, `planted ${q.length}`);
  for (const l of q) {
    assert.ok(l.openedAt < l.paidAt);
    assert.ok(l.paidAt - l.openedAt >= Math.min(CURIOSITY.minLead, 0.6 * Math.min(CURIOSITY.lead, Math.max(15, 420 / 8))));
    assert.ok(/\?$/.test(l.question));
    assert.ok(timedSentences(scenes).some((s) => s.at === l.paidAt && s.text === l.answer.slice(0, s.text.length)));
  }
  assert.ok(q.some((l) => l.kind === "cause" && /traced to the rock/.test(l.answer)), "the cause is set up as a question");
});

test("one question is open at a time and no question card opens in the end-screen area", () => {
  const q = plantQuestions(scenes, { duration: 420 });
  for (let i = 1; i < q.length; i += 1) assert.ok(q[i].openedAt >= q[i - 1].paidAt, `${q[i].id} opens before ${q[i - 1].id} is paid`);
  assert.ok(q.every((l) => l.openedAt <= 420 - CURIOSITY.endScreenSeconds));
});

test("fewer questions held longer beat a new card every few seconds (each hand-over costs a whole window)", () => {
  // Answers at 20, 27, 34, 41, 48 s in a 70 s film: asking all five would hand over five times; the chosen chain
  // must keep a question open over more whole 5-second windows than the greedy one-per-answer chain did (4 of 14).
  const short = [
    { sc: "S1", start: 0, end: 20, narration: "A dam stood above the valley for years and years and years." },
    { sc: "S2", start: 20, end: 27, narration: "Workers warned about cracks." },
    { sc: "S3", start: 27, end: 34, narration: "Then it gave way at night." },
    { sc: "S4", start: 34, end: 41, narration: "At least 400 people died." },
    { sc: "S5", start: 41, end: 48, narration: "It failed because the rock was soft." },
    { sc: "S6", start: 48, end: 70, narration: "Investigators found the city responsible. The ruins remain." },
  ];
  const q = plantQuestions(short, { duration: 70 });
  const whole = q.reduce((n, l) => n + Math.max(0, Math.floor(l.paidAt / 5) - Math.ceil(l.openedAt / 5)), 0);
  assert.ok(q.length >= 1 && q.length < 5, `asked ${q.length}`);
  assert.ok(whole >= 7, `held ${whole} whole windows`);
});

test("a question the voice already asks is never covered by a planted one", () => {
  const withVoice = [...scenes];
  withVoice[1] = { ...scenes[1], narration: "But why did nobody stop it? The dam keeper had reported a new leak at the west side." };
  const loops = filmLoops(withVoice, { duration: 420 });
  const voice = loops.filter((l) => !/** @type {any} */ (l).planted);
  const planted = loops.filter((l) => /** @type {any} */ (l).planted);
  assert.ok(voice.length >= 1);
  for (const v of voice) for (const p of planted) {
    const vEnd = v.paidAt ?? v.openedAt + 120;
    assert.ok(p.openedAt >= vEnd || p.paidAt <= v.openedAt, `${p.id} overlaps the voice's ${v.id}`);
  }
});

test("a film with no answers gets no questions; planted:false keeps only the voice's", () => {
  assert.deepEqual(plantQuestions([{ sc: "A", start: 0, end: 60, narration: "Lighthouses guard the coast. Keepers climbed the steps each evening." }]), []);
  assert.ok(filmLoops(scenes, { duration: 420, planted: false }).every((l) => !/** @type {any} */ (l).planted));
});

test("sentence times come from the timed words when the scene has them", () => {
  const s = timedSentences([{ sc: "A", start: 10, end: 20, narration: "One two. Three four.", words: [{ text: "One", start: 10 }, { text: "two.", start: 11 }, { text: "Three", start: 15.5 }, { text: "four.", start: 16 }] }]);
  assert.deepEqual(s.map((x) => x.at), [10, 15.5]);
});

test("planted questions get a whoosh as they open and an impact where the film answers them", async () => {
  const { planRetentionBeats } = await import("../src/retention-planner.mjs");
  const shots = [{ scene: "SC1", start: 0, end: 60, shotType: "live-video" }];
  const loops = [{ planted: true, paid: true, openedAt: 10, paidAt: 30, question: "WHAT CAUSED IT?", answer: "The rock gave way." }];
  const r = planRetentionBeats({ shots, words: [], duration: 60, loops });
  const hits = r.edit.scenes.flatMap((e) => e.hits ?? []);
  assert.ok(hits.some((h) => h.at === 10 && h.sound === "whoosh"));
  assert.ok(hits.some((h) => h.at === 30 && h.sound === "impact"));
  const none = planRetentionBeats({ shots, words: [], duration: 60, loops: [{ ...loops[0], planted: false }] });
  assert.equal(none.edit.scenes.flatMap((e) => e.hits ?? []).length, 0);
});

test("cross-niche planted questions are supported by the actual answer, not a headcount, revenue or unrelated discovery", () => {
  const q = narration => plantQuestions([
    { sc:"Intro", start:0, end:60, narration:"The story begins here." },
    { sc:"Proof", start:60, end:90, narration },
  ], {duration:150});
  for (const line of [
    "Ten people visited the museum.",
    "Five workers crossed the road.",
    "The rainforest contains 3 million insects.",
    "The company reported revenue of 20 million dollars.",
    "The archaeologists lowered a camera.",
    "Scientists found a fossil.",
    "The fossil contained cracks.",
    "Three workers were not killed.",
    "The company might have spent 5 million dollars.",
  ]) {
    const loops = q(line);
    assert.ok(!loops.some(l => ["toll","cost","warning","blame"].includes(l.kind)), line);
  }
  assert.equal(q("Ten workers died.")[0]?.kind, "toll");
  assert.equal(q("The restoration cost 5 million dollars.")[0]?.kind, "cost");
  assert.equal(q("The biologist discovered a new species.")[0]?.kind, "found");
  assert.equal(q("Researchers discovered a new species.")[0]?.kind, "found");
  assert.equal(q("The creature survives by producing its own light.")[0]?.kind, "adaptation");
  assert.equal(q("The machine works by concentrating sunlight.")[0]?.kind, "mechanism");
  assert.equal(q("The forest adapted by growing deeper roots.")[0]?.kind, "adapted");
  assert.equal(q("The cave extends 20 kilometers.")[0]?.kind, "scale");
});
