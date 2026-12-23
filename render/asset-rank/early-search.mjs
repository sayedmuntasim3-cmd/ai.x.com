/**
 * Early searches: a film's picture searches start while its searches are still being written.
 *
 * Why (run 51214479875, 23 Dec): our own brain wrote the searches of 320 shots in 10 minutes, twenty shots at a time, and
 * nothing was asked until the last one was written. Then Pixabay, which allows 80 questions a minute, held the step for 20 minutes
 * more, and 132 searches were never asked. Here each batch's searches are asked as soon as that batch is written.
 *
 * It decides nothing: it asks the same providers the same questions through the same limiter, and keeps their raw answers in
 * memory. The real pass runs afterwards, unchanged, and finds those answers there. A question that failed or was refused is
 * not kept, so the real pass asks it as before.
 */
import { fetchShotMedia } from "../../engine/src/documentary-media-fetch.mjs";
import { canonicalQuery, intervalSeconds, SLOW_SECONDS } from "./search-lanes.mjs";

/** The providers worth asking early: the paced ones, not a slow lane (asked only on need) and not one the harvest will wrap. @param {any[]} providers @param {Set<string>} harvested */
export const earlyProviders = (providers, harvested) => providers.filter((p) => intervalSeconds(p) > 0 && intervalSeconds(p) < SLOW_SECONDS && !harvested.has(p.id));

/**
 * @param {{ stock: any[], archives: any[], limiter: any, harvested?: Set<string>, workers?: number, sleep?: (ms: number) => Promise<void> }} o
 */
export function earlySearch(o) {
  const sleep = o.sleep ?? ((/** @type {number} */ ms) => new Promise((r) => setTimeout(r, ms)));
  const harvested = o.harvested ?? new Set();
  const groups = { stock: earlyProviders(o.stock, harvested), archives: earlyProviders(o.archives, harvested) };
  /** Only these exact provider objects are answered from memory: a harvested twin keeps its own pool. */
  const known = new Set([...groups.stock, ...groups.archives]);
  /** @type {Map<string, string>} */
  const kept = new Map();
  const cache = {
    get: async (/** @type {string} */ key) => kept.get(key) ?? null,
    put: async (/** @type {string} */ key, /** @type {string} */ value) => { kept.set(key, value); },
  };
  /** @type {Map<any, { query: string, kind: "video" | "image" }[]>} */
  const queues = new Map([...known].map((p) => [p, []]));
  /** @type {Set<string>} */
  const planned = new Set();
  /** @type {Record<string, number>} */
  const asked = {};
  /** @type {Set<Promise<void>>} */
  const running = new Set();
  /** @type {Map<any, number>} */
  const busy = new Map();
  let stopped = false;

  /** @param {any} p */
  const work = async (p) => {
    const queue = /** @type {{ query: string, kind: "video" | "image" }[]} */ (queues.get(p));
    while (!stopped && queue.length) {
      const closed = o.limiter.blockedFor(p.id);
      if (closed > 0) { await sleep(Math.min(closed, 1000)); continue; }
      const q = queue.shift();
      if (!q) break;
      asked[p.id] = (asked[p.id] ?? 0) + 1;
      await fetchShotMedia({ shotId: "early", query: q.query, kind: q.kind }, { providers: [p], limiter: o.limiter, cache, minCandidates: 999, maxWaitMs: 30_000 }).catch(() => null);
    }
  };
  /** @param {any} p */
  const wake = (p) => {
    while ((busy.get(p) ?? 0) < Math.min(o.workers ?? 4, /** @type {any[]} */ (queues.get(p)).length)) {
      busy.set(p, (busy.get(p) ?? 0) + 1);
      const run = work(p).finally(() => { busy.set(p, (busy.get(p) ?? 1) - 1); running.delete(run); });
      running.add(run);
    }
  };

  return {
    /** The memory for one provider, or null when the real pass must ask it itself. @param {any[]} providers */
    cacheFor: (providers) => (providers.length === 1 && known.has(providers[0]) ? cache : null),
    /** Ask these searches now, in the background. @param {{ query: string, kind: "video" | "image", group: "stock" | "archives" }[]} searches */
    ask(searches) {
      if (stopped) return;
      for (const s of searches) {
        // The real pass shares one search between queries that say the same thing; so does this.
        const key = `${s.kind}|${s.group}|${canonicalQuery(s.query) || s.query}`;
        if (planned.has(key)) continue;
        planned.add(key);
        for (const p of groups[s.group]) if (p.kinds.includes(s.kind)) /** @type {any[]} */ (queues.get(p)).push({ query: s.query, kind: s.kind });
      }
      for (const p of known) wake(p);
    },
    /** The real pass takes over: nothing new is asked from here; what is on its way is waited for. */
    async stop() {
      stopped = true;
      await Promise.all([...running]);
      return { asked: { ...asked }, kept: kept.size };
    },
  };
}
