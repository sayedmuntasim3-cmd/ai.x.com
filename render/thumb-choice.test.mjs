import assert from "node:assert/strict";
import { test } from "node:test";
import { alike, categoryOf, mayMark, pickSet, thumbJobs } from "./thumb-pop.mjs";

const m = (/** @type {string} */ id, /** @type {any} */ x = {}) => ({ id, title: `Breach of the dam ${id}`, whole: 1, focus: { x: 0.5, y: 0.5 }, ...x });
const w = (/** @type {string} */ words, /** @type {string} */ device, idea = device) => ({ words, device, idea, proof: `${words} was said in the film, in a sentence of its own.` });
const c = (/** @type {any} */ mm, /** @type {any} */ ww, /** @type {number} */ s, category = "whole", /** @type {any} */ x = {}) => ({ m: mm, w: ww, fit: 0, t: { words: ww.words, moment: mm.id, category, score10: s, salientPct: 50, view: "photo", credit: {}, ...x } });

test("three different lines on three pictures beat three better readings of one", () => {
  const [a, b, d] = [m("a"), m("b"), m("d")], [x, y, z] = [w("HIDDEN FLAW", "hidden"), w("THE TEST SAID NO", "test"), w("NO OUTSIDE REVIEW", "unreviewed")];
  const { set } = pickSet([c(a, x, 9.8), c(b, x, 9.7), c(d, x, 9.6), c(a, y, 9.2, "verdict"), c(b, y, 9.1, "verdict"), c(d, z, 8.8)]);
  assert.equal(new Set(set.map((t) => t.t.words)).size, 3);
  assert.equal(new Set(set.map((t) => t.t.moment)).size, 3);
});

test("two strong ones ship when the third would only repeat, and the log says so", () => {
  const a = m("a"), x = w("HIDDEN FLAW", "hidden"), y = w("THE TEST SAID NO", "test");
  const { set, why } = pickSet([c(a, x, 9), c(a, y, 9, "verdict"), c(a, w("NO REVIEW AT ALL", "unreviewed"), 3)]);
  assert.equal(set.length, 2);
  assert.match(why, /no further different idea/);
});

test("lines that share a word are alike; one picture with one line and one view is the same thumbnail", () => {
  const a = m("a"), b = m("b");
  assert.ok(alike(c(a, w("WARNED 8 YEARS BEFORE", "ahead"), 9), c(b, w("THEY WERE WARNED", "warned"), 9)) > alike(c(a, w("WARNED 8 YEARS BEFORE", "ahead"), 9), c(b, w("5 PIPES GONE", "part"), 9)));
  assert.equal(alike(c(a, w("X FLAW", "hidden"), 9), c(a, w("X FLAW", "hidden"), 9)), Infinity);
});

test("a ring only where both looks agree, on a picture whose own record says that something broke", () => {
  const sure = { x: 0.52, y: 0.5, r: 0.1, sure: 0.9 };
  assert.equal(mayMark(m("a", { point: sure })), true);
  assert.equal(mayMark(m("a", { point: { ...sure, sure: 0.3 } })), false);
  assert.equal(mayMark(m("a", { point: { ...sure, x: 0.9 } })), false, "the two looks point to different places");
  assert.equal(mayMark(m("a", { title: "First water into the aqueduct", point: sure })), false);
  assert.equal(mayMark(m("a", { title: "St. Francis Dam before the failure", point: sure })), false);
  assert.equal(mayMark(m("a", { whole: 0.1, point: sure })), false);
  const jobs = thumbJobs([m("a", { point: sure }), m("b")], [w("HIDDEN FLAW", "hidden", "fault"), w("11 DEAD", "toll", "stake")], () => true, null);
  assert.deepEqual([...new Set(jobs.filter((j) => j.mark).map((j) => `${j.m.id} ${j.w.words}`))], ["a HIDDEN FLAW"]);
});

test("the reason to click comes from the mark, the line and the picture", () => {
  assert.equal(categoryOf(w("X", "hidden"), m("a"), { mark: "ring" }), "spot");
  assert.equal(categoryOf(w("X", "fine"), m("a")), "verdict");
  assert.equal(categoryOf(w("X", "hidden"), m("a", { title: "The rig on fire" })), "moment");
  assert.equal(categoryOf(w("X", "hidden"), m("a", { title: "A car", whole: 0.1 })), "aftermath");
});
