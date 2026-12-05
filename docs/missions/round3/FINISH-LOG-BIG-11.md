<!-- Kept by the Boss (5 Dec): this was FINISH-LOG.md for BIG-11 until freebuff box 2 (d3b6685) reused the file name for file 20. Delete nothing. -->
# FINISH-LOG: the last pass that makes a film look expensive (BIG-11, 5 Dec 2026)

Task: `docs/missions/round3/BIG-11-cinematic-finishing.txt`. Five parts: era grade and texture, motion that
breathes, designed type and meaningful transitions, phone-first Shorts, then proof on a real film.

**Honest state at the end of this pass:** all the code is on the branch and every pure check passes
(`cd engine && node --test` → 990 tests, 988 pass; the two failures are a live-network test and were already
failing on this machine, see "What could not be checked"). **No real film has been rendered with this finish yet**:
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

## Merge state

Not merged. Everything is on branch `freebuff/big11-cinematic-finishing`, one commit per part:

| Part | Commit |
|---|---|
| 1. era grade and exposure match | `feat(finish): the picture's own date grades it` |
| 2. motion that breathes | `feat(finish): motion that breathes` |
| 3. type and meaningful transitions | `feat(finish): designed type, transitions with meaning` |
| 4. phone-first Shorts | `feat(finish): phone-first Shorts` |
| 5. score card, checks and this log | `feat(finish): the finish card, its checks and its log` |

Per the owner's rules the branches merge only through a PR with every CI check green, a Cloudflare preview 200 on
`/`, `/studio/` and `/api/health`, and production checked afterwards. This session cannot open a PR or run CI;
nothing was pushed to main and nothing was deployed.
