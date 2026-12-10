import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { buildMarket, matchTopic, scoreSeed, nicheRows, topTen, median } from "../src/niche-market.mjs";

const row = (id, title, o = {}) => ({ id, title, channel: o.channel ?? "A", channelFit: "core", pillar: "disasters", durationSeconds: 900, minutes: 15, views: 1000, viewsPerDay: o.vpd ?? 100, outlier: o.outlier ?? 1, ageDays: 200, formulas: [], ...o });
const rows = [row("1", "The Hyatt walkway", { vpd: 900, outlier: 2 }), row("2", "Dam failure Oroville", { vpd: 100 }), row("3", "Oroville spillway crisis", { vpd: 200 }), row("4", "Oroville again", { vpd: 300, channel: "B" }), row("5", "Other thing", { vpd: 50 }), row("6", "A short", { durationSeconds: 60 })];

test("niche rows drop shorts and reference channels", () => {
  assert.equal(nicheRows(rows).length, 5);
  assert.equal(nicheRows([row("x", "t", { channelFit: "reference", pillar: null })]).length, 0);
});

test("a keyword matches at a word start only", () => {
  assert.equal(matchTopic({ keywords: ["oroville"] }, rows).length, 3);
  assert.equal(matchTopic({ keywords: ["roville"] }, rows).length, 0);
});

test("one big film cannot outrank a measured pattern (shrinkage)", () => {
  const ctx = { nicheMedianVpd: 100 };
  const one = scoreSeed({ keywords: ["hyatt"], angle: "a" }, nicheRows(rows), ctx);
  const three = scoreSeed({ keywords: ["oroville"], angle: "a" }, nicheRows(rows), ctx);
  assert.equal(one.measured, false);
  assert.equal(three.measured, true);
  assert.ok(three.films === 3 && three.medianViewsPerDay === 200);
});

test("buildMarket ranks, skips filmed topics, gives every topic a reason, and is deterministic", () => {
  const seeds = { niche: "x", seeds: [{ id: "a", title: "Oroville", pillar: "disasters", angle: "spill", keywords: ["oroville"] }, { id: "b", title: "Hyatt", pillar: "disasters", angle: "walk", keywords: ["hyatt"], filmed: true }, { id: "c", title: "Unknown", pillar: "disasters", angle: "new lane", keywords: ["zzzz"] }] };
  const m = buildMarket({ rows, seeds });
  assert.deepEqual(m.topics.map((t) => t.id), ["a", "c"]);
  assert.ok(m.topics.every((t) => t.reason.length > 20 && t.rank > 0));
  assert.match(m.topics[1].reason, /Unmeasured/);
  assert.deepEqual(buildMarket({ rows, seeds }), m);
  assert.equal(topTen(m).length, 2);
  assert.equal(median([1, 3, 2]), 2);
});

test("the shipped ledger has 40 ranked topics, each with a reason, and promises no views", () => {
  const m = JSON.parse(readFileSync(new URL("../data/niche-market.json", import.meta.url), "utf8"));
  assert.equal(m.topics.length, 40);
  assert.ok(m.topics.every((t, i) => t.rank === i + 1 && t.reason && (i === 0 || t.score <= m.topics[i - 1].score)));
  assert.match(m.honesty, /never predicts or promises views/);
  assert.ok(m.topics.filter((t) => t.id === "hyatt-walkway").length === 0);
});
