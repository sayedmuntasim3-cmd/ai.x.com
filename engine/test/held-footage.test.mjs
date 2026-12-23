import assert from "node:assert/strict";
import test from "node:test";
import { playHeldFootage } from "../src/held-footage.mjs";

const clip = (/** @type {any} */ o) => ({ type: "clip", start: 0, end: 4, url: "https://a.org/film.mp4?x=1", ...o });

test("held footage plays on from where the shot before it stopped, never from the file's first frame", () => {
  const v = [clip({ id: "a", sourceIn: 269 }), clip({ id: "b", start: 4, end: 7, still: true, held: true, sourceIn: 0, move: { kind: "push" } }), clip({ id: "c", start: 7, end: 9, still: true, sourceIn: 0 })];
  assert.deepEqual(playHeldFootage(v).map((x) => x.sourceIn), [273, 276]);
  assert.equal(v[1].still, undefined);
  assert.equal(v[1].move, undefined);
  assert.equal(v[1].playsOn, true);
});

test("before its donor it leads in; a photograph and a playing clip are untouched", () => {
  const v = [clip({ id: "a", still: true, sourceIn: 0, end: 5 }), clip({ id: "b", start: 5, end: 9, sourceIn: 268 }), clip({ id: "p", url: "https://a.org/p.jpg", still: true })];
  assert.deepEqual(playHeldFootage(v), [{ id: "a", sourceIn: 263, from: "b" }]);
  assert.equal(v[2].still, true);
  assert.deepEqual(playHeldFootage(v), [], "done once");
});
