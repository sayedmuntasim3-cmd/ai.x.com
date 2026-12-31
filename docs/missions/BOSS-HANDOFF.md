# Platform lead: handoff (31 Dec 2026)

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
- Ask the owner to start a fresh lead before the context passes about 300k tokens. Then update section 3 and hand over the same way.

## 3. State
As of 31 Dec 2026, 18:25 UTC.
- **#834 is merged** (main `e1fd4725`, production opened and fine): lane A stage 3, lane B and lane C. Its joint film (run 52985660615, Surfside, 5 minutes): 7.3 against 7.4 before. Animation 3.3 (was 0.5), pictures 4.9, hook 6, safety 4 (was 8: two borrowed clips without a clear licence, from code already in `main`).
- **`claude/lane-b-namesakes`** (after #834): 165 of the 202 Surfside bank pictures were other places called Surfside; the bank, the topic lock and the last look now refuse them. A file titled only "Figure 5.6" now says what its caption says (46 of the 53 Hyatt pictures). The score reads the pictures the film plays, not the first picks. Test films: runs 53014901014 (Surfside), 53015388370 (Hyatt).
- **`claude/lane-t-thumbnails`**: the owner's order of 31 Dec (thumbnails 10/10, three different kinds per film, a scorer measured against the niche's top 20). State: `docs/missions/lane-t-state.md` on that branch.
- **Safety scoring** (was `claude/lane-c-safety-scoring`) is accepted and in the same branch: a wrong figure or an accusation holds the score at 3 or lower, other open warnings cost by their rate. Scores from before it are not comparable on safety.
- Other films' scores: Teton 7.8, Johnstown 8.2, Hyatt 8.2 (pictures only 0.7), St Francis 7.7.
- Known, not fixed: the hook is 6 because no dramatic moment is spoken in the first 20 seconds; the open-loop check calls 20 of 24 St Francis questions "not evidenced"; the drawings `base-uplift` and `overtopping` are nearly blank; `scripts/bank-for-film.mjs` counts a bank's raw pictures, not the ones on topic.

## 4. Order of work
1. **Pictures (5.1 on both films):** refused pictures still on screen, then line match to 80 %. State: `docs/missions/lane-b-state.md`.
2. **Animation (0.5 and 2.4):** stage 3 exists (`docs/ANIMATION-10-FINAL.md`, "Stage 3 interface"). It gives 15 to 20 % drawing time by replay; 8/10 needs 35 %, so stages 1 and 2 (ChatGPT) must land too. No scene yet for a spillway (Oroville), an arch or cut-off crest told as a story (Johnstown), a ship and a pier (Key Bridge), a rocket joint (Challenger). Preview without a film: `node scripts/explain-preview.mjs`.
3. **Safety (St Francis 2) and retention (6 and 6.8):** state in `docs/missions/lane-c-state.md`. The branch `claude/lane-c-safety-scoring` changes how safety is scored; it was held back so that before and after are measured with one ruler. Decide it after the first joint film. A lead from the thumbnail thread, not checked: open-loops marks 20 of 24 St Francis questions as unanswered though the voice answers many.
4. **Nobody owns yet:** hook 6 (`coldOpenHook` 0) and the grade number 6, which comes mostly from finish warnings (card-static, impact-no-shake, no-breath, transitions-many), not from colour.
5. **Seen, not fixed:** `render/visual-plan.mjs` tests `/owner/i` on the licence text, and share-alike pictures carry the words "owner's 28 Dec decision" there, so they are wrongly kept from drawings over footage. Two old presets, `base-uplift` and `overtopping`, came out nearly blank in a still test (`render/graphics/motion-kit.mjs`, ChatGPT's area).
6. Then three unseen stories without outside AI, then every dimension at 8 or more on two films in a row, then side by side with three top hits of the niche.

## 5. Who else works here
- Thumbnails, titles, opening title card: their own thread (#828, #829, #831). Grade and film audit: their own thread (#823). Animation stages 1, 2, 4: ChatGPT. Voice: its own thread. Check open PRs before touching their files.
- One heavy film test at a time. How: `docs/FAST-TEST.md` (Surfside `@4-8`, about 77 minutes, a new voice id each time).
- In a cloud container the browser tests need Chromium: point `PLAYWRIGHT_BROWSERS_PATH` at a folder that links the installed build under the number Playwright asks for.
