import test from "node:test";
import assert from "node:assert/strict";
import { SYNC, distanceToWord, numberSpokenAt, auditWords, syncAudit, syncFindings } from "../src/sync-audit.mjs";

/** A recording: three words a second, starting at 0 — "The tank wall snapped at 1,600 people". */
const words = [
  { word: "The", start: 0.0, end: 0.2 },
  { word: "tank", start: 0.25, end: 0.55 },
  { word: "wall", start: 0.6, end: 0.95 },
  { word: "snapped", start: 1.0, end: 1.5 },
  { word: "at", start: 1.7, end: 1.85 },
  { word: "1,600", start: 1.9, end: 2.4 },
  { word: "people", start: 2.5, end: 3.0 },
];

test("spoken words are read from words.json and from a bare array", () => {
  assert.equal(auditWords(words).length, 7);
  assert.equal(auditWords({ words }).length, 7);
  assert.equal(auditWords(null).length, 0);
});

test("a moment inside a word is on it; a moment in a pause is not", () => {
  assert.equal(distanceToWord(0.3, auditWords(words)), 0, "inside \"tank\"");
  assert.equal(distanceToWord(1.2, auditWords(words)), 0, "inside \"snapped\"");
  const gap = distanceToWord(1.6, auditWords(words));
  assert.ok(gap !== null && gap > 0 && gap < 0.2, `a pause has a distance, got ${gap}`);
});

test("a number is found where the voice says it, in digits and in words", () => {
  const stated = auditWords(words);
  assert.equal(numberSpokenAt(1600, stated), 1.9);
  assert.equal(numberSpokenAt(9999, stated), null);
  const spelled = auditWords([{ word: "sixteen", start: 4 }, { word: "hundred", start: 4.4 }, { word: "people", start: 4.9 }]);
  assert.equal(numberSpokenAt(1600, spelled), 4);
});

test("a cut on a word start is synced; a cut in a pause past the rule is not", () => {
  const shots = [
    { id: "s1", scene: 1, start: 0.0, end: 1.0, type: "clip" },
    { id: "s2", scene: 1, start: 1.0, end: 1.7, type: "clip" },
  ];
  const onTime = syncAudit({ words, shots });
  assert.equal(onTime.checked, 2);
  assert.equal(onTime.within, 2);
  assert.equal(onTime.pass, true);
  const late = syncAudit({ words, shots: [{ id: "s1", scene: 1, start: 5.0, end: 6.0, type: "clip" }] });
  assert.ok(/** @type {number} */ (late.items[0].off) > SYNC.withinSeconds);
  assert.equal(late.pass, false, "the one picture it could measure was off, so the film is not in sync");
});

test("a number card must land on the spoken number", () => {
  const shots = [
    { id: "n1", scene: 1, start: 1.9, end: 2.4, type: "stat", text: "1,600 people lost their homes" },
    { id: "n2", scene: 2, start: 8.0, end: 9.0, type: "stat", text: "1,600 evacuees" },
  ];
  const audit = syncAudit({ words, shots });
  const numbers = audit.numbers;
  assert.equal(numbers.length, 2);
  assert.equal(numbers[0].off, 0, "the card on the number is on time");
  assert.equal(numbers[1].off, 6.1, "the card six seconds after the number is measured against it");
  assert.equal(syncFindings(audit).pass, false, "half the cards are off, so the film fails");
});

test("a sound cue is measured against the picture change it belongs to", () => {
  const shots = [
    { id: "s1", scene: 1, start: 0, end: 1, type: "clip" },
    { id: "s2", scene: 1, start: 1.0, end: 1.9, type: "clip" },
  ];
  const ok = syncAudit({ words, shots, sfx: [{ id: "hit", kind: "hit", start: 1.05 }] });
  assert.equal(ok.items.find((i) => i.kind === "sfx")?.off, 0.05);
  const early = syncAudit({ words, shots, sfx: [{ id: "hit", kind: "hit", start: 0.4 }] });
  assert.ok(/** @type {number} */ (early.items.find((i) => i.kind === "sfx")?.off) > SYNC.withinSeconds);
});

test("no word timings means nothing is claimed", () => {
  const audit = syncAudit({ words: [], shots: [{ id: "s1", start: 0, end: 2, type: "clip" }] });
  assert.equal(audit.checked, 0);
  assert.equal(audit.pass, null);
  assert.match(audit.note ?? "", /no word timings/);
});

test("a number card is measured against the mention nearest to it, not the film's first (W10)", async () => {
  const { numberSpokenAt } = await import("../src/sync-audit.mjs");
  const w = [{ text: "114", start: 17 }, { text: "x", start: 100 }, { text: "114", start: 262.5 }, { text: "40story", start: 182 }];
  assert.equal(numberSpokenAt(114, w), 17);
  assert.equal(numberSpokenAt(114, w, 262), 262.5);
  assert.equal(numberSpokenAt(40, w, 180), 182);
});
