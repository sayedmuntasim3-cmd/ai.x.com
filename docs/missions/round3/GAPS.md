# Gaps the judge found (round 3, D1)

Every finished film is uploaded to Gemini's free Files API and watched with the winners' own schema; its
answers are scored out of 100 against the medians Gemini measured in those winners (`engine/src/film-judge.mjs`),
and the biggest gap of each film becomes one task line below. Fix the cause in the file the line names;
never lower a gate, a critic threshold or a test.

The block between the markers is written by `local/health-digest.mjs` (daily, from `GET /api/judges`) and is
committed by `.github/workflows/health-digest.yml`. Everything outside it is hand-written and is never touched.

## Known before the judge's first film (A2, still open)

- [ ] 29 Nov 2026 · one photo repeats across three shots (`SC0003-2`, `SC0004-1`, `SC0004-2` share one URL);
  `critic.repeatWindow` reports it as a warning with no shot ids, so `render/autofix.mjs` cannot re-pick. Fix in
  `render/critic.mjs` (name the shots) and `render/autofix.mjs` (re-pick them).
- [ ] 29 Nov 2026 · the master's own pitch proof stops a real narration before any film is made (run
  `46224994313`, voice `66afd450`): a very quiet recording (-36.7 LUFS, 4 words heard) masters to a *median* pitch
  difference of 3.51 cents — the pitch is untouched — but only 81 % of voiced frames land within 20 cents, so
  `pitchKept` (`engine/src/voice-proof.mjs`) fails the strict path and the job exits 1. Find out whether those
  percent are tracker jumps on frames where one of the two signals is near silence (then the proof must compare
  only frames that both have voice energy — a stricter, not a looser, reading) or a real artefact of the chain.
  Do not lower the 5 cents / 90 % thresholds to make it pass.
- [ ] 29 Nov 2026 · logo shots (3 in the Apollo film) are a candidate-pool problem: no logo-free picture was
  fetched, so autofix had nothing to choose from. Fix in `render/asset-rank/rerank.mjs`.

<!-- d1:auto:start -->
## Written by the judge (do not edit inside these markers)

- Nothing judged yet: the judge runs at the end of every film once `GEMINI_API_KEY` is on the film workflow.
<!-- d1:auto:end -->
