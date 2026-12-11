import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { combineJudges, MEASURED_LABEL, measuredFacts, measuredJudge, measuredShotLists } from "../src/measured-judge.mjs";
import { judgeFrames } from "../src/frame-judge.mjs";
import { swapsFromOrders } from "../src/judge-revise.mjs";

// Real artifacts of two Hyatt runs (GitHub Actions 48623848529 and 48670780051), trimmed to the facts the judge reads.
// The Boss watched both: run 1 about 1/10 (all text cards, no pictures), run 3 about 3/10 (grey scans, blanks, repeats).
const films = JSON.parse(readFileSync(new URL("./fixtures/hyatt-measured.json", import.meta.url), "utf8"));
const judge = (/** @type {string} */ k) => { const f = films[k]; return measuredJudge(measuredFacts(f), measuredShotLists(f)); };

test("calibration on the two real Hyatt films: ranked in the Boss's order and within 1.5 of his scores", () => {
  const a = judge("hyatt1"), b = judge("hyatt3");
  assert.ok(a.score !== null && b.score !== null && a.score < b.score, `${a.score} vs ${b.score}`);
  assert.ok(Math.abs(/** @type {number} */ (a.score) - 1) <= 1.5, `run 1: ${a.score}`);
  assert.ok(Math.abs(/** @type {number} */ (b.score) - 3) <= 1.5, `run 3: ${b.score}`);
  assert.equal(a.basis, MEASURED_LABEL);
  assert.equal(a.ready, false);
});

test("the plan alone (7.1 for the all-card film) cannot lift the score above the measured ceiling", () => {
  const f = films.hyatt1;
  const plan = judgeFrames({ timeline: { ...f.timeline, music: [], sfx: [] }, sound: f.sound });
  const m = measuredJudge(measuredFacts(f), measuredShotLists(f));
  const c = combineJudges(plan, m, 0);
  assert.ok((plan.score ?? 0) > 5, `plan ${plan.score}`);
  assert.ok(/** @type {number} */ (c.score) <= 1, `combined ${c.score}`);
  assert.equal(c.basis, MEASURED_LABEL);
  assert.equal(c.ready, false);
  assert.ok(c.weaknesses.every((/** @type {any} */ w) => w.text.en && w.text.bn));
  assert.match(c.weaknesses[0].text.en, /cannot be over/);
});

test("with a vision model that read 5 or more frames the record says it was watched", () => {
  const f = films.hyatt3;
  const c = combineJudges(judgeFrames({ timeline: f.timeline }), judge("hyatt3"), 12);
  assert.match(c.basis, /watched/);
  assert.ok(c.score !== null && c.score <= 3);
});

test("the fallback score feeds the auto-revision: picture orders become swaps from the edit pack", () => {
  const f = films.hyatt3;
  const m = judge("hyatt3");
  const orders = combineJudges(judgeFrames({ timeline: f.timeline }), m, 0).fixOrders;
  const repeat = m.fixOrders.find((o) => o.dimension === "variety");
  assert.ok(repeat && repeat.auto && repeat.shots.length > 0, "a repeat order exists");
  const pack = { shots: repeat.shots.map((/** @type {string} */ id) => ({ id, pick: { id: `p-${id}` }, candidates: [{ id: `c-${id}`, mediaUrl: "https://x/y.jpg", sourcePageUrl: "https://commons.wikimedia.org/x", licence: "Public domain" }] })) };
  const s = swapsFromOrders(orders, pack);
  assert.ok(s.swaps.length + s.skipped.length > 0);
});

test("a film that follows the recipe and measures well is not held down", () => {
  const k = { seconds: 600, cardShare: 0.05, pictureShare: 0.7, graphicShare: 0.25, distinct: 0.95, repeatShare: 0.05, maxUses: 2, pictures: 80, namesSubject: 0.95, freezes: 0, blackFrames: 0, cutsFirst30: 10, firstShot: 3, sound: 8.5, gate: "pass", critic: "pass", samePictures: 0, unfilled: 0 };
  const m = measuredJudge(k);
  assert.ok(/** @type {number} */ (m.score) >= 8, `${m.score}`);
  assert.ok(m.ceiling >= 8);
});

test("a fact that was not measured stays out; fewer than 4 measured dimensions gives no score", () => {
  const m = measuredJudge(measuredFacts({}));
  assert.equal(m.score, null);
});
