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
As of 1 Jan 2027, 04:05 UTC.
- **Merged:** #834 (main `e1fd4725`, production opened and fine): animation stage 3, pictures, retention and safety.
- **#842, branch `claude/lane-b-namesakes`, head `57b9cf43`: merge it first.** Everything was green but the `platform` check, which was still running. Both test films were watched: Hyatt 8.5 (was 8.2, run 53026227855), Surfside 7.6 (was 7.3, run 53024931803). In it: namesake pictures refused (165 of 202 Surfside bank pictures were other things), a file titled only "Figure 5.6" says its caption, an official's visit is not the event, a scanned report page is cut to its photograph (`render/page-photo.mjs`), a refused stranger gives way to the event's own photograph, no half sentence after an explanation. Two scoring rules changed in it (pictures read as the film plays, safety by severity and rate), so part of the rise is the rule and not the film.
- **`claude/lane-t-join`** = #842 + `claude/lane-t-thumbnails` (the owner's thumbnail order of 31 Dec). No PR yet. 21 thumbnails of 7 films: median 8.5, 9 of 21 at 9 or more; the old ones get a median of 3.9 on the same scorer. State: `docs/missions/lane-t-state.md`; rules: `docs/research/THUMBNAIL-STYLE.md` section 13.y. Not yet proven in the real film job: Hyatt film run 53084813437 is running on it. Read its thumbnails by eye and the log line "drawn candidates read", then open the PR, merge, and show the owner its 3 thumbnails with their scores (his request).
- Oroville run 53084811717 on the same branch stopped early (see its failed step): `script-` names are looked up in `docs/voices/v5`, then `v3`, and Oroville is only in `docs/voices/` and `v2`. No code fault is known.
- Weakest now: pictures (Hyatt 4.2, Surfside 5.3; reading "pictureWord"), animation (Surfside 3.5, Hyatt 5.8; maps and drawings 15 to 26 % of the film, 35 % is the bar), Surfside retention 6.8, grade 6 to 8 (finish warnings).
- Two tests fail only in the cloud container, on `main` too, and pass in CI: "more legal sources" (`engine/test/film-media.test.mjs`) and "A1/A2/A3/A4" (`render/moments.test.mjs`).

## 4. Order of work
1. Merge #842, check production, then finish and merge the thumbnails (above).
2. **Pictures:** Surfside has only about 20 true photographs, so stock fills the rest (a kitchen knife stood under a line about corrosion). Fewer stock fillers, more drawings or the owner's labelled illustrations. `scripts/bank-for-film.mjs` still counts raw pictures, not the ones on topic. Other banks with shared names: Johnstown ("conemaugh"), Silver Bridge ("point pleasant").
3. **Animation to 35 %:** stage 3 (`docs/ANIMATION-10-FINAL.md`) cannot reach it alone; ChatGPT's #840 and the own-brain drawings #836 add to it and must land together without clashing. Preview without a film: `node scripts/explain-preview.mjs`. The old presets `base-uplift` and `overtopping` come out nearly blank.
4. **Grade:** finish warnings exposure-jump, no-breath, card-static, transitions-many, impact-no-shake (`engine/src/finish-report.mjs`).
5. **Retention:** the open-loop check calls 20 of 24 St Francis questions "not evidenced" though the voice answers many. State: `docs/missions/lane-c-state.md`.
6. Then three unseen stories without outside AI, then every dimension at 8 or more on two films in a row, then side by side with three top hits of the niche.

## 5. Who else works here
- Titles and the opening title card: their own thread (#828, #829, #831). Thumbnails are now the lead's. Grade and film audit: their own thread (#823). Animation stages 1, 2, 4: ChatGPT. Voice: its own thread. Check open PRs before touching their files.
- One heavy film test at a time. How: `docs/FAST-TEST.md` (Surfside `@4-8`, about 77 minutes, a new voice id each time).
- In a cloud container the browser tests need Chromium: point `PLAYWRIGHT_BROWSERS_PATH` at a folder that links the installed build under the number Playwright asks for.
