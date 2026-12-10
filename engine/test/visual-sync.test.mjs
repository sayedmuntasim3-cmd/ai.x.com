import test from "node:test";
import assert from "node:assert/strict";
import { visualWords, visualSync, retimeToWords, entityGaps, visualSyncFindings } from "../src/visual-sync.mjs";

const W = (text, start) => ({ text, start, end: start + 0.4 });
const words = [W("The", 0), W("hotel", 0.5), W("opened", 1), W("in", 1.5), W("1981.", 2), W("Investigators", 4), W("found", 4.6), W("the", 5), W("rods", 5.2)];
const shots = [
  { id: "a", start: 0, end: 4, brief: "the hotel lobby, 1981" },
  { id: "b", start: 4, end: 6.4, brief: "a crowd dancing" },
  { id: "c", start: 6.4, end: 9, brief: "steel rods and nuts" },
];

test("extracts concrete visual words", () => {
  const v = visualWords(words).map((x) => x.word);
  assert.deepEqual(v, ["hotel", "1981", "investigators", "rods"]);
});

test("measures accuracy and lag", () => {
  const r = visualSync({ words, shots });
  assert.equal(r.total, 4);
  assert.equal(r.onScreen, 2); // hotel, 1981 on screen; investigators and rods are not
  assert.equal(r.landed, 2); // rods: matching shot starts 1.2 s late
  assert.ok(r.noPicture >= 1);
  assert.equal(r.searchRequests[0].entity, "investigators");
  assert.equal(r.pass, false);
  assert.equal(visualSyncFindings(r).pass, false);
});

test("retime pulls the next shot's cut onto the word", () => {
  const x = retimeToWords(shots, { words });
  assert.equal(x.moved, 1);
  assert.ok(x.shots[2].start <= 5.2);
  assert.ok(x.after.accuracy > x.before.accuracy);
  assert.equal(x.shots[1].end, x.shots[2].start);
});

test("entityGaps asks the search stage only for uncovered entities", () => {
  const g = entityGaps(words, [{ kind: "object", name: "hotel" }], "Hyatt Regency");
  assert.deepEqual(g.map((x) => x.name), ["investigators", "rods"]);
  assert.equal(g[1].queries[0], "rods Hyatt Regency");
});
