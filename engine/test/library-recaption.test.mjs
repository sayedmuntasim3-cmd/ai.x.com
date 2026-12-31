import assert from "node:assert/strict";
import { test } from "node:test";
import { categorize } from "../src/owner-category.mjs";
import { applyRecaption, detailAnswer, earlierLook } from "../../scripts/library-catalog.mjs";

test("the bigger eyes' answer: what looks wrong is kept apart, a cut-off sentence dropped", () => {
  const a = detailAnswer("A dam has broken. Two men watch.\nThe water is mu\nOdd: a man has three arms.");
  assert.deepEqual(a, { caption: "A dam has broken. Two men watch.", state: null, odd: "a man has three arms." });
  assert.equal(detailAnswer("A bridge stands.\nOdd: none").odd, null);
  const b = detailAnswer("STATE: standing\nA wet street with houses, with no people. No dams or levees are visible. Debris lies by a car.");
  assert.deepEqual([b.caption, b.state], ["A wet street with houses. Debris lies by a car.", "standing"]);
  assert.deepEqual(detailAnswer("STATE: and collapsed, water rushes."), { caption: "water rushes.", state: "collapse", odd: null });
  assert.deepEqual(detailAnswer("STATE: building site. Men work."), { caption: "Men work.", state: "construction", odd: null });
  assert.equal(detailAnswer("STATE: standing building, collapsed, fire. A ship.").state, null);
  // The state the eyes named wins over a word in the longer description.
  assert.equal(categorize({ caption: b.caption, seenState: b.state }).state, "standing");
});

test("new words replace the old, which stay in their own field, also over a second run and a catalog rebuild", () => {
  const catalog = { items: [{ id: "a", caption: "small words" }, { id: "b", caption: "other" }] };
  assert.equal(applyRecaption(catalog, [{ id: "a", caption: "first", by: "m1" }]), 1);
  applyRecaption(catalog, [{ id: "a", caption: "second", by: "m2" }]);
  assert.deepEqual(catalog.items[0], { id: "a", caption: "second", captionOld: "small words", captionBy: "m2" });
  assert.equal(catalog.items[1].caption, "other");
  assert.equal(earlierLook(catalog.items[0])?.captionOld, "small words");
});
