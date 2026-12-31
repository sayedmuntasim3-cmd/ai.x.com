# Boss handoff (31 Dec 2026)

For the session that leads the platform now. The session before it stops; there is one lead at a time. Read this, then `AGENTS.md`, then only what a task needs.

## How the owner wants it (his words of 31 Dec, in short)
- Work silently. No progress messages, no "still waiting", no reply to a bot's or a build's notice. Every message re-reads the whole chat and costs him tokens. Write to him once, in short plain Bangla, when a round of work is finished and merged, when a film of his is broken, or when only he can decide.
- Decide like a world-class engineer. You have his permission to build, test and merge without asking. Everything finished must reach `main`: no work left in a PR or on a branch.
- Lose nothing, break nothing. Tell him good and bad results alike; facts and estimates marked apart; no promised views or income.
- Unchanged limits: no money or paid API, delete nothing, no force-push, no change to the landing page's look without his yes, no publishing to YouTube, no keys or personal details in this public repo.

## Save tokens
- Do not subscribe to PR activity: every preview build wakes the session. Wait with one background command that ends when CI or a film ends.
- Push once when a set is ready, not after each edit: a push restarts CI, and GitHub's queue is slow on busy days.
- Workers only for work that is really separate; each reports once in 12 lines or fewer and writes its state in `docs/missions/`.
- Never print a whole log, timeline or PR comment list; filter first.
- At about 200k tokens of context write the state here and start the next session.

## Who owns what
| Area | Owner |
|---|---|
| Explanation sequences and failure replay (stage 3), whole-film tests (stage 5), pictures, retention, safety | the lead |
| Drawing planner, picture-less lines, fate ledger (stages 1, 2, 4 of `docs/ANIMATION-10-FINAL.md`) | ChatGPT |
| Thumbnails, titles, opening title card (#828) | the thumbnail session |
| Grade, motion caps, cold open, black and tilted pictures (#823, #825, #827) | the audit session |

## What each part is
- **Stage 3**: `render/explain-scenes.mjs`, `render/explain-scenes-more.mjs` (ten cut-aways), `render/explain-sequences.mjs` (planner). See "Stage 3 interface" in `docs/ANIMATION-10-FINAL.md`. Look at it without a film: `scripts/explain-preview.mjs`.
- **Retention and safety**: `docs/missions/lane-c-state.md`. The new safety scoring rule waits alone on `claude/lane-c-safety-scoring`. It raises St Francis from 2 to 6.9 without changing the film, so decide on it only after a film test measured with the old rule.
- **Pictures**: `docs/missions/lane-b-state.md`.

## Known and open
- Animation needs 35 % drawing time for 8/10. Stage 3 alone gives about 15 % (Surfside) and 19 % (St Francis) in a replay of the plans; the rest must come from stages 1 and 2 and from more scenes. The Oroville and Johnstown short scripts get none: a spillway scene is missing. Also missing: ship against pier, arch, tunnel, crane.
- Grade 6/10 came mostly from finish-card warnings (static cards, no shake on impact, no breath, too many transitions), not from colour. Hook 6/10 is `coldOpenHook 0`. Nobody owns these two.
- `engine/src/open-loops.mjs` marks many answered questions as unanswered (St Francis 20 of 24, Johnstown 10 of 13; reported by the thumbnail session, not checked).
- `/owner/i.test(licence)` in `render/visual-plan.mjs` (`fitSpokenDrawings` and the pass beside it) also matches the share-alike licence text "(owner's 28 Dec decision)", so those pictures never get a drawing over them. Use `v.owner`.
- The presets `base-uplift` and `overtopping` rendered nearly blank in one still test. ChatGPT's area.
- Pictures our own check refused were still on screen: 13 in Surfside, 56 in St Francis.

## Test a film
`docs/FAST-TEST.md`. One heavy test at a time; about 77 minutes. Compare the same window on `main`: Surfside `@4-8` was 7.4 (run 52930021242), St Francis whole 7.2 (run 52928834042). Merge when no dimension drops by more than 0.3, then check the live site.

## The ten-day goal
Days 3-5: a full film at 8.5 or more, animation at 6 or more. Days 6-8: three stories the platform has never seen, with no outside AI. Days 9-10: every dimension at 8 or more on two films in a row, and a side-by-side with three top hits.
