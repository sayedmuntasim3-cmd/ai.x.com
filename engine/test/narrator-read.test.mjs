import { test } from "node:test";
import assert from "node:assert/strict";
import { DOCUMENTARY_READ, DELIVERY_PRESETS, carriesEmphasis, clausePause, planNarration, splitClauses } from "../src/narrator.mjs";

test("clauses split at a comma, a colon and a dash, and join back to the sentence exactly", () => {
  const text = "It was 7:14 when the dam failed, and nobody called the valley: not one phone.";
  const parts = splitClauses(text);
  assert.deepEqual(parts.map((p) => p.trim()), ["It was 7:14 when the dam failed,", "and nobody called the valley:", "not one phone."]);
  assert.equal(parts.join(""), text);
});

test("a decimal, a thousands comma and a clock time are one figure, never a breath", () => {
  assert.deepEqual(splitClauses("The crack was 3.5 meters long.").map((p) => p.trim()), ["The crack was 3.5 meters long."]);
  assert.deepEqual(splitClauses("It cost 1,200 dollars in 1979.").map((p) => p.trim()), ["It cost 1,200 dollars in 1979."]);
  assert.deepEqual(splitClauses("At 7:14 the alarm rang.").map((p) => p.trim()), ["At 7:14 the alarm rang."]);
});

test("a fragment under three words is not its own clause", () => {
  assert.deepEqual(splitClauses("Yes, and then the wall moved.").map((p) => p.trim()), ["Yes, and then the wall moved."]);
});

test("a comma is a short breath, a colon a beat longer, a dash the read's own beat", () => {
  assert.equal(clausePause("and then,"), DOCUMENTARY_READ.commaPause);
  assert.equal(clausePause("one thing:"), DOCUMENTARY_READ.strongPause);
  assert.equal(clausePause("the truth —"), DOCUMENTARY_READ.dashPause);
  assert.ok(DOCUMENTARY_READ.commaPause < DOCUMENTARY_READ.dashPause);
  assert.ok(DOCUMENTARY_READ.dashPause < DOCUMENTARY_READ.chapterPause);
});

test("a clause with a figure, a price, a share or a name inside it carries the emphasis", () => {
  assert.equal(carriesEmphasis("four thousand tons,"), true);
  assert.equal(carriesEmphasis("$3.5 million,"), true);
  assert.equal(carriesEmphasis("twelve percent,"), true);
  assert.equal(carriesEmphasis("the Bureau of Reclamation"), true);
  assert.equal(carriesEmphasis("and then the wall moved"), false);
  assert.equal(carriesEmphasis("It was a quiet morning"), false);
});

test("the plan carries the read: clause pauses inside a sentence, the preset's pause at its end, a slower emphasised clause", () => {
  const p = DELIVERY_PRESETS.cinematic;
  const plan = planNarration({ lines: [{ scene: "SC0001", text: "The dam held for 61 years, and then it did not. A 4 millimeter crack was all it took." }], preset: p });
  const s = plan.jobs[0].sentences[0];
  assert.equal(s.clauses.length, 2);
  assert.equal(s.clauses[0].pauseAfter, DOCUMENTARY_READ.commaPause + DOCUMENTARY_READ.emphasisPause); // "61" is a figure
  assert.equal(s.pauseAfter, p.sentencePause);
  const emphasised = s.clauses.find((c) => c.emphasis);
  assert.ok(emphasised && emphasised.speed < p.speed);
  assert.equal(plan.jobs[0].sentences[1].clauses[0].emphasis, true);
  assert.equal(plan.jobs[0].sentences.map((x) => x.text).join(""), "The dam held for 61 years, and then it did not. A 4 millimeter crack was all it took.");
});

test("the last scene of a chapter ends with the 1.2 s chapter turn, not a sentence pause", () => {
  const p = DELIVERY_PRESETS.cinematic;
  const plan = planNarration({ lines: [{ scene: "SC0007", text: "That was the first warning." }, { scene: "SC0008", text: "The second came too late." }], preset: p, chapterStarts: ["SC0007"] });
  assert.equal(plan.jobs[0].sentences[0].pauseAfter, DOCUMENTARY_READ.chapterPause);
  assert.equal(plan.jobs[1].sentences[0].pauseAfter, p.endPause);
  assert.equal(DOCUMENTARY_READ.chapterPause, 1.2);
});
