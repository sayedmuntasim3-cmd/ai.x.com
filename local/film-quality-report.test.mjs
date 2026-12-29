import test from "node:test";
import assert from "node:assert/strict";
import { factFindingLines } from "./film-quality-report.mjs";

test("the fact findings behind the safety score are listed by kind, with examples", () => {
  const agents = { agents: [
    { role: "quality-hallucination", findings: [{ scene: "S1", code: "bare-number", detail: '"30" is stated without a unit' }, { scene: "S2", code: "bare-number", detail: '"4" is stated without a unit' }] },
    { role: "research-peer-review", findings: [{ scene: "S3", code: "unnamed-source", detail: "experts said it" }] },
    { role: "story-exposition", findings: [{ scene: "S4", code: "sentence-too-long", detail: "long" }] },
  ] };
  const lines = factFindingLines(agents);
  assert.equal(lines[0], "Fact findings behind the safety score (3):");
  assert.ok(lines.includes("  quality-hallucination bare-number: 2"));
  assert.ok(lines.some((l) => l.includes("S3: experts said it")));
  assert.ok(!lines.some((l) => l.includes("story-exposition")), "only the fact agents the score counts");
  assert.deepEqual(factFindingLines(null), []);
});
