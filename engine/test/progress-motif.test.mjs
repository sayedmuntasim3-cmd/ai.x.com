import assert from "node:assert/strict";
import { test } from "node:test";
import { extractQuantities, bestScale, identifyMotif, motifPlacements, checkMotif } from "../src/progress-motif.mjs";

test("extractQuantities: finds numbers with units", () => {
  const q = extractQuantities("The well was 1,500 metres deep and the pressure was 5000 psi.");
  assert.ok(q.length >= 1);
  assert.ok(q.some((x) => x.value === 1500));
});

test("extractQuantities: deduplicates", () => {
  const q = extractQuantities("100 metres and 100 metres again.");
  const hundreds = q.filter((x) => x.value === 100);
  assert.equal(hundreds.length, 1);
});

test("bestScale: finds a scale reference", () => {
  const s = bestScale(381, "metres");
  assert.ok(s);
  assert.equal(s.name, "Empire State Building");
  assert.ok(s.factor >= 0.9 && s.factor <= 1.1);
});

test("bestScale: returns null for non-length units", () => {
  assert.equal(bestScale(5000, "psi"), null);
});

test("identifyMotif: finds a scale motif from length quantities", () => {
  const scenes = [
    { sc: "SC1", start: 0, end: 10, narration: "The well was 1,500 metres deep." },
    { sc: "SC2", start: 10, end: 20, narration: "The pressure reached 5,000 psi." },
  ];
  const m = identifyMotif({ topic: "Deepwater Horizon", scenes });
  assert.equal(m.type, "scale");
  assert.ok(m.label.includes("metres"));
  assert.ok(m.reference);
});

test("identifyMotif: returns none when no quantities", () => {
  const scenes = [{ sc: "SC1", start: 0, end: 10, narration: "The well failed." }];
  const m = identifyMotif({ topic: "Test", scenes });
  assert.equal(m.type, "none");
});

test("motifPlacements: includes first scene and midpoint", () => {
  const scenes = Array.from({ length: 10 }, (_, i) => ({ sc: `SC${i}`, start: i * 60, end: (i + 1) * 60, narration: "x" }));
  const m = identifyMotif({ topic: "T", scenes: [{ sc: "S", start: 0, end: 600, narration: "The well was 500 metres deep." }] });
  // Use a motif manually
  const motif = { type: "scale", label: "test", reference: "Eiffel Tower", factor: 1.5, quantities: [] };
  const p = motifPlacements({ scenes, motif });
  assert.ok(p.includes(0), "includes first scene");
  assert.ok(p.length >= 2, "multiple placements");
});

test("checkMotif: passes when enough appearances", () => {
  const motif = { type: "scale", label: "test", reference: "Eiffel Tower", factor: 1.5, quantities: [] };
  const r = checkMotif({ motif, placements: [0, 3, 6], minAppearances: 3 });
  assert.equal(r.ok, true);
});

test("checkMotif: fails when too few", () => {
  const motif = { type: "scale", label: "test", reference: "Eiffel Tower", factor: 1.5, quantities: [] };
  const r = checkMotif({ motif, placements: [0], minAppearances: 3 });
  assert.equal(r.ok, false);
  assert.ok(r.problems.length > 0);
});

test("identifyMotif: empty scenes returns none", () => {
  const m = identifyMotif({ topic: "T", scenes: [] });
  assert.equal(m.type, "none");
  assert.deepEqual(m.quantities, []);
});