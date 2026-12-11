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
