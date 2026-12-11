import { test } from "node:test";
import assert from "node:assert/strict";
import { createFilmClock, filmClockFromEnv, STAGE_MIN, FILM_BUDGET_MIN } from "../src/film-clock.mjs";

test("stage shares add up to less than the film budget", () => {
  assert.ok(Object.values(STAGE_MIN).reduce((a, b) => a + b, 0) <= FILM_BUDGET_MIN);
});

test("on time, a stage gets its own share", () => {
  let t = 0; const c = createFilmClock({ t0: 0, now: () => t });
  assert.equal(c.stageBudgetMs("pictures"), 25 * 60_000);
});

test("late, a stage is cut to what the later stages leave, never below its floor", () => {
  let t = 0; const c = createFilmClock({ t0: 0, now: () => t });
  t = 95 * 60_000; // 25 min left; plan(5)+prepare(10) are kept for later
  assert.equal(c.stageBudgetMs("pictures"), 10 * 60_000);
  t = 400 * 60_000; // far over: still the floor, so the stage can degrade, never zero
  assert.equal(c.stageBudgetMs("pictures"), 5 * 60_000);
});

test("finish reports over-budget stages", () => {
  let t = 0; const c = createFilmClock({ t0: 0, now: () => t });
  t = 30 * 60_000;
  const r = c.finish("pictures", 0);
  assert.equal(r.over, true);
  assert.equal(c.report().stages.length, 1);
});

test("clock from env reads epoch seconds, else starts now", () => {
  const c = filmClockFromEnv({ ZUPONA_FILM_T0: "1800000000" }, () => 1_800_000_000_000 + 60_000);
  assert.equal(c.elapsedMin(), 1);
  assert.equal(filmClockFromEnv({}, () => 5).t0, 5);
});
