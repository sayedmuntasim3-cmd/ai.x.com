import test from "node:test";
import assert from "node:assert/strict";
import { fillFromPool } from "../src/shot-fill.mjs";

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
