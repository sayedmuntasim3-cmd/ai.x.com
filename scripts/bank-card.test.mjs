import test from "node:test";
import assert from "node:assert/strict";
import { cardKind, halvesMatch } from "./bank-card.mjs";

/** @param {(x: number, y: number) => number} f */
const grid = (f) => Buffer.from(Array.from({ length: 160 * 80 }, (_, i) => f(i % 160, Math.floor(i / 160))));
const noise = (/** @type {number} */ x, /** @type {number} */ y) => ((x * 7919 + y * 104729 + x * y * 31) % 251);

test("a flat card back is blank, one view printed twice is a stereo card, one scene is a picture", () => {
  assert.equal(cardKind(grid(() => 190), 1600, 1000), "blank");
  const pair = grid((x, y) => noise(x % 73, y));
  assert.equal(cardKind(pair, 1900, 1000), "stereo");
  assert.equal(cardKind(pair, 1000, 1000), "picture");
  assert.equal(cardKind(grid(noise), 1900, 1000), "picture");
  assert.equal(cardKind(null, 1900, 1000), "picture");
});

test("a landscape's level bands are not two views", () => {
  assert.ok(halvesMatch(grid((_x, y) => (y * 9) % 256)) < 0.4);
});
