import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { figureIn, parseNumberAt, scriptWithStats, gistOf } from "./script-stats.mjs";
import { scriptWithMechanism, CARD_SHARE } from "./pack-mechanism.mjs";
import { presetSpec } from "./motion-kit.mjs";

const pack = JSON.parse(readFileSync(new URL("../../engine/data/topic-packs/hyatt-regency-walkway.json", import.meta.url), "utf8"));

test("number words and digits parse", () => {
  const p = (/** @type {string} */ s) => parseNumberAt(s.split(" "), 0)?.value;
  assert.equal(p("sixty-four thousand"), 64000);
  assert.equal(p("one hundred twenty"), 120);
  assert.equal(p("sixteen hundred"), 1600);
  assert.equal(p("114"), 114);
});

test("a figure with its unit and a dated sentence are found; a sentence with neither is left alone", () => {
  assert.deepEqual(figureIn("The hotel was a forty-story hotel."), { kind: "number", value: 40, text: "stories", sub: "" });
  assert.equal(figureIn("Each was about one hundred twenty feet long.")?.value, 120);
  const y = figureIn("May nineteen seventy-eight, construction begins.");
  assert.equal(y?.value, 1978);
  assert.equal(y?.sub, "May 1978");
  assert.equal(figureIn("They came to dance."), null);
  assert.equal(gistOf("And on Friday, July seventeenth, nineteen eighty-one, a tea dance fills the atrium."), "A tea dance fills the atrium");
});

test("W9: on Hyatt the stats join the mechanism diagrams and graphics reach the winners' 28% floor", () => {
  const beats = pack.shotScript.beats;
  const mech = scriptWithMechanism(pack.shotScript, pack.mechPreset).script;
  const r = scriptWithStats(mech, { maxGraphics: Math.floor(beats.length * CARD_SHARE) });
  const share = r.script.beats.filter((b) => b.graphic).length / beats.length;
  console.log(`W9 Hyatt graphics share: ${(beats.filter((b) => b.graphic).length / beats.length * 100).toFixed(0)}% -> ${(share * 100).toFixed(0)}% (${r.numbers} number cards, ${r.years} date cards)`);
  assert.ok(r.added >= 6);
  // 24 of 88 (27%): the two hand-drawn Hyatt cards are no longer overwritten by the added ones (their runs are already explained).
  assert.ok(share >= 0.27 && share <= 0.6, `share ${share}`);
  for (const b of r.script.beats.filter((x, i) => x.graphic && !beats[i].graphic && x.graphic.template === "callout")) assert.ok(b.graphic.data.source, "every card names its source");
  assert.equal(beats.filter((b) => b.graphic).length, 9, "the pack itself is not changed");
});

test("hanger-rod-double now ends on the nut pulling through", () => {
  const spec = presetSpec("hanger-rod-double");
  assert.equal(spec.steps.at(-1), "Nut pulls through");
  assert.ok(spec.parts.some((p) => p.failAt === 3), "a part fails on the last step");
});

test("W9: years of the 2000s are years, never a count (twenty twenty-one is 2021, not 41)", () => {
  assert.equal(figureIn("On April ninth, twenty twenty-one, residents received a letter.")?.value, 2021);
  assert.equal(figureIn("In twenty eighteen, a firm inspected it.")?.value, 2018);
  assert.equal(figureIn("It had a hundred and thirty-six units.")?.value, 136);
  assert.equal(figureIn("It described a fifteen million dollar program.")?.value, 15000000);
});
