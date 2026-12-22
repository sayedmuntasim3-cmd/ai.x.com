import test from "node:test";
import assert from "node:assert/strict";
import { fillFromPool, hammingHex } from "../src/shot-fill.mjs";

const pool = [
  { id: "a", title: "Hyatt Regency walkway collapse aftermath, Kansas City, 1981" },
  { id: "b", title: "Box beam and hanger rod connection detail NBS", mediaType: "image" },
  { id: "c", title: "Hyatt Regency atrium skywalks", mediaType: "video" },
];
test("an unused picture that shares the line's words wins", () => {
  assert.equal(fillFromPool({ sentence: "The rods passed through box beams.", start: 30 }, pool, { usedAt: new Map() })?.id, "b");
});
test("a picture shown within 60 s is skipped; an unused one beats a reused one", () => {
  const usedAt = new Map([["b", [10]], ["c", [500]]]);
  assert.equal(fillFromPool({ sentence: "The rods passed through box beams.", start: 30 }, pool, { usedAt })?.id, "a");
});
test("no picture left means null (the card is then the last resort)", () => {
  const usedAt = new Map(pool.map((p) => [p.id, [25]]));
  assert.equal(fillFromPool({ sentence: "x", start: 30 }, pool, { usedAt }), null);
});

test("fillFromPool: the same photo under another id counts as used (its perceptual hash)", () => {
  const pool = [{ id: "copy", title: "Teton dam breach", phash: "ffff0000ffff0000" }, { id: "other", title: "Teton dam breach crowd", phash: "0f0f0f0f0f0f0f0f" }];
  const usedHashes = [{ id: "first", phash: "ffff0000ffff0001", at: 100 }];
  assert.equal(hammingHex("ffff0000ffff0000", "ffff0000ffff0001"), 1);
  assert.equal(fillFromPool({ sentence: "The dam breached.", start: 400 }, pool, { usedAt: new Map(), usedHashes, windowSeconds: 600 })?.id, "other", "the copy is on screen 300 s before: inside the window");
  assert.equal(fillFromPool({ sentence: "The dam breached.", start: 400 }, [pool[0]], { usedAt: new Map(), usedHashes, windowSeconds: 600 }), null);
  assert.equal(hammingHex("ab", "abc"), Infinity);
});

test("fillFromPool: usesOf counts a picture's uses under another id", () => {
  const pool = [{ id: "bank-copy", title: "Teton dam breach" }, { id: "other", title: "Teton dam breach crowd" }];
  const usesOf = (/** @type {any} */ c) => (c.id === "bank-copy" ? [100] : []);
  assert.equal(fillFromPool({ sentence: "The dam breached.", start: 300 }, pool, { usedAt: new Map(), usesOf, windowSeconds: 600 })?.id, "other");
});
