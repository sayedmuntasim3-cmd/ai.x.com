import test from "node:test";
import assert from "node:assert/strict";
import { researchQueries, anchorQueries } from "../src/research-queries.mjs";

const topic = "Hyatt Regency walkway collapse, Kansas City, 1981";
const world = { city: "Kansas City", country: "United States", era: "1981" };
const lines = ["The rods passed through box beams.", "Guests heard popping noises.", "The firm lost its engineering licenses.", "A tea dance filled the atrium.", "NBS tested the connection."];

test("old searches name the event in 0 of the sentences; the new ones in every sentence", async () => {
  const { sentenceQueries } = await import("../../render/asset-rank/rerank.mjs");
  const named = (qs) => qs.some((q) => q.includes("hyatt"));
  const before = lines.filter((l) => named(sentenceQueries(l, {}))).length;
  const after = lines.filter((l) => named(researchQueries({ sentence: l, topic, world }))).length;
  assert.equal(before, 0);
  assert.equal(after, lines.length);
});
test("each sentence gets several specific searches, the event name first", () => {
  const q = researchQueries({ sentence: lines[0], topic, world });
  assert.ok(q.length >= 5);
  assert.ok(q[0].startsWith("hyatt regency walkway collapse"));
  assert.ok(q.some((x) => x.includes("1981")) && q.some((x) => x.includes("box beams")));
});
test("without a topic the brain's searches stay as they were", () => assert.deepEqual(anchorQueries(["barber hands"], { sentence: "x" }), ["barber hands"]));
test("the brain's searches stay behind the anchored ones", () => assert.ok(anchorQueries(["skywalk atrium"], { sentence: lines[3], topic, world }).includes("skywalk atrium")));
