import test from "node:test";
import assert from "node:assert/strict";
import { borrowedFits } from "../src/bank-lines.mjs";

test("another structure never stands under a line about this story or what happened to it", () => {
  const names = ["sunshine skyway bridge"];
  assert.equal(borrowedFits(names, "Most bridges are built to stand for a century."), true);
  assert.equal(borrowedFits(names, "Most of the bridge was gone."), false);
  assert.equal(borrowedFits(names, "All of the main span went into the bay."), false);
  assert.equal(borrowedFits(names, "Every bridge pier can be struck by a ship."), false);
  assert.equal(borrowedFits(names, "Every bridge like the Sunshine Skyway Bridge has piers."), false);
});
