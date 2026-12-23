import test from "node:test";
import assert from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";
import { scriptPreset, mechanismPresetFor, MECH_PRESETS } from "./motion-kit.mjs";
import { packMechanismScene, packMechanismScenes, withPackMechanism, isAnimatedMechanism, withMechanismCards, mechanismCoverage, scriptWithMechanism, CARD_SHARE, PACK_MECH } from "./pack-mechanism.mjs";

const allPacks = readdirSync("engine/data/topic-packs").filter((f) => f.endsWith(".json") && f !== "index.json").map((f) => JSON.parse(readFileSync(`engine/data/topic-packs/${f}`, "utf8")));

// Nightly discovery also writes research-only packs with no script or mechanism.
const packs = allPacks.filter(p => p.shotScript || p.mechPreset);
test("the pack builder preserves the curated mechanism in both renderers", () => {
  for (const p of allPacks) {
    if (!p.shotScript && !p.mechPreset) {
      assert.equal(p.threeDPreset, null);
      continue;
    }
    assert.equal(scriptPreset(p.shotScript), p.mechPreset, p.slug);
    assert.equal(p.threeDPreset, p.mechPreset, p.slug);
  }
});
test("T5: every scripted topic pack's mechPreset has a cue that the kit maps back to that same preset, and the preset renders", () => {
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

test("W9: the topic's OWN shot script gets the pack's mechanism cards and figures, inside the script's rules, never over a hand-made graphic", async () => {
  const { scriptsWithPack, packScript } = await import("./pack-mechanism.mjs");
  const { checkShotScript, scriptsForTopic, shotForBeat } = await import("../../engine/src/shot-script.mjs");
  const { topicLockFor } = await import("../../engine/src/topic-lock.mjs");
  const onDisk = readdirSync("engine/data/shot-scripts").filter((f) => f.endsWith(".json")).map((f) => JSON.parse(readFileSync(`engine/data/shot-scripts/${f}`, "utf8")));
  for (const pack of packs) {
    const raw = scriptsForTopic(onDisk, pack.title)[0];
    assert.ok(raw, `${pack.slug}: a hand-written script on disk (the film used to skip the pack's cards for it)`);
    const out = scriptsWithPack(onDisk, pack, pack.title);
    assert.equal(out.length, onDisk.length, `${pack.slug}: no second script is added beside the topic's own`);
    const mine = scriptsForTopic(out, pack.title)[0];
    assert.ok(checkShotScript(mine).ok, `${pack.slug}: still passes the shot-script rules`);
    raw.beats.forEach((b, i) => { if (b.graphic) assert.deepEqual(mine.beats[i].graphic, b.graphic, `${pack.slug} beat ${i + 1}: a hand-made graphic is kept`); });
    assert.ok(mine.beats.filter((b) => b.graphic).length >= raw.beats.filter((b) => b.graphic).length);
    // Every added diagram is planned as a diagram, and its words read back to the pack's own drawing for this film's topic.
    const lock = topicLockFor(pack, PACK_MECH, pack.title);
    const topic = [...lock.entities, ...lock.phrases, ...lock.place, ...lock.mechanism].join(" ");
    mine.beats.forEach((b, i) => {
      if (raw.beats[i].graphic || b.graphic?.template !== "mechanism") return;
      assert.equal(b.kind, "mechanism");
      const shot = shotForBeat(b, { title: mine.title });
      assert.equal(shot.type, "diagram", `${pack.slug} beat ${i + 1}: an R1 diagram, not a photograph`);
      assert.equal(mechanismPresetFor(shot.text.replace(/^R1 diagram /, "").replace(/"/g, ""), { topic }), pack.mechPreset, `${pack.slug} beat ${i + 1}: reads back to ${pack.mechPreset}`);
      assert.ok(b.graphic.source, "the card names its source");
    });
    assert.deepEqual(scriptsForTopic(onDisk, pack.title)[0], raw, "the scripts passed in are not changed");
  }
  const share = (slug) => { const p = packs.find((x) => x.slug === slug); const s = packScript(p.shotScript, p.mechPreset).script; return s.beats.filter((b) => b.graphic).length / s.beats.length; };
  // The three thinnest films: 7 graphic beats of 71-75 (9-10%) in the hand script; 17-19 (23-26%) with the pack's cards (none refused by the rules).
  const rawShare = (slug) => { const p = packs.find((x) => x.slug === slug); return p.shotScript.beats.filter((b) => b.graphic).length / p.shotScript.beats.length; };
  for (const slug of ["boston-molasses-flood", "johnstown-flood", "silver-bridge"]) assert.ok(share(slug) >= 0.22 && share(slug) >= 2 * rawShare(slug), `${slug}: ${rawShare(slug)} -> ${share(slug)}`);
  // With no script of its own on disk, the pack's script is added, enriched.
  const boston = packs.find((p) => p.slug === "boston-molasses-flood");
  const added = scriptsWithPack([], boston, boston.title);
  assert.equal(added.length, 1);
  assert.ok(added[0].beats.filter((b) => b.graphic).length > boston.shotScript.beats.filter((b) => b.graphic).length);
});

test("a pack cannot force overtopping over a denial in words or script beats", () => {
  const text = "The water never overtopped the crest.";
  const scenes = [{sc:"A", words:text.split(" ").map((text,start) => ({text,start}))}];
  assert.equal(packMechanismScene(scenes,"overtopping"), null);
  assert.deepEqual(packMechanismScenes(scenes,"overtopping"), []);
  assert.equal(withMechanismCards([{text}],"overtopping").added, 0);
});
