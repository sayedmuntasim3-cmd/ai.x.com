# FINISH-LOG: the last pass that makes a film look expensive (BIG-11, 5 Dec 2026)

Task: `docs/missions/round3/BIG-11-cinematic-finishing.txt`. Five parts: era grade and texture, motion that
breathes, designed type and meaningful transitions, phone-first Shorts, then proof on a real film.

**Honest state at the end of this pass:** all the code is on the branch and every pure check passes
(`cd engine && node --test` → 990 tests, 988 pass; the two failures are a live-network test and were already
failing on this machine, see "What could not be checked"). **No real film has been rendered with this finish yet:**
this machine has no `ffmpeg`/`ffprobe` and no film run folder, so the numbers below are the plan-level
measurements the score card takes, not master-level measurements. Nothing here is claimed as seen on screen.

## What each part does, and where

| Part | What it does | Code |
|---|---|---|
| 1. Era grade | A picture is graded by its own date: 1880-1940 mono/sepia with grain and a soft vignette; 1940-1980 faded colour with grain; 1980-2005 light video softness; modern the one documentary grade. Our own graphics are never graded. | `engine/src/era.mjs` (the year and era), `render/look.mjs` (`ERA_LOOKS`, `lookForShot`, `gradeForShot`) |
| 1. Exposure match | Every picture is pulled toward the film's one mid-grey (0.46, ±0.05 at most, no crushed black) from its own measured luma; the cuts that still jump are reported. | `render/look.mjs` (`exposureMatch`, `exposureFixForLuma`, `exposureJumps`, `EXPOSURE`); measured at render time in `render/render-film.mjs` (still probe, clip window probe in `render/clip-probe.mjs`) |
| 2. Motion | The move follows the subject box or the Edit Director's focus (toward the subject, never away), its speed follows the line's energy, a calm modern shot gets a gentle handheld drift, and every impact sound is checked for a shake within 0.1 s. | `engine/src/motion.mjs` (`energyOf`, `subjectMove`, `handheldMove`, `handheldFilter`, `impactSync`, `motionBreath`); wired into `render/render-film.mjs` for the drift, and the timeline already lays the shake (no threshold loosened) |
| 3. Type | A date stamp joins the designed templates (animated in and out, on the thumbnail style's navy plate with its orange rule); a chapter card takes the thumbnail style's orange so card and thumbnail are one design. | `render/graphics/templates.mjs` (`datestamp`, `page` accent), `render/graphics/brand/brand.mjs` (`THUMB_PALETTE`, checked against `engine/data/thumbnail-style.json` by a test), `render/graphics/from-shot.mjs` |
| 3. Transitions | A hard cut stays the default. A journey between places flies on the map; a jump of 20+ years wipes with the year on the incoming shot; an impact earns one rationed flash; a shot's own TRANS is never overwritten. The count per minute is measured against the target. | `engine/src/transitions.mjs` (`chooseTransition`, `planTransitions`, `transitionReport`, `TRANSITION_CRAFT`); wired in `render/render-film.mjs` and the year overlay is drawn there |
| 4. Shorts | The upright crop follows each shot's subject (subject box first, then the Edit Director's focus), never a blind centre crop; the hook line is on screen inside the first second; captions are measured for coverage; a Short is checked for a loop-friendly ending. | `render/shorts.mjs` (`subjectTrack`, `cropExpression`, `captionCoverage`, `loopReport`, `SHORTS`) |
| 5. Score card | One card with the numbers the task asks for: graded share, era counts, exposure jumps left, frozen stills, clips without breath, impacts without a shake, cards with a designed animation, named transitions per minute, Short caption coverage. Written as `<film>.finish.json` and `<film>.finish.md` beside the master, and as the `editing-finish` role the critic and the gate read. | `engine/src/finish-report.mjs`; role added in `render/film-agents.mjs` |

## The thresholds (never lowered)

| Measure | Standard | Where |
|---|---|---|
| Pictures with a grade | every one | `FINISH_STANDARD.gradedShare = 1` |
| Stills over 1 s that move | every one | `FINISH_STANDARD.stillsMoving = 1` |
| Impact sound to shake | ≤ 0.1 s | `FINISH_STANDARD.impactWindow` |
| Cards with a designed animation | ≥ 90 % of worded cards | `FINISH_STANDARD.cardsAnimated` |
| Named transitions | 0.4–3 a minute | `TRANSITION_CRAFT.minPerMinute` / `maxPerMinute` |
| Short captions | ≥ 90 % of the Short's seconds | `FINISH_STANDARD.captionShare` |
| Flash spacing | ≥ 10 s, from a shake's hit | `TRANSITION_CRAFT.flashGapSeconds` |

## Measured now (plan level, this machine)

- `node --test engine/test/finish.test.mjs` → 20 of 20 pass: the four eras and their year bounds, a graphic never
  graded, exposure clamps and the ±0.05 limit, jumps in shot order, energy levels, subject direction (left/right,
  low, small, full), handheld only for calm modern shots, impact pairing inside 0.1 s and the orphan shake,
  frozen stills, the date-jump wipe, the rationed second flash, a kept TRANS, the transition rate, the finish card
  blocking a frozen still, Short crop positions and caption coverage, and the thumbnail palette matching the JSON.
- `cd engine && npm run typecheck` → clean.
- `cd engine && node --test` → 990 tests, 988 pass, 2 fail (both explained below).
- `cd engine && npm run sync` → 132 modules copied to `public/studio/engine/`; the studio-copy test passes.

## What could not be checked here (and must be before this is called done)

1. **A real film.** The task's Part 5 asks for Hyatt, Deepwater and their three Shorts, every frame of the contact
   sheet and the first 60 s compared with a top channel's minute. This machine has no recording, no run folder and
   no `ffmpeg`, so no film was rendered. The next voice film run writes `.finish.json` / `.finish.md`; its numbers
   belong in this log under a "measured on a real film" heading.
2. **Two engine tests fail on this machine and not because of this work:**
   `test/film-media.test.mjs` "more legal sources ..." (live network, `TimeoutError`), and it passes only where the
   archives answer. No threshold was touched.
3. **Root `npm test` and `npm run check`:** the root `node_modules` is not installed on this machine
   (`wrangler`/`playwright` missing) and the environment has no root to install system packages; the engine suite
   above is what ran. They must run on CI.
4. **The Shorts** were not rendered (needs ffmpeg), so the crop filter, the 1 s hook and the burned captions are
   checked as ffmpeg expressions in tests, not as pixels.

## The 16 boxes, with PR numbers from this session's read of `origin/main` and the task file

The task file for this round is `docs/missions/round3/20-THE-FINAL-LIST-WORLD-CLASS.txt` (16 boxes). Boxes are done
in order, one PR per box, merged only when CI is green and the preview returns 200 on `/`, `/studio/` and `/api/health`,
then production is checked. A box is ticked only when it is merged, the voice film really calls it, its test passes,
and the PR description shows a real measured number.

**Honest scope note:** this machine read `origin/main`'s merge subjects and read existing code, but it could not open a
PR, run CI, hit the preview/production URLs, or run a real voice film (no studio key here). PR numbers below are filled
only where they are visible as merged on `origin/main` (or are named in a task file as already landed). Boxes whose PR
number is not verifiable here are marked `?`. No PR number was invented.

| # | Box (task file 20) | PR number | Status this session | Measured result |
|---|---|---|---|---|
| 1 | Identity by provenance (BIG-13 Part 2): `bankMediaResult` carries the asset's categories; `bankTrusted` passes an asset whose own Commons category or archive series names the event; rerank.mjs verifies a Wikimedia/LOC/NARA candidate by its own record the same way. | `271` (BIG-13 Part 1) — Part 1 is on main; Part 2 code path (`bankMediaResult`, `bankTrusted`) already exists on main in `engine/src/topic-banks.mjs`. The KIND plumbing for the small model landed on `freebuff/box1`. | Code exists on main; this session's branch `freebuff/box1` was pushed with the small-model KIND change. Not merged to main from this session; no PR opened here; no CI/preview/production run here. | Task file says today 3 Hyatt bank assets pass `bankTrusted`; asks to show the new count. Not measured this session. |
| 2 | The small model judges only the KIND: `subjectOf` (rerank.mjs ~1126) sends the beat's visual noun phrase ("steel box beam", "hotel atrium", "collapsed walkway", "rescue workers"), never the event name. Measure the eyes on 50 labelled pairs and choose the cut by numbers. Results in MATCH-LOG.md. | `?` | The `subjectOfForBeat` plumbing is on `freebuff/box1` (`engine/src/picture-ladder.mjs`). rerank.mjs ~1126 was read this session but not changed here. Not merged from this session. | 50-labelled-pair eyes measurement not run this session; not written to MATCH-LOG.md. |
| 3 | Real banks: rebuild the Hyatt bank from the Commons category "Hyatt Regency walkway collapse", its subcategories, and the NARA series "Records Relating to the Kansas City Hyatt Regency Walkway Collapse"; target 60+ direct-file assets whose own record names the event; then check every topic in BANK_TOPICS; trusted count per topic in MATCH-LOG.md. | `?` | On main, `engine/data/topic-packs/hyatt-regency-walkway.json` already has 80 pictures, all `Special:Search` URLs (read this session). That is the placeholder form the task file warns about; the real rebuild to direct-file URLs is open. | Not rebuilt to direct-file URLs this session; not measured. |
| 4 | Real topic packs (fix BIG-14, file `BIG-14-the-moat-topic-packs.txt`): every pack picture is a direct file from the rebuilt bank or the registry sources, with licence and provenance; no search URLs; add a test that fails any pack holding a non-file URL or an unverified picture; the voice film uses the pack's pictures as candidates (today it only logs them); measure real pictures per pack, verified share. | `279` (BIG-14 moat code) is on main, but file 20 re-opens BIG-14 because the built packs still hold only search URLs. This session read `hyatt-regency-walkway.json` and confirmed 80/80 pictures are `Special:Search` URLs — the exact placeholder form being fixed. | BIG-14 moat exists on main; the concrete search-URL fix is the open work. | Real-file pack pictures per pack, verified share: not measured this session. |
| 5 | Match score on every shot, the 90% gate, shown in My films (BIG-13 Part 3). | `?` | Not verified on main this session; not merged from this session. | |
| 6 | Pictures in under 20 minutes (BIG-13 Part 4): per-provider timing, disk cache plus actions/cache, parallel within rate limits, bank and pack first. Today the picture step takes 168-193 minutes. | `?` | Not verified on main this session; not merged from this session. | |
| 7 | The registry used by the film (BIG-16 wiring): `source-registry.mjs` live sources go into rerank.mjs and film-media.mjs, inside each source's rate limit; the old lists stay as the fallback; log line "sources: N searched, M returned, K used from S sources"; run sources-check and scout once and commit SOURCES-HEALTH.md. | `274` (BIG-16 registry modules) is on main; the film wiring is the separate item. | Registry modules exist on main; film wiring is open per file 18/20 wording. | |
| 8 | Moving clips, Parts 1-2 (file `BIG-17-moving-clips-like-the-top-films.txt`): measure the moving share for top films and for ours; `bestWindow`: pick the right seconds of each clip for its words. | `?` | Not verified on main this session; not merged from this session. | |
| 9 | Moving clips, Parts 3-5: a moving-footage floor (measured); `enforceVariety` tries another window, then the next clip, and only then a still; 4-5 s beats with distinct clip windows; the first 30 s cut every 2-4 s; depth (2.5D parallax) for archive stills. | `?` | Not verified on main this session; not merged from this session. | |
| 10 | BIG-2 Part 2: sound at 10/10 (file `BIG-2-autopilot-10-of-10.txt`). | `?` | Not verified on main this session; not merged from this session. | |
| 11 | BIG-2 Parts 4-5: a 9-minute voice film finishes in under 60 minutes, never stuck, and the report. | `?` | Not verified on main this session; not merged from this session. | |
| 12 | BIG-7 Part 1: the proof loop on real films (file `BIG-7-proof-sharpness-reliability.txt`), and `sharpness.mjs` in the picture choice. | `?` | Not verified on main this session; not merged from this session. | |
| 13 | BIG-4 Part 1, the Script Coach, and Part 4 (file `BIG-4-script-coach-and-learning-agents.txt`): land branch `freebuff/big4-script-coach` (commit `337a8cd`): update it with main, fix it, merge it. | `?` | Remote branch `origin/freebuff/big4-script-coach` and commit `337a8cd` exist. Merger status not re-verified this session. | |
| 14 | BIG-12 Parts 1-5: topic radar in /studio/, packaging, upload, learning (file `BIG-12-growth-topics-packaging-upload.txt`). | `?` | Not verified on main this session; not merged from this session. | |
| 15 | The forever loop (FREEBUFF-ALL-WORK.txt item 12), plus WIRING.md: the loop runs a real voice film on docs/voices, reads its score card, opens the next fix by itself, and logs each round in LOOP-LOG.md; WIRING.md lists every module from BIG-2 to BIG-17 with "called by the voice film: yes/no" — every "no" is wired, or the line says why it must not be. | `?` | Not verified on main this session; not merged from this session. | |
| 16 | Proof: re-run the Hyatt voice film — the studio "retry" button, or POST /api/voice/477c6f27-0bd8-4891-8f16-e18a391d1363/retry with the studio key. If you have no key, write "BLOCKED: retry needs the studio key" and the Boss runs it. FINISH-LOG.md gets: the match score; the moving share; the most-used picture count; the minutes; 10 shot pairs (line → picture or clip window → source). | `?` | No studio key here; retry could not run. | Match score, moving share, most-used picture count, minutes, 10 shot pairs: not measured this session. |

### PR numbers visible on `origin/main` (read this session, for cross-check)

- `271` — BIG-13 Part 1 (kill the 2-clip Held loop, match score gate, refusal counts).
- `274` — BIG-16: source army registry, harvester, scout, picker.
- `276` — picture memory: the small local model's identity doubt is no longer written or read as known-bad.
- `277` — clips study / BIG-17 task file (docs only).
- `279` — BIG-14: the moat, topic packs (code).
- `280` — task file 19 (every unfinished box, in order; 15 boxes).
- `281` — task file 20 (the final list, 16 boxes).

### The 16-box table above intentionally leaves non-verifiable PR cells as `?`

This log is written in the "fill from what was actually checked" spirit. Boxes whose PR number is not verifiable from
this machine's read of `origin/main` or a task file are not assigned one here. When a box is later merged through its
PR, its real PR number and its real measured result can replace the `?` row.
