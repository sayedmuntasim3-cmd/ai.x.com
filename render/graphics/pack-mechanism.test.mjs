import test from "node:test";
import assert from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";
import { mechanismPresetFor, MECH_PRESETS } from "./motion-kit.mjs";
import { packMechanismScene, packMechanismScenes, withPackMechanism, isAnimatedMechanism, withMechanismCards, mechanismCoverage, scriptWithMechanism, CARD_SHARE, PACK_MECH } from "./pack-mechanism.mjs";

const packs = readdirSync("engine/data/topic-packs").filter((f) => f.endsWith(".json") && f !== "index.json").map((f) => JSON.parse(readFileSync(`engine/data/topic-packs/${f}`, "utf8")));

test("T5: every topic pack's mechPreset has a cue that the kit maps back to that same preset, and the preset renders", () => {
  for (const p of packs) {
    assert.ok(p.mechPreset in MECH_PRESETS, `${p.slug} preset exists in the kit`);
    assert.ok(PACK_MECH[p.mechPreset], `${p.slug} has a cue for ${p.mechPreset}`);
    assert.equal(mechanismPresetFor(PACK_MECH[p.mechPreset].cue), p.mechPreset, `${p.slug} cue`);
  }
  assert.equal(packs.length, 10);
});
test("T5: the Hyatt rod change is drawn on the scene that explains it, at the word's time", () => {
  const scenes = [
    { sc: "SC0001", start: 0, narration: "In July 1981 a party filled the lobby." },
    { sc: "SC0002", start: 30, narration: "", words: [{ text: "The", start: 30 }, { text: "rods", start: 31 }, { text: "were", start: 31.4 }, { text: "doubled", start: 32 }, { text: "and", start: 32.4 }, { text: "the", start: 32.6 }, { text: "box", start: 33 }, { text: "beam", start: 33.3 }, { text: "took", start: 33.6 }, { text: "the", start: 33.8 }, { text: "load", start: 34 }] },
  ];
  const r = withPackMechanism([], scenes, "hanger-rod-double");
  assert.equal(r.length, 1);
  assert.equal(r[0].sc, "SC0002");
  assert.equal(r[0].seeables[0].at, 31);
  assert.equal(mechanismPresetFor(r[0].seeables[0].graphic.text), "hanger-rod-double");
  // B2: the card names the kit's drawing, so it animates instead of standing as a still card.
  assert.equal(r[0].seeables[0].graphic.template, "mechanism");
  assert.equal(r[0].seeables[0].graphic.preset, "hanger-rod-double");
  assert.equal(isAnimatedMechanism(r[0].seeables[0].graphic), true);
  assert.equal(packMechanismScene([{ sc: "A", start: 0, narration: "nothing about it" }], "hanger-rod-double"), null);
  assert.equal(withPackMechanism([], scenes, null).length, 0);
});

test("B2: every scene that explains the mechanism gets its animated diagram, not just the best one", () => {
  const scenes = [
    { sc: "SC0001", start: 0, narration: "One rod carried both walkways." },
    { sc: "SC0002", start: 30, narration: "The nut pulled through the weld." },
  ];
  const r = packMechanismScenes(scenes, "hanger-rod-double");
  assert.deepEqual(r.map((x) => x.sc), ["SC0001", "SC0002"]);
  assert.equal(r.every((x) => isAnimatedMechanism(x.seeables[0].graphic)), true);
  assert.equal(withPackMechanism([], scenes, "hanger-rod-double").length, 2);
  const merged = withPackMechanism([{ sc: "SC0002", seeables: [{ kind: "person", name: "x" }] }], scenes, "hanger-rod-double");
  assert.equal(merged.length, 2, "an existing scene keeps its own seeables");
  assert.equal(merged.find((x) => x.sc === "SC0002").seeables[0].kind, "mechanism");
  assert.equal(merged.find((x) => x.sc === "SC0002").seeables[1].kind, "person");
});

test("B2: on the Hyatt pack, one diagram per run of mechanism talk covers every mechanism sentence", () => {
  const pack = packs.find((p) => p.slug === "hyatt-regency-walkway");
  const beats = pack.shotScript.beats;
  const before = mechanismCoverage(beats, pack.mechPreset);
  const plan = withMechanismCards(beats, pack.mechPreset);
  const after = mechanismCoverage(plan.beats, pack.mechPreset);
  console.log(`mechanism sentences covered ${before.covered}/${before.sentences} -> ${after.covered}/${after.sentences} (${plan.added} diagrams added over ${plan.runs} runs)`);
  assert.equal(before.sentences, 17, "seventeen of the script's sentences explain the mechanism");
  assert.equal(before.covered, 6, "the two hand-written script cards cover six sentences");
  assert.equal(after.covered, after.sentences);
  assert.equal(after.share, 1);
  assert.ok(plan.runs >= 5 && plan.added >= 5);
  assert.equal(beats.filter((b) => isAnimatedMechanism(b.graphic)).length, 2, "the raw pack is not changed");
  assert.ok(plan.beats.filter((b) => isAnimatedMechanism(b.graphic)).length >= plan.added, "every run now has its animated diagram");
});

test("W9: the Hyatt script gets animated mechanism diagrams inside the measured graphics ceiling", () => {
  const pack = packs.find((p) => p.slug === "hyatt-regency-walkway");
  const beats = pack.shotScript.beats;
  const before = mechanismCoverage(beats, pack.mechPreset);
  const r = scriptWithMechanism(pack.shotScript, pack.mechPreset);
  const after = mechanismCoverage(r.script.beats, pack.mechPreset);
  const cards = r.script.beats.filter((b) => b.graphic).length;
  console.log(`W9 Hyatt: mechanism sentences animated ${before.covered}/${before.sentences} -> ${after.covered}/${after.sentences}; graphic beats ${beats.filter((b) => b.graphic).length} -> ${cards}/${beats.length} (ceiling ${Math.floor(beats.length * CARD_SHARE)}, winners' median 45%), ${r.skippedForBudget} runs left for budget`);
  assert.ok(cards <= Math.floor(beats.length * CARD_SHARE) || cards === beats.filter((b) => b.graphic).length, "never past the card budget");
  assert.ok(after.covered >= before.covered);
  assert.equal(pack.shotScript.beats.length, r.script.beats.length);
  assert.equal(beats.filter((b) => isAnimatedMechanism(b.graphic)).length, 2, "the pack itself is not changed");
});
