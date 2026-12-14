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
test("a picture back inside the window is swapped, never reframed (owner, 13 Dec 2026: no repeat inside 600 s)", () => {
  const r = editVisuals([seg("a", "big", 0), seg("b", "x", 5), seg("c", "big", 10), seg("d", "small", 15), seg("e", "small", 20)], { facts });
  assert.equal(r.video[2].crop, undefined);
  assert.deepEqual(r.needSwap, ["c", "e"]);
  assert.equal(visualMeasure(r.video, facts).repeatWithin60, 2);
  assert.equal(visualMeasure([seg("a", "big", 0), seg("c", "big", 700)], facts).repeatWithin60, 0);
});

test("run of one kind is gated", () => {
  const m = visualMeasure([seg("a", "x1", 0, { type: "card" }), seg("b", "x2", 5, { type: "card" }), seg("c", "x3", 10, { type: "card" })], {});
  assert.equal(m.longestSameKindRun, 3);
  assert.equal(visualGate(m).ok, false);
});
test("matchLine picks the line sharing the narration words", () => {
  assert.equal(matchLine([{ text: "other things" }, { text: "bridge collapsed" }], "the bridge collapsed").text, "bridge collapsed");
});

import { runExcess } from "../src/visual-editor.mjs";
import { repairEmptyShots } from "../src/blank-shots.mjs";

test("a page longer than 4 s is cut: 4 s of the line, the rest listed for another picture; frames add up", () => {
  const v = [{ id: "a", type: "clip", url: "page1", still: true, start: 10, end: 20, frames: 300 }];
  const r = editVisuals(v, { facts, narrationAt: () => "steel hanger rods" });
  assert.equal(r.video.length, 2);
  assert.equal(r.video[0].end, 14);
  assert.equal(r.video[0].frames + r.video[1].frames, 300);
  assert.deepEqual(r.needSwap, ["a.r"]);
  assert.ok(r.video[1].crop, "the rest keeps the crop until swapped: never a full page");
});
test("runExcess lists the 3rd+ real picture of one kind, never a card", () => {
  const v = [seg("a", "u1", 0, { still: true }), seg("b", "u2", 5, { still: true }), seg("c", "u3", 10, { still: true }), seg("d", "u4", 15, { still: true }), seg("e", "u5", 20, { type: "card" })];
  assert.deepEqual(runExcess(v, {}), ["c", "d"]);
});
test("forced shots get another picture from the bank, or stay; never a card; refused pages are not offered", () => {
  const mk = (id, url, start) => ({ id, type: "clip", url, still: true, start, end: start + 5, frames: 150, sourceTitle: "walkway collapse" });
  const video = [mk("a", "p1", 0), mk("b", "p2", 100), mk("c", "p3", 200)];
  const r = repairEmptyShots(video, { force: new Set(["a"]), noReturns: true, extra: [{ url: "page1", title: "walkway collapse" }, { url: "photo9", title: "walkway collapse" }], refuse: (u) => u === "page1", captions: [{ start: 0, end: 5, text: "walkway collapse" }] });
  assert.equal(video[0].url, "photo9");
  assert.ok(r.changes.every((c) => c.to !== "card"));
  const none = [mk("a", "p1", 0)];
  repairEmptyShots(none, { force: new Set(["a"]), noReturns: true, extra: [] });
  assert.equal(none[0].type, "clip");
});

test("the parts of one held picture are never swapped out and take the next framing (beat split)", async () => {
  const { editVisuals } = await import("../src/visual-editor.mjs");
  const url = "https://x.test/photo.jpg";
  const base = { type: "clip", url, still: true, frames: 100 };
  const video = [{ ...base, id: "A", start: 0, end: 4 }, { ...base, id: "A.2", start: 4, end: 8, contiguous: true }, { ...base, id: "A.3", start: 8, end: 12, contiguous: true }];
  const r = editVisuals(video, { facts: { [url]: { width: 1920, height: 1080, textHeavy: false } } });
  assert.deepEqual(r.needSwap, [], "a held picture is not swapped");
  assert.ok(r.video[1].crop && r.video[2].crop && JSON.stringify(r.video[1].crop) !== JSON.stringify(r.video[2].crop), "each part has its own framing");
});
