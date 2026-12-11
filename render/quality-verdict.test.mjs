import assert from "node:assert/strict";
import { mkdtempSync, readFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import { CRITICAL_GATES, GATES_VERSION, LIMITS } from "../engine/src/bossism.mjs";
import { main, QUALITY_GATE_BLOCKED, runVerdict, summaryOf } from "./quality-verdict.mjs";

/** The steps of one job in .github/workflows/voice-film.yml, as text blocks. */
function stepsOf(workflow, job) {
  const all = readFileSync(`.github/workflows/${workflow}`, "utf8");
  const start = all.indexOf(`\n  ${job}:\n`);
  assert.ok(start >= 0, `${workflow} has a ${job} job`);
  const body = all.slice(start + 1);
  const rest = body.slice(body.indexOf("    steps:\n") + "    steps:\n".length);
  return rest.split(/\n(?=      - )/).map((s) => s.trimEnd());
}

const step = (steps, name) => {
  const found = steps.find((s) => s.split("\n")[0].includes(`- name: ${name}`));
  assert.ok(found, `the ${name} step exists`);
  return found;
};
const indexOfStep = (steps, name) => steps.findIndex((s) => s.split("\n")[0].includes(`- name: ${name}`));

test("the run verdict: a pass stays green, a delivered draft is a quality block, a failed upload keeps its own cause", () => {
  assert.equal(runVerdict({ gatePassed: true, delivered: true }), "pass");
  assert.equal(runVerdict({ gatePassed: true, delivered: false }), "pass", "a pass is never a failure for this step");
  assert.equal(runVerdict({ gatePassed: false, delivered: true }), "quality-gate-blocked");
  assert.equal(runVerdict({ gatePassed: false, delivered: false }), "technical-failure", "an upload failure is never relabelled");
});

test("a delivered draft writes QUALITY_GATE_BLOCKED to the step summary, in English and Bangla, and fails the step", () => {
  const dir = mkdtempSync(join(tmpdir(), "quality-verdict-"));
  const summary = join(dir, "summary.md");
  const printed = /** @type {string[]} */ ([]);
  const code = main(["--gate", "no", "--delivered", "success", "--why", "critic.relevance"], { summaryPath: summary, print: (l) => printed.push(l) });
  assert.equal(code, 1);
  const text = readFileSync(summary, "utf8");
  assert.match(text, /QUALITY_GATE_BLOCKED/);
  assert.match(text, /did not pass its quality check/);
  assert.match(text, /গুণমান যাচাইয়ে পাস করেনি/);
  assert.match(text, /critic\.relevance/);
  assert.ok(printed.some((l) => l.startsWith("::error title=QUALITY_GATE_BLOCKED::")), "the failure is searchable in the run");
});

test("a technical failure and a pass never fail this step and write no quality block", () => {
  const dir = mkdtempSync(join(tmpdir(), "quality-verdict-"));
  const summary = join(dir, "summary.md");
  assert.equal(main(["--gate", "no", "--delivered", "failure"], { summaryPath: summary, print: () => {} }), 0);
  assert.equal(main(["--gate", "yes", "--delivered", "success"], { summaryPath: summary, print: () => {} }), 0);
  assert.equal(summaryOf({ verdict: "technical-failure" }), "");
});

test("the workflow delivers the draft before it fails, and the verdict step is the last word", () => {
  const steps = stepsOf("voice-film.yml", "finish");

  const gate = step(steps, "Check the finished film");
  assert.match(gate, /\n\s+id: gate\n/, "the gate step keeps an output");
  assert.match(gate, /render\/release-gate\.mjs --report out\/film\.report\.json --file out\/film\.mp4/, "the one real gate decides");
  assert.match(gate, /passed=yes/);
  assert.match(gate, /passed=no/);
  assert.doesNotMatch(gate, /passed=warn|exit 0\s*$/, "a blocked gate is never turned into a pass");

  const deliver = step(steps, "Send the film to the studio (private)");
  assert.match(deliver, /\n\s+id: deliver\n/);
  assert.match(deliver, /--draft/, "a blocked film still goes to the studio as a draft");

  const failureHandler = indexOfStep(steps, "Tell the studio what stopped it");
  const deliverAt = steps.findIndex((s) => s === deliver);
  const verdictAt = indexOfStep(steps, "The quality verdict of this run (a delivered draft fails the run)");
  assert.ok(deliverAt < failureHandler && failureHandler < verdictAt, "the draft is delivered, the generic handler runs first, the verdict is last");

  const verdict = steps[verdictAt];
  assert.match(verdict, /if: success\(\) && steps\.gate\.outputs\.passed == 'no' && steps\.deliver\.outcome == 'success'/, "only a delivered draft after a truly failed gate");
  assert.match(verdict, /render\/quality-verdict\.mjs --gate "\$\{\{ steps\.gate\.outputs\.passed \}\}"/, "the gate's own output is the only source");
  assert.match(verdict, /--delivered "\$\{\{ steps\.deliver\.outcome \}\}"/);

  const artifact = steps.slice(verdictAt + 1).find((s) => s.includes("uses: actions/upload-artifact@v4"));
  assert.ok(artifact, "a diagnostic artifact upload follows the verdict");
  assert.match(artifact, /if: always\(\)/, "a red run still keeps its artifacts");
});

test("no quality threshold moved: the limits, the critical gates and the gates version are the measured ones", () => {
  assert.deepEqual(LIMITS, { minSites: 4, blockSites: 2, unconfirmedShare: 0.3, missingShareRevise: 0.2, missingShareBlock: 0.5, stayScore: 6, maxRevisions: 1, targetLufs: -14, ceilingDbtp: -1 });
  assert.deepEqual([...CRITICAL_GATES], ["research", "claims", "script", "visual", "rights", "master"]);
  assert.equal(GATES_VERSION, 6);
  const workflow = readFileSync(".github/workflows/voice-film.yml", "utf8");
  assert.doesNotMatch(workflow, /release-gate\.mjs[^\n]*--(?:warn|force|skip)/, "the gate is never run with a bypass flag");
});
