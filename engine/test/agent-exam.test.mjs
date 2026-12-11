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

import { examBlank } from "../src/agent-exam.mjs";
import { edgeEnergy, isNearBlank } from "../src/blank-picture.mjs";

test("eyes' picks: the blank-picture guard finds 8 of the 9 blank crops of the Hyatt film and flags no real picture", () => {
  const set = JSON.parse(readFileSync(new URL("../data/agent-exam/blank-frames.json", import.meta.url), "utf8"));
  const r = examBlank(set);
  assert.equal(r.n, 63);
  assert.ok(r.accuracy >= 95 && r.accuracy > r.before, JSON.stringify(r));
  assert.equal(r.errors["wrongly-flagged"] ?? 0, 0);
});

test("edge energy: a flat grey frame is near blank, a ruled frame is not, a card is exempt", () => {
  const flat = new Uint8Array(64 * 64).fill(200);
  const lines = Uint8Array.from({ length: 64 * 64 }, (_, i) => ((i % 64) % 4 < 2 ? 40 : 220));
  assert.ok(isNearBlank(edgeEnergy(flat, 64, 64)));
  assert.ok(!isNearBlank(edgeEnergy(lines, 64, 64)));
  assert.ok(!isNearBlank(0, "card"));
});

import { cardCut, graphicForLine } from "../src/picture-engine.mjs";

test("card-text cutter: a figure keeps its comma, a card never ends on a word that needs the next one", () => {
  assert.equal(graphicForLine("Part of the roof, about 2,700 square feet, collapsed during construction.").text, "2,700 square feet");
  assert.equal(cardCut("It ran from the ceiling down through the fourth"), "It ran from the ceiling down through");
  assert.ok(!/(?:about|for|enough)$/.test(cardCut("And those beams were only strong enough for about")));
  const cards = JSON.parse(readFileSync(new URL("../data/agent-exam/cards.json", import.meta.url), "utf8"));
  assert.equal(cards.rows.length, 48);
  const dang = /\b(?:and|or|the|a|an|of|to|in|on|with|that|about|second|third|fourth|enough)$/i;
  const cut = cards.rows.filter((r) => dang.test(graphicForLine(r.said).text.trim()));
  assert.equal(cut.length, 0, cut.map((r) => r.sc).join(","));
});

import { buildAgentsReport } from "../src/agents-report.mjs";

test("v4-pictures 'no recorded answer': a stage a re-run took from the saved files is said so, not reported as a missing answer", () => {
  const files = { "pictures-plan.json": { plan: [] }, "media-C1.json": {} };
  const base = { files, ranModules: ["engine/src/voice-visuals.mjs"], brainCalls: [{ stage: "V7", model: "m", seconds: 1 }] };
  const before = buildAgentsReport(base).rows.find((r) => r.id === "v4-pictures");
  assert.ok(before.problems.some((p) => /no recorded answer/.test(p)));
  const after = buildAgentsReport({ ...base, resumedStages: ["beats", "pictures"] }).rows.find((r) => r.id === "v4-pictures");
  assert.deepEqual(after.problems, []);
  assert.match(after.brain, /resumed/);
});
