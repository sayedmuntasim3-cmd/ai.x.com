import test from "node:test";
import assert from "node:assert/strict";
import { scorecard } from "../src/film-score.mjs";
import { addRecord, calibratedDoctrine, emptyLedger, ledgerJson, parseLedger, recordFromReport } from "../src/craft-memory.mjs";
import { FIXERS, LOOP, fixTitle, lessons, loopRecord, planRound, pressDoctrine, runLoop } from "../src/quality-loop.mjs";
import { EDGES, bestTitle, titleFit, viralPatterns } from "../src/viral-patterns.mjs";
import { SCORECARD_DIMENSIONS } from "../src/film-score.mjs";

/** A finished film's files with a weak title: the kit's second title has the curiosity gap the first one lacks. */
function filmFiles() {
  return {
    "film.frame-judge.json": { dimensions: [
      { id: "title", score: 8.2, measure: "no curiosity gap (how/why/what, or a question)", target: "a stake" },
      { id: "pictureWord", score: 0, measure: "0 pictures", target: "90%" },
      { id: "textPages", score: 0, measure: "93% text cards", target: "12%" },
      { id: "motion", score: 7.6, measure: "86%", target: "90%" },
    ] },
    "upload-kit.json": { title: "The 1928 St. Francis Dam Collapse", titles: ["The 1928 St. Francis Dam Collapse", "Why the St. Francis Dam Failed in 1928", "St. Francis Dam"], tags: ["a", "b", "c", "d", "e"], description: "x".repeat(300), chapters: [], thumbnails: [1, 2, 3] },
  };
}

test("every scorecard dimension has a fixer and a pattern list", () => {
  const p = viralPatterns();
  for (const { id } of SCORECARD_DIMENSIONS) {
    assert.ok(FIXERS[id], `fixer for ${id}`);
    assert.ok(Array.isArray(p[id]) && p[id].length, `patterns for ${id}`);
    for (const x of p[id]) assert.ok(x.source && x.rule, `${id}.${x.id} has rule and source`);
  }
});

test("titleFit prefers the formulas the top titles use; bestTitle keeps the house rules first", () => {
  assert.ok(titleFit("Why the Dam Failed in 1928") > titleFit("the dam"));
  const r = bestTitle(["The 1928 St. Francis Dam Collapse", "Why the St. Francis Dam Failed in 1928"]);
  assert.equal(r.best?.title, "Why the St. Francis Dam Failed in 1928");
});

test("the title fix chooses the film's own better title and the judge's title score rises", () => {
  const files = filmFiles();
  const r = fixTitle(files, { narration: "In 1928 the St. Francis Dam failed" });
  assert.equal(r.changed, true);
  assert.equal(files["upload-kit.json"].title, "Why the St. Francis Dam Failed in 1928");
  assert.equal(files["upload-kit.json"].titles[0], "Why the St. Francis Dam Failed in 1928");
  assert.equal(files["film.frame-judge.json"].dimensions[0].score, 10);
  assert.equal(fixTitle(files).changed, false, "a second run changes nothing");
});

test("runLoop re-scores with the same scorecard and records before and after", () => {
  const files = filmFiles();
  const r = runLoop(files, scorecard, { narration: "In 1928 the St. Francis Dam failed" });
  assert.equal(r.before.scores.title, 8.2);
  assert.equal(r.after.scores.title, 10);
  assert.ok(r.after.score > r.before.score);
  assert.deepEqual(r.fixes.map((f) => f.action), ["title.best"]);
  assert.equal(r.plan.gaps[0].dimension, "pictures", "weakest first");
  assert.equal(r.plan.gaps[0].stage, "render");
  assert.ok(r.plan.gaps.every((g) => g.score < 8));
});

test("the ledger keeps the loop's scores and fixes, and lessons read them back", () => {
  let ledger = emptyLedger();
  const loop = loopRecord(runLoop(filmFiles(), scorecard, {}));
  for (let i = 0; i < 3; i++) {
    const made = recordFromReport({ filmId: `f${i}`, at: `2026-12-1${i}T00:00:00Z`, report: { critic: { verdict: "block", measures: { movingShare: 0.5, cutsIn30: 4 } }, durationSeconds: 600, ...loop, scores: { ...loop.scores, junk: "x", motion: 5 } } });
    assert.equal(made.ok, true);
    ledger = addRecord(ledger, /** @type {any} */ (made).record).ledger;
  }
  const back = parseLedger(ledgerJson(ledger)).ledger;
  assert.equal(back.films[0].scores?.motion, 5);
  assert.equal(back.films[0].scores?.junk, undefined);
  assert.equal(back.films[0].fixes?.[0].action, "title.best");
  const l = lessons(back);
  assert.equal(l.actions["title.best"].tries, 3);
  assert.equal(l.dims.motion.stuck, true);
  assert.equal(l.dims.title.stuck, false);
});

test("pressDoctrine tightens only the targets of stuck dimensions, never loosens, stays in the envelope", () => {
  const d = calibratedDoctrine(emptyLedger(), "default");
  const learned = { films: 3, actions: {}, dims: { motion: { mean: 5, films: 3, stuck: true }, hook: { mean: 9, films: 3, stuck: false } } };
  const { doctrine, pressed } = pressDoctrine(d, learned);
  assert.deepEqual(pressed.map((x) => x.metric), ["movingShare"]);
  assert.ok(doctrine.targets.movingShare.value > d.targets.movingShare.value);
  assert.ok(doctrine.targets.movingShare.value <= 0.95);
  assert.deepEqual(doctrine.targets.cutsIn30, d.targets.cutsIn30);
  assert.equal(pressDoctrine(d, lessons(null)).pressed.length, 0);
});

test("an action tried twice without a gain is routed to its owner, not repeated", () => {
  const files = filmFiles();
  files["film.frame-judge.json"].dimensions[0].score = 6.4;
  const card = scorecard(files);
  const learned = { films: 2, actions: { "title.best": { tries: 2, gained: 0, meanGain: 0 } }, dims: {} };
  const g = planRound(card, learned).gaps.find((x) => x.dimension === "title");
  assert.match(String(g?.note), /without a gain/);
  assert.equal(LOOP.maxRounds, 3);
});

test("every winning edge lands on real scorecard dimensions with its evidence", () => {
  const p = viralPatterns();
  const dims = new Set(SCORECARD_DIMENSIONS.map((d) => d.id));
  for (const e of EDGES.list) {
    assert.ok(e.evidence && e.rule, `${e.id} has rule and evidence`);
    for (const d of e.dims) {
      assert.ok(dims.has(d), `${e.id} names dimension ${d}`);
      assert.ok(p[d].some((x) => x.id === `edge.${e.id}`), `${d} carries edge.${e.id}`);
    }
  }
});
