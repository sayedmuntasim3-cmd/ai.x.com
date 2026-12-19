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
