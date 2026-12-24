# Picture team (from 24 Dec 2026): who does what

**Owner's order, 24 Dec 2026 (short):** pictures come before everything else. Every picture problem is worked on at the same time, by separate sessions under one Picture Boss.
Goal: 10/10 from a strict judge who looks at everything. No wrong picture on any line; nothing looks ordinary. Target: about 2 days (26 Dec). Few tokens. He does not want to write again and again.
Everybody works as a world-class engineer and leads their own part: better ideas than this page are welcome, inside the limits below.

Numbers T1-T21 and their targets: `PLAN.md` section 1 (table). What is already known: `STATE.md` (read only the part of your job). 10/10 is the goal, never a claim: report measured numbers only.

## Where pictures stand (finish logs)
Deepwater 51534959760 (24 Dec): pictures 4.5/10, film 7.9. Right picture for the words 254 of 411 (62 %, target 90 %). Distinct 235 of 329 (frame judge 59 %, target 90 %).
Same footage back within 600 s: 69 (target 0). Same-picture pairs 156 (target 3). A spoken word on screen: 168 of 337. Best film so far: Teton 51247132161, 8.0.

## Jobs (branch `claude/pic-dN-...`, notes in `docs/missions/pictures10/dN.md`)
| Session | Job | Targets | Files it owns |
|---|---|---|---|
| Picture Down 1 | **Honest measuring.** Replay bench: a saved film's picture readings again in minutes, no render. One picture block T1-T21 in every finish log. A wrong picture blocks release. Find picture code that films never call (`local/seen-sync.mjs` is one: only `local/voice-film.mjs` calls it, the workflow does not) | T3 T9 T21 | `render/critic.mjs`, `render/frame-judge*`, `local/seen-sync.mjs`, `docs/missions/pictures10/tools/` |
| Picture Down 2 | **The owner's library** (12,352 Drive files, 694 clips), indexed on `claude/pic-library-index`. It lost its test (17 better, 10 worse, 14 neither of 41) because some pictures say false things. Make it win: stricter choice, clips, new reels by topic. AI pictures always labelled, never as a real record | T10 T19 | `engine/src/owner-*`, `scripts/owner-library*`, `local/library-lines.mjs`, `engine/src/photo-poor.mjs` |
| Picture Down 3 | **Real archive for every topic.** A large checked bank for each topic, and by itself for a topic never seen before; no namesakes, no plant specimens; loc.gov gives 0 | T11 T18 | `engine/src/topic-banks.mjs`, `*bank-build*`, `build-bank*`, `engine/data/topic-packs/` |
| Picture Down 4 | **Real moving footage.** Film of the event and the place instead of general stock; archive film parts; failed downloads | T10 | footage and clip sources, `engine/src/held-footage.mjs`, `engine/src/footage-variety.mjs` |
| Picture Down 5 | **Search and choice.** Searches that name subject, place and time; the eyes refuse another dam, bridge or building; the best picture for each line | T1 T2 T16 | `render/asset-rank/`, `engine/src/topic-lock.mjs`, `engine/src/word-lower-thirds.mjs` |
| Picture Down 6 | **No empty shot, no repeat, no word card in place of a picture.** All passes that fill or change shots after the choice, in the right order | T4 T5 T6 T8 T17 | `render/render-film.mjs` (plan passes), `engine/src/blank-shots.mjs`, `engine/src/bank-lines.mjs`, `local/bank-lines.mjs`, `render/card-laws.mjs`, `render/hold-limit.mjs` |
| Picture Down 7 | **The look.** Sharp, full frame, true colour, black-and-white coloured, one grade, no logos or watermarks | T12 T13 T14 T15 | `render/colorize/`, sharpness, grade, logo and framing code |
| Picture Down 8 | **World-class presentation.** Shots of 4.1-5.7 s, camera moves with a reason, then-and-now pairs, real evidence framed and marked. Drawings and animation belong to other sessions (#667, #674): use, do not change | T7 | `engine/src/split-shots.mjs`, `engine/src/weak-joins.mjs`, `engine/src/motion.mjs`, `engine/src/hook-pace.mjs` |

Need a change in a file you do not own? Ask its session in one message with the exact change.

## How we work
1. **Boss:** no building. Decides, keeps the order, joins the branches, runs the films, reports to the owner. **Downs:** build, prove, push the branch, then ONE message to the Boss: result, numbers before and after, branch, what is not proven.
   Downs open no PR and start no full film.
2. The Boss joins finished branches into one PR at a time (one CI, one merge click for the owner). CI green, preview opened, production checked after.
3. **One full film at a time** on GitHub, shared with the lead session "বস 2": tell it before a start. Prove things on saved films first (`prep-<voice>` and `voice-<voice>-film` artifacts hold plan, candidates and timeline).
4. Better means better on **two topics**, old and new beside each other with the sides hidden (`tools/library-pairs.mjs` on `claude/pic-library-index`). A gain that harms sync, sound, motion or the hook does not go in.
5. **Check that the film really calls your code.** GitHub films pick pictures in `.github/workflows/voice-film.yml` (step with `rerank.mjs`), not through `local/voice-film.mjs`. #673 was merged and never ran because of this. Look for your own log line in the next film.
6. **Tokens:** read parts of files, filter logs, small pictures, no subagents, no polling, no check-ins, no message that only says thanks. Stop when the job is done.
7. **Limits (owner):** no cost and no paid API; no Claude API in the product; delete nothing; no force-push; landing page look unchanged; no picture shown as real that is not; the repository is public, so nothing private in it. `CLAUDE.md` holds.
