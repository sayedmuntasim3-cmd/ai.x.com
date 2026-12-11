import test from "node:test";
import assert from "node:assert/strict";
import { snapShots } from "../src/sync-snap.mjs";
import { syncAudit } from "../src/sync-audit.mjs";

const words = [
  { text: "the", start: 0, end: 0.3 },
  { text: "walkway", start: 0.4, end: 1 },
  { text: "fell", start: 3.0, end: 3.4 },
  { text: "114", start: 6.0, end: 6.5 },
  { text: "died", start: 6.6, end: 7 },
];
const shots = [
  { id: "A", type: "live-video", start: 0, end: 2.2 },
  { id: "B", type: "live-video", start: 2.2, end: 5 },
  { id: "C", type: "stat", text: "114", start: 5, end: 8 },
];

test("a cut in a pause lands on the next word and a number card lands on its number; the voice never moves", () => {
  const before = syncAudit({ words, shots });
  const r = snapShots(shots, words);
  const after = syncAudit({ words, shots: r.shots });
  assert.ok((after.share ?? 0) > (before.share ?? 0));
  assert.equal(r.shots[1].start, 3);
  assert.equal(r.shots[0].end, 3);
  assert.equal(r.shots[2].start, 6);
  assert.equal(r.numbersMoved, 1);
  assert.equal(shots[1].start, 2.2, "the input is not edited");
});

test("a move that would leave a shot under a second is refused", () => {
  const r = snapShots([{ id: "A", type: "live-video", start: 0, end: 0.8 }, { id: "B", type: "live-video", start: 0.8, end: 5 }], [{ text: "x", start: 0.4, end: 0.5 }]);
  assert.equal(r.moved, 0);
});

// W10: a cut in a pause lands on the word even when the shot after it is short, or when only "the end of the word just said" fits.
test("a cut in a pause moves to the end of the word just said when the next word's start would make a shot too short", () => {
  const words = [{ text: "dead.", start: 18.54, end: 18.84 }, { text: "it", start: 19.46, end: 19.6 }];
  const shots = [{ id: "a", start: 15, end: 19.15, type: "live-video" }, { id: "b", start: 19.15, end: 20.35, type: "live-video" }];
  const r = snapShots(shots, words);
  assert.equal(r.moved, 1);
  assert.ok(r.shots[1].start <= 18.87 && r.shots[1].start >= 18.84);
  assert.equal(r.shots[0].end, r.shots[1].start);
});

test("a shot already shorter than the minimum is never made shorter, but may grow", () => {
  const words = [{ text: "weak.", start: 128.4, end: 128.74 }, { text: "later", start: 130.52, end: 130.9 }];
  const shots = [{ id: "a", start: 126, end: 129.86, type: "live-video" }, { id: "b", start: 129.86, end: 130.2, type: "kinetic-type" }];
  const r = snapShots(shots, words);
  assert.ok(Number(r.shots[1].end) - Number(r.shots[1].start) >= 0.34 - 1e-6);
});
