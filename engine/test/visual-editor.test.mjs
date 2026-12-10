import test from "node:test";
import assert from "node:assert/strict";
import { editVisuals, visualMeasure, visualGate, matchLine } from "../src/visual-editor.mjs";

const seg = (id, url, start, extra = {}) => ({ id, type: "clip", url, start, end: start + 5, ...extra });
const facts = { "page1": { textHeavy: true, width: 1700, lines: [{ text: "steel hanger rods failed", box: { x: 0, y: 0.5, w: 1, h: 0.04 } }] }, "page2": { textHeavy: true, width: 1700 }, "fig": { textHeavy: true, figure: { x: 0.2, y: 0.2, w: 0.6, h: 0.5 } }, big: { width: 3000 }, small: { width: 800 } };

test("full text page becomes a highlighted line crop; second inside 45 s is swapped", () => {
  const video = [seg("a", "page1", 0), seg("b", "page2", 20), seg("c", "fig", 30)];
  const before = visualMeasure(video, facts);
  const r = editVisuals(video, { facts, narrationAt: () => "the steel hanger rods failed" });
  const after = visualMeasure(r.video, facts);
  assert.equal(before.fullTextPages, 3);
  assert.equal(r.video[0].highlight, "steel hanger rods failed");
  assert.deepEqual(r.needSwap, ["b"]);
  assert.ok(r.video[2].crop.w === 0.6);
  assert.equal(after.fullTextPages, 1); // b still waits for a swap, reported honestly
});
test("a repeated big photo gets a new framing; a small one needs a swap", () => {
  const r = editVisuals([seg("a", "big", 0), seg("b", "x", 5), seg("c", "big", 10), seg("d", "small", 15), seg("e", "small", 20)], { facts });
  assert.ok(r.video[2].crop);
  assert.deepEqual(r.needSwap, ["e"]);
  assert.equal(visualMeasure(r.video, facts).repeatWithin60, 1);
});
test("run of one kind is gated", () => {
  const m = visualMeasure([seg("a", "x1", 0, { type: "card" }), seg("b", "x2", 5, { type: "card" }), seg("c", "x3", 10, { type: "card" })], {});
  assert.equal(m.longestSameKindRun, 3);
  assert.equal(visualGate(m).ok, false);
});
test("matchLine picks the line sharing the narration words", () => {
  assert.equal(matchLine([{ text: "other things" }, { text: "bridge collapsed" }], "the bridge collapsed").text, "bridge collapsed");
});
