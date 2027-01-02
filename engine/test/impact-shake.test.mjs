import test from "node:test";
import assert from "node:assert/strict";
import { shakeOnImpacts } from "../src/impact-shake.mjs";
import { impactSync } from "../src/motion.mjs";

const video = [
  { id: "a", type: "clip", start: 0, end: 10, frames: 300 },
  { id: "b", type: "clip", start: 10, end: 20, frames: 300, shakes: [2.04] },
  { id: "c", type: "card", start: 20, end: 30, frames: 300, kit: true },
  { id: "d", type: "black", start: 30, end: 31, frames: 30 },
];
const sfx = [
  { token: "AUTO-IMPACT", start: 3.2 }, // no shake: gets one
  { token: "AUTO-BOOM", start: 12.0 }, // shake at 12.04 is within 0.1 s: covered
  { token: "AUTO-IMPACT", start: 25 }, // kit graphic: skipped, said so
  { token: "AUTO-WHOOSH", start: 5 }, // not an impact
];

test("an impact without a shake gets one on the hit; covered and kit hits are left", () => {
  const before = impactSync(sfx, video);
  assert.equal(before.missing.length, 2);
  const r = shakeOnImpacts(video, sfx);
  assert.equal(r.report.added, 1);
  assert.equal(r.report.covered, 1);
  assert.equal(r.report.skipped.length, 1);
  assert.deepEqual(r.video[0].shakes, [3.2]);
  const after = impactSync(sfx, r.video);
  assert.equal(after.missing.length, 1, "only the kit graphic stays unshaken");
  assert.equal(video[0].shakes, undefined, "input untouched");
});

test("a shake beside a hit that serves no hit is moved onto it (run 53217443717)", () => {
  const video = [{ type: "clip", start: 245, end: 248.3, shakes: [2] }];
  const r = shakeOnImpacts(video, [{ token: "AUTO-IMPACT", start: 246.317 }]);
  assert.deepEqual(r.video[0].shakes, [1.317]);
  // A shake that sits on its own hit stays, and the second hit within a second gets none of its own.
  const two = shakeOnImpacts([{ type: "clip", start: 0, end: 5, shakes: [2] }], [{ token: "AUTO-BOOM", start: 2 }, { token: "AUTO-IMPACT", start: 2.6 }]);
  assert.deepEqual(two.video[0].shakes, [2]);
});
