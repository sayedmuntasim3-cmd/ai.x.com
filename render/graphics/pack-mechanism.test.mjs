import test from "node:test";
import assert from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";
import { mechanismPresetFor, MECH_PRESETS } from "./motion-kit.mjs";
import { PACK_MECH, packMechanismScene, withPackMechanism } from "./pack-mechanism.mjs";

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
  assert.equal(packMechanismScene([{ sc: "A", start: 0, narration: "nothing about it" }], "hanger-rod-double"), null);
  assert.equal(withPackMechanism([], scenes, null).length, 0);
});
