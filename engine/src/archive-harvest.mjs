/**
 * Archive harvest: ask a slow archive a few dozen well-chosen questions ONCE per film, in parallel with the other
 * archives, then answer every shot's search from that pool at once.
 *
 * Why (runs 49996811846 Golden Gate, 50233509756 Jeddah): the film asked every archive ~450 searches, one per shot query.
 * Internet Archive is limited to 30 a minute, LoC to a gate, the open archives to 30 a minute, so 400 of 450 were
 * "skipped" after the 30 s lane wait and the searches took 29 of the step's 60 minutes. A film is about ONE subject; the
 * archive holds a bounded number of records about it, and most shot queries ("cable spinning", "fog over the strait")
 * are different ways to reach the same few hundred records. So: harvest by the film's subject and its most shared
 * key words (a pure plan, below), keep every record, and let each shot pick from the pool by its own words.
 *
 * A wrapped provider keeps the inner provider's id, layer, kinds and licence fields (the records are the inner
 * provider's own, untouched), but declares no rate limit: the harvest respects the inner provider's own pace, the
 * shots' lookups are memory reads. A query the pool cannot answer may fall back to ONE live search (a small, capped
 * number per film) so a very specific name is never lost.
 * Pure except for the inner provider's own fetch.
 */
import { keyTerms } from "./open-archives-recipes.mjs";

/** @typedef {{ id: string, layer: 1 | 2, kinds: ("video" | "image")[], cacheTtlSeconds: number, rate: { capacity: number, windowSeconds: number }, search(query: string, kind: "video" | "image", signal: AbortSignal): Promise<any[]> }} Provider */

const stem5 = (/** @type {string} */ w) => w.slice(0, 5);

/** Capitalised runs of words in a query ("Golden Gate Bridge", "Joseph Strauss"): the names a film is about. @param {string} q */
export function namedPhrases(q) {
  const out = [];
  for (const m of String(q).matchAll(/\b[A-Z][a-zA-Z'-]+(?:\s+(?:of|the|de|van|von|and)?\s*[A-Z][a-zA-Z'-]+)*/g)) {
    const p = m[0].trim();
    if (p.split(/\s+/).length >= 2 || p.length >= 6) out.push(p);
  }
  return out;
}

/**
 * The questions to put to an archive for one film: the film's topic first, then the names and the key-word pairs the
 * shots share most. Two-word asks find archive records better than a sentence, and a pair shared by many shots is
 * asked once. Pure.
 * @param {{ topic?: string, queries: string[], max?: number }} o
 * @returns {string[]}
 */
export function harvestPlan(o) {
  const max = o.max ?? 80;
  /** @type {Map<string, { q: string, weight: number }>} */
  const seen = new Map();
  const add = (/** @type {string} */ q, /** @type {number} */ weight) => {
    const text = String(q ?? "").replace(/\s+/g, " ").trim();
    if (text.length < 3) return;
    const key = keyTerms(text).map(stem5).sort().join(" ") || text.toLowerCase();
    const prev = seen.get(key);
    if (prev) prev.weight += weight; else seen.set(key, { q: text, weight });
  };
  const topic = String(o.topic ?? "").trim();
  if (topic) { add(topic, 1000); const t = keyTerms(topic); if (t.length > 2) add(t.slice(0, 3).join(" "), 900); }
  for (const raw of o.queries) {
    const q = String(raw ?? "").trim();
    if (!q) continue;
    for (const p of namedPhrases(q)) add(p, 5);
    const terms = keyTerms(q).sort((a, b) => b.length - a.length);
    if (terms.length >= 2) add(terms.slice(0, 2).join(" "), 2);
    if (terms.length >= 3) add(terms.slice(0, 3).join(" "), 1);
    if (terms.length === 1) add(terms[0], 1);
  }
  return [...seen.values()].sort((a, b) => b.weight - a.weight).slice(0, max).map((x) => x.q);
}

/** How well a record fits a query: the number of the query's key words (5-letter stems) its words hold. @param {string} hay @param {string[]} stems */
function fit(hay, stems) {
  let n = 0;
  for (const s of stems) if (hay.includes(s)) n += 1;
  return n;
}
const hayOf = (/** @type {any} */ c) => `${c.title ?? ""} ${c.creator ?? ""} ${(c.tags ?? []).join(" ")} ${c.description ?? ""} ${c.caption ?? ""}`.toLowerCase();

/**
 * Wrap a provider: harvest once, answer from the pool.
 * @param {Provider} inner
 * @param {{ concurrency?: number, retryMs?: number, budgetMs?: number, readyWaitMs?: number, callMs?: number, gapMs?: number, liveFallbacks?: number, limit?: number, now?: () => number, sleep?: (ms: number) => Promise<void> }} [o]
 */
export function harvestProvider(inner, o = {}) {
  const now = o.now ?? (() => Date.now());
  const sleep = o.sleep ?? ((/** @type {number} */ ms) => new Promise((r) => setTimeout(r, ms)));
  const concurrency = Math.max(1, o.concurrency ?? 4);
  const budgetMs = o.budgetMs ?? 150_000;
  const callMs = o.callMs ?? 40_000;
  // A shot's search waits for the harvest at most this long (the media fetch's own deadline is 120 s; three timeouts in a row would close the
  // archive for ten minutes), then answers from what the pool holds so far.
  const readyWaitMs = o.readyWaitMs ?? 110_000;
  const limit = o.limit ?? 24;
  const retryMs = o.retryMs ?? 3000;
  // The inner provider's own pace between two harvest calls (30 a minute = one every 2 s), shared by its lanes.
  const pace = inner.rate?.capacity > 0 && inner.rate?.windowSeconds > 0 ? (inner.rate.windowSeconds * 1000) / inner.rate.capacity : 0;
  const gapMs = o.gapMs ?? Math.min(pace, 1200);
  /** @type {Map<string, Map<string, any>>} */
  const pool = new Map();
  const stats = { id: inner.id, asked: 0, ok: 0, empty: 0, failed: 0, records: 0, seconds: 0, answered: 0, answeredEmpty: 0, live: 0, stopped: /** @type {string | null} */ (null), why: /** @type {string | null} */ (null) };
  /** @type {Promise<void> | null} */
  let ready = null;
  let liveLeft = o.liveFallbacks ?? 25;
  let nextAt = 0;

  /** @param {string[]} queries */
  function start(queries) {
    if (ready) return ready;
    const began = now();
    /** @type {{ q: string, kind: "video" | "image" }[]} */
    const todo = [];
    for (const kind of inner.kinds) for (const q of queries) todo.push({ q, kind });
    let misses = 0;
    ready = Promise.all(Array.from({ length: Math.min(concurrency, Math.max(1, todo.length)) }, async () => {
      for (let t = todo.shift(); t; t = todo.shift()) {
        if (now() - began > budgetMs) { stats.stopped ??= "budget"; return; }
        if (misses >= 4) { stats.stopped ??= "closed after 4 failures in a row"; return; }
        const wait = Math.max(0, nextAt - now());
        nextAt = Math.max(nextAt, now()) + gapMs;
        if (wait) await sleep(wait);
        stats.asked += 1;
        try {
          // One retry after a pause: a runner's first call to a throttled archive often fails and the second answers.
          const found = await inner.search(t.q, t.kind, AbortSignal.timeout(callMs)).catch(async (/** @type {unknown} */ e) => {
            await sleep(retryMs);
            return inner.search(t.q, t.kind, AbortSignal.timeout(callMs));
          });
          misses = 0;
          if (!found?.length) stats.empty += 1; else stats.ok += 1;
          const bucket = pool.get(t.kind) ?? new Map();
          pool.set(t.kind, bucket);
          for (const c of found ?? []) if (c?.id && !bucket.has(c.id)) bucket.set(c.id, { c, hay: hayOf(c) });
        } catch (e) {
          // The first failure's reason is kept for the log: LoC failed 7 of 7 in every film to 27 Dec and no log said why.
          stats.why ??= String(/** @type {any} */ (e)?.kind ?? /** @type {any} */ (e)?.name ?? "error") + ": " + String(/** @type {any} */ (e)?.message ?? e).slice(0, 120);
          stats.failed += 1; misses += 1;
        }
      }
    })).then(() => { stats.records = [...pool.values()].reduce((n, m) => n + m.size, 0); stats.seconds = (now() - began) / 1000; });
    return ready;
  }

  return {
    id: inner.id, layer: inner.layer, kinds: inner.kinds, cacheTtlSeconds: inner.cacheTtlSeconds,
    // The shots' lookups are memory reads: no limiter slot, no wait, never "skipped".
    rate: { capacity: 0, windowSeconds: 0 },
    harvested: true,
    start,
    stats: () => ({ ...stats }),
    /** @param {string} query @param {"video" | "image"} kind @param {AbortSignal} signal */
    async search(query, kind, signal) {
      if (ready) {
        /** @type {ReturnType<typeof setTimeout> | undefined} */
        let timer;
        await Promise.race([ready, new Promise((r) => { timer = setTimeout(r, readyWaitMs); })]);
        clearTimeout(timer);
      }
      if (!ready) return inner.search(query, kind, signal); // never started: behave as the inner provider
      const stems = keyTerms(query).map(stem5);
      const need = stems.length >= 3 ? 2 : 1;
      const scored = [];
      for (const { c, hay } of pool.get(kind)?.values() ?? []) {
        const s = fit(hay, stems);
        if (s >= need) scored.push({ c, s });
      }
      scored.sort((a, b) => b.s - a.s);
      stats.answered += 1;
      if (scored.length) return scored.slice(0, limit).map((x) => ({ ...x.c }));
      stats.answeredEmpty += 1;
      if (liveLeft > 0 && stems.length && !stats.stopped?.startsWith("closed")) {
        liveLeft -= 1; stats.live += 1;
        try { return await inner.search(query, kind, signal); } catch { return []; }
      }
      return [];
    },
  };
}

/** The log line for a harvest: one per provider. @param {ReturnType<ReturnType<typeof harvestProvider>["stats"]>} s */
export function harvestLine(s) {
  return `${s.id} ${s.asked} asked (${s.ok} found / ${s.empty} empty / ${s.failed} failed) -> ${s.records} records in ${Math.round(s.seconds)} s${s.stopped ? `, stopped: ${s.stopped}` : ""}${s.failed && s.why ? ` (first failure: ${s.why})` : ""}; ${s.answered} shot searches answered from the pool (${s.answeredEmpty} empty, ${s.live} live)`;
}

/**
 * Every harvest finished, or `maxMs` over (each harvest stops itself at its own budget; this is only for one that hangs).
 * @param {{ start: (queries: string[]) => Promise<void> }[]} harvesters already started @param {number} [maxMs]
 */
export async function harvestsDone(harvesters, maxMs = 300_000) {
  /** @type {ReturnType<typeof setTimeout> | undefined} */
  let timer;
  await Promise.race([Promise.all(harvesters.map((h) => h.start([]))), new Promise((r) => { timer = setTimeout(r, maxMs); })]).finally(() => clearTimeout(timer));
}

/** The archives a film's harvest asks (none when it is off). @param {Record<string, string | undefined>} [env] @returns {Set<string>} */
export function harvestIds(env = {}) {
  if (String(env.ZUPONA_HARVEST ?? "on").toLowerCase() === "off") return new Set();
  return new Set(String(env.ZUPONA_HARVEST_IDS || "internet-archive,loc,open-archives,engineering-archives,nasa").split(",").map((x) => x.trim()).filter(Boolean));
}

/**
 * Wrap the slow archives of a run in place and start their harvest (the one place the film and the benchmark share).
 * @param {any[]} archives the run's archive providers (replaced in place by their wrapped twins)
 * @param {{ topic?: string, queries: string[], env?: Record<string, string | undefined> }} o
 * @returns {{ plan: string[], harvesters: ReturnType<typeof harvestProvider>[] }}
 */
export function startHarvest(archives, o) {
  const env = o.env ?? {};
  /** @type {ReturnType<typeof harvestProvider>[]} */
  const harvesters = [];
  if (String(env.ZUPONA_HARVEST ?? "on").toLowerCase() === "off") return { plan: [], harvesters };
  const slowIds = harvestIds(env);
  const plan = harvestPlan({ topic: o.topic, queries: o.queries, max: Math.max(10, Number(env.ZUPONA_HARVEST_QUERIES) || 80) });
  // LoC's gate (one call every 5 s) and the shared Commons host take fewer questions than the rest.
  const planFor = (/** @type {string} */ id) => (id === "loc" ? plan.slice(0, 24) : id === "engineering-archives" ? plan.slice(0, 40) : plan);
  const budgetMs = Math.max(20_000, Number(env.ZUPONA_HARVEST_MS) || 150_000);
  for (let i = 0; i < archives.length; i += 1) {
    const p = archives[i];
    if (!slowIds.has(p.id)) continue;
    const h = harvestProvider(p, { budgetMs, liveFallbacks: p.id === "loc" ? 0 : 6, concurrency: p.id === "open-archives" ? 6 : p.id === "engineering-archives" ? 2 : p.id === "internet-archive" ? 2 : 4, gapMs: p.id === "internet-archive" ? 1500 : p.id === "engineering-archives" ? 700 : undefined });
    archives[i] = h;
    harvesters.push(h);
  }
  for (const h of harvesters) h.start(planFor(h.id));
  return { plan, harvesters };
}
