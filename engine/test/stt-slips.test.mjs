import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { respellSlips, vocabularyOf } from "../src/stt-slips.mjs";

const pack = "The hotel was fast-tracked. It was fast-tracked because builders were under pressure; the fast-tracked schedule left the connection unchecked, and the connection failed.";
const w = (t) => ({ text: t, start: 0, end: 1 });

test("the real Hyatt slip: fast-dracked becomes fast-tracked, punctuation kept", () => {
  const words = [w("It"), w("was"), w("fast-dracked."), w("The")];
  const r = respellSlips(words, pack);
  assert.equal(r.changed, 1);
  assert.equal(words[2].text, "fast-tracked.");
  assert.deepEqual(r.fixed[0], { from: "fast-dracked.", to: "fast-tracked.", index: 2 });
});

test("real words are never touched, even when a vocabulary word is a letter away", () => {
  const words = [w("connection"), w("collection"), w("walkway"), w("tracked"), w("Jack")];
  assert.equal(respellSlips(words, pack).changed, 0);
});

test("a one-off word is fixed only when the fix is unique and used at least twice", () => {
  assert.equal(respellSlips([w("connecdion")], "connection").changed, 0, "used once in the vocabulary: not enough");
  assert.equal(respellSlips([w("connecdion")], pack).changed, 1, "used twice, one d/t swap away");
});

test("no vocabulary, no change", () => {
  assert.equal(respellSlips([w("fast-dracked")], "").changed, 0);
  assert.ok(vocabularyOf("fast-tracked").has("tracked"));
});

test("the shipped Hyatt topic pack fixes the slip from the run", () => {
  const pack2 = readFileSync(new URL("../data/topic-packs/hyatt-regency-walkway.json", import.meta.url), "utf8");
  const words = [w("It"), w("was"), w("fast-dracked.")];
  assert.equal(respellSlips(words, pack2).changed, 1);
  assert.equal(words[2].text, "fast-tracked.");
});
