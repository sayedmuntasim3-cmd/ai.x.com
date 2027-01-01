# Platform lead: handoff (1 Jan 2027, midday)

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
As of 1 Jan 2027, 12:30 UTC. Read only this section, then act.
- **The one job: #846** (`claude/round-jan1`, draft). It holds: judges that see the story's name and judge every shown picture (`render/frame-judge-two.mjs`, `render/last-look.mjs`), the "built again" rule (`engine/src/replaced-thing.mjs`), 11 explanation scenes, thin and unseen stories, thumbnails. `docs/WORK-LOG.md` has a line for each.
- **The trap of this round:** films from `b0f93204` up to the fix `12c6f4b7` were made without any picture ranking (a name used before it existed). Their pictures, variety and retention readings are not valid: 53096631216, 53096633338, 53096661503, 53097949687, 53124781061. So is any film cut from a branch that had not joined the fix (#857's 53130805027; its animation reading may stand). Since `9b0d17fc` such a stop prints "THE PICTURES WERE NOT RANKED", scores pictures 0 and holds the film.
- **Films to read, all on `12c6f4b7`:**

| run | story | last valid film on the old code | what must be seen |
|---|---|---|---|
| 53134460150 | Skyway @0-4 | retention 7.6, hook 8.8, animation 3.3, 83 % distinct pictures, pictureWord 54 % | distinct back near 83 %; the bridge of 1987 not under lines about 1980 |
| 53134476634 | Surfside @4-8 | 53094017268: 8.1, retention 7, hook 7.7, thumbnail 8.5, animation 5.6 | no stock condo towers as the event |
| 53134580227 | Deepwater @4-8 | 53017194281 (the same judges on its frames: 21 of 60 belong, 3.3) | pictures up, no rocket or museum picture |

- **First check in each:** the log of the job `film` must have a "Candidates:" line and no "could not rank" or "NOT RANKED". Only then read the scorecard.
- **Reading pictures:** the judges' yes means "of this story", not "shows this line". By eye, Deepwater had 12 of 37 showing the line, 14 only the topic, 11 wrong. Two questions instead of one: branch `picture-boss7-line-judge`. Old and new picture scores are on different scales; compare by the contact sheet and by distinct pictures too.
- **Merge #846** when CI is green (engine, platform, eyes), no dimension of those films is down more than 0.3 against the valid film, and the preview has been opened in a browser. If one part fails, leave that part out and land the rest. Then open production and check it. CI does not start at all while the PR conflicts with main: join main first.
- **Then, joined together on a branch of your own and tested in one film:** #864 (report pages counted as one picture), #858, #861 (a borrowed place never stands as the story's own), #866, #854 (colour), then `picture-boss7-line-judge`, lane U's `claude/lane-u-unseen` (place fix of 11:11; its film is 53130095495), #865 (thumbnails), ChatGPT's #857 (look at the sheet for overlaps and cut labels).
  In #858 check first that pictures of other coal towns never stand as Buffalo Creek. Most of these PRs have `claude/round-jan1` or `claude/bank-floor` as their base: set the base to main after #846.
- **After #846:** run `bank-build` for champlain-towers from main.
- **Not ours:** #836 (ChatGPT tests it), new animation (ChatGPT alone), #860 (Master Boss merges it).
- **Open, cause unknown:** the video range flag changes inside some finished films (Hyatt 53094018907 from 136.8 s, Surfside 53094017268 89-150 s); #854 converts before the join.
- **The owner's Apollo 11 film,** run 53093896468, is rendering on main: look at the result.
- **Traps:** tests rewrite `render/__pycache__/narrator-hear.cpython-313.pyc`: `git checkout -q HEAD -- render/__pycache__`, never commit it. `package.json` and the work log conflict at every join: keep both sides. The preview build of the second Cloudflare account says nothing about ours. Studio previews stand behind a key page: do not go around it. `gh api` only. A film that ends in "failure" was only called a draft by the gate. A run ending says nothing: read its log.

## 4. Order of work
1. #846, then the joined group above, production checked after each.
2. Weakest dimensions after that: pictures, retention, animation. Every dimension at 8 or more on two films in a row (the owner: an average means nothing, name the weakest), then side by side with three top hits of the niche.
3. `scripts/bank-for-film.mjs` counts raw pictures, not the ones on topic; counting only those would start a 30-minute harvest every day, so record the last harvest first. Skyway's harvest keeps 35 pictures and then reports 0: find out why.

## 5. Who else works here
- Titles and the opening title card: their own thread (#828, #829, #831). Thumbnails are now the lead's. Grade and film audit: their own thread (#823). Animation stages 1, 2, 4: ChatGPT. Voice: its own thread. Check open PRs before touching their files.
- One heavy film test at a time. How: `docs/FAST-TEST.md` (Surfside `@4-8`, about 77 minutes, a new voice id each time).
- In a cloud container the browser tests need Chromium: point `PLAYWRIGHT_BROWSERS_PATH` at a folder that links the installed build under the number Playwright asks for.
