import assert from "node:assert/strict";
import { test } from "node:test";
import { rankTitles, titleMarket } from "../src/packaging.mjs";
import { bestTitle } from "../src/viral-patterns.mjs";

test("the wording of films that beat their own channel orders titles the house rules rate equal", () => {
  assert.ok(titleMarket("The Small Leak That Was Ignored") > 0);
  assert.ok(titleMarket("Teton Dam: How It Failed") < 0);
  assert.ok(titleMarket("Why The Teton Dam FAILED") < 0);
  assert.equal(titleMarket("Why NASA Lost Two Shuttles"), 0);
  const split = "How Idaho Lost It: Teton Dam in 1976", plain = "Why the Teton Dam Was Doomed in 1976";
  assert.equal(rankTitles([split, plain]).ranked[0].title, plain);
  assert.equal(bestTitle([split, plain]).best.title, plain);
});

test("the market never lifts a title over one that breaks fewer house rules", () => {
  const broken = "A small leak was the end", sound = "Teton Dam: Why It Failed in 1976";
  assert.equal(rankTitles([broken, sound]).ranked[0].title, sound);
});
