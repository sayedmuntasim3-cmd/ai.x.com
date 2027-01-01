import assert from "node:assert/strict";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test from "node:test";
import { timedCachedFetch } from "./search-cache.mjs";

test("box 6: the second ask for the same search answers from disk, and every call is timed", async () => {
  const dir = await mkdtemp(join(tmpdir(), "search-cache-"));
  try {
    let live = 0;
    const inner = /** @type {typeof fetch} */ (async () => { live += 1; return new Response(JSON.stringify({ hits: [1, 2] }), { status: 200, headers: { "content-type": "application/json" } }); });
    const t = timedCachedFetch(inner, { dir });
    const a = await t.fetch("https://commons.wikimedia.org/w/api.php?q=hyatt");
    assert.deepEqual(await a.json(), { hits: [1, 2] });
    await new Promise((r) => setTimeout(r, 50));
    const b = await t.fetch("https://commons.wikimedia.org/w/api.php?q=hyatt");
    assert.deepEqual(await b.json(), { hits: [1, 2] });
    assert.equal(live, 1, "the second ask never left the machine");
    const s = t.summary();
    assert.equal(s.calls, 2);
    assert.equal(s.cached, 1);
    assert.equal(s.hosts[0].host, "commons.wikimedia.org");
    await t.fetch("https://commons.wikimedia.org/w/api.php?q=other", { method: "POST", body: "x" });
    assert.equal(live, 2, "a POST is never cached");
  } finally { await rm(dir, { recursive: true, force: true }); }
});

test("box 6: the picture step on a fixture film (24 searches, 60 ms each): the second run is served from the disk", async () => {
  const dir = await mkdtemp(join(tmpdir(), "search-cache-"));
  try {
    const slow = /** @type {typeof fetch} */ (async (u) => { await new Promise((r) => setTimeout(r, 60)); return new Response(JSON.stringify({ q: String(u) }), { status: 200, headers: { "content-type": "application/json" } }); });
    const urls = Array.from({ length: 24 }, (_, i) => `https://archive.org/advancedsearch.php?q=hyatt+${i}`);
    const run = async () => { const t = timedCachedFetch(slow, { dir }); const t0 = Date.now(); for (const u of urls) await (await t.fetch(u)).json(); await new Promise((r) => setTimeout(r, 100)); return { ms: Date.now() - t0 - 100, summary: t.summary() }; };
    const cold = await run();
    const warm = await run();
    console.log(`picture step (fixture): cold ${(cold.ms / 1000).toFixed(2)} s, ${cold.summary.cached} cached; warm ${(warm.ms / 1000).toFixed(2)} s, ${warm.summary.cached} cached`);
    assert.equal(cold.summary.cached, 0);
    assert.equal(warm.summary.cached, 24);
    assert.ok(warm.ms * 5 < cold.ms, `warm ${warm.ms} ms vs cold ${cold.ms} ms`);
  } finally { await rm(dir, { recursive: true, force: true }); }
});

test("our own picture banks are always asked live: a kept index hid a bank built since (run 53088882068)", async () => {
  const dir = await mkdtemp(join(tmpdir(), "search-cache-"));
  try {
    let live = 0;
    const t = timedCachedFetch(/** @type {typeof fetch} */ (async () => new Response(JSON.stringify({ n: ++live }), { status: 200, headers: { "content-type": "application/json" } })), { dir });
    for (let i = 0; i < 2; i++) { await (await t.fetch("https://site.example/api/banks/index.json")).json(); await new Promise((r) => setTimeout(r, 50)); }
    assert.equal(live, 2);
  } finally { await rm(dir, { recursive: true, force: true }); }
});
