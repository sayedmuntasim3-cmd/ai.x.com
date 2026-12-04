import assert from "node:assert/strict";
import { test } from "node:test";
import { subjectSpokenAt, checkJit, suggestStart } from "../src/jit-context.mjs";

test("subjectSpokenAt: finds when subject is spoken", () => {
  const scenes = [
    { sc: "SC1", start: 0, end: 10, narration: "The well was 1,500 metres deep." },
    { sc: "SC2", start: 10, end: 20, narration: "The cement failed under pressure." },
  ];
  const t = subjectSpokenAt("cement failed", scenes);
  assert.equal(t, 10);
});

test("subjectSpokenAt: returns null when not found", () => {
  const scenes = [{ sc: "SC1", start: 0, end: 10, narration: "The well was deep." }];
  assert.equal(subjectSpokenAt("rocket launch", scenes), null);
});

test("checkJit: in-time card passes", () => {
  const shots = [{ id: "SC1-1", type: "document", subject: "cement failed", start: 10.5, end: 13, scene: "SC1" }];
  const scenes = [
    { sc: "SC1", start: 0, end: 10, narration: "The well was deep." },
    { sc: "SC2", start: 10, end: 20, narration: "The cement failed under pressure." },
  ];
  const r = checkJit({ shots, scenes }, { tolerance: 3 });
  assert.equal(r.inTimeCount, 1);
  assert.equal(r.problems.length, 0);
});

test("checkJit: misaligned card is flagged", () => {
  const shots = [{ id: "SC1-1", type: "document", subject: "cement failed", start: 0, end: 3, scene: "SC1" }];
  const scenes = [
    { sc: "SC1", start: 0, end: 10, narration: "The well was deep." },
    { sc: "SC2", start: 10, end: 20, narration: "The cement failed under pressure." },
  ];
  const r = checkJit({ shots, scenes }, { tolerance: 3 });
  assert.equal(r.inTimeCount, 0);
  assert.ok(r.problems.length > 0);
});

test("checkJit: subject not in narration is flagged", () => {
  const shots = [{ id: "SC1-1", type: "quote", subject: "rocket launch pad", start: 5, end: 8, scene: "SC1" }];
  const scenes = [{ sc: "SC1", start: 0, end: 10, narration: "The well was deep." }];
  const r = checkJit({ shots, scenes });
  assert.ok(r.problems.some((p) => /not found/i.test(p)));
});

test("checkJit: non-card shots are skipped", () => {
  const shots = [{ id: "SC1-1", type: "photo-2.5D", subject: "well", start: 0, end: 5, scene: "SC1" }];
  const scenes = [{ sc: "SC1", start: 0, end: 10, narration: "The well was deep." }];
  const r = checkJit({ shots, scenes });
  assert.equal(r.totalCount, 0);
});

test("suggestStart: returns spoken time", () => {
  const s = suggestStart({ shotId: "x", spokenAt: 10.5, cardStart: 0 });
  assert.equal(s, 10.5);
});

test("suggestStart: null when not spoken", () => {
  assert.equal(suggestStart({ shotId: "x", spokenAt: null, cardStart: 0 }), null);
});

test("checkJit: empty inputs return empty", () => {
  const r = checkJit({}, {});
  assert.equal(r.totalCount, 0);
  assert.deepEqual(r.problems, []);
});
test("checkJit: a card in the middle of a long scene that names it is on time", () => {
  const shots = [{ id: "SC2-3", type: "quote", subject: "cement failed", start: 17, end: 20, scene: "SC2" }];
  const scenes = [{ sc: "SC2", start: 10, end: 22, narration: "The cement failed under pressure." }];
  const r = checkJit({ shots, scenes }, { tolerance: 3 });
  assert.equal(r.inTimeCount, 1);
  assert.equal(r.cards[0].delta, 0);
});
