# Gaps the judge found (round 3, D1)

Every finished film is uploaded to Gemini's free Files API and watched with the winners' own schema; its
answers are scored out of 100 against the medians Gemini measured in those winners (`engine/src/film-judge.mjs`),
and the biggest gap of each film becomes one task line below. Fix the cause in the file the line names;
never lower a gate, a critic threshold or a test.

The block between the markers is written by `local/health-digest.mjs` (daily, from `GET /api/judges`) and is
committed by `.github/workflows/health-digest.yml`. Everything outside it is hand-written and is never touched.

## Known before the judge's first film (A2, still open)

- [x] 29 Nov 2026 · one photo repeats across three shots (`SC0003-2`, `SC0004-1`, `SC0004-2` share one URL);
  `critic.repeatWindow` now names the shot ids in its finding (critic.mjs) and autofix.mjs re-picks them.
  Verified: critic + autofix tests pass.
- [x] 29 Nov 2026 · the master's own pitch proof stops a real narration before any film is made (run
  `46224994313`, voice `66afd450`): a very quiet recording (-36.7 LUFS, 4 words heard) masters to a *median* pitch
  difference of 3.51 cents — the pitch is untouched — but only 81 % of voiced frames land within 20 cents, so
  `pitchKept` (`engine/src/voice-proof.mjs`) fails the strict path and the job exits 1. FIXED: `trackPitch` now
  returns per-frame energy, and `comparePitch` skips frames where either signal's energy is below 1 % of the
  loudest frame's energy. Near-silence tracker jumps are no longer counted in `within20Cents`. Thresholds
  (5 cents / 90 %) unchanged. Verified: engine tests 601 pass, typecheck pass.
- [x] 29 Nov 2026 · logo shots (3 in the Apollo film) are a candidate-pool problem: no logo-free picture was
  fetched, so autofix had nothing to choose from. Fix in `render/asset-rank/rerank.mjs`: named-shot stock
  name-searches now also run when the archives' relevant records are all broadcaster footage (logoSource).
  Verified: rerank tests pass.

<!-- d1:auto:start -->
## Written by the judge (do not edit inside these markers)

- Nothing judged yet: the judge runs at the end of every film once `GEMINI_API_KEY` is on the film workflow.
<!-- d1:auto:end -->
