import assert from "node:assert/strict";
import test from "node:test";
import { auditSync, measureItem, retime, itemsFromShots, itemsFromCards, itemsFromSfx, DEFAULT_TOLERANCE } from "../src/sync-retime.mjs";

test("measureItem computes offset and off flag", () => {
  const m = measureItem({ id: "s1", type: "shot", actual: 1.0, expected: 1.2 });
  assert.equal(m.offset, 0.2);
  assert.equal(m.off, false);
  const m2 = measureItem({ id: "s2", actual: 1.0, expected: 1.4 });
  assert.equal(m2.off, true);
});

test("auditSync passes when <= 5% off", () => {
  const items = [
    { id: "a", actual: 0, expected: 0 },
    { id: "b", actual: 1, expected: 1.1 },
    { id: "c", actual: 2, expected: 2.5 }, // off
  ];
  const r = auditSync({ items });
  assert.equal(r.total, 3);
  assert.equal(r.offCount, 1);
  assert.equal(r.pass, false); // 33% off
});

test("auditSync passes when all within tolerance", () => {
  const items = [{ id: "a", actual: 0, expected: 0.1 }, { id: "b", actual: 1, expected: 1.2 }];
  const r = auditSync({ items });
  assert.equal(r.offCount, 0);
  assert.equal(r.pass, true);
});

test("retime sets actual to expected", () => {
  const out = retime([{ id: "x", actual: 5, expected: 3 }]);
  assert.equal(out[0].actual, 3);
});

test("itemsFromShots matches nearest word", () => {
  const items = itemsFromShots({ shots: [{ id: "s1", start: 1.0 }], words: [{ text: "hi", start: 1.05 }] });
  assert.equal(items.length, 1);
  assert.equal(items[0].expected, 1.05);
});

test("itemsFromCards finds number in words", () => {
  const items = itemsFromCards({ cards: [{ id: "c1", start: 2, number: "42" }], words: [{ text: "forty", start: 1 }, { text: "42", start: 2.1 }] });
  assert.equal(items.length, 1);
  assert.equal(items[0].expected, 2.1);
});

test("itemsFromSfx matches token", () => {
  const items = itemsFromSfx({ sfx: [{ token: "BOOM", start: 3 }], events: [{ token: "BOOM", time: 3.05 }] });
  assert.equal(items.length, 1);
  assert.ok(!items[0].off);
});

test("DEFAULT_TOLERANCE is 0.3", () => {
  assert.equal(DEFAULT_TOLERANCE, 0.3);
});
