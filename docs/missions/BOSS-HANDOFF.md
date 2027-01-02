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
As of 1 Jan 2027, 17:20 UTC. Read this section and `OPEN-WORK.md`, then act.

**Merged and live (site opens at the studio-key page).** #879, #880, #881, #882 (v5b script on main), #883 (by the Master Boss), #888, #893. `champlain-towers` bank built (run 53159249088: 400 kept, **351 of them from the owner's library**, 193 files uploaded).

**Master Boss's:** `claude/join-jan1-night` (#889, #894, #895 joined): it merges that itself; do not merge them singly, do not push to them.

**Films running.**
| run | what | next |
|---|---|---|
| 53158469078 | Old River @4-8, the unseen baseline (main `dea976b8`) | read the Scorecard and the sheet, name the weakest dimensions, hand faults to their owners. Its judges still lacked the #893 fix: "unread" pictures there mean nothing |
| 53172123115 | Buffalo Creek @0-4 on main after #893, own models, no Groq (voice id ...194) | the true pictures number; "Last look: ... N unreadable" in the `render / canon` log must be near 0 |
| 53158779352 and the @0-4 run | Deepwater drawings | **session "জব ১" owns them** and #857, #874-#877, #836, #887: leave them |
| 53135727203 | Deepwater full film | its own session; final film the night of 2 to 3 Jan UTC: no Groq-judged self-test in that budget day |

**Read so far.**
- Buffalo Creek 53154318181 (before #893): 8.6; pictures 1/10, animation 7.7, grade 8. The 1/10 was a measuring fault (24 of 37 pictures unread: the run's own bank pictures answered 404 in the last look; fixed in #893, not yet proven). Not the Groq budget. By eye (pictures owner not yet told): heavy repetition (distinct 0.47; one memorial, one map and one valley view again and again), a Massachusetts river-gauging photo on a Buffalo Creek line, one empty frame in the dam drawing; the dam drawings themselves are good. No other town was shown as Buffalo Creek.
- The owner's Apollo 11 film (53093896468, old main): draft, blocked on sync (55 % against 60 %); 372 distinct pictures over 780 shots; 7 plain cards.
- Fell or not, against #846's films: nothing read yet that shows a fall.

**library-truth** (answer owed in the report): safe and should go in; it makes the judge check every pick from the owner's library, which unchecked repeats one picture and puts wrong ones on lines. Cost: the library nearly stops supplying (3 picks over 8 replays, two good). Tune with `ZUPONA_LIBRARY_VERIFY=measure`.

## 4. Order of work
1. Read Old River and the Buffalo rerun. Then the one report to the Master Boss: scores, weakest dimensions, whether anything fell, the library answer.
2. Pictures judged in full before the 4 Jan upload: 0 unread pictures in a film run; then count the Groq tokens one full film needs and write it down (third judge: the opening and refused pictures, about 2.2k tokens a look from 200k a day for about 90; estimate, not measured on a film). Order: picture-to-line judge first, our own models after it; batch pictures only if verdicts do not change.
3. Faults to their owners: pictures, hook/retention sessions; ChatGPT-built animation now belongs to "জব ১".
4. A PR that is green and reviewed is merged in the same turn (not the ones named above). If the permission refuses, send the Master Boss the PR number and head sha.

**The free Groq judge (Master Boss, 1 Jan): only real film runs use it. No session experiments with it** (no local calls with the key, no self-test that turns it on). Before a film that must be judged in full, no Groq-judged self-test in the same budget day. An unjudged picture is never counted as good; no bar changes. `scripts`: segment self-tests (`@a-b`) already run without it.

Standing work after these (from before):
- Weakest dimensions after that: pictures, retention, animation. Every dimension at 8 or more on two films in a row (the owner: an average means nothing, name the weakest), then side by side with three top hits of the niche.
- `scripts/bank-for-film.mjs` counts raw pictures, not the ones on topic; counting only those would start a 30-minute harvest every day, so record the last harvest first. Skyway's harvest keeps 35 pictures and then reports 0: find out why.

## 5. Who else works here
- Titles and the opening title card: their own thread (#828, #829, #831). Thumbnails are now the lead's. Grade and film audit: their own thread (#823). Animation stages 1, 2, 4: ChatGPT. Voice: its own thread. Check open PRs before touching their files.
- One heavy film test at a time. How: `docs/FAST-TEST.md` (Surfside `@4-8`, about 77 minutes, a new voice id each time).
- In a cloud container the browser tests need Chromium: point `PLAYWRIGHT_BROWSERS_PATH` at a folder that links the installed build under the number Playwright asks for.
