/**
 * Box 11 (BIG-2 Parts 4-5): a 9-minute voice film finishes in under 60 minutes and is never stuck.
 *
 * PLANNED_MINUTES is the budget per stage for a 9-minute voice (sums to 55). MEASURED_BEFORE is what the three finished
 * Hyatt runs of 4-5 Dec really took (GitHub job steps of voice-film.yml runs 47362989695, 47452642740, 47484258816).
 * stageReport() sets a run's own minutes against the budget; retryOnce() is the "retry once by itself, then say the
 * plain reason" rule. Pure: no disk, no network.
 */

/** Planned minutes per stage for a 9-minute voice film. The sum is the promise: under 60. */
export const PLANNED_MINUTES = Object.freeze({
  intake: 2,
  listen: 8,
  understand: 5,
  pictures: 14,
  lookAtPictures: 6,
  prepare: 4,
  renderParts: 8,
  join: 2,
  finish: 6,
});
export const PLANNED_TOTAL = Object.values(PLANNED_MINUTES).reduce((a, b) => a + b, 0);
export const BUDGET_MINUTES = 60;

/** Measured minutes of the last three real Hyatt voice films (9 minutes of voice), before Box 6's cache and the 4-minute stage cap. */
export const MEASURED_BEFORE = Object.freeze([
  Object.freeze({ run: 47362989695, listenAndPlan: 144, lookAtPictures: 15, renderParts: 13, finish: 12, totalMinutes: 194 }),
  Object.freeze({ run: 47452642740, listenAndPlan: 176, lookAtPictures: 10, renderParts: 14, join: 2, finish: 12, totalMinutes: 222 }),
  Object.freeze({ run: 47484258816, listenAndPlan: 193, lookAtPictures: 12, renderParts: 24, finish: 12, totalMinutes: 251 }),
]);

/**
 * A run's measured minutes against the plan. `actual` uses the stage names of PLANNED_MINUTES, plus the combined
 * `listenAndPlan` (intake + listen + understand + pictures) that voice-film.yml's own timer reports.
 * @param {Record<string, number | null | undefined>} actual
 * @returns {{ stages: { stage: string, planned: number, actual: number | null, over: number | null }[], plannedTotal: number, actualTotal: number | null, withinBudget: boolean | null, worst: string | null }}
 */
export function stageReport(actual) {
  const a = actual ?? {};
  const combined = PLANNED_MINUTES.intake + PLANNED_MINUTES.listen + PLANNED_MINUTES.understand + PLANNED_MINUTES.pictures;
  /** @type {{ stage: string, planned: number, actual: number | null, over: number | null }[]} */
  const stages = [];
  const row = (/** @type {string} */ stage, /** @type {number} */ planned, /** @type {number | null | undefined} */ got) => {
    const v = typeof got === "number" && Number.isFinite(got) ? got : null;
    stages.push({ stage, planned, actual: v, over: v === null ? null : Math.round((v - planned) * 10) / 10 });
  };
  if (typeof a.listenAndPlan === "number") row("listenAndPlan", combined, a.listenAndPlan);
  else for (const k of ["intake", "listen", "understand", "pictures"]) row(k, /** @type {any} */ (PLANNED_MINUTES)[k], a[k]);
  for (const k of ["lookAtPictures", "prepare", "renderParts", "join", "finish"]) row(k, /** @type {any} */ (PLANNED_MINUTES)[k], a[k]);
  const known = stages.filter((s) => s.actual !== null);
  const actualTotal = known.length === stages.length ? Math.round(known.reduce((n, s) => n + /** @type {number} */ (s.actual), 0) * 10) / 10 : null;
  const worst = known.length ? [...known].sort((x, y) => /** @type {number} */ (y.over) - /** @type {number} */ (x.over))[0] : null;
  return { stages, plannedTotal: PLANNED_TOTAL, actualTotal, withinBudget: actualTotal === null ? null : actualTotal <= BUDGET_MINUTES, worst: worst && /** @type {number} */ (worst.over) > 0 ? worst.stage : null };
}

/**
 * A stage that stops retries once by itself; the second failure is reported in plain words. Never loops.
 * @template T
 * @param {string} stage @param {() => Promise<T>} fn @param {{ log?: (line: string) => void, delayMs?: number, sleep?: (ms: number) => Promise<void> }} [o]
 * @returns {Promise<T>}
 */
export async function retryOnce(stage, fn, o = {}) {
  const sleep = o.sleep ?? ((/** @type {number} */ ms) => new Promise((r) => setTimeout(r, ms)));
  try {
    return await fn();
  } catch (first) {
    const why = plainReason(first);
    o.log?.(`${stage}: stopped (${why}); trying once more.`);
    await sleep(o.delayMs ?? 5000);
    try {
      return await fn();
    } catch (second) {
      const again = plainReason(second);
      throw Object.assign(new Error(`${stage} stopped twice: first "${why}", then "${again}".`), { stage, plain: `${stage} stopped twice. First: ${why}. Then: ${again}.`, cause: second });
    }
  }
}

/** One plain sentence for an error. @param {any} e */
export function plainReason(e) {
  const m = String(e?.message ?? e ?? "unknown").replace(/\s+/g, " ").trim();
  if (/429|quota|rate limit|daily limit/i.test(m)) return "a free service's daily limit was reached";
  if (/timeout|timed out|aborted/i.test(m)) return "a request took too long";
  if (/ENOTFOUND|ECONNRESET|ECONNREFUSED|fetch failed|network/i.test(m)) return "the network dropped";
  return m.slice(0, 160);
}
