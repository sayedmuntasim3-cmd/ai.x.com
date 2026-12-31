import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { thumbClaims } from "../src/thumb-claims.mjs";
import { pairTitles } from "../src/upload-kit.mjs";

const read = (/** @type {string} */ f) => JSON.parse(readFileSync(new URL(`./fixtures/${f}`, import.meta.url), "utf8"));

test("look-alike sentences make no thumbnail claim (61 sentences, 31 Dec 2026)", () => {
  const { sentences } = read("thumb-false-claims.json");
  assert.ok(sentences.length >= 60);
  for (const [s, why] of sentences) assert.deepEqual(thumbClaims(s, { year: 2010, topic: "Old River Control Structure" }).map((c) => c.words), [], `${why}: ${s}`);
});

test("true sentences make their claim: at least 90 % of 43 found (31 Dec 2026)", () => {
  const { sentences, withYear } = read("thumb-true-claims.json");
  const all = [...sentences, ...withYear];
  assert.ok(all.length >= 40);
  const missed = all.filter(([s, words, year]) => !thumbClaims(s, year ? { year } : {}).some((c) => c.words === words));
  assert.ok(missed.length <= all.length * 0.1, missed.map((m) => m[1]).join(", "));
});

test("a thumbnail's title never repeats its words, even when the fitting title is used already", () => {
  const pairs = pairTitles(["Why the Dam Failed First Time", "The Warning Nobody Heard"], [{ id: "TH-A", words: "WARNED 12 YEARS BEFORE" }, { id: "TH-B", words: "FAILED FIRST FILLING" }, { id: "TH-C", words: "180,000 EVACUATED" }]);
  for (const p of pairs) for (const w of p.words.toLowerCase().split(/\s+/).filter((x) => x.length > 2)) assert.ok(!p.title.toLowerCase().includes(w), `${p.words} / ${p.title}`);
});
