# Retention and hook: handover, 1 Jan 2027

## Merged
- #863: the opening's event picture is `planned`, so the last look keeps it (film 087: cold-open check fail -> pass, replay).

## On this branch, pushed, no PR yet: `claude/loop-reader-own`
- Questions nobody could read are "not measured", not 0: the question part leaves both films, the card says so, the film is not Ready.
- Typecheck and engine tests pass (2037). Render and voice-film wiring is not run on a film. Next: PR, CI, preview, merge, check.

## Our own brain as answer reader: rejected (bar: agrees 9 of 10 with the outside brain)
- Qwen3-VL-4B, pick a line in chunks of 10, then yes/no check, 61 questions of 8 saved films:
  answered cases 21 of 47 agreed (11 at the same place), answer-removed or unanswered cases 28 of 35. About 60 % overall.
- So it was not wired in. A better reader needs its own 9-of-10 proof first. No threshold or weight was changed.
- Outside reference: gpt-oss-120b through `answerLoops`; it found 47 of 48 asked.

## Other replay results
- With the outside reader: Skyway 5.4 -> 7.6, Buffalo Creek 8 -> 10, Surfside 7 -> 7.3 (attention out of 10).
- Skyway's other loss (picture change, movement) came from raw pictures after the ranking crash: not this lane.
- Hook: frame judge counts 9-10 cuts in 30 s against 4-8 (`engine/src/hook-pace.mjs` leaves what it cannot hold).

## Left to do
- Old branches: `codex/longform-hook-evidence-continuation-24dec` (#697), `codex/hyatt-773-automatic-review`,
  `codex/film27-hyatt-automatic-751`. Only the file list and commit titles were read: no engine module is missing from main.
  Take only what fixes a measured loss.
- After #846 is in main: one short Skyway film (@0-4), read hook and retention.
- Colour PR #854 waits on #846; the lead merges it.

## Traps
- "Workers Builds: ai-x-com" is red on every main commit: it is the second account, not the platform.
- Self-test films run with no outside brain (`ZUPONA_OUTSIDE=off`), so their reader never runs.
- Own brain runs locally: `bash scripts/own-models.sh start brain` (port 8093, about 10 s a question on 4 cores).
- `npm run sync` after editing `engine/src/`. Conflicts in `docs/WORK-LOG.md`: keep both sides.
