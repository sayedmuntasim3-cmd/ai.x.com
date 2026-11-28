import assert from "node:assert/strict";
import { test } from "node:test";
import { alignCounts, benchTable, editDistance, wordErrorRate } from "./stt/wer.mjs";
import { chooseModel } from "./stt/bench.mjs";

test("the word error rate counts a missing, an extra and a wrong word once each", () => {
  // The real caption bug: "will the machine hold together" was written "with the machine hold together".
  const score = wordErrorRate("will the machine hold together", "with the machine hold together");
  assert.equal(score.words, 5);
  assert.equal(score.errors, 1, "'will' was heard as 'with': one wrong word");
  assert.equal(score.wer, 0.2);
  // A dropped word and a handed-in word each count once too.
  assert.equal(wordErrorRate("will the machine hold together", "the machine hold together").errors, 1);
  assert.equal(wordErrorRate("the deck fell", "then the deck fell").errors, 1);
  assert.equal(wordErrorRate("the deck fell", "the deck fell").wer, 0);
});

test("punctuation, case and thousands separators are not errors", () => {
  assert.equal(wordErrorRate("400,000 people crossed it.", "400,000 people crossed it").wer, 0);
  assert.equal(wordErrorRate("The bridge fell.", "the bridge fell").wer, 0);
});

test("the edit distance splits into substitutions, deletions and insertions", () => {
  assert.equal(editDistance(["a", "b", "c"], ["a", "x", "c"]), 1);
  const counts = alignCounts(["the", "deck", "fell"], ["deck", "fell", "fast"]);
  assert.equal(counts.substitutions + counts.deletions + counts.insertions, 2);
});

test("the model is chosen on error rate inside the 15-minute budget, never outside it", () => {
  const rows = [
    { model: "base.en", wer: 0.14, seconds: 11, minutesOfAudio: 1 },
    { model: "small.en", wer: 0.08, seconds: 60, minutesOfAudio: 1 },
    { model: "large-v3-turbo", wer: 0.05, seconds: 40 * 60, minutesOfAudio: 1 },
  ];
  const pick = chooseModel(rows);
  assert.equal(pick.model, "small.en", "the most accurate model that still fits the budget");
  const slow = chooseModel([{ model: "large-v3-turbo", wer: 0.02, seconds: 40 * 60, minutesOfAudio: 1 }]);
  assert.equal(slow.model, null, "a model over the budget is never chosen");
  assert.match(slow.reason, /inside 15 minutes/);
});

test("the table names the word error rate, the seconds and the 40-minute cost", () => {
  const table = benchTable([{ model: "small.en", wer: 0.08, seconds: 15, minutesOfAudio: 1, errors: 7, words: 88 }], { pick: "small.en", reason: "best inside the budget" });
  assert.match(table, /\| model \| word error rate \|/);
  assert.match(table, /small\.en \| 8% \(7\/88\) \| 15\.0 \| 10\.0 \| inside 15 minutes/);
  assert.match(table, /Chosen: \*\*small\.en\*\*/);
});
