import assert from "node:assert/strict";
import { mkdtempSync, readFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import { CRITICAL_GATES, GATES_VERSION, LIMITS } from "../engine/src/bossism.mjs";
import { main, QUALITY_GATE_BLOCKED, runVerdict, summaryOf } from "./quality-verdict.mjs";

/** Return the named steps in one workflow job, preserving their order. */
function stepsOf(workflow, job) {
  const all = readFileSync(`.github/workflows/${workflow}`, "utf8");
  const start = all.indexOf(`\n  ${job}:\n`);
  assert.ok(start >= 0, `${workflow} has a ${job} job`);
  const body = all.slice(start + 1);
  const marker = "    steps:\n";
  const at = body.indexOf(marker);
  assert.ok(at >= 0, `${job} has steps`);
  return body.slice(at + marker.length).split(/\n(?=      - )/).map((s) => s.trimEnd());
}
const step = (steps, name) => {
  const found = steps.find((s) => s.split("\n")[0].includes(`- name: ${name}`));
  assert.ok(found, `the ${name} step exists`);
  return found;
};
const indexOfStep = (steps, name) => steps.findIndex((s) => s.split("\n")[0].includes(`- name: ${name}`));

test("a passed gate stays green; a delivered blocked draft fails; a failed upload keeps its real cause", () => {
  assert.equal(runVerdict({ gatePassed: true, delivered: true }), "pass");
  assert.equal(runVerdict({ gatePassed: true, delivered: false }), "technical-failure", "a release-ready film whose upload failed is still a technical failure");
  assert.equal(runVerdict({ gatePassed: false, delivered: true }), "quality-gate-blocked");
  assert.equal(runVerdict({ gatePassed: false, delivered: false }), "technical-failure");
});

test("a blocked draft writes a searchable bilingual summary and fails only the quality verdict step", () => {
  const dir = mkdtempSync(join(tmpdir(), "quality-verdict-"));
  const summary = join(dir, "summary.md");
  const printed = [];
  const code = main(["--gate", "no", "--delivered", "success", "--why", "critic.relevance"], {
    summaryPath: summary,
    print: (line) => printed.push(line),
  });
  assert.equal(code, 1);
  const written = readFileSync(summary, "utf8");
  assert.match(written, new RegExp(QUALITY_GATE_BLOCKED));
  assert.match(written, /did not pass its quality check/);
  assert.match(written, /গুণমান যাচাইয়ে পাস করেনি/);
  assert.match(written, /critic\.relevance/);
  assert.ok(printed.some((line) => line.startsWith(`::error title=${QUALITY_GATE_BLOCKED}::`)));
});

test("a technical failure is never relabelled and a passing gate writes no quality-block summary", () => {
  const dir = mkdtempSync(join(tmpdir(), "quality-verdict-"));
  const summary = join(dir, "summary.md");
  assert.equal(main(["--gate", "no", "--delivered", "failure"], { summaryPath: summary, print: () => {} }), 0);
  assert.equal(main(["--gate", "yes", "--delivered", "success"], { summaryPath: summary, print: () => {} }), 0);
  assert.equal(summaryOf({ verdict: "technical-failure" }), "");
  assert.equal(readFileSync(summary, "utf8"), "");
});

test("the workflow delivers a blocked film as draft, marks the run red, and still uploads diagnostics", () => {
  const steps = stepsOf("voice-film.yml", "finish");
  const gate = step(steps, "Check the finished film");
  assert.match(gate, /\n\s+id: gate\n/);
  assert.match(gate, /render\/release-gate\.mjs --report out\/film\.report\.json --file out\/film\.mp4/);
  assert.match(gate, /passed=yes/);
  assert.match(gate, /passed=no/);
  assert.doesNotMatch(gate, /passed=warn|exit 0\s*$/);

  const deliver = step(steps, "Send the film to the studio (private)");
  assert.match(deliver, /\n\s+id: deliver\n/);
  assert.match(deliver, /--draft/, "a blocked film still reaches Studio as a private draft");

  const failureAt = indexOfStep(steps, "Tell the studio what stopped it");
  const deliverAt = steps.indexOf(deliver);
  const verdictAt = indexOfStep(steps, "The quality verdict of this run (a delivered draft fails the run)");
  assert.ok(deliverAt < failureAt && failureAt < verdictAt, "draft delivery and generic technical-failure reporting precede the quality verdict");

  const verdict = steps[verdictAt];
  assert.match(verdict, /if: success\(\) && steps\.gate\.outputs\.passed == 'no' && steps\.deliver\.outcome == 'success'/);
  assert.match(verdict, /render\/quality-verdict\.mjs --gate "\$\{\{ steps\.gate\.outputs\.passed \}\}"/);
  assert.match(verdict, /--delivered "\$\{\{ steps\.deliver\.outcome \}\}"/);

  const artifactAt = steps.findIndex((s, i) => i > verdictAt && s.includes("uses: actions/upload-artifact@v4"));
  assert.ok(artifactAt > verdictAt, "the diagnostic artifact upload follows the red verdict");
  assert.match(steps[artifactAt], /if: always\(\)/, "a red quality verdict never discards its diagnostic artifact");
});

test("the release thresholds and gate version are unchanged", () => {
  assert.deepEqual(LIMITS, {
    minSites: 4,
    blockSites: 2,
    unconfirmedShare: 0.3,
    missingShareRevise: 0.2,
    missingShareBlock: 0.5,
    stayScore: 6,
    maxRevisions: 1,
    targetLufs: -14,
    ceilingDbtp: -1,
  });
  assert.deepEqual([...CRITICAL_GATES], ["research", "claims", "script", "visual", "rights", "master"]);
  assert.equal(GATES_VERSION, 6);
});
