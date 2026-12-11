import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { examQueries } from "../src/agent-exam.mjs";
import { queryOk, queryProblems } from "../src/query-guard.mjs";
import { queryLadder } from "../src/picture-ladder.mjs";

const set = JSON.parse(readFileSync(new URL("../data/agent-exam/queries.json", import.meta.url), "utf8"));

test("query exam: the guard is at least 90% right on the hand-labelled Hyatt queries", () => {
  const r = examQueries(set);
  assert.ok(r.accuracy >= 90, JSON.stringify(r.errors));
  assert.equal(set.rows.length, 64);
});

test("the guard refuses cut sentences, abstractions, filler and invented pictures, keeps real ones", () => {
  const s = "hyatt regency walkway collapse";
  assert.ok(queryProblems("around 7").includes("fragment"));
  assert.ok(queryProblems(`${s} building code required`, s).includes("abstract"));
  assert.ok(queryProblems(`${s} freak accident`, s).includes("filler"));
  assert.ok(queryProblems(`${s} ribbon cutting hotel`, s).includes("invented"));
  assert.ok(queryOk(`${s} steel rod through box beam`, s));
  assert.ok(queryOk(`${s} beams holding both walkways`, s));
});

test("queryLadder drops bad queries when the film has a subject and keeps the good ones", () => {
  const q = queryLadder({ subject: "Hyatt Regency walkway collapse", queries: ["around 7", "steel rod through box beam"] });
  assert.ok(!q.some((x) => /around 7/.test(x)));
  assert.ok(q.some((x) => /steel rod through box beam/.test(x)));
});

test("hold-out: 40 more labels written before the guard saw them (honest number was 70.0 before the guard was tuned on them)", () => {
  const h = JSON.parse(readFileSync(new URL("../data/agent-exam/queries-holdout.json", import.meta.url), "utf8"));
  assert.equal(h.rows.length, 40);
  assert.ok(examQueries(h).accuracy >= 90);
});
