import { test } from "node:test";
import assert from "node:assert/strict";
import { whyRefused } from "./named-drawings.mjs";
import { SCENES, EXPLAIN_SCENE } from "./explain-scenes.mjs";

const place = "The site was a canyon about twelve miles northeast of the town of Rexburg.";
const entry = (scene, a, word, g) => ({ scene, quote: "", actions: [{ a, word }], g });

test("a place drawing takes only what the sentence says", () => {
  const ok = entry("gPlace", "show", "canyon", { place: "canyon", near: "Rexburg", far: "twelve miles", dir: "northeast" });
  assert.equal(whyRefused(ok, place, ""), "");
  assert.match(whyRefused({ ...ok, g: { ...ok.g, dir: "south" } }, place, ""), /direction/);
  assert.match(whyRefused({ ...ok, g: { ...ok.g, near: "Boise" } }, place, ""), /not in the sentence/);
});

test("a message may be said not to arrive", () => {
  const line = "No warning from the dam ever reached the town.";
  assert.equal(whyRefused(entry("gMessage", "stop", "reached", { from: "dam", to: "town" }), line, ""), "");
  assert.match(whyRefused(entry("gMessage", "send", "reached", { from: "dam", to: "town" }), line, ""), /denied/);
});

test("both scenes render", () => {
  for (const [scene, g] of [["gPlace", { place: "canyon", near: "Rexburg", river: true, dir: "northeast" }], ["gMessage", { from: "office", to: "sheriffs" }]]) {
    const html = EXPLAIN_SCENE.html({ scene, sequence: "EX1", span: 6, offset: 0, cues: Object.keys(SCENES[scene].actions).slice(0, 1).map((a) => ({ a, at: 0.5 })), shots: [{ from: 0, to: 6, x: 800, y: 450, z: 1 }], g }, { width: 960, height: 540, seconds: 6, fps: 30 });
    assert.match(html, /<svg/);
  }
});

test("no drawing leaves the seek early: what follows it moves the camera and adds the notes", () => {
  for (const [name, scene] of Object.entries(SCENES)) assert.doesNotMatch(String(scene.draw), /\breturn;/, name);
});
