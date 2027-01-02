import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { whyNoFailure, failureUrl, failureFilter, failureByItself } from "./failure-clips.mjs";
import { replay } from "../scripts/check-visuals.mjs";

const read = (/** @type {string} */ f) => readFileSync(new URL(`../docs/voices/v5/${f}`, import.meta.url), "utf8");
const dam = (/** @type {string} */ shot) => ({ sequence: "earth-dam", shot });

test("internal erosion is true for Teton, not for Johnstown", () => {
  const line = "The water washed material away faster than they could replace it.";
  assert.equal(whyNoFailure(dam("erosion"), line, read("23-teton-dam-v5.facts.md")), "");
  assert.match(whyNoFailure(dam("erosion"), line, read("24-johnstown-flood-v5.facts.md")), /internal erosion/);
});

test("a line of another moment does not get the breach", () => {
  assert.match(whyNoFailure(dam("break"), "It carries a few grains away.", "Piping."), /"break" moment/);
  assert.match(whyNoFailure(dam("none"), "x", "Piping."), /no shot/);
});

test("Teton's visuals file places its five stored shots, none refused", () => {
  const plan = JSON.parse(read("23-teton-dam-v5.visuals.json"));
  const r = replay(read("23-teton-dam-v5.txt"), { never: plan.never, drawings: plan.drawings, facts: read("23-teton-dam-v5.facts.md") });
  const shots = r.video.filter((v) => v.graphic?.data?.failure).map((v) => v.graphic.data.failure.shot);
  assert.deepEqual([...new Set(shots)].sort(), ["break", "cavity", "cutaway", "erosion", "whole"]);
  assert.deepEqual(r.refused, []);
});

test("the clip's address and the part one card plays", async () => {
  const bank = /** @type {any} */ (async () => new Response(JSON.stringify({ clips: { cavity: { ok: true, file: "cavity-ab.mp4" } } })));
  assert.match(await failureUrl("earth-dam", "cavity", { fetch: bank }), /cinema-failure-earth-dam\/.*cavity-ab\.mp4$/);
  await assert.rejects(failureUrl("earth-dam", "break", { fetch: bank }), /not stored/);
  const f = failureFilter({ frames: 90, fps: 30, width: 1920, height: 1080 }, { span: 13, offset: 4 }, 5.5);
  assert.match(f, /setpts=\(PTS-STARTPTS\)\*2\.36364/);
  assert.match(f, /trim=start=4\.000/);
});

test("Hyatt's visuals file places the walkway's five stored shots, none refused, and the dam is not told by it", () => {
  const plan = JSON.parse(read("27-hyatt-regency-walkway-v5.visuals.json"));
  const r = replay(read("27-hyatt-regency-walkway-v5.txt"), { never: plan.never, drawings: plan.drawings, facts: read("27-hyatt-regency-walkway-v5.facts.md") });
  const shots = r.video.filter((v) => v.graphic?.data?.failure).map((v) => v.graphic.data.failure.shot);
  assert.deepEqual([...new Set(shots)].sort(), ["connection", "deform", "loadpath", "pullthrough", "whole"]);
  assert.deepEqual(r.refused, []);
  assert.match(whyNoFailure({ sequence: "hanging-walkway", shot: "pullthrough" }, "The nut slipped through the opening.", read("23-teton-dam-v5.facts.md")), /doubled load/);
});

test("each ship sequence is shown only for its own bridge; Skyway's script places four shots", () => {
  const r3 = (/** @type {string} */ f) => readFileSync(new URL(`../docs/voices/v3/${f}`, import.meta.url), "utf8");
  const plan = JSON.parse(r3("34-sunshine-skyway.visuals.json"));
  const r = replay(r3("34-sunshine-skyway.txt"), { drawings: plan.drawings, facts: r3("34-sunshine-skyway.facts.md") });
  const shots = r.video.filter((v) => v.graphic?.data?.failure).map((v) => v.graphic.data.failure.shot);
  assert.deepEqual([...new Set(shots)].sort(), ["contact", "deck-drop", "off-channel", "pier-failure"]);
  assert.deepEqual(r.refused, []);
  assert.match(whyNoFailure({ sequence: "ship-key-bridge", shot: "contact" }, "Then it struck the anchor pier.", r3("34-sunshine-skyway.facts.md")), /Key Bridge/);
});

const r6 = (/** @type {string} */ f) => readFileSync(new URL(`../docs/voices/v6/${f}`, import.meta.url), "utf8");
const placed = (/** @type {string} */ name, /** @type {boolean} */ withFile = true) => {
  const plan = withFile ? JSON.parse(r6(`${name}.visuals.json`)) : {};
  const r = replay(r6(`${name}.txt`), { never: plan.never, drawings: plan.drawings, facts: withFile ? r6(`${name}.facts.md`) : "" });
  return { refused: r.refused, shots: [...new Set(r.video.filter((v) => v.graphic?.data?.failure).map((v) => `${v.graphic.data.failure.sequence} ${v.graphic.data.failure.shot}`))] };
};

test("I-35W, Silver Bridge and Surfside place all six of their stored shots, none refused", () => {
  for (const [name, sequence, shots] of /** @type {[string, string, string[]][]} */ ([
    ["16-i35w-bridge-v7", "bridge-gusset", ["whole", "joint", "load", "bow", "break", "fall"]],
    ["15-silver-bridge-v7", "bridge-eyebar", ["whole", "joint", "load", "crack", "break", "fall"]],
    ["18-champlain-towers-surfside-v6", "slab-column", ["whole", "below", "water", "punching", "hanging", "down"]],
  ])) {
    const r = placed(name);
    assert.deepEqual(r.refused, [], name);
    for (const shot of shots) assert.ok(r.shots.includes(`${sequence} ${shot}`), `${name}: ${shot}`);
  }
});

test("a story nobody named shots for takes the close ones by itself, and never one structure's own shape", () => {
  const story = "A footbridge over a rail yard. Its gusset plates were too thin.";
  assert.deepEqual(failureByItself("The gusset plate buckled under the weight of the crowd.", story)?.shot, "break");
  assert.equal(failureByItself("The slab punched through around the column.", "A parking garage in winter.")?.sequence, "slab-column");
  assert.match(whyNoFailure({ sequence: "bridge-gusset", shot: "fall" }, "The whole span came down.", story), /does not name it/);
  assert.match(whyNoFailure({ sequence: "slab-column", shot: "down" }, "The building came down.", "The slab punched through."), /does not name it/);
});

test("a story with another cause takes none of them", () => {
  assert.equal(failureByItself("The column broke when a truck hit it, and the slab fell.", "A truck hit a garage."), null);
  assert.equal(failureByItself("The gusset plate buckled.", "Fire weakened the steel of the bridge."), null);
  assert.equal(failureByItself("The chain broke.", "A storm tore the bridge apart."), null);
  assert.equal(failureByItself("Was the eyebar cracked?", "A cracked eyebar."), null);
  for (const name of ["19-boston-molasses-flood-v7", "20-tacoma-narrows-v7"]) assert.deepEqual(placed(name).shots.filter((s) => !s.startsWith("cut-")), [], name);
});
