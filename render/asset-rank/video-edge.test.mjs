import assert from "node:assert/strict";
import test from "node:test";
import { chooseVideoEdge } from "./video-edge.mjs";

test("box 9: the video bonus is the smallest one at which every matching clip beats its still, with the price printed", () => {
  // 40 labelled shots: 30 whose clip matches (still ahead by 0..0.58), 10 whose clip does not (still ahead by 0.6 or more).
  const rows = [
    ...Array.from({ length: 30 }, (_, i) => ({ still: 5 + i * 0.02, video: 5, videoMatches: true })),
    ...Array.from({ length: 10 }, (_, i) => ({ still: 6.5 + i * 0.1, video: 5, videoMatches: false })),
  ];
  const r = chooseVideoEdge(rows);
  assert.equal(r.rows, 40);
  assert.equal(r.matching, 30);
  assert.equal(r.bonus, 0.6, "0.58 is the biggest gap a matching clip must close; the next step is 0.60");
  assert.equal(r.matchingWon, 30);
  assert.equal(r.wrongWon, 0, "no clip that does not match wins at that bonus");
  assert.equal(chooseVideoEdge([{ still: 9, video: 1, videoMatches: true }], { max: 1 }).bonus, null, "never invents a bonus that cannot be reached");
});
