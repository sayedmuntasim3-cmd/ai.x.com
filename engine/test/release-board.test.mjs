import assert from "node:assert/strict";
import { test } from "node:test";
import { releaseDecision, runChecks, standardChecklist } from "../src/release-board.mjs";

test("releaseDecision: all pass → release", () => {
  const checks = [{ name: "A", status: "pass" }, { name: "B", status: "pass" }];
  const r = releaseDecision(checks);
  assert.equal(r.release, true);
  assert.equal(r.passed, 2);
  assert.equal(r.failed, 0);
  assert.equal(r.blockers.length, 0);
});

test("releaseDecision: one fail → no release", () => {
  const checks = [{ name: "A", status: "pass" }, { name: "B", status: "fail", detail: "missing" }];
  const r = releaseDecision(checks);
  assert.equal(r.release, false);
  assert.equal(r.failed, 1);
  assert.deepEqual(r.blockers, ["B"]);
});

test("releaseDecision: warn does not block", () => {
  const checks = [{ name: "A", status: "warn" }];
  const r = releaseDecision(checks);
  assert.equal(r.release, true);
  assert.equal(r.warned, 1);
});

test("releaseDecision: empty checks → release", () => {
  const r = releaseDecision([]);
  assert.equal(r.release, true);
  assert.equal(r.total, 0);
});

test("runChecks: runs functions and collects results", () => {
  const fns = [() => ({ name: "X", status: "pass" }), () => ({ name: "Y", status: "fail" })];
  const r = runChecks(fns);
  assert.equal(r.length, 2);
  assert.equal(r[0].name, "X");
});

test("runChecks: catches errors", () => {
  const fns = [() => { throw new Error("boom"); }];
  const r = runChecks(fns);
  assert.equal(r.length, 1);
  assert.equal(r[0].status, "fail");
});

test("standardChecklist: all true → all pass/warn", () => {
  const c = standardChecklist({ hasNarration: true, hasShots: true, hasTimeline: true, hasCaptions: true, hasPackaging: true, hasRights: true, hasResearch: true, hasClaims: true, openLoopsPaid: true, hookPasses: true, noDeadSpots: true });
  const r = releaseDecision(c);
  assert.equal(r.release, true);
  assert.equal(r.failed, 0);
});

test("standardChecklist: missing narration → blocker", () => {
  const c = standardChecklist({ hasNarration: false });
  const r = releaseDecision(c);
  assert.equal(r.release, false);
  assert.ok(r.blockers.includes("Narration exists"));
});