import test from "node:test";
import assert from "node:assert/strict";
import { proveLabels } from "../src/label-proof.mjs";

test("with no topic lock a name still leaves a picture that does not name the person", () => {
  const video = [
    { id: "a", type: "clip", start: 0, end: 3, sourceTitle: "Coast Guard crew on a rescue boat", moment: { kind: "lowerThird", data: { text: "Andrea Fleytas" } } },
    { id: "b", type: "clip", start: 3, end: 6, sourceTitle: "Christopher Pleasant sworn in at the hearing", moment: { kind: "lowerThird", data: { text: "Christopher Pleasant" } } },
    { id: "c", type: "clip", start: 6, end: 9, sourceTitle: "A boat at sea", moment: { kind: "number", data: { number: "30", unit: "minutes" } } },
  ];
  const r = proveLabels(video, { lock: null, captions: [] });
  assert.equal(video[0].moment, undefined);
  assert.ok(video[1].moment && video[2].moment);
  assert.equal(r.removed.length, 1);
});
