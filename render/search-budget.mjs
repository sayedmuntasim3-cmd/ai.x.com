/**
 * F2: the picture step's time budget. The Hyatt run spent 173 minutes finding pictures for 47 shots (about 3.7 min a
 * shot) because every shot waited for every search it had planned, however slow the source and however many good
 * candidates were already in hand.
 *
 * Three rules, all of them here so they are one implementation and can be tested with a fake slow source:
 *   limit    each search gets a time limit (20 s by default); a source that misses it is counted and skipped, never waited on;
 *   parallel searches run `concurrency` at a time (4 by default);
 *   enough   once the shot holds `enough` candidates (3 by default), the searches it has not started yet are never made.
 *
 *   const b = await runSearchBudget(thunks, { concurrency: 4, timeoutMs: 20_000, enough: 3 });
 *   b.results.flat(); b.seconds; b.timedOut; b.stoppedEarly;
 *
 * Pure: no network, no disk, no clock of its own (a clock may be passed for tests).
 */

/** Seconds one search call may take before the shot stops waiting for it. */
export const SEARCH_TIMEOUT_MS = 20_000;
/** Searches in flight for one shot. */
export const SEARCH_WORKERS = 4;
/** Good candidates that end a shot's searching. */
export const ENOUGH_CANDIDATES = 3;

/**
 * Settle a promise with a time limit. Never rejects: a miss or a failure is an answer (empty), so one slow source
 * cannot stop a shot.
 * @template T
 * @param {Promise<T> | (() => Promise<T>)} work
 * @param {number} ms
 * @returns {Promise<{ value: T | null, timedOut: boolean, error?: unknown, ms: number }>}
 */
export function withTimeLimit(work, ms) {
  const started = Date.now();
  return new Promise((resolve) => {
    let done = false;
    const finish = (/** @type {any} */ answer) => {
      if (done) return;
      done = true;
      clearTimeout(timer);
      resolve({ ...answer, ms: Date.now() - started });
    };
    const timer = setTimeout(() => finish({ value: null, timedOut: true }), Math.max(1, ms));
    // A pending limit must never keep the process alive on its own.
    if (typeof timer?.unref === "function") timer.unref();
    Promise.resolve()
      .then(() => (typeof work === "function" ? work() : work))
      .then((value) => finish({ value, timedOut: false }))
      .catch((error) => finish({ value: null, timedOut: false, error }));
  });
}

/**
 * Run a shot's searches under the three rules. Tasks are thunks (called only when a slot is free), so a search the
 * shot no longer needs is never made at all.
 * @template T
 * @param {(() => Promise<T[] | null | undefined>)[]} tasks
 * @param {{ concurrency?: number, timeoutMs?: number, enough?: number, count?: (value: T[] | null | undefined) => number, clock?: () => number }} [o]
 * @returns {Promise<{ results: T[][], seconds: number, timedOut: number, failed: number, stoppedEarly: boolean, started: number, planned: number }>}
 */
export async function runSearchBudget(tasks, o = {}) {
  const planned = tasks.length;
  const concurrency = Math.max(1, Math.floor(o.concurrency ?? SEARCH_WORKERS));
  const timeoutMs = Math.max(1, o.timeoutMs ?? SEARCH_TIMEOUT_MS);
  const enough = Math.max(1, o.enough ?? ENOUGH_CANDIDATES);
  const count = o.count ?? ((/** @type {T[] | null | undefined} */ v) => (Array.isArray(v) ? v.length : 0));
  const clock = o.clock ?? (() => Date.now());
  const t0 = clock();
  const queue = [...tasks];
  /** @type {T[][]} */
  const results = [];
  let timedOut = 0;
  let failed = 0;
  let stoppedEarly = false;
  let started = 0;
  const held = () => results.reduce((n, r) => n + count(r), 0);
  /** Resolves the shot the moment it holds enough: a slow search already in flight is left behind, never waited on. */
  /** @type {() => void} */
  let release = () => {};
  const enoughReached = new Promise((resolve) => { release = () => resolve(undefined); });
  const worker = async () => {
    for (let task = queue.shift(); task; task = queue.shift()) {
      if (held() >= enough) { stoppedEarly = true; release(); break; }
      started += 1;
      const answer = await withTimeLimit(task, timeoutMs);
      if (answer.timedOut) { timedOut += 1; continue; }
      if (answer.error || !Array.isArray(answer.value)) { failed += 1; continue; }
      results.push(/** @type {T[]} */ (answer.value));
      if (held() >= enough) { stoppedEarly = true; release(); break; }
    }
  };
  await Promise.race([Promise.all(Array.from({ length: Math.min(concurrency, planned) }, worker)), enoughReached]);
  return { results, seconds: Math.round((clock() - t0) / 10) / 100, timedOut, failed, stoppedEarly, started, planned };
}

/**
 * The slowest sources a run measured, from `timedCachedFetch(...).summary()` (render/search-cache.mjs, also written to
 * run/search-timing.json). Used to say which source to give a shorter limit next time.
 * @param {{ hosts?: { host: string, seconds?: number, calls?: number, failed?: number }[] } | null | undefined} summary
 * @param {number} [n]
 * @returns {{ host: string, seconds: number, calls: number, failed: number }[]}
 */
export function slowestSources(summary, n = 3) {
  const rows = (summary?.hosts ?? []).map((h) => ({ host: String(h.host ?? "?"), seconds: Number(h.seconds) || 0, calls: Number(h.calls) || 0, failed: Number(h.failed) || 0 }));
  return rows.filter((r) => r.calls > 0).sort((a, b) => b.seconds - a.seconds).slice(0, Math.max(1, n));
}

/** One line for a run's log: "pictures: 47 shots, 173.0 s (3.7 s a shot); slowest sources ...". @param {{ shots: number, seconds: number }} o @param {{ host: string, seconds: number }[]} [slow] */
export function picturesPaceLine(o, slow = []) {
  const perShot = o.shots > 0 ? Math.round((o.seconds / o.shots) * 10) / 10 : 0;
  const slowest = slow.slice(0, 3).map((s) => `${s.host} ${Math.round(s.seconds)} s`).join(", ");
  return `pictures: ${o.shots} shot(s) in ${Math.round(o.seconds)} s (${perShot} s a shot, limit ${Math.round(SEARCH_TIMEOUT_MS / 1000)} s a search, ${SEARCH_WORKERS} at a time, stop at ${ENOUGH_CANDIDATES})${slowest ? `; slowest sources: ${slowest}` : ""}`;
}
