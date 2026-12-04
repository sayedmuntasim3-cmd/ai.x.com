import assert from "node:assert/strict";
import { test } from "node:test";
import { FILM_CREW, buildWhoWorked, notOnPath, whoWorkedTable } from "../src/who-worked.mjs";

test("a stage is 'ran' only when its report exists, and the numbers come out of that report", () => {
  const doc = buildWhoWorked({
    film: "deepwater-final",
    at: "2026-12-03T22:00:00.000Z",
    files: {
      "voice-report.json": { durationSeconds: 968.08, integratedLufs: -16.5, truePeakDb: -1.2, lra: 1.7 },
      "words.json": { words: [{}, {}, {}] },
      "agents-plan.json": { shotFindings: [{}, {}] },
      "judge.json": { score: 81, gaps: [{}, {}, {}, {}, {}] },
    },
    report: { critic: { verdict: "pass", findings: [], measures: { relevance: { share: 0.84 } } }, audio: { integratedLufs: -14.2, lra: 4.1 }, thumbnails: [{ id: "TH-A" }, { id: "TH-B" }, { id: "TH-C" }] },
  });
  const row = (/** @type {string} */ module) => doc.rows.find((r) => r.module.startsWith(module));
  assert.equal(row("voice intake")?.ran, true);
  assert.equal(row("voice intake")?.numbers.seconds, "968.1 s");
  assert.equal(row("speech-to-text")?.decided, "3 words timed");
  assert.equal(row("script agents")?.numbers.findings, 2);
  assert.equal(row("critic")?.decided, "pass");
  assert.equal(row("critic")?.numbers.relevance, "84 %");
  assert.equal(row("mix")?.numbers.lra, "4.1 LU");
  assert.equal(row("judge")?.decided, "scored 81/100");
  assert.equal(row("thumbnails")?.numbers.thumbnails, 3);
  assert.equal(row("packaging")?.ran, false, "no s7.md in this run");
  assert.match(String(row("packaging")?.why), /no s7\.md/);
  // A stage that exists but produced nothing is named as not run, with the reason — never left out.
  assert.equal(doc.rows.length, FILM_CREW.length);
  assert.equal(doc.ran + doc.notRun, FILM_CREW.length);
  assert.ok(doc.notRun >= 1);
});

test("the table every ROUND file shows names each module and its 'did not run' reason", () => {
  const doc = buildWhoWorked({ film: "f", files: { "voice-report.json": { durationSeconds: 60 } } });
  const table = whoWorkedTable(doc);
  assert.match(table, /\| module \| role \| ran \| what it decided \| numbers \|/);
  assert.match(table, /voice intake/);
  assert.match(table, /\*\*no\*\*.*did not run — no words\.json/);
  assert.match(table, /module\(s\) ran, \d+ did not run on this film\./);
});

test("an unmerged module is listed as 'did not run' rather than omitted", () => {
  const row = notOnPath({ module: "engine/src/doc-style.mjs", role: "style", why: "its measures are already taken by the critic" });
  assert.equal(row.ran, false);
  assert.equal(row.decided, "did not run");
  assert.match(String(row.why), /already taken by the critic/);
});
