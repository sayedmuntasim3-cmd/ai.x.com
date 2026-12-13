import test from "node:test";
import assert from "node:assert/strict";
import { ensureStillMoves } from "../src/still-moves.mjs";

const still = (id, extra = {}) => ({ id, type: "clip", still: true, url: "x", start: 0, end: 4, frames: 120, ...extra });

test("stills with no move get one, no two in a row alike; written holds and footage are kept", () => {
  const video = [
    still("a"),
    still("b", { move: { kind: "push", amount: 0.04, dir: 1 } }),
    still("c", { move: { kind: "push", amount: 0.04, dir: 1 } }),
    { id: "d", type: "clip", url: "y", start: 0, end: 4, frames: 120 },
    still("e", { move: { kind: "hold", amount: 0, dir: 1, locked: true } }),
    { id: "f", type: "card", url: null, start: 0, end: 4, frames: 120 },
    still("g"),
  ];
  const r = ensureStillMoves(video, { fps: 30 });
  const stills = r.video.filter((v) => v.still);
  assert.ok(stills.every((v) => v.move), "every still has a move");
  assert.equal(r.video[4].move.kind, "hold", "a written hold stays");
  assert.equal(r.video[3].move, undefined, "footage untouched");
  assert.equal(r.video[5].move, undefined, "a text card is not given one");
  const order = [r.video[0], r.video[1], r.video[2]].map((v) => `${v.move.kind}${v.move.dir}`);
  assert.notEqual(order[0], order[1]);
  assert.notEqual(order[1], order[2], "the repeated push was turned");
  assert.equal(video[0].move, undefined, "input untouched");
  assert.equal(r.report.given, 2);
  assert.equal(r.report.repeatsTurned, 1);
});
