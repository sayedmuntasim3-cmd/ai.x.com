import assert from "node:assert/strict";
import test from "node:test";
import { OWNERS, proofMarkdown, proofNumbers } from "../src/proof-numbers.mjs";

test("box 12: the proof numbers of a fixture film, each miss naming the file that owns it", () => {
  const video = [
    ...Array.from({ length: 10 }, (_, i) => ({ start: i * 3, url: `https://p/${i % 8}.jpg` })), // 10 pictures, 8 distinct, all in the first 30 s
    { start: 31, graphic: { template: "geomap" } }, { start: 40, counter: true },
  ];
  const p = proofNumbers({
    video, planned: { designed: 3 }, report: { master: { black: [{ start: 12, end: 13 }], freezes: [], verdict: "pass" } },
    match: { share: 85, matched: 17, shots: 20 }, sound: { parts: [{ id: "sync", measured: true, value: { off: 0 }, reason: "3 graphic number(s) matched" }] }, soft: 2,
  });
  const by = Object.fromEntries(p.numbers.map((n) => [n.id, n]));
  assert.equal(by.distinctPictures.value, 0.8);
  assert.equal(by.distinctPictures.ok, false);
  assert.equal(by.namesSubject.ok, false);
  assert.equal(by.blackFrames.value, 1);
  assert.equal(by.freezes.ok, true);
  assert.equal(by.cardsDrawn.ok, false, "3 planned, 2 drawn");
  assert.equal(by.firstThirtyCuts.value, 10);
  assert.equal(by.syncOffsets.ok, true);
  assert.equal(by.masterGate.ok, true);
  assert.equal(by.softPictures.ok, false);
  assert.equal(p.measured, 9);
  assert.equal(p.misses.length, 5);
  assert.ok(p.misses.every((m) => /fix in [a-z/.-]+\.m?js/.test(m)));
  assert.match(p.misses[0], new RegExp(OWNERS.distinctPictures.replace(/[./]/g, "\\$&")));
  assert.match(proofMarkdown(p), /\| softPictures \| 2 \| 0 left \| NO \|/);
});

test("box 12: a number the run did not write is not measured and never a pass", () => {
  const p = proofNumbers({});
  assert.equal(p.measured, 0);
  assert.equal(p.misses.length, 0);
  assert.ok(p.numbers.every((n) => n.ok === null && /^not measured/.test(n.reason)));
});
