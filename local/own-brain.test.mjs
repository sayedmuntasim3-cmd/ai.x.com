import test from "node:test";
import assert from "node:assert/strict";
import { ownBrain, plainPicture, withOwnBrain } from "./own-brain.mjs";
import { neverStopBrain, voiceBrain } from "./voice-film.mjs";
import { directEdit, planBeats } from "../engine/src/shot-plan.mjs";
import { planVoiceVisuals } from "../engine/src/voice-visuals.mjs";
import { understandVoice } from "../engine/src/voice-understand.mjs";
import { writeQueries } from "../render/asset-rank/rerank.mjs";

const TEXT = "On the morning of June fifth a survey crew noticed muddy water seeping out of the canyon wall. Within a few hours a hole had opened in the face of the dam. A few minutes before noon the dam gave way and the water ran down the valley. Eleven people died and thousands of homes and farms were damaged or destroyed that day.";
let at = 0;
const words = TEXT.split(" ").map((w) => { const start = at; at += /[.]$/.test(w) ? 0.9 : 0.4; return { text: w, start, end: start + 0.35 }; });
const u = understandVoice({ transcript: { words, language: "en" }, totalSeconds: at, kind: "narration" });

/** A small model that answers each short question the way the real one does. @param {string[]} [asked] */
const server = (asked = []) => /** @type {any} */ (async (/** @type {string} */ _u, /** @type {any} */ init) => {
  const [s, q] = JSON.parse(init.body).messages.map((/** @type {any} */ m) => m.content);
  asked.push(q);
  const text = /picture editor/.test(s) ? "Archival photo of a breached earth dam at 12:03 PM" : /stock video/.test(s) ? "dam breach ; muddy water flowing ; flooded farm" : "1 | spin | muddy | no such move\n2 | flash | hole | sudden reveal\n3 | zoom | noon | two in a row";
  return Response.json({ choices: [{ message: { content: text } }] });
});
const brain = (/** @type {string[]} */ asked = []) => ownBrain({ url: "http://own/v1/", fetch: server(asked) });

test("plainPicture: a number the model added is taken out, one the line says stays", () => {
  assert.equal(plainPicture("Aerial photo of the dam breach at 12:03 PM", "The dam gave way before noon."), "Aerial photo of the dam breach");
  assert.equal(plainPicture("Archival photo of engineers at the site in 1975.", "The engineers looked at the site."), "Archival photo of engineers at the site");
  assert.equal(plainPicture("Newspaper front page: 11 dead\nand more", "11 people died"), "Newspaper front page: 11 dead");
});

test("the director, the scene pictures, the searches and the edit are all answered, and the same line is asked once", async () => {
  /** @type {string[]} */ const asked = [];
  const b = brain(asked);
  const p = await planBeats({ brain: /** @type {any} */ (b), scenes: u.scenes, structure: u.structure, topic: "Teton Dam" });
  assert.ok(p.beats.length && p.beats.every((/** @type {any} */ x) => x.by === "brain" && /breached earth dam/i.test(x.visual)));
  assert.ok(p.beats.every((/** @type {any} */ x) => !/12:03/.test(x.visual)));
  const v = await planVoiceVisuals({ brain: /** @type {any} */ (b), scenes: u.scenes, structure: u.structure, topic: "Teton Dam" });
  assert.equal(v.brainUsed, true);
  assert.match(v.markdown, /SHOTS: \(1\) R2 Archival photo of a breached earth dam/);
  assert.equal(new Set(asked).size, asked.length, "no question is asked twice");
  const e = await directEdit({ markdown: v.markdown, brain: /** @type {any} */ (b) });
  const first = e.edit.scenes.find((/** @type {any} */ s) => s.scene === "SC0002");
  assert.equal(first?.transition, "flash");
  assert.ok(first?.punchIns.length, "the punch-in lands on the word it named");
  assert.ok(!e.edit.scenes.some((/** @type {any} */ s) => s.transition === "zoom"), "never two in a row");
  const q = await writeQueries({ brain: b, shots: [{ id: "SC0001-1", heard: "muddy water seeping out of the wall", sentence: "muddy water seeping out of the wall" }], world: /** @type {any} */ ({ country: "United States" }), topic: "Teton Dam" });
  assert.equal(q.queries.get("SC0001-1")?.by, "brain");
});

test("what it is not good enough for it refuses: the plan audit, the viewer panel and choosing by titles stay in code", async () => {
  for (const req of [{ stage: "V6", system: [{ text: "QA" }] }, { stage: "V7", system: [{ text: "viewer" }] }, { stage: "V4", system: [{ text: "You check pictures" }] }]) await assert.rejects(brain().call({ ...req, messages: [{ role: "user", content: [{ text: "x" }] }] }), /does not do this stage/);
});

test("it stops at its minutes for one film", async () => {
  let clock = 0;
  const slow = ownBrain({ url: "http://own/v1", minutes: 1, now: () => clock, fetch: /** @type {any} */ (async (/** @type {any} */ a, /** @type {any} */ i) => { clock += 50_000; return server()(a, i); }) });
  const ask = (/** @type {number} */ n) => slow.call({ stage: "V4", system: "search one ; search two", messages: [{ role: "user", content: `Film: x. World: y\n\nSC0001-${n} | heard: "the water ran down valley number ${n}"` }] });
  await ask(1); await ask(2);
  await assert.rejects(ask(3), /used its 1 minutes/);
});

test("calls sent together count the model's busy minutes once, not once each", async () => {
  let clock = 0;
  const b = ownBrain({ url: "http://own/v1", minutes: 1, now: () => clock, fetch: /** @type {any} */ (async (/** @type {any} */ a, /** @type {any} */ i) => { await new Promise((r) => setTimeout(r, 5)); clock += 10_000; return server()(a, i); }) });
  const ask = (/** @type {number} */ n) => b.call({ stage: "V4", system: "search one ; search two", messages: [{ role: "user", content: `Film: x. World: y\n\nSC0001-${n} | heard: "the water ran down valley number ${n}"` }] });
  await Promise.all([1, 2, 3, 4].map(ask));
  assert.equal(b.stats.seconds, 40);
  await ask(5);
});

test("withOwnBrain: the outside brain answers while it can; when its day is gone ours does, and the report says which", async () => {
  let day = true;
  const outside = neverStopBrain({ call: async () => { if (!day) throw Object.assign(new Error("tokens per day"), { status: 429, daily: true }); return { text: "outside" }; } }, { retries: 0 });
  const both = withOwnBrain(outside, brain());
  const req = { stage: "V4", system: "search one ; search two", messages: [{ role: "user", content: 'Film: x. World: y\n\nSC0001-1 | heard: "the water ran down the valley"' }] };
  assert.equal((await both.call(req)).text, "outside");
  day = false;
  assert.match((await both.call(req)).text, /^SC0001-1 \| dam breach/);
  assert.match((await both.call(req)).text, /^SC0001-1 \| dam breach/);
  assert.deepEqual(both.ownStages.map((/** @type {any} */ x) => x.stage), ["V4", "V4"]);
  assert.deepEqual(both.codeStages, [], "a stage our own brain did is not counted as done in code");
  await assert.rejects(both.call({ stage: "V6", system: "QA", messages: [] }), /day is used up/);
  assert.deepEqual(both.codeStages.map((/** @type {any} */ x) => x.stage), ["V6"]);
});

test("voiceBrain: with no key at all our own brain plans; without its address nothing changes", () => {
  const own = voiceBrain({ ZUPONA_OWN_BRAIN_URL: "http://127.0.0.1:1/v1" });
  assert.equal(own.kind, "own");
  assert.equal(typeof own.model?.call, "function");
  assert.deepEqual(own.model.codeStages, [], "with our own brain alone the coverage is still recorded");
  assert.equal(voiceBrain({}).model, null);
  assert.equal(voiceBrain({ BRAIN: "claude", ZUPONA_OWN_BRAIN_URL: "http://127.0.0.1:1/v1" }).refused, true);
});

test("the drawing plan (VP): one short question a sentence, code builds and checks the drawings, a yes or no judges them", async () => {
  const { planDrawings, askBrain } = await import("./draw-plan.mjs");
  const { drawingAnswer, barriersOf } = await import("./own-brain.mjs");
  const story = "Water from the pool deck seeped into the concrete slab for years. The water reached the steel bars, the steel rusted, and the concrete cracked. The view from the beach was beautiful. An engineer's report warned of major damage. The board delayed the repair. The pumps failed in the garage. Why did nobody act?";
  /** @type {string[]} */ const asked = [];
  const fake = /** @type {any} */ (async (/** @type {string} */ _u, /** @type {any} */ init) => {
    const [sys, q] = JSON.parse(init.body).messages.map((/** @type {any} */ m) => m.content);
    asked.push(q);
    const text = /box diagrams/.test(sys) ? (/steel rusted/.test(q) ? "STEPS: Water reached steel bars > Steel rusted > Concrete cracked" : /report warned/.test(q) ? "WORKED: Engineer's report" : /delayed the repair/.test(q) ? "FAILED: The repair" : /pumps failed/.test(q) ? "STEPS: Pumps failed > Garage flooded > Tower fell" : "NONE")
      : /check a box diagram/.test(sys) ? (/Concrete cracked/.test(q) ? "yes" : "no") : "NONE";
    return Response.json({ choices: [{ message: { content: text } }] });
  });
  const own = ownBrain({ url: "http://own/v1", fetch: fake });
  const plan = await planDrawings(story, askBrain(own));
  const lines = plan.kept.map((c) => c.boxes.map((/** @type {any} */ b) => b.t).join(" > "));
  assert.ok(lines.includes("Water reached steel bars > Steel rusted > Concrete cracked"), lines.join(" | "));
  // Words the voice never says ("Garage flooded", "Tower fell") are refused by code before any judge sees them.
  assert.ok(!lines.some((l) => /Tower fell/.test(l)));
  // The view, a feeling, and the question to the viewer are never asked about.
  assert.ok(!asked.some((q) => /beautiful|nobody act/.test(q)));
  assert.equal(plan.moments[0].graphic.template, "links");
  assert.deepEqual(drawingAnswer("PARTS: Why it fell: thin margins ; aged badly", 4)?.boxes.map((/** @type {any} */ b) => b.t), ["thin margins", "aged badly"]);
  assert.equal(drawingAnswer("NONE", 1), null);
  assert.equal(barriersOf([{ t: "Report", s: 3, held: true }, { t: "Repair", s: 4, held: false }]).length, 1);
  assert.equal(barriersOf([{ t: "Report", s: 3, held: true }, { t: "Alarm", s: 4, held: true }]).length, 0);
});
