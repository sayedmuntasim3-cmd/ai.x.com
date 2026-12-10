/**
 * W15: one clock for the whole voice film, so no stage can eat the job limit.
 *
 * The film (listen, understand, pictures, plan, prepare) aims at FILM_BUDGET_MIN minutes in all, far under the
 * 200-minute step limit that killed run 48519607505 (pictures at 35/39 shots after 124 min). Each stage has its own
 * share (STAGE_MIN); a stage never gets more than what is left of the whole film minus the floor the later
 * stages still need. A stage over its budget degrades (uses what it has, says why); it is never killed.
 * Pure: the caller gives the start time and the clock.
 */

/** Minutes the whole film should take, listen to the end of the picture plan. */
export const FILM_BUDGET_MIN = 120;

/** Each stage's own share, in minutes (the sum is under FILM_BUDGET_MIN on purpose: a slow stage borrows from the slack). */
export const STAGE_MIN = Object.freeze({ words: 20, understand: 15, pictures: 25, plan: 20, prepare: 25 });

/** The least a later stage still needs once an earlier one is over. */
export const STAGE_FLOOR_MIN = Object.freeze({ words: 5, understand: 3, pictures: 5, plan: 5, prepare: 10 });
const ORDER = /** @type {const} */ (["words", "understand", "pictures", "plan", "prepare"]);

/**
 * @param {{ t0?: number, now?: () => number, totalMin?: number }} [o] t0 in ms (default: now).
 */
export function createFilmClock(o = {}) {
  const now = o.now ?? (() => Date.now());
  const t0 = typeof o.t0 === "number" && Number.isFinite(o.t0) ? o.t0 : now();
  const totalMs = (o.totalMin ?? FILM_BUDGET_MIN) * 60_000;
  /** @type {{ stage: string, minutes: number, budgetMin: number, over: boolean }[]} */
  const done = [];
  const remainingMs = () => Math.max(0, totalMs - (now() - t0));
  /** How long a stage may run from now: its own share, never more than what the later stages leave. @param {keyof typeof STAGE_MIN} stage */
  const stageBudgetMs = (stage) => {
    const i = ORDER.indexOf(stage);
    const later = ORDER.slice(i + 1).reduce((n, s) => n + STAGE_FLOOR_MIN[s], 0) * 60_000;
    const own = STAGE_MIN[stage] * 60_000;
    return Math.max(STAGE_FLOOR_MIN[stage] * 60_000, Math.min(own, remainingMs() - later));
  };
  return {
    t0, remainingMs, stageBudgetMs,
    elapsedMin: () => Math.round((now() - t0) / 600) / 100,
    /** Notes a finished stage; says whether it went over its share. @param {keyof typeof STAGE_MIN} stage @param {number} startedMs */
    finish(stage, startedMs) {
      const minutes = Math.round(((now() - startedMs) / 60_000) * 100) / 100;
      const row = { stage, minutes, budgetMin: STAGE_MIN[stage], over: minutes > STAGE_MIN[stage] };
      done.push(row);
      return row;
    },
    report: () => ({ totalBudgetMin: FILM_BUDGET_MIN, stages: [...done], withinBudget: done.reduce((n, r) => n + r.minutes, 0) <= FILM_BUDGET_MIN }),
  };
}

/** The clock of this film: the workflow writes ZUPONA_FILM_T0 (epoch seconds) at the start of the job. @param {Record<string, string | undefined>} env @param {() => number} [now] */
export function filmClockFromEnv(env, now) {
  const t = Number(env.ZUPONA_FILM_T0);
  return createFilmClock({ t0: Number.isFinite(t) && t > 1_000_000_000 ? t * 1000 : undefined, now });
}
