import assert from "node:assert/strict";
import test from "node:test";
import { BUDGET_MINUTES, MEASURED_BEFORE, PLANNED_MINUTES, PLANNED_TOTAL, plainReason, retryOnce, stageReport } from "../src/stage-budget.mjs";

test("box 11: the plan for a 9-minute voice sums to 55 minutes, under the 60-minute promise", () => {
  assert.equal(PLANNED_TOTAL, 55);
  assert.ok(PLANNED_TOTAL < BUDGET_MINUTES);
  assert.deepEqual(PLANNED_MINUTES, { intake: 2, listen: 8, understand: 5, pictures: 14, lookAtPictures: 6, prepare: 4, renderParts: 8, join: 2, finish: 6 });
});

test("box 11: the last real Hyatt film (251 min) is shown against the plan, and its worst stage is named", () => {
  const last = MEASURED_BEFORE[2];
  const r = stageReport({ listenAndPlan: last.listenAndPlan, lookAtPictures: last.lookAtPictures, prepare: 4, renderParts: last.renderParts, join: 2, finish: last.finish });
  assert.equal(r.worst, "listenAndPlan");
  assert.equal(r.stages[0].planned, 29);
  assert.equal(r.stages[0].over, 164);
  assert.equal(r.withinBudget, false);
  assert.equal(stageReport({ listenAndPlan: 25, lookAtPictures: 6, prepare: 4, renderParts: 8, join: 2, finish: 6 }).withinBudget, true);
  assert.equal(stageReport({}).actualTotal, null, "no numbers, no claim");
});

test("box 11: a stage that stops is retried once, then reported in plain words; it never loops", async () => {
  /** @type {string[]} */
  const log = [];
  let calls = 0;
  const ok = await retryOnce("pictures", async () => { calls += 1; if (calls === 1) throw new Error("fetch failed"); return "done"; }, { log: (l) => log.push(l), sleep: async () => {} });
  assert.equal(ok, "done");
  assert.equal(calls, 2);
  assert.match(log[0], /pictures: stopped \(the network dropped\); trying once more/);
  calls = 0;
  await assert.rejects(retryOnce("pictures", async () => { calls += 1; throw new Error("429 daily limit"); }, { sleep: async () => {} }), (e) => { assert.equal(calls, 2); assert.match(/** @type {any} */ (e).plain, /pictures stopped twice\. First: a free service's daily limit was reached/); return true; });
  assert.equal(plainReason(new Error("x".repeat(400))).length, 160);
});
