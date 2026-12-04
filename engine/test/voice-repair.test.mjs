import assert from "node:assert/strict";
import { test } from "node:test";
import { REPAIR_GATES, repairDecision, repairMeasures, repairReport, repairRoles } from "../src/voice-repair.mjs";

const before = { lufs: -18.4, truePeakDb: -2.1, snrDb: 21.0, lra: 2.4, noiseFloorDb: -58, clippedRuns: 0 };
const after = { lufs: -14.0, truePeakDb: -1.2, drySnrDb: 20.5, dryLra: 2.3, dryNoiseFloorDb: -59, clippedRuns: 0 };

test("repairMeasures: both shapes (the master's report and a plain measurement)", () => {
  assert.deepEqual(repairMeasures({ lufs: -14, truePeakDb: -1, drySnrDb: 20, dryLra: 2 }), { lufs: -14, truePeakDb: -1, snrDb: 20, lra: 2, noiseFloorDb: null, clippedRuns: null });
  assert.deepEqual(repairMeasures({ integrated: -14, snrDb: 20, lra: 2 }).lufs, -14);
  assert.equal(repairMeasures(null), null);
});

test("repairDecision: a repair that measures better is kept", () => {
  const d = repairDecision(before, after);
  assert.equal(d.keep, "repaired");
  assert.ok(d.gates.every((g) => g.ok), d.gates.filter((g) => !g.ok).map((g) => g.detail).join("; "));
  assert.equal(repairReport(d).ok, true);
});

test("repairDecision: an unmeasured cleaned voice is never shipped", () => {
  const d = repairDecision(before, { lufs: null });
  assert.equal(d.keep, "original");
  assert.match(d.why, /could not be measured/);
});

test("repairDecision: loudness far from -14 LUFS keeps the original", () => {
  const d = repairDecision(before, { ...after, lufs: -9.5 });
  assert.equal(d.keep, "original");
  assert.match(d.why, /loudness/);
});

test("repairDecision: a noise gap worse by more than 1 dB keeps the original", () => {
  const d = repairDecision(before, { ...after, drySnrDb: before.snrDb - REPAIR_GATES.snrDropDb - 0.1 });
  assert.equal(d.keep, "original");
  assert.match(d.why, /noise/);
});

test("repairDecision: the loudness range (LRA) is never lowered, and clipped runs keep the original", () => {
  const lower = repairDecision(before, { ...after, dryLra: before.lra - REPAIR_GATES.lraDropLu - 0.1 });
  assert.equal(lower.keep, "original");
  assert.match(lower.why, /dynamics/);
  const clipped = repairDecision(before, { ...after, clippedRuns: 2 });
  assert.equal(clipped.keep, "original");
  assert.match(clipped.why, /clipping/);
});

test("repairRoles: the three roles report what they measured and what the film kept", () => {
  const rows = repairRoles(repairDecision(before, after));
  assert.deepEqual(rows.map((r) => r.role), ["voice-voice-guardian", "voice-tone-dynamics", "voice-repair-engineer"]);
  assert.ok(rows.every((r) => r.ran && r.file === "engine/src/voice-repair.mjs"));
  assert.match(rows[0].note, /21 dB -> 20\.5 dB/);
  assert.equal(rows[2].pass, true);
});
