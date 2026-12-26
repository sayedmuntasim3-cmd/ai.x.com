import { test } from "node:test";
import assert from "node:assert/strict";
import { explainWeakShots, honestNumber } from "./explain-shots.mjs";

const cap = (start, end, text) => ({ start, end, text, words: text.split(" ").map((w, i, a) => ({ text: w, start: start + (i * (end - start)) / a.length, end: start + ((i + 1) * (end - start)) / a.length })) });
const weak = (id, start, over = {}) => ({ id, type: "clip", url: `${id}.jpg`, still: true, start, end: start + 4, frames: 120, relevance: 0.2, ...over });
const fine = (id, start) => weak(id, start, { relevance: 0.3 });
const film = (line, over) => [fine("a", 40), weak("b", 44, over), fine("c", 48)];

test("a weak shot is drawn from its own line: a number, a map of a place the film knows", () => {
  const n = explainWeakShots(film(), { captions: [cap(44, 48, "for about 111,000 acres of farm land")] });
  assert.equal(n.video[1].graphic.template, "callout");
  assert.deepEqual([n.video[1].type, n.video[1].url, n.video[1].still], ["card", null, undefined]);
  const m = explainWeakShots(film(), { captions: [cap(44, 48, "the water reached Wilford first")], points: [{ name: "Wilford", lat: 43.9, lon: -111.6 }] });
  assert.equal(m.video[1].map.label, "Wilford");
});

test("an abstract line, a clock time, a good picture, a short shot and a card neighbour keep the picture", () => {
  const same = (video, captions) => assert.equal(explainWeakShots(video, { captions }).drawn.length, 0);
  same(film(), [cap(44, 48, "and nobody listened to any of it")]);
  same(film(), [cap(44, 48, "it was 11.55 in the morning then")]);
  same(film("", { relevance: 0.3 }), [cap(44, 48, "for about 111,000 acres of farm land")]);
  same(film("", { end: 46 }), [cap(44, 46, "for 111,000 acres of farm")]);
  same([{ ...fine("a", 40), type: "card", url: null }, weak("b", 44)], [cap(44, 48, "for about 111,000 acres of farm land")]);
  assert.equal(honestNumber("on June 5 workers saw it", { value: 5, text: "workers" }), false);
  assert.equal(honestNumber("damage of up to $2 billion", { value: 2, text: "dollars in damage" }), true);
});

test("one template never shows more than three times inside five minutes", () => {
  const video = [], captions = [];
  for (let k = 0; k < 8; k += 1) { video.push(weak(`w${k}`, 40 + 8 * k), fine(`f${k}`, 44 + 8 * k)); captions.push(cap(40 + 8 * k, 44 + 8 * k, `about ${k + 3},000 acres of farm land`)); }
  assert.equal(explainWeakShots(video, { captions }).drawn.length, 3);
});

test("a loose word draws no mechanism, and a half sentence no date stamp", () => {
  const lines = [
    "those gates came out the other side falling, twisting and digging.",
    "Engineers opened the Bonnet-Carre spillway.",
    "Load after load. Until the hollow under the dam was a solid block.",
    "In 1978, Congress passed the Reclamation Safety of Dam",
  ];
  for (const line of lines) {
    const words = line.split(" ").map((text, i) => ({ text, start: 40 + i * 0.2 }));
    const shot = { id: "a", type: "clip", url: "u", relevance: 0.1, start: 40, end: 45, frames: 150 };
    assert.equal(explainWeakShots([shot], { captions: [{ words }] }).drawn.length, 0, line);
  }
});

test("an oil well film: a line that says how the well holds or fails is drawn, a line that only names the well is not", () => {
  const draw = (/** @type {string} */ line) => {
    const words = line.split(" ").map((text, i) => ({ text, start: 40 + i * 0.2 }));
    return explainWeakShots([{ id: "a", type: "clip", url: "u", relevance: 0.1, start: 40, end: 45, frames: 150 }], { captions: [{ words }], topic: "Deepwater Horizon oil rig" }).drawn.map((d) => d.template);
  };
  assert.deepEqual(draw("Cement is pumped down to seal the bottom of the hole."), ["mechanism"]);
  assert.deepEqual(draw("From that moment oil and gas were flowing into the well."), ["mechanism"]);
  assert.deepEqual(draw("Macondo had already shown it was a difficult well."), []);
  assert.deepEqual(draw("The cement job was designed by Halliburton."), []);
});


test("only narrated excavation and pier erosion can replace a weak photograph", () => {
  const draw = (line, topic, structure) => explainWeakShots(film(), {
    topic, film:{ structure }, captions:[cap(44,48,line)],
  }).video[1];
  const bridge = "The river scoured the bed around the bridge pier.";
  const tunnel = "The TBM conveyor moved spoil back from the cutterhead.";
  assert.equal(draw(bridge, "Rail bridge", "bridge").graphic?.preset, "pier-scour");
  assert.equal(draw(tunnel, "Metro tunnel", "tunnel").graphic?.preset, "shield-tbm");
  for (const line of ["The crew inspected the TBM conveyor.", "The TBM conveyor could carry spoil back.", "The TBM shield moved. A conveyor carried spoil back.", "The TBM conveyor never carried spoil back."])
    assert.equal(draw(line, "Metro tunnel", "tunnel").url, "b.jpg", line);
  for (const line of ["They inspected the bridge for pier scour.", "The river might have scoured around the pier.", "Scour around the pier was ruled out.", "The bridge deck twisted. Or did it?", "The bridge deck did not twist."])
    assert.equal(draw(line, "Rail bridge", "bridge").url, "b.jpg", line);
});
