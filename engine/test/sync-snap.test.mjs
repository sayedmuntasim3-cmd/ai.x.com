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

test("W12: a number said twice snaps its card to the nearest saying, not the first in the film (Hyatt '114' at 17 s and 281 s)", () => {
  const words = [{ text: "114", start: 17, end: 17.4 }, ...Array.from({ length: 6 }, (_, i) => ({ text: "w", start: 100 + i, end: 100.5 + i })), { text: "114", start: 281.16, end: 281.6 }];
  const shots = [{ id: "a", start: 0, end: 280, type: "image" }, { id: "b", start: 280, end: 285.5, type: "card", text: "114 people" }];
  const r = snapShots(shots, words);
  assert.equal(r.shots[1].start, 281.16);
  assert.equal(r.numbersMoved, 1);
});
