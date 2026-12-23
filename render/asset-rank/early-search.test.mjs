import test from "node:test";
import assert from "node:assert/strict";
import { createRateLimiter, fetchShotMedia, ProviderError } from "../../engine/src/documentary-media-fetch.mjs";
import { harvestIds, harvestProvider, harvestsDone } from "../../engine/src/archive-harvest.mjs";
import { earlySearch } from "./early-search.mjs";
import { writeQueries } from "./rerank.mjs";

const provider = (id, capacity, windowSeconds, answer = () => []) => {
  const calls = [];
  return { id, layer: 2, kinds: ["video"], cacheTtlSeconds: 1, rate: { capacity, windowSeconds }, calls, search: async (q) => { calls.push(q); return answer(q); } };
};
const clip = (q) => ({ id: `x:${q}`, source: "pixabay", license: "Pixabay Content License", mediaType: "video", title: q, previewUrl: "p", mediaUrl: "https://x/v.mp4", width: 1920, height: 1080 });
const ask = (p, query, limiter, cache) => fetchShotMedia({ shotId: "s", query, kind: "video" }, { providers: [p], limiter, cache, minCandidates: 999 });
const settle = () => new Promise((r) => setTimeout(r, 30));

test("an answer fetched early is the answer the pass gets, with no second call and no slot used", async () => {
  const p = provider("pixabay", 80, 60, (q) => [clip(q)]), limiter = createRateLimiter();
  const early = earlySearch({ stock: [p], archives: [], limiter });
  early.ask([{ query: "dam breaking", kind: "video", group: "stock" }, { query: "the dam breaking", kind: "video", group: "stock" }]);
  await settle();
  const e = await early.stop();
  assert.deepEqual([p.calls, e.asked, e.kept], [["dam breaking"], { pixabay: 1 }, 1], "two queries that say the same thing are one search");
  const got = await ask(p, "dam breaking", limiter, early.cacheFor([p]));
  const alone = await ask(provider("pixabay", 80, 60, (q) => [clip(q)]), "dam breaking", createRateLimiter(), null);
  assert.deepEqual(got.candidates, alone.candidates);
  assert.equal(p.calls.length, 1);
});

test("a refused question is not kept: the pass asks it itself, and nothing new starts after stop", async () => {
  let refuse = true;
  const p = provider("pixabay", 80, 60, (q) => { if (refuse) throw new ProviderError("unavailable"); return [clip(q)]; });
  const limiter = createRateLimiter(), early = earlySearch({ stock: [p], archives: [], limiter });
  early.ask([{ query: "dam", kind: "video", group: "stock" }]);
  await settle();
  assert.equal((await early.stop()).kept, 0);
  refuse = false;
  assert.equal((await ask(p, "dam", limiter, early.cacheFor([p]))).candidates.length, 1);
  early.ask([{ query: "river", kind: "video", group: "stock" }]);
  await settle();
  assert.deepEqual(p.calls, ["dam", "dam"]);
});

test("only paced providers are asked early: not a slow lane, not a harvested archive, not one without a limit", async () => {
  const fast = provider("wikimedia", 60, 60), slow = provider("pexels", 200, 3600), harvested = provider("nasa", 60, 60), bank = provider("topic-bank", 0, 0);
  const early = earlySearch({ stock: [slow], archives: [fast, harvested, bank], limiter: createRateLimiter(), harvested: harvestIds({}) });
  early.ask([{ query: "dam", kind: "video", group: "archives" }, { query: "dam", kind: "video", group: "stock" }]);
  await settle();
  await early.stop();
  assert.deepEqual([fast, slow, harvested, bank].map((p) => p.calls.length), [1, 0, 0, 0]);
  assert.equal(early.cacheFor([harvested]), null);
  assert.equal(harvestIds({ ZUPONA_HARVEST: "off" }).size, 0);
});

test("the pass waits until a harvested archive's pool is full, and not for ever", async () => {
  const slow = { ...provider("nasa", 0, 0), search: async (q) => { await new Promise((r) => setTimeout(r, 40)); return [{ id: q, title: q }]; } };
  const h = harvestProvider(slow, { concurrency: 1, gapMs: 0, readyWaitMs: 1, liveFallbacks: 0 });
  h.start(["dam river", "dam wall"]);
  await harvestsDone([h]);
  assert.equal((await h.search("dam", "video", AbortSignal.timeout(1000))).length, 2);
  await harvestsDone([{ start: () => new Promise(() => {}) }], 5);
});

test("each batch's searches are handed over as it is written, the same as the final ones", async () => {
  const shots = Array.from({ length: 25 }, (_, i) => ({ id: `SC0001-${i + 1}`, heard: `the dam wall ${i}`, sentence: `the dam wall ${i}` }));
  const early = new Map();
  const brain = { call: async (req) => ({ text: String(req.messages[0].content[0].text).match(/SC0001-\d+(?= \|)/g).filter((id) => id !== "SC0001-3").map((id) => `${id}: dam wall ; river valley`).join("\n") }) };
  const w = await writeQueries({ brain, shots, world: {}, topic: "Teton Dam", onBatch: (done) => { for (const d of done) early.set(d.shot.id, { queries: d.queries, by: d.by }); } });
  assert.equal(early.size, 25);
  assert.deepEqual(early, w.queries);
  assert.equal(early.get("SC0001-3").by, "words");
});
