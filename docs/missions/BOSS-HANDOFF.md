# Platform lead: handoff (1 Jan 2027, midday)

For the next platform lead ("Boss"). You take over the whole role from the session before you; it stops when you start. Read this file, then `AGENTS.md`, then `docs/missions/OPEN-WORK.md`, then only what the task needs. Keep section 3 current: it is the memory of this role.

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
As of 1 Jan 2027, 15:30 UTC. Read only this section, then act.

**Merged (done).** #846 with the whole joined group is on main (`dea976b8`, merged by the Master Boss): #864, #866, #858, #861, #865, #854, #869 (with its "unread questions" fix), #870, #871, #872, #873, `picture-boss7-line-judge`, lane U, `claude/cost-rule`. CI on the branch head was green; engine tests 2060 pass. Production: our account's Cloudflare build succeeded and the site opens at the studio-key page (not entered). The red "Workers Builds" on main is the second account (254c...), red on every merge: not the platform. The full `platform` check on `dea976b8` was still running when last read: look at it.

**Film runs (read the job `finish` log for the Scorecard; first check the job `film` log has "Candidates:" and no "could not rank" / "NOT RANKED").**

| run | story, ref | what for | compare with |
|---|---|---|---|
| 53158469078 | Old River @4-8 (script-21, v3, no hand plan), main `dea976b8` | the new unseen baseline the Master Boss asked for | nothing like-for-like: it IS the baseline; name its weakest dimensions and hand them to their owners |
| 53154318181 | Buffalo Creek @0-4 (script-33), `e7652742` (the group minus #869/#871-#873) | unseen thin story; the #858 check | by eye: pictures of other coal towns must never stand as Buffalo Creek |
| 53158779352 | Deepwater @4-8 (script-26 v5), `claude/deepwater-drawings` | replay of ChatGPT's #857 + #874-#877 on main | 53134580227 (8.1: pictures 6, animation 7.8, retention 7.6, hook 6.5, sync 4.8, thumbnail 6); overlaps and cut labels on the sheet |
| 53093896468 | the owner's Apollo 11 film, old main | rendered, ended "failure" (a draft by the gate) | not yet read |

53153888574 failed only because Buffalo Creek's script has no @4-8 part.

**#846 films, as read (the base for "did anything fall").** Skyway 53134460150: 8.4, pictures 2.9 (36 % distinct), animation 7, retention 6.9, hook 8.8. Surfside 53134476634: 8.5, pictures 6, animation 6.8, retention 7.6, title 8.2, thumbnail 8. Deepwater 53134580227: as above. The old Skyway and Deepwater baselines were FULL films, so only Surfside was like-for-like. By eye, Skyway repeats one AI storm-ship picture from the owner's library about ten times and shows a suspension bridge under the cantilever line: that is the main cause of its low variety.

**ChatGPT's work is ChatGPT's alone** (owner, via the Master Boss): #857, #874-#877 and later ones, and `docs/missions/chatgpt/`. Do not edit, join or merge them, and give no session that work. `claude/deepwater-drawings` is only main + those five, pushed for the replay film; **never merge it**. If the replay shows a fault, write ONE comment on the PR. After ChatGPT merges: check production and that no dimension fell in the next film.

**library-truth (answer owed in the one report).** `claude/library-truth` (no PR, another chat's; do not change it) makes the picture judge check every pick from the owner's library. Proof is `truth/0101-1509` and `truth/0101-1512` on `claude/library-proof-out`. My reading: safe, and it should go in: it offers almost nothing now (3 picks over 8 replays, two good, one weak), and the films on main show the unchecked library repeating one picture and putting wrong ones on lines (the Skyway sheet `truth/0101-1509/film-53134460150-1.jpg`). Cost: the library nearly stops supplying; tune the threshold with `ZUPONA_LIBRARY_VERIFY=measure`.

## 4. Order of work
1. Read `platform` on `dea976b8`, then the three films above. One report to the Master Boss (scores, weakest dimensions, the library answer).
2. Faults go to their owners: the pictures session, the hook and retention session, animation: one comment on ChatGPT's PR.
3. A PR that is green and reviewed (not ChatGPT's) is merged in the same turn. Open now: #866 (joined once; check whether it has newer commits), #878 (draft), #879.
4. Run `bank-build` for champlain-towers from main (not done).

Traps of this session: `npm ci` here brings a Playwright whose browser is not installed, so browser tests fail locally (21) and pass in CI; `render/own-pictures.test.mjs` "2 !== 1" fails locally with or without the change. `package.json` and `docs/WORK-LOG.md` conflict at every join: keep both sides. A self-test window past a script's length stops the film job at once. `render/__pycache__` is rewritten by tests: restore it, never commit it. `gh api` only.

**`docs/missions/OPEN-WORK.md` is the lead's** (Master Boss, 1 Jan). At the end of each round: compare it with the open PRs (`gh api pulls?state=open`) and the branches newer than the last round, add what is missing, and tick a line only when it is merged **and** measured, not when a chat says done. Lines are never removed.

**The free Groq judge (Master Boss, 1 Jan): only real film runs use it. No session experiments with it** (no local calls with the key, no self-test that turns it on). Before a film that must be judged in full, no Groq-judged self-test in the same budget day. An unjudged picture is never counted as good; no bar changes. `scripts`: segment self-tests (`@a-b`) already run without it.

Standing work after these (from before):
- Weakest dimensions after that: pictures, retention, animation. Every dimension at 8 or more on two films in a row (the owner: an average means nothing, name the weakest), then side by side with three top hits of the niche.
- `scripts/bank-for-film.mjs` counts raw pictures, not the ones on topic; counting only those would start a 30-minute harvest every day, so record the last harvest first. Skyway's harvest keeps 35 pictures and then reports 0: find out why.

## 5. Who else works here
- Titles and the opening title card: their own thread (#828, #829, #831). Thumbnails are now the lead's. Grade and film audit: their own thread (#823). Animation stages 1, 2, 4: ChatGPT. Voice: its own thread. Check open PRs before touching their files.
- One heavy film test at a time. How: `docs/FAST-TEST.md` (Surfside `@4-8`, about 77 minutes, a new voice id each time).
- In a cloud container the browser tests need Chromium: point `PLAYWRIGHT_BROWSERS_PATH` at a folder that links the installed build under the number Playwright asks for.
