# Open work: one list, so nothing is forgotten (owner's order, 1 January 2027)

Rule: every piece of work that is not in `main` has a line here. The lead checks this list against GitHub at the end of every round
(`gh api pulls?state=open` and branches newer than the last round), adds what is missing and ticks a line only when it is
**merged and measured**, not when a chat says "done". A new lead or Master Boss reads this file first. Lines are ticked, never removed.

## ChatGPT's seven jobs (owner, 1 Jan evening: nothing it left half done waits for it; we finish and merge that)
| Job | What | State on 1 Jan, 16:35 UTC | Ticked when |
|---|---|---|---|
| [ ] 1 | Deepwater drawings | session "জব ১" finishes and merges #857, #874, #875, #876, #877 and #836 (its PR #887). First film with the drawings: run 53158779352 (@4-8). | merged, animation 8+ in both runs, "READY FOR THE DEEPWATER FILM" on the PR |
| [ ] 2 | True pictures | banks 1 and 2 of 14 merged (two lines below); bank 3 on: not begun, the owner gives it out later | its "Finished when" list |
| [ ] 2a | Job 2, bank 1 of 14: Deepwater credit review | #884, merged 1 Jan; bank build run 53166509440; not measured | merged and measured |
| [ ] 2b | Job 2, bank 2 of 14: Key Bridge | #885, merged 1 Jan; bank build run 53166509440; not measured | merged and measured |
| [ ] 3 | Drawings for any story | taken by the Claude drawings worker (1 Jan): part 1 `render/explain-general.mjs`, numbers in `any-story/PLAN.md` | same |
| [ ] 4 | Picture exam | not begun | same |
| [ ] 5 | Real footage | not begun | same |
| [ ] 6 | Failure films | not begun | same |
| [ ] 7 | Full film exam | not begun | same |

## Claude's work not yet in main
| Work | Where | Waits for |
|---|---|---|
| [ ] Choosing pictures by looking | #878 `claude/pictures-eye-choose` | test on the 58 lines: in only with 12+ of 22 found and at most 2 wrong; else the result is written down and the code stays out of the film |
| [ ] Retention: free reader for the questions | retention branch | its test film |
| [ ] Thumbnails, three kinds | `claude/lane-t-kinds` | sheet and PR |
| [x] Openings of hits and flops | #883 | merged 1 Jan (research notes and a watcher fix; no film measure applies) |
| [ ] Library truth | `claude/library-truth` | the lead's answer and merge |
| [ ] Deepwater script v5b and facts | in `main` (#882) | a film that uses it |
| [ ] Pictures judged in full (the 4 Jan upload) | lead: #893 merged (last look reads the run's own bank pictures); proof run 53172123115 | a film run with 0 unread pictures; Buffalo Creek re-judged; tokens one full film needs written down |
| [ ] Old River baseline film | lead, run 53158469078 | read and faults handed out |
| [ ] Join of #889, #894, #895 | Master Boss, `claude/join-jan1-night` | merged |
| [ ] Deepwater full film | run 53135727203 | score, faults, two script changes, a number in the first two sentences |

#866 is already in `main` (joined with #846); its PR page only still shows open: close nothing. Old closed ChatGPT PRs #587, #610, #611, #723: their use is already in `main` (checked by the Master Boss). `claude/deepwater-drawings` is a test join, never merge it.

## Groq judge: what one full film needs (measured 1 January 2027)
- The only Groq picture judge in a film is the third judge (`render/third-judge.mjs`): at most 50 looks, whatever the film's length, one picture each, about 800 tokens a picture plus the question: about 60,000 tokens.
- The free key for `qwen/qwen3.8-27b` allows 100 requests a day (refilling one every 14 minutes, read from the reply headers) and 8,000 tokens a minute. One full film fits with about half to spare; two do not.
- It gets the key only when the run is not "outside off": an `@` segment self-test never uses it, a full self-test without `@` does (the first 3 of a UTC day).
- So from 2 January 00:00 UTC until the final Deepwater film has finished: no other full self-test (without `@`), and the final run must be one of the first 3 self-tests of its UTC day (or an owner film).

## Thumbnails (owner, 1 January 2027, through the Master Boss)
- All thumbnail work is stopped by the owner: thumbnails come from YouTube Studio (order 23 in OWNER-ORDERS.md).
