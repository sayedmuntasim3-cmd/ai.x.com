import test from "node:test";
import assert from "node:assert/strict";
import { assetOnTopic } from "../src/topic-banks.mjs";

test("a political cartoon is never a picture of the event; the event's photo is", () => {
  const record = { title: "Rush Limbaugh on BP's Gulf of Mexico Oil Spill April 29 2010", caption: "An explosion poured oil into the Gulf of Mexico." };
  assert.equal(assetOnTopic({ ...record, categories: ["Deepwater Horizon oil spill", "2010s political cartoons of the United States", "Caricatures of Rush Limbaugh"] }, "deepwater-horizon"), false);
  assert.equal(assetOnTopic({ title: "Deepwater Horizon fire", categories: ["Deepwater Horizon oil spill"] }, "deepwater-horizon"), true);
});
