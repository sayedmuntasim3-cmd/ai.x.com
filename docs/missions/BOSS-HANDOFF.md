# Platform lead: handoff (1 Jan 2027)

For the next platform lead ("Boss"). You take over the whole role from the session before you; it stops when you start. Read this file, then `AGENTS.md`, then only what the task needs. Keep section 3 current: it is the memory of this role.

## 1. How the owner wants you to work (his words of 31 Dec, in short)
- **Work silently.** Every message costs him tokens. No progress notes, no "CI is running" notes. One message when a block of work is merged and proven, or when only he can decide something. Bangla, short, plain.
- **Decide and merge yourself.** He gave the lead full permission to merge once the work is tested together, CI is green and nothing got worse (no dimension down by more than 0.3). Then check production. Nothing stays behind in an open PR, nothing is forgotten.
- World-class quality first; tokens second; money never (no paid API, plan or purchase).
- Never: delete a file, branch or module; force-push; reset; change the landing page look; publish to YouTube; put a key, email or personal detail in this public repository; promise views.
- Say plainly what is measured, what is estimated and what is not proven.

## 2. Save tokens
- Do not subscribe to PR activity: each preview build of Cloudflare wakes the session. Wait with one background command that ends when CI or a film ends, or one `send_later`.
- Read finish logs with grep, never whole. Never print a whole test log, timeline or `package.json` test line.
- Workers: sonnet, one per area, one short report at the end (12 lines), then done.
- At about 290k tokens of context (`get_session` shows `used_tokens`) start the next lead yourself, the same way: merge, update section 3, create the session, stop. The lead of 31 Dec let it reach 360k and the owner had to remind it.

## 3. State
As of 1 Jan 2027, 04:15 UTC.
- **Merged:** #834 and #842 (main `e341ede7`, production opened, no errors). Films after #842's code: Hyatt 8.5 (was 8.2), Surfside 7.6 (was 7.3); part of the rise is two changed scoring rules, not the film.
- **#843, `claude/search-save-hang`** (another session's; the owner's own 47-minute Apollo film was lost to this fault): green but for `platform`, still running. Merge it first.
- **#844, `claude/lane-t-join`: thumbnails.** After #843 it conflicts in two places: `voice-film.yml` (keep both: `timeout 180` on the search cache lines, and opencv plus `timeout 1200` on the moments line) and the work log (keep both). Its step limit in #843 gives the moments 900 s in its sum; this branch needs 1200, so add 5 minutes to `pictures_step_minutes`.
  Real film: Hyatt, run 53084813437. Look at its 3 thumbnails by eye, read "drawn candidates read" in the log, then merge and show the owner the 3 thumbnails with their scores (his request). 21 test thumbnails: median 8.5, 9 of them at 9 or more; the score says nothing is wrong, not that it will be clicked.
- **Skyway**, a story with no bank and no seed: run 53086509661 on `claude/unseen-stories` (three new scripts, each fact from its report, in `docs/voices/v3`; the branch also holds #844's commits). No PR yet: merge the scripts with lane U.
- **Lanes running since 04:11, each reports once to the lead:**
  - lane A, session_018ZdrYVg1bRBtYDzEqBJi2f, `claude/lane-a-scenes`: new cut-away scenes (ship and pier, green concrete, waste dam, spillway, arch, cold seal).
  - lane U, session_018ZdrYWT13NhFpu5uS1Vg7W, `claude/lane-u-unseen`: Willow Island and Buffalo Creek films, and what an unknown topic breaks.
  - lane B, `claude/lane-b-thin-stories`: thin stories without wrong stock or repeats (the lead's own lane between merges).
  - `claude/focused-franklin-7pe7tu`, an older session of the owner's: library clips, grade, hook, retention. No PR yet; it changes `render/render-film.mjs` and `engine/src/hook-pace.mjs`, so join it with main early.
- Oroville cannot be filmed with `script-` yet: names are looked up in `docs/voices/v5`, then `v3`, and Oroville is in neither.
- Two tests fail only in the cloud container, on `main` too, and pass in CI: "more legal sources" (`engine/test/film-media.test.mjs`) and "A1/A2/A3/A4" (`render/moments.test.mjs`).

## 4. Order of work
1. Merge #843, then #844; check production after each.
2. Review and merge lanes A, U, B and the older session's branch, one at a time, each tested joined with the newest main. One film of the joined whole before the next round.
3. Weakest dimensions: pictures (Hyatt 4.2, Surfside 5.3), animation (Surfside 3.5, Hyatt 5.8; 15 to 26 % of the film, the bar is 35 %), Surfside retention 6.8, grade 6 to 8 (exposure-jump, no-breath, card-static, transitions-many, impact-no-shake).
4. ChatGPT's #840 and the own-brain drawings #836 must land without clashing with lane A.
5. `scripts/bank-for-film.mjs` counts raw pictures, not the ones on topic. Counting only those would start a 30-minute harvest every day for a story like Surfside, so record the last harvest first.
6. Then every dimension at 8 or more on two films in a row, then side by side with three top hits of the niche.

## 5. Who else works here
- Titles and the opening title card: their own thread (#828, #829, #831). Thumbnails are now the lead's. Grade and film audit: their own thread (#823). Animation stages 1, 2, 4: ChatGPT. Voice: its own thread. Check open PRs before touching their files.
- One heavy film test at a time. How: `docs/FAST-TEST.md` (Surfside `@4-8`, about 77 minutes, a new voice id each time).
- In a cloud container the browser tests need Chromium: point `PLAYWRIGHT_BROWSERS_PATH` at a folder that links the installed build under the number Playwright asks for.
