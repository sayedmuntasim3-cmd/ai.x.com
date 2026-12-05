# SCRIPT-COACH-LOG, Box 13 (BIG-4 Part 1 landed, Part 4 report), 5 Dec 2026

A new file: `SCRIPT-COACH-LOG.md` is left as written. This is the Part 4 report, measured on `main` after Box 13.

## The merge of the freebuff branch
`origin/freebuff/big4-script-coach` (commit 337a8cd) has no common history with `main` (git refuses the merge), and the same
work is already on `main` as 9503cc9 ("freebuff task BIG-4 part 1"): `engine/src/script-coach.mjs`, `local/coach-voices.mjs`,
the studio tab, `POST /api/coach`, the ten saved reports. A cherry-pick of 337a8cd conflicts only in the two docs logs and
`agent-roster.mjs`, where `main` already holds the same lines. Nothing from the branch is missing, so nothing was re-applied.
The branch stays (nothing is deleted).

## Measured (tests, run on this branch)
| module | tests | pass |
|---|---|---|
| `engine/test/script-coach.test.mjs` (the coach, its ten saved reports) | 16 | **16** |
| `engine/test/retention-doctor.test.mjs` (Part 3: why a retention dip happened) | 9 | 9 |
| `engine/test/shot-script.test.mjs` (Part 2: `scriptToShotScript`, wired in `local/voice-film.mjs`) | 14 | 14 |

## The coach scores of the 10 voices
`docs/missions/round3/script-coach/INDEX.md` (hook / loops / pace / clarity / facts / safety, each out of 10). Weakest part on
every draft: open loops (5/10 on Hyatt, Teton, Champlain, Oroville, Johnstown) and safety on Johnstown (3/10).

## Parts
- Part 1, the coach: on `main`. The owner pastes or drops a draft before recording and gets marks with one suggested rewrite each; his words are never edited.
- Part 2, a shot script from any new script: `scriptToShotScript` (engine/src/shot-script.mjs) is called by the voice film when a topic has no hand-written script (local/voice-film.mjs, "shot script built from the narration"). `SCRIPT-COACH-LOG.md` still says "Not started": that line is out of date.
- Part 3, retention lessons: `engine/src/retention-doctor.mjs` classifies a dip. Still open (said there too): writing lessons into the craft ledger as "own channel" entries, and showing them on the film page.

## Not measured
- The coach has not been run on a real new recording (the ten drafts are the owner's saved scripts); no one has yet timed how long he takes to accept or ignore the marks.
- The free-brain pass was tested with a fake brain only.
