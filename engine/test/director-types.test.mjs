import test from "node:test";
import assert from "node:assert/strict";
import { chooseVisualTypes } from "../src/director-types.mjs";

const shots = [
  { id: "A-1", scene: "A", type: "live-video", start: 0, end: 5 },
  { id: "B-1", scene: "B", type: "live-video", start: 5, end: 10 },
  { id: "C-1", scene: "C", type: "live-video", start: 10, end: 15 },
  { id: "D-1", scene: "D", type: "title", start: 15, end: 18 },
];
const tag = (sc, at, over) => ({ sc, at, sentence: "x", facts: [], numbers: [], places: [], mechanism: [], objects: [], dates: [], ...over });

test("a place becomes a map, a figure a number card, a failure a mechanism; designed shots are left alone", () => {
  const tags = [
    tag("A", 0, { sentence: "In Kansas City.", places: ["Kansas City"] }),
    tag("B", 5, { sentence: "114 people died.", numbers: ["114 people"], facts: [{ number: "114 people", status: "confirmed" }] }),
    tag("C", 10, { sentence: "The rod pulled through the beam.", mechanism: ["pulled through"], objects: ["rod", "beam"] }),
    tag("D", 15, { places: ["Kansas City"] }),
  ];
  const r = chooseVisualTypes(shots, tags, { perMinute: 60 });
  assert.deepEqual(r.wants.map((w) => w.want), ["map", "stat", "mechanism"]);
  assert.equal(r.haveDesigned, 1);
  assert.equal(r.byType["live-video"], 3);
});

test("a quote is recognised and the wants are capped per minute", () => {
  const tags = [tag("A", 0, { sentence: 'He said "never".' }), tag("B", 5, { places: ["X"] }), tag("C", 10, { places: ["Y"] })];
  const r = chooseVisualTypes(shots, tags, { perMinute: 60 });
  assert.equal(r.wants[0].want, "quote");
  assert.ok(chooseVisualTypes(shots, tags, { perMinute: 1 }).wants.length <= 1);
});
