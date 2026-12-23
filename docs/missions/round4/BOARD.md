# Round 4 board: the important work nobody else is doing (23 Dec 2026)

The lead session keeps this file. Any AI can continue from here: read your job below, then your own
`docs/missions/round4/W<n>.md` (state, next step), and go on from the last pushed commit.

## Already taken: do not touch
| Area | Who / PRs |
|---|---|
| Pictures: choice, sources, repeats, logos, drawings | #587, #588, `docs/missions/PICTURES-10-HANDOFF.md` (branch `claude/kind-mendel-6yuqai`) |
| Animation and mechanism graphics | #577 to #581 (stacked, in order) |
| Own models, saver mode, three films at once | #582, #583 |
| Story brain, facts, title and chapters; Quran word times | `claude/kind-euler-2o8r0j`, #585 |
| Thumbnails, cold open, hook, colour casts | #584 (merged), #589 |
| Map zoom, narrator voices | `claude/amazing-allen-2402q5` |
| Sound, sync, motion | BOSS 12 (merged); its numbers must not drop |

## Baseline (run 51131939625, 23-minute Teton film, batch 4)
Average 7.9. Thumbnail 8.5, title 10, hook 6, retention 10, script 10, pictures 3.9, animation 1.7, motion 8.5,
grade 8, sound 9.6, sync 10, safety 7, packaging 10. Blocked. It took 4 h 30 min from start to finish.

## The five jobs
| Job | Branch | What is wrong today (measured) | Done when |
|---|---|---|---|
| W1 Speed and queue | `claude/r4-speed` | 4 h 30 min a film: film job 97 min, one plan 19 min, waiting for parts, join 64 min of which the fix round 54. Runners full (19 running, 10 queued); Engine checks run twice for each push to a PR | Owner's film is never stuck behind tests; each saved minute is measured; same film output |
| W2 Clean frames | `claude/r4-clean-frames` | In that film: 6 black or empty stretches, 7 flickers inside a shot, 6 pictures not filling the frame, 1 tilted, 2 cards with nothing drawn, 1 plain text on black | Each cause found and fixed in the renderer; the critic's rules are not loosened |
| W3 Owner's journey | `claude/r4-owner-journey` | Finished drafts seem to be run again (3 to 5 runs a recording, cause not confirmed); preview links open without the studio key; the draft's reason is a technical line | One recording gives one run; previews are private; the owner reads in plain Bangla what happened |
| W4 Any topic | `claude/r4-any-topic` | Every full test film is Teton Dam. Nobody knows how a megaproject, bridge or building film scores | Ten scripts pass the planning stages with no Teton word leaking in; the worst faults are fixed |
| W5 Honest judge | `claude/r4-honest-judge` | Title, script, packaging and retention say 10 because they count things. A 10 there proves nothing | A second reading, beside the first, that separates known winners from weak work |

## Rules for every job
1. Read `CLAUDE.md`. Delete nothing, spend nothing, no force-push. Never loosen a judge or a target to raise a score.
2. **Start no full film.** The runners are full. Use finished runs' logs and files, short local renders and unit tests.
   The lead runs one joint film for all jobs.
3. Small commits, pushed often. After each one update your own `W<n>.md`: done, proof, next step. Do not edit
   `docs/WORK-LOG.md` or this board (they conflict); the lead does that.
4. One PR for each job, to `main`, not a draft, with before and after numbers. The lead merges.
5. Unproven is written as unproven.

## Order of merging
CI green, preview opened in a browser, one joint Teton film no worse than the baseline on any dimension, then merge and
check production `/api/health`.

## Status, 23 Dec 01:45 UTC
W1 to W4 were started as separate sessions, each pushing to its own branch. W5 is created, but its start was refused (limit on
sessions running at once); it starts when another job ends. The lead checks every three hours and restarts stopped jobs.
