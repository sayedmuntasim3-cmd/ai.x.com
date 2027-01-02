import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { whyNoFailure, failureUrl, failureFilter } from "./failure-clips.mjs";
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
