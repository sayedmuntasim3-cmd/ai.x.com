# Autopilot log (BIG-2: the platform makes a 10/10 film on its own)

> **Boss, 5 Dec — NEXT after BIG-3:** do **BIG-6** (`docs/missions/round3/BIG-6-picture-engine-and-visual-recipe.txt`: the right picture for every line; the owner's biggest problem), then BIG-5, BIG-2, BIG-4, then BIG-7. What is still missing: `docs/missions/round3/REMAINING-WORK.md`. The full task files are in `docs/missions/round3/`.

One section per part of `BIG-2-autopilot-10-of-10.txt`, written as the part lands. Nothing here is a
promise: every line names what was measured, what changed, and what is still not measured.

## Part 1 — the craft ledger learns from the niche's best films

**State before.** `local/craft-memory.mjs` held only the channel's own finished films (2 test films): it
learned nothing about the niche. `engine/src/watch-measured.mjs` held Gemini's counts of 15 winners, but
the titles, the chapter cadence and the "behind the best" line had no measured reference set.

**Measured (2026-12-04, `docs/research/data/engineering-reference-videos.json`, public metadata only).**
`node tools/research/build-craft-ledger.mjs` picked the reference set: **30 films, 14 channels**, 15-60
minutes, the highest views per day, at most 3 per channel out of 2,734 rows. Targets:

| Measure | Target |
|---|---|
| Title words, median | 8 |
| Title with a number or a year | 30% |
| Title as a question | 10% |
| Title formulas | number-or-money 30%, plain-statement 27%, all-caps-word 17%, how-why-what-opener 17% |
| Chapter length, median | 121 s |
| Chapters, median | 10 |
| Minutes per chapter, median | 2.2 |
| Chapter titles that are questions | 15% |
| Film minutes, median | 23 |
| Views per day, median | 63,062 |
| Cold open (the first chapter's own length, median) | 140 s |

**Not measured** (the free data does not carry it, so no film is judged on it): words per minute, the
first number's second, the first stake's second, shot lengths, the graphics share. Shot lengths need
Gemini watching a real film (`engine/src/watch-measured.mjs`); nothing here invented them.

**Changed.**
- `engine/src/craft-ledger.mjs` (new, pure): the measurement, the reference set, the targets, the file
  format and "behind the best by X"; targets are recomputed from the films, so a hand-edited target is
  never trusted.
- `tools/research/build-craft-ledger.mjs` (new): writes `engine/data/craft-ledger.json`,
  `engine/src/craft-targets.mjs` (generated, like `watch-measured.mjs`) and `docs/research/CRAFT_LEDGER.md`.
- `engine/src/pacing.mjs`: `ceilingsFor()` — the measured cold open keeps the house's fast cuts through
  that stretch (30-75 s); without a ledger, or with a cold open the house already covers, the house
  numbers stand and the report says which source was used (`report.pace.source`).
- `engine/src/upload-kit.mjs`: chapter cadence from the winners' minutes per chapter (the gap can only
  tighten, never loosen), and the title order follows the winners' formulas (the rules are unchanged).
- `engine/src/film-judge.mjs`: `behind` — our longest chapter gap and our length against the ledger,
  in both languages; a measure either side did not take is left out.
- `render/film-judge.mjs`: passes `CRAFT_TARGETS` to the judge.
- `.github/workflows/youtube-watch.yml`: a Monday job rebuilds the ledger from the weekly reference prior
  and commits `engine/data/craft-ledger.json`, `engine/src/craft-targets.mjs`, the studio copy and the doc.
- `engine/test/craft-ledger.test.mjs`: 9 tests (set choice, the nulls named, a tampered target ignored,
  "behind" only when worse, pacing follows the ledger, chapter cadence, title order, the judge, and the
  committed ledger itself).

**Still open in part 1.** The reference set is measured from the metadata file the repo already carries,
not from a fresh YouTube Data API search; a weekly refresh of that file is `reference-prior.yml`'s job, so
the ledger's day is that file's day. Words per minute, the hook's first number and shot lengths stay
unmeasured until a public caption track or a Gemini watch covers them. The upload kit and the judge read
`CRAFT_TARGETS`; `local/voice-film.mjs` does not pass them yet (`paceVideo` gets no targets on that path,
so the house numbers apply — honest, and the next step).

## Part 2 — sound at 10/10

The sound pipeline is already implemented: `engine/src/loudness.mjs` measures integrated LUFS, true peak,
LRA, SNR and clipping (ITU-R BS.1770-4 / EBU R128); `render/mix.mjs` targets -14 LUFS / -1.5 dBTP true
peak with a two-pass static-gain loudnorm master that keeps the film's cut dynamics; `render/dynamics.mjs`
plans music swell and curtain windows; `render/sound-kit.mjs` and `render/music-kit.mjs` provide the kits.
The critic (`render/critic.mjs`) checks the master at -14 LUFS and -1 dBTP true peak and reports the gap.
`gainToTarget()` in loudness.mjs computes the gain without exceeding the true-peak ceiling.

## Part 3 — the score card and the autopilot

The score card (`engine/src/film-judge.mjs`) already produces a 0-100 score from 8 checks (hook, cuts,
graphics, pacing, shape, ending, sound, LRA) against the winners' medians, with the 5 biggest gaps each
naming the stage and file that must change. `judgeRelease()` makes the release decision (score >= 80 AND
critic passes). `judgeForPage()` prepares the card for the studio film page in both languages.

New in this pass:
- `engine/src/autopilot.mjs`: `runAutopilot()` runs the existing fix paths at most 2 times when the score
  is below 80, re-scoring after each round, stopping early when the score reaches 80. If still below 80,
  returns `draft: true` with up to 3 reasons. Fix paths are injected as functions, so the loop is testable
  without a real film. `draftMessage()` builds the Draft notice in both languages via messages.mjs.
- `engine/src/messages.mjs`: added `autopilot.draft` message (en + bn).
- `engine/test/autopilot.test.mjs`: 5 tests (early pass, fix rounds, early stop, draft message, constants).

Wired (5 Dec): `runAutopilot` is now called in `local/voice-film.mjs` main() after pictures(), scoring
on hold.json, writing autopilot.json and logging draftMessage when below 8/10. The fix paths (Boss round,
autofix) already run inside pictures(); the loop re-scores the result.
Still open: displaying the score card on the studio film page (`public/studio/film.js`) using `judgeForPage()`.

## Part 4 — fast and never stuck

Not started in this chat.

## Part 5 — the report

This log. AUTOPILOT-LOG.md updated with Part 2-3 state. `docs/AGENT_MAP.md` updated where the craft-ledger
row lives.

## Part 4 — fast and never stuck

Not yet measured: minutes per stage have not been timed for a full film run. The pipeline already has
per-stage timing in `engine/src/timings.mjs` and `engine/src/stage-timing.mjs`. Speed optimization
requires running a film end to end and profiling; not done in this pass.
