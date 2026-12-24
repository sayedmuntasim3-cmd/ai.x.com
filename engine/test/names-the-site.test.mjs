import test from "node:test";
import assert from "node:assert/strict";
import { namesTheSite } from "../src/blank-shots.mjs";

const lock = { entities: ["dam", "failure"], mapPoint: { label: "St. Francis Dam" } };

test("a picture that spells the site's full name is the film's own", () => {
  assert.equal(namesTheSite({ title: "Man pointing at crack in Saint Francis Dam" }, lock, "names dam but not this place"), true);
  assert.equal(namesTheSite({ title: "view", sourcePageUrl: "https://commons.wikimedia.org/wiki/File:The_St._Francis_Dam.jpg" }, lock, ""), true);
  assert.equal(namesTheSite({ title: "St. Francis de Assisi Church" }, lock, ""), false);
});

test("a barred picture stays refused, and a place name alone admits nothing", () => {
  assert.equal(namesTheSite({ title: "St. Francis Dam" }, lock, "excluded: not it"), false);
  assert.equal(namesTheSite({ title: "Gulf of Mexico" }, { entities: ["spill"], mapPoint: { label: "Gulf of Mexico" } }, ""), false);
});
