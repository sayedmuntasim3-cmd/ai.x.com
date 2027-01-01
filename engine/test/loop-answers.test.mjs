import assert from "node:assert/strict";
import test from "node:test";
import { filmLoops } from "../src/curiosity.mjs";
import { answerLoops } from "../src/loop-answers.mjs";
import { identifyLoops } from "../src/open-loops.mjs";

const T = ["So how did a dam built by the state end up as a lake for millionaires?", "Canals run dry in summer.", "Work began around eighteen forty.", "Reilly bought the property.",
  "The South Fork Fishing and Hunting Club was chartered in Pittsburgh.", "Would the dam have failed anyway?", "The town flooded often."];
const scenes = T.map((narration, i) => ({ sc: `S${i + 1}`, start: i * 10, end: i * 10 + 9, narration }));
const reply = (/** @type {any[]} */ answers) => async () => `Here: ${JSON.stringify({ answers })}`;

test("a question answered in plain narrative gains the time of the line that answers it", async () => {
  const loops = identifyLoops(scenes);
  assert.ok(loops.length >= 2 && loops.every((l) => !l.paid), "the ledger alone proves none of them");
  const r = await answerLoops(loops, scenes, reply([{ question: 1, answer: 5 }, { question: 6, answer: 0 }]));
  assert.equal(r.found, 1);
  assert.deepEqual([r.loops[0].paid, r.loops[0].paidAt, r.loops[0].paidIn], [true, 40, "S5"]);
  assert.equal(r.loops[1].paid, false, "0 is no answer");
});

test("an impossible reply changes nothing: an earlier line, a question, a line that is not there, no JSON", async () => {
  const loops = identifyLoops(scenes);
  for (const a of [reply([{ question: 6, answer: 2 }]), reply([{ question: 1, answer: 6 }]), reply([{ question: 1, answer: 99 }]), async () => "I cannot", async () => "{broken"]) {
    const r = await answerLoops(loops, scenes, a);
    assert.equal(r.found, 0);
    assert.deepEqual(r.loops, loops);
  }
});

test("filmLoops takes the answered questions and plants none over them", async () => {
  const { loops } = await answerLoops(identifyLoops(scenes), scenes, reply([{ question: 1, answer: 5 }]));
  const all = filmLoops(scenes, { duration: 70, voice: loops });
  assert.equal(all.find((l) => l.id === "L01")?.paidAt, 40);
  assert.ok(all.filter((l) => /** @type {any} */ (l).planted).every((p) => p.openedAt >= 40));
});
