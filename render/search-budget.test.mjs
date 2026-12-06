import test from "node:test";
import assert from "node:assert/strict";
import { ENOUGH_CANDIDATES, SEARCH_WORKERS, SEARCH_TIMEOUT_MS, picturesPaceLine, runSearchBudget, slowestSources, withTimeLimit } from "./search-budget.mjs";

/** A fake source: answers `n` candidates after `ms`, and says whether it was ever asked. */
const source = (/** @type {string} */ id, /** @type {number} */ ms, /** @type {number} */ n = 1) => {
  const state = { id, asked: 0 };
  const task = async () => {
    state.asked += 1;
    await new Promise((r) => setTimeout(r, ms));
    return Array.from({ length: n }, (_, i) => ({ id: `${id}-${i}` }));
  };
  return { state, task };
};

test("F2: a shot stops searching once it holds 3 candidates — seconds per shot fall from the slow archive's wait to one round", async () => {
  // 8 searches a shot: three stock searches answer in 5 ms with one candidate each, five archives take 3 s.
  // (The Hyatt run's shape: 173 minutes for 47 shots, 3.7 min a shot, most of it spent waiting on slow archives.)
  const build = () => {
    const fast = [source("stock-a", 5), source("stock-b", 5), source("stock-c", 5)];
    const slow = [source("archive-1", 3000), source("archive-2", 3000), source("archive-3", 3000), source("archive-4", 3000), source("archive-5", 3000)];
    return { all: [...fast, ...slow], fast, slow };
  };
  // Before: every planned search awaited before the shot could rank anything.
  const before = build();
  const t0 = Date.now();
  await Promise.all(before.all.map((s) => s.task()));
  const beforeSeconds = (Date.now() - t0) / 1000;
  // After: the same searches under the budget — it leaves the slow ones behind once it has enough.
  const after = build();
  const b = await runSearchBudget(after.all.map((s) => s.task), { concurrency: 4, timeoutMs: 20_000, enough: 3 });
  assert.equal(b.stoppedEarly, true, "the shot stopped searching");
  assert.equal(b.results.flat().length, 3, "it holds the three good candidates and stops");
  assert.ok(b.seconds < beforeSeconds / 50, `${b.seconds} s against ${beforeSeconds} s`);
  // With four searches in flight, three of the five slow archives are already started before the third stock answer
  // lands; the other two are never asked at all, and the shot never waits for the three in flight.
  assert.equal(after.slow.filter((s) => s.state.asked > 0).length <= 3, true, "two of the five slow archives are never asked");
  console.log(`F2 fixture: seconds per shot ${beforeSeconds.toFixed(2)} -> ${b.seconds.toFixed(2)}`);
});

test("F2: the budgets are the measured ones — 20 s a search, 4 at a time, 3 candidates enough", () => {
  assert.equal(SEARCH_TIMEOUT_MS, 20_000);
  assert.equal(SEARCH_WORKERS, 4);
  assert.equal(ENOUGH_CANDIDATES, 3);
});

test("F2: a source that never answers is a miss after its limit, not a shot that waits", async () => {
  const hang = () => new Promise(() => {});
  const t0 = Date.now();
  const one = await withTimeLimit(hang, 60);
  const ms = Date.now() - t0;
  assert.equal(one.timedOut, true);
  assert.equal(one.value, null);
  assert.ok(ms < 1500, `settled in ${ms} ms`);
  // A rejected search is a miss too, never a thrown shot.
  const bad = await withTimeLimit(async () => { throw new Error("503"); }, 60);
  assert.equal(bad.timedOut, false);
  assert.ok(bad.error instanceof Error);
  const b = await runSearchBudget([() => hang(), async () => [{ id: "a" }, { id: "b" }, { id: "c" }]], { concurrency: 2, timeoutMs: 60, enough: 3 });
  assert.equal(b.stoppedEarly, true, "the shot left the hanging source behind instead of waiting for it");
  assert.equal(b.results.flat().length, 3);
  assert.ok(b.seconds < 0.5, `${b.seconds} s`);
  // With nothing good, the same hanging source is a miss after its own limit (not a shot that waits forever).
  const alone = await runSearchBudget([() => hang()], { concurrency: 1, timeoutMs: 60, enough: 3 });
  assert.equal(alone.timedOut, 1);
  assert.equal(alone.results.length, 0);
});

test("F2: the slowest sources are named from the run's own timing, and the pace line carries the number", () => {
  const summary = {
    wallSeconds: 4.5,
    calls: 9,
    cached: 2,
    hosts: [
      { host: "api.pexels.com", calls: 3, cached: 0, failed: 0, seconds: 9.1 },
      { host: "commons.wikimedia.org", calls: 5, cached: 1, failed: 1, seconds: 2.4 },
      { host: "images.metmuseum.org", calls: 3, cached: 2, failed: 0, seconds: 1.2 },
    ],
  };
  assert.deepEqual(slowestSources(summary, 2).map((s) => s.host), ["api.pexels.com", "commons.wikimedia.org"]);
  assert.equal(slowestSources(null).length, 0);
  const line = picturesPaceLine({ shots: 47, seconds: 173 * 60 }, slowestSources(summary, 1));
  assert.ok(line.startsWith("pictures: 47 shot(s) in 10380 s (220.9 s a shot, limit 20 s a search, 4 at a time, stop at 3)"), line);
  assert.ok(line.includes("slowest sources: api.pexels.com 9 s"), line);
});
