# Fast join (branch claude/r5-fast-join)

## Measured before (run 51247132161, 23-minute film, with #606)
Join job 69 min: first join 8.6 min (16 parts to film; mix 2, master reading and judges 6), round 1 47 min
(plan 2.2, four parts 36, join 8.6), round 2 12 min (plan 2.3, one part 1, join 8.4).
Round 1 re-picked 4 shots and drew 381: planning the whole film again changed almost every shot.

## Changed
- A repair keeps the judged plan and changes only the re-picked shots' pictures (`pinPlan`, `render/segment-reuse.mjs`).
  On that run's two plans: 8 shots to draw instead of 381.
- The join reads the master's picture once (the loudness passes copy it) and runs the picture judges side by side,
  from the joined picture, beside the mix.
- A repair round's plan reads the first plan's downloads.
- A round is started only with 2.5 first joins plus 10 minutes left.
- Plan stage: one shot's picture search that breaks no longer stops the film (`media.shotFailed`).

## Same output
`render/fast-join.test.mjs`. On a 240 s local film, before and after: identical frame hashes, audio and report;
join 38.6 s to 29.9 s. That film needed no loudness pass.

## Unproven
- No run on GitHub with these changes. The 23-minute and 40-minute times are not measured.
- The new plan can place a picture it chose with other neighbours; the gate measures the whole film again as before.
- Mixing, the loudness passes and the judges are still recomputed every round (they depend on the whole film).
- Plan stage: only the picture search was found unguarded; brain calls were not fault-injected.
- `engine/test/film-media.test.mjs` test 10 fails when that file is run alone (with and without this change); the full engine suite passes.
