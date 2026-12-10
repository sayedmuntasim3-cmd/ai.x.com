import test from "node:test";
import assert from "node:assert/strict";
import { PLACE5, buildAgentsReport, agentsReportMarkdown } from "../src/agents-report.mjs";

test("every Place 5 agent is in the card, each with a status", () => {
  const r = buildAgentsReport({ files: {}, ranModules: ["engine/src/shot-plan.mjs"] });
  assert.equal(r.total, PLACE5.length);
  assert.ok(r.rows.every((x) => typeof x.proof === "string" && x.proof.length > 0));
});

test("an agent with no trace is NO, not silently yes; with no coverage at all it is unmeasured", () => {
  const some = buildAgentsReport({ files: {}, ranModules: ["engine/src/sync-audit.mjs"] });
  assert.equal(some.rows.find((x) => x.id === "sync-audit")?.ran, true);
  assert.equal(some.rows.find((x) => x.id === "attention")?.ran, false);
  const none = buildAgentsReport({ files: {}, ranModules: null });
  assert.ok(none.failing.length > 0);
});

test("a brain agent must say which brain answered", () => {
  const files = { "beats.json": {} };
  const silent = buildAgentsReport({ files, ranModules: [] });
  assert.equal(silent.rows.find((x) => x.id === "v3-director")?.brain, "not said");
  assert.ok(silent.failing.some((x) => x.startsWith("v3-director")));
  const real = buildAgentsReport({ files, ranModules: [], brainCalls: [{ stage: "V3", model: "m1", seconds: 3 }] });
  assert.match(real.rows.find((x) => x.id === "v3-director")?.brain ?? "", /^real: m1 x1/);
  const fb = buildAgentsReport({ files, ranModules: [], codeStages: ["V3"] });
  assert.equal(fb.rows.find((x) => x.id === "v3-director")?.brain, "code fallback");
});

test("quality numbers come from the agent's own file; markdown renders", () => {
  const r = buildAgentsReport({ files: { "sync-audit.json": { share: 0.97, worst: [] }, "attention.json": { score: 61, findings: ["x"] } }, ranModules: [] });
  assert.equal(r.rows.find((x) => x.id === "sync-audit")?.quality?.value, 0.97);
  assert.match(agentsReportMarkdown(r), /Agent report card/);
});
