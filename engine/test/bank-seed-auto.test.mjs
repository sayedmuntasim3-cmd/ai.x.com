import test from "node:test";
import assert from "node:assert/strict";
import { autoBankSeed } from "../src/bank-seed-auto.mjs";

const TEXT = "On July 17, 1981, the Hyatt Regency Hotel in Kansas City, Missouri held a tea dance. The Hyatt Regency Walkway hung from rods above the lobby. Two skywalks fell and one hundred fourteen people died in 1981. Havens Steel Company made the box beams, and Gillum-Colaco Engineers approved the change. Dr. Wayne Lischka later investigated the Hyatt Regency Walkway collapse in Kansas City.";

test("a script with no pack becomes a bank seed from its own named entities", () => {
  const s = autoBankSeed(TEXT, "");
  assert.ok(s);
  assert.match(s.title, /Hyatt Regency/);
  assert.equal(s.year, "1981");
  assert.match(s.place, /Kansas City/);
  assert.ok(s.entities.company.some((c) => /Havens Steel/.test(c)));
  assert.ok(s.commonsQueries.length >= 4 && s.mustSay.length >= 1);
  assert.match(s.id, /^[a-z0-9-]+$/);
});
test("the creator's own topic words win the title", () => {
  assert.equal(autoBankSeed(TEXT, "Hyatt Regency walkway collapse").id, "hyatt-regency-walkway-collapse");
});
test("too little text and no topic gives nothing", () => { assert.equal(autoBankSeed("Hello.", ""), null); });

import { kindSearches } from "../src/bank-seed-auto.mjs";
test("a subject with few photos also asks for its kind of thing (supertall construction, tower crane, pile foundation)", () => {
  const text = "Jeddah Tower was meant to be the first kilometre-high skyscraper. The tower rose on pile foundations. Every tower needs a core, and a skyscraper at that height fights the wind. Engineers in Jeddah poured the core.";
  const k = kindSearches(text);
  assert.ok(k.queries.includes("tower crane skyscraper") && k.queries.includes("pile foundation construction"));
  assert.ok(k.must.includes("skyscraper"));
  assert.deepEqual(kindSearches("A short line about nothing.").queries, []);
});

import { readFileSync } from "node:fs";
import { ownSeed } from "../src/bank-seed-auto.mjs";
import { assetOnTopic } from "../src/topic-banks.mjs";
const script = (/** @type {string} */ n) => readFileSync(new URL(`../../docs/voices/v3/${n}.txt`, import.meta.url), "utf8");
test("a script written for the voice gives its year, its state and no name that runs over a sentence", () => {
  const w = autoBankSeed(script("32-willow-island"), "Willow Island disaster"), b = autoBankSeed(script("33-buffalo-creek"), "Buffalo Creek flood"), s = autoBankSeed(script("34-sunshine-skyway"), "Sunshine Skyway Bridge collapse");
  assert.deepEqual([w.year, b.year, s.year], ["1978", "1972", "1980"]);
  assert.match(w.place, /West Virginia/); assert.match(b.place, /West Virginia/); assert.match(s.place, /Florida/);
  for (const q of [...w.commonsQueries, ...b.commonsQueries, ...s.commonsQueries]) assert.ok(!/\.\s|^(?:Saturday|Some of|On the|Board)$/.test(q), q);
});
test("the kind of thing is the one the script means: no skyscraper for a cooling tower, no penstock for a heap of coal waste", () => {
  const w = autoBankSeed(script("32-willow-island"), "Willow Island disaster"), b = autoBankSeed(script("33-buffalo-creek"), "Buffalo Creek flood");
  assert.ok(w.mustSay.includes("cooling tower") && !w.mustSay.some((m) => /skyscraper|suspension|nuclear/.test(m)));
  assert.ok(!b.mustSay.some((m) => /penstock|concrete dam|hydroelectric/.test(m)));
});
test("a name other places share counts only beside this story's own words", () => {
  const b = ownSeed(autoBankSeed(script("33-buffalo-creek"), "Buffalo Creek flood"));
  assert.ok(assetOnTopic({ title: "Flooded houses, Buffalo Creek, West Virginia" }, b));
  assert.ok(!assetOnTopic({ title: "Buffalo Creek, Colorado, trout stream" }, b));
  assert.ok(!b.mustSay.includes("coal mine"), "another mine is never trusted as this story");
});
