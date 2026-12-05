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
