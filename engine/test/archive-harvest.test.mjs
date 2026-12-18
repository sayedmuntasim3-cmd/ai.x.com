import test from "node:test";
import assert from "node:assert/strict";
import { harvestPlan, harvestProvider, namedPhrases } from "../src/archive-harvest.mjs";
import { ENGINEERING_RECIPES, GENERAL_RECIPES, RECIPES } from "../src/open-archives-recipes.mjs";

const fake = (calls, data = {}) => ({
  id: "fake", layer: 1, kinds: ["image"], cacheTtlSeconds: 1, rate: { capacity: 30, windowSeconds: 60 },
  async search(q) { calls.push(q); return data[q] ?? [{ id: `x:${q}`, title: `${q} photograph`, creator: "A" }]; },
});

test("plan: topic first, shared pairs once, names kept", () => {
  const plan = harvestPlan({ topic: "Golden Gate Bridge", queries: ["Golden Gate Bridge fog 1937", "Joseph Strauss portrait", "Joseph Strauss drawing bridge", "cable spinning wire 1935"], max: 20 });
  assert.equal(plan[0], "Golden Gate Bridge");
  assert.ok(plan.some((q) => /Joseph Strauss/.test(q)));
  assert.equal(new Set(plan.map((q) => q.toLowerCase())).size, plan.length);
  assert.deepEqual(namedPhrases("the Golden Gate Bridge in fog").slice(0, 1), ["Golden Gate Bridge"]);
});

test("harvest: asked once per question, shots answered from the pool, no limiter wait", async () => {
  const calls = [];
  const h = harvestProvider(fake(calls), { gapMs: 0, sleep: async () => {} });
  assert.deepEqual(h.rate, { capacity: 0, windowSeconds: 0 });
  await h.start(["strauss bridge", "cable spinning"]);
  assert.equal(calls.length, 2);
  const a = await h.search("Joseph Strauss bridge portrait", "image", AbortSignal.timeout(1000));
  assert.ok(a.length >= 1 && /strauss/i.test(a[0].title));
  assert.equal(calls.length, 2, "no live call when the pool answers");
  assert.equal(h.stats().answered, 1);
});

test("harvest: an unanswerable name falls back to a capped live search; closed after 4 failures", async () => {
  const calls = [];
  const h = harvestProvider(fake(calls, {}), { gapMs: 0, sleep: async () => {}, liveFallbacks: 1 });
  await h.start(["strauss bridge"]);
  await h.search("zeppelin hangar", "image", AbortSignal.timeout(1000));
  await h.search("another unknown thing", "image", AbortSignal.timeout(1000));
  assert.equal(h.stats().live, 1);
  const bad = { ...fake([]), async search() { throw new Error("down"); } };
  const b = harvestProvider(bad, { gapMs: 0, sleep: async () => {}, concurrency: 1 });
  await b.start(Array.from({ length: 10 }, (_, i) => `q${i} word`));
  assert.equal(b.stats().asked, 4);
  assert.match(b.stats().stopped, /closed/);
});

test("harvest: never started behaves as the inner provider", async () => {
  const calls = [];
  const h = harvestProvider(fake(calls));
  const r = await h.search("anything here", "image", AbortSignal.timeout(1000));
  assert.equal(calls.length, 1);
  assert.equal(r.length, 1);
});

test("engineering recipes: HAER on LoC and Commons, split from the general fan-out", () => {
  assert.ok(ENGINEERING_RECIPES.some((r) => r.family === "loc" && /engineering-records/.test(r.url)));
  assert.ok(ENGINEERING_RECIPES.some((r) => r.id === "commons-haer"));
  assert.ok(ENGINEERING_RECIPES.length >= 10);
  assert.equal(GENERAL_RECIPES.length + ENGINEERING_RECIPES.length, RECIPES.length);
  assert.ok(GENERAL_RECIPES.every((r) => r.group !== "engineering"));
});

test("harvest: the film's own subject alone does not answer a query; its rarer word must be in the record (test film 23)", async () => {
  const pool = Array.from({ length: 24 }, (_, i) => ({ id: `t${i}`, title: `Lighthouse on the coast ${i}`, creator: "A" }));
  pool.push({ id: "k1", title: "Lighthouse keeper trimming the lamp wick", creator: "B" });
  const calls = [];
  const inner = { ...fake(calls), async search(q) { calls.push(q); return q === "harvest" ? pool : [{ id: `live:${q}`, title: `${q} photograph` }]; } };
  const h = harvestProvider(inner, { gapMs: 0, sleep: async () => {}, liveFallbacks: 2 });
  await h.start(["harvest"]);
  const keepers = await h.search("lighthouse keepers", "image", AbortSignal.timeout(1000));
  assert.deepEqual(keepers.map((c) => c.id), ["k1"], "only the record that names the keepers answers");
  const towers = await h.search("brick iron towers lighthouse", "image", AbortSignal.timeout(1000));
  assert.equal(towers[0].id, "live:brick iron towers lighthouse", "no record holds the rarer words: the archive itself is asked");
  const plain = await h.search("lighthouse", "image", AbortSignal.timeout(1000));
  assert.ok(plain.length > 20, "a query of the subject alone is still answered by the pool");
});
