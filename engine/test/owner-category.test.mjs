import test from "node:test";
import assert from "node:assert/strict";
import { bestInCategory, buildCategoryIndex, categorize, categoryFits, categoryLabel, lineCategory } from "../src/owner-category.mjs";

test("a file's category is the structure it shows and what is happening to it", () => {
  assert.equal(categorize({ caption: "A large concrete bridge section has collapsed onto a highway, creating a pile of debris." }).category, "bridge/collapse");
  assert.equal(categorize({ caption: "A long steel suspension bridge over a calm river at sunset." }).category, "bridge/standing");
  assert.equal(categorize({ caption: "An offshore oil rig engulfed in flames at night." }).category, "offshore/fire");
  assert.equal(categorize({ caption: "Workers pour concrete at a dam under construction in a canyon." }).category, "dam/construction");
  assert.equal(categorize({ caption: "A large dam with water cascading down its spillway, with a rainbow." }).category, "dam/standing");
});

test("the structure named first wins, a drawing named at the start is a drawing, general things only when no structure is named", () => {
  assert.equal(categorize({ caption: "Surveyors at an airport construction project, with the control tower in the background." }).domain, "air-space");
  assert.equal(categorize({ caption: "A detailed technical diagram of a hydroelectric dam and its turbines." }).domain, "drawing");
  assert.equal(categorize({ caption: "Three construction workers pouring concrete into formwork." }).domain, "construction");
  assert.equal(categorize({ caption: "A close-up of a rusty bolt and nut." }).domain, "other");
});

test("the state comes from the eyes' sentence, never from the zero-shot subject", () => {
  assert.equal(categorize({ caption: "A large concrete dam holding a blue reservoir.", subject: "dam failure" }).state, "standing");
  assert.equal(categorize({ caption: "", subject: "dam failure" }).category, "dam/collapse");
});

test("era and kind", () => {
  assert.equal(categorize({ caption: "A black and white photograph of a steam locomotive on a trestle bridge." }).era, "old");
  assert.equal(categorize({ caption: "A drone view of a modern cable-stayed bridge." }).era, "modern");
  assert.equal(categorize({ caption: "A bridge.", type: "clip" }).kind, "clip");
});

test("a line takes the topic's structure when it names none", () => {
  assert.deepEqual(lineCategory("Water began to pour through the breach.", "Teton Dam failure").category, "dam/collapse");
  assert.equal(lineCategory("The river was calm that morning.", "Teton Dam failure").state, "standing");
  assert.equal(lineCategory("The offshore rig drilled in deep water.", "Teton Dam").domain, "offshore");
});

test("harm never goes under a calm line; another structure never under this one", () => {
  const calmDam = lineCategory("Engineers designed the dam with a clay core.", "Teton Dam");
  const brokenDam = lineCategory("The dam collapsed in minutes.", "Teton Dam");
  assert.equal(categoryFits({ domain: "dam", state: "collapse" }, calmDam), false);
  assert.equal(categoryFits({ domain: "dam", state: "collapse" }, brokenDam), true);
  assert.equal(categoryFits({ domain: "dam", state: "standing" }, brokenDam), true);
  assert.equal(categoryFits({ domain: "people", state: "investigation" }, calmDam), true);
  const rig = lineCategory("The rig stood in five thousand feet of water.", "Deepwater Horizon offshore rig");
  assert.equal(categoryFits({ domain: "building", state: "standing" }, rig), false);
  assert.equal(categoryFits({ domain: "people", state: "investigation" }, rig), true);
});

test("a line that names its structure gets no bare landscape and no idle construction detail; an old film no modern vehicle", () => {
  const named = lineCategory("A survey crew walked on the brand new dam.", "Teton Dam failure");
  assert.equal(named.named, true);
  assert.equal(categoryFits({ domain: "nature", state: "standing" }, named), false);
  assert.equal(categoryFits({ domain: "construction", state: "standing" }, named), false);
  assert.equal(categoryFits({ domain: "construction", state: "construction" }, named), true);
  const rail = lineCategory("Warnings travelled along the railroad's line.", "Johnstown Flood 1889");
  assert.equal(categoryFits({ domain: "rail", state: "standing", era: "unknown" }, rail, { oldFilm: true }), false);
  assert.equal(categoryFits({ domain: "rail", state: "standing", era: "old" }, rail, { oldFilm: true }), true);
  assert.equal(categoryFits({ domain: "rail", state: "standing", era: "unknown" }, rail), true);
});

test("the tree lists each category's usable files, best grade first, and answers by category", () => {
  const catalog = { items: [
    { id: "a", folder: "E", caption: "A collapsed bridge in a river.", grade: 6, usable: true },
    { id: "b", folder: "E", caption: "A bridge that has collapsed onto a road.", grade: 8.5, usable: true },
    { id: "c", folder: "E", caption: "A broken bridge, blurry.", grade: 3, usable: false },
    { id: "d", folder: "S", caption: "A bridge over a river.", grade: 7, usable: true },
  ] };
  const tree = buildCategoryIndex(catalog, { folderCategory: { E: "engineering", S: "success-story" } });
  assert.deepEqual(tree["bridge/collapse"].best, ["b", "a"]);
  assert.equal(tree["bridge/collapse"].files, 3);
  assert.ok(tree["success-story/bridge/standing"]);
  assert.deepEqual(bestInCategory(tree, "bridge/collapse", { used: new Set(["b"]) }), ["a"]);
  assert.equal(categoryLabel("bridge/collapse").bn, "সেতু / ভাঙা / ধস");
});
