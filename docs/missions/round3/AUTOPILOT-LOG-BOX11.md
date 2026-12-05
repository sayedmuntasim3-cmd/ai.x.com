# AUTOPILOT-LOG, Box 11 (BIG-2 Parts 4-5): fast and never stuck (5 Dec 2026)

A new file (the Part 1 log, `AUTOPILOT-LOG.md`, is left as it was).

## Measured (before): GitHub job steps of the three finished Hyatt voice films
| run | listen + words + understand + pictures | look at pictures | render parts | finish | whole film |
|---|---|---|---|---|---|
| 47362989695 | 144 min | 15 | 13 | 12 | ~194 min |
| 47452642740 | 176 min | 10 | 14 | 12 | ~222 min |
| 47484258816 | 193 min | 12 | 24 | 12 | ~251 min |

The first stage is the problem: 144-193 of 194-251 minutes (the picture search inside it, measured before Box 6).

## Planned minutes per stage (a 9-minute voice): 55 in all, under the 60-minute promise
`engine/src/stage-budget.mjs` PLANNED_MINUTES: intake 2, listen 8, understand 5, pictures 14, look at pictures 6, prepare 4,
render parts 8, join 2, finish 6. The first four together are 29 minutes against 144-193 measured.

## What changed
- `stageReport()` sets a run's own minutes (from `run/film-timing.json`) against the plan and names the worst stage; the
  "Minutes per stage" step of `voice-film.yml` writes `run/stage-budget.json` and prints the line in the job summary.
- `retryOnce()` wraps the picture stage in `local/voice-film.mjs`: a stage that stops is retried once by itself, then it fails
  with one plain sentence ("pictures stopped twice. First: a free service's daily limit was reached. Then: ...").
- Speed itself comes from Box 6 (disk cache of every search answer, kept with actions/cache; per-host timing in
  `run/search-timing.json`) and the existing `ZUPONA_MEDIA_CONCURRENCY=6`.

## Not measured yet
- No new real film has run with these changes: the 55-minute plan is a budget, not a result. The first Hyatt film after
  Boxes 6 and 11 shows `run/stage-budget.json` with the real numbers.
- The score card (BIG-2 Part 3, minutes per stage on the card) is not in this box.
