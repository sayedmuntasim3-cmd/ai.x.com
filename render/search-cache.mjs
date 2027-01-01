/**
 * Box 6: every picture-search call is timed and its answer kept on disk, so a second film on the same subject (or a
 * re-run) answers from the folder instead of the network. The folder is kept between runs with actions/cache
 * (voice-film.yml). Only GET answers that were 200 and are not huge are cached; a miss or any error goes out live.
 *
 *   const t = timedCachedFetch(fetch, { dir: "~/.cache/zupona/search" });
 *   ... use t.fetch like fetch ...
 *   await t.writeTiming("run/search-timing.json");   // per-host calls, seconds, cache hits
 */
import { createHash } from "node:crypto";
import { mkdir, readFile, stat, writeFile } from "node:fs/promises";
import { homedir } from "node:os";
import { dirname, join } from "node:path";

export const SEARCH_CACHE_DIR = join(homedir(), ".cache", "zupona", "search");
const DAY = 86_400_000;

/**
 * @param {typeof fetch | undefined} inner @param {{ dir?: string, ttlMs?: number, maxBytes?: number, clock?: () => number }} [o]
 */
export function timedCachedFetch(inner, o = {}) {
  const real = inner ?? fetch;
  const dir = o.dir ?? SEARCH_CACHE_DIR;
  const ttl = o.ttlMs ?? 7 * DAY;
  const maxBytes = o.maxBytes ?? 4_000_000;
  const clock = o.clock ?? (() => Date.now());
  /** @type {Map<string, { calls: number, cached: number, ms: number, failed: number }>} */
  const hosts = new Map();
  const t0 = clock();
  /** @param {string} host @param {number} ms @param {"live" | "cached" | "failed"} how */
  const note = (host, ms, how) => {
    const h = hosts.get(host) ?? { calls: 0, cached: 0, ms: 0, failed: 0 };
    h.calls += 1; h.ms += ms; if (how === "cached") h.cached += 1; if (how === "failed") h.failed += 1;
    hosts.set(host, h);
  };
  /** @type {typeof fetch} */
  const wrapped = async (input, init) => {
    const url = String(input instanceof Request ? input.url : input);
    const method = String(init?.method ?? (input instanceof Request ? input.method : "GET")).toUpperCase();
    let host = "?";
    try { host = new URL(url).host; } catch { /* not a URL: goes straight through */ }
    const start = clock();
    // Our own picture banks are never kept: a week-old copy of the bank index hid every bank built since, so a film searched
    // 103 times and was told its own 36 true pictures did not exist (run 53088882068, ants and snails in their place).
    const cacheable = method === "GET" && !init?.body && /^https?:/i.test(url) && !/\/api\/banks\//.test(url);
    const file = cacheable ? join(dir, createHash("sha1").update(url).digest("hex") + ".json") : "";
    if (file) {
      try {
        const info = await stat(file);
        if (clock() - info.mtimeMs < ttl) {
          const saved = JSON.parse(await readFile(file, "utf8"));
          note(host, clock() - start, "cached");
          return new Response(saved.body, { status: 200, headers: saved.headers });
        }
      } catch { /* a miss */ }
    }
    try {
      const res = await real(input, init);
      note(host, clock() - start, "live");
      if (file && res.status === 200) {
        const type = res.headers.get("content-type") ?? "";
        if (/json|text|xml/i.test(type)) {
          const copy = res.clone();
          void copy.text().then(async (body) => {
            if (body.length > maxBytes) return;
            await mkdir(dirname(file), { recursive: true });
            await writeFile(file, JSON.stringify({ headers: { "content-type": type }, body }));
          }).catch(() => {});
        }
      }
      return res;
    } catch (error) {
      note(host, clock() - start, "failed");
      throw error;
    }
  };
  return {
    fetch: wrapped,
    /** The numbers so far. */
    summary() {
      const rows = [...hosts].map(([host, h]) => ({ host, calls: h.calls, cached: h.cached, failed: h.failed, seconds: Math.round(h.ms / 100) / 10 }));
      return { wallSeconds: Math.round((clock() - t0) / 100) / 10, calls: rows.reduce((a, r) => a + r.calls, 0), cached: rows.reduce((a, r) => a + r.cached, 0), hosts: rows.sort((a, b) => b.seconds - a.seconds) };
    },
    /** @param {string} file */
    async writeTiming(file) {
      await mkdir(dirname(file), { recursive: true });
      await writeFile(file, JSON.stringify(this.summary(), null, 1));
    },
  };
}
