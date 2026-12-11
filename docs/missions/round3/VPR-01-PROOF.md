# VPR-01 — proof log: one canonical visual timeline

**Mission:** VPR-01 (Voiceover → Video visual production reliability)  
**Branch:** `freebuff/vpr-01-canonical-timeline`  
**PR:** #336  
**Base:** `main` at `7186ac35a56f423ef4fe62993fc983ee39157bb4` (7 Dec 2026)  
**Status: NOT DONE / BLOCKED** — see §6. What is done is measured; nothing below is claimed beyond its evidence.

## 1. The defect this branch fixes

`renderFilm()` repaired the picture plan inside every render part and skipped that repair on the join
(`if (o.guard && !o.joinParts)`). The join writes `out/<film>.timeline.json`, and that file is what the
critic, the contact sheet, the credits and the delivery read. So the saved timeline could describe a film
the parts had not drawn. PR #335 measured this on Hyatt run `47777311874`: **116 plain cards** in the saved
timeline for shots the parts had repaired, **89 → 0** empty shots and **116 → 50** cards on the repaired plan.

## 2. What changed

`render/render-film.mjs`
- `guardTimeline()` — the repair (probe every picture, refuse unusable and off-topic ones, fill empty shots
  from the film's own bank, mechanism diagram or a designed card, hold plain cards over a picture) is now one
  exported function instead of an inline block.
- `--write-timeline <file>` — builds the whole timeline once (words, own pictures, designed moments,
  transitions), probes every picture, repairs once and writes it. Renders nothing, needs no `--out`.
- `--timeline <file>` — renders exactly that file. No second repair, no re-planning of moments, transitions
  or own pictures; a canonical render also skips the card hold-over. `out/<film>.timeline.json` is the same
  file, so the critic and the frames cannot disagree.
- `RenderOptions.canonical` marks a timeline that must not be repaired again.

`render/render.test.mjs`
- New test: the same timeline rendered with `canonical: true` keeps its card; without it the guard fills the
  card exactly as before. This is the regression test for the chunk/join parity defect above.

## 3. Checks actually run (local machine, this branch)

| Check | Result |
|---|---|
| `cd engine && npm test` | **1179 / 1179 pass**, 0 fail |
| `cd engine && npm run typecheck` | clean, no `error TS` |
| `node --test render/render.test.mjs` (full ffmpeg with `drawtext`) | **26 / 26 pass** |
| `node --test render/release-gate render/pipeline render/film-judge render/voice-runner local/voice-film scripts/dup-guard` | pass |
| `git grep` before creating: `guardTimeline` is new; `repairEmptyShots`, `repairOnce`, `emptyShots`, `holdOverCards` reused, none duplicated | — |

## 4. One real render of a real plan, on this branch

Not a production workflow run: GitHub Actions **dispatch is refused** for this token
(`403 Resource not accessible by personal access token`), so no workflow run ID exists for this work.
The render below was made locally with the repo's real `render/render-film.mjs`, a full ffmpeg build, the
real `pr144` Hyatt timeline (`docs/missions/proof/pr144/out/film.timeline.json`, 19 shots, 72 s) and a
4-part chunked render followed by the join — the same code path the workflow uses.

| Measure | Value |
|---|---|
| Parts rendered | 4 (`--part 1/4 … 4/4`), then `--join` |
| Output | `/tmp/vpr/film.mp4`, 35,815,300 bytes |
| Streams | h264 video **1920×1080**, 30 fps; aac audio |
| Duration | **72.000 s** (the plan's own length) |
| Saved timeline vs canonical plan | **byte-identical**, SHA-256 `f9e8d7c25f103797376a5e6ce281393bc63abf535b4a8c97314769ef58f93096` for both |
| Shots in the saved timeline | 19, same ids, same URLs, same start/end as the plan (all 19 true) |
| Black stretches (`blackdetect d=0.4 pix_th=0.10`) | 1: `40.833 → 45.833 s` (5.0 s), i.e. the plan's own long still/black stretch, not a join artefact |
| Critic verdict on this plan | **block** — `unfilledShots 2`, `critic.logo 2` (`SC0003-1`, `SC0006-1`), `agentBlocks 3`; the gates were not weakened to make it pass |
| Guard on the canonical path | **did not run a second time** — the log carries no `Blank shots:`/`Picture taste:` line once `--timeline` is used (it did before the second commit fixed the CLI plumbing) |

What this proves: the joined MP4, the saved timeline and the critic all describe the same sequence, and the
critic is honest about the plan's own defects. What it does **not** prove: that the film is 8/10, or that a
real narration was produced, or that candidate supply/provenance are fixed.

## 5. Workflow wiring that needs `workflow` scope (not in this branch)

The token used here cannot push anything under `.github/workflows/` (`refusing to allow a Personal Access
Token to create or update workflow ... without workflow scope`). The wiring is written and reviewed locally
but must land with a workflow-scoped token:

1. `render-chunked.yml` **plan** job: checkout, `npm ci`, Playwright Chromium, download the prep artifact,
   `node render/render-film.mjs "${argv[@]}" --write-timeline run/film.timeline.json`, upload
   `${out_artifact}-plan`.
2. **part** and **join** jobs: download that plan into `run/`, append `--timeline run/film.timeline.json`
   when it exists; fall back to the old per-part repair when it does not (a plan failure never fails a film).
3. **autofix** loop: after `render/autofix.mjs` re-picks, run `--write-timeline` again before the affected
   parts are drawn, so a re-pick reaches the one plan.

## 6. Definition of DONE — what is not satisfied

1. One canonical visual timeline from planning to final join — **code done**, workflow wiring blocked (§5).
2. Valid licensed archive assets with event provenance reaching the right shots — **not addressed** in this branch.
3. Candidate pool measured and no longer starved — **not addressed**; no `rank-C1.json` from a real run.
4. Every shot a truthful treatment — **not measured** on a fresh film; this proof render inherits the pr144 plan's own two unfilled shots and two logo clips, which the critic blocks.
5. Repeat/match gates pass on the final film — gates unchanged; not re-measured on a fresh production film.
6. Final MP4, contact sheet, timeline and QC agree — **proved for the local proof render** (§4).
7. Three real, distinct engineering-disaster voice films at ≥ 8/10 — **not produced**: no workflow dispatch, no studio ticket, no `voice-film.yml` run.
8. Performance measured on a real run — **not measured** (local render only).
9. Tests, typecheck, sync, CI honestly reported — **yes** (§3; CI green run to be linked from PR #336).
10. `VPR-01-PROOF.md`, `WORK-BOARD.md`, `AGENT_MAP.md` updated — **this file only**; the other two need the mission's later stages.
11. PR merged and production verified — pending the checks in §3 and the preview/production rule.

**Blocked on:** a GitHub token with `actions:write` (to dispatch `voice-film.yml`) and `workflow` scope
(to land §5), plus the studio ticket/keys a real narration run needs.

## 7. Plan job wiring — `freebuff/vpr-01-canonical-plan-wiring`

PR #336 added `--write-timeline` / `--timeline`, but `--write-timeline` accepted the flag and never wrote the
file: the CLI reached `renderFilm()` with no `--out` and died. The plan job could not have worked. This branch
makes the flag real and wires the existing `render-chunked.yml` on top of it.

### 7.1 What changed

- `render/render-film.mjs`
  - `RenderOptions.planFile`: `renderFilm()` runs the same repair the parts run (guard, card hold-over), writes
    the repaired timeline to that path and returns `{ plan, shots, durationSeconds, blankShots, warnings }`
    without drawing a frame. `--write-timeline <file>` passes it, then exits 0.
  - The CLI parser no longer walks the arguments in blind pairs: a flag with no value (`--no-graphics`,
    `--no-guard`) used to swallow the next flag, so a later `--write-timeline` was read as a value and the plan
    was never written (the run silently fell back to per-part repair).
- `render/render.test.mjs`: a plan-only render writes the plan, draws no MP4, and records the repair it made.
- `docs/missions/round3/render-chunked-canonical-plan.patch`: the reviewed wiring for the existing workflow
  (plan job writes `run/film.timeline.json` and uploads `${out_artifact}-plan`; parts and join read
  `--timeline` when it exists; the autofix loop rewrites the plan before it re-draws the affected parts; every
  added step is best effort, so a missing plan leaves the old per-part behaviour).
  The token used here cannot push `.github/workflows/` (no `workflow` scope), so the change is a patch to
  apply with a workflow-scoped token; it is **not** running in production.
  `actionlint 1.7.7` is clean on the wired file.

### 7.2 Checks actually run (this branch)

| Check | Result |
|---|---|
| `node --test render/render.test.mjs` (full ffmpeg) | **27 / 27 pass** (1 new: the plan-only write) |
| `cd engine && npm test` | **1179 / 1179 pass** |
| `cd engine && npm run typecheck` | clean |
| `node --test render/autofix.test.mjs` | 10 / 10 pass |
| `node scripts/dup-guard.mjs` | 39 known duplicates, none new |
| `actionlint .github/workflows/render-chunked.yml` (wired copy) | clean (it caught `join` needing `needs: [plan, part]`, fixed) |
| `git apply --check` of the patch | applies cleanly |
| GitHub push of the workflow change | **refused**: `without workflow scope` — no workaround taken |

### 7.3 One real run of the new plan job, then the parts and the join

A run folder with a real chapter (`s5-C1.md`), `media-C1.json` (3 picks, one pointing at a file that does not
exist) and two recorded scene takes was rendered through the same command lines the workflow now uses
(`--no-graphics`: this machine has no Chromium, so cards use the ffmpeg fallback).

| Measure | Value |
|---|---|
| Plan job (`--write-timeline run/film.timeline.json`) | 4 shots, 8.0 s, `empty shots 1 -> 0`, `plain cards 1/4`; log: `Blank shots: 1 -> 0 ... (card 1)`, `Picture taste: 1 plain text card(s) now hold the nearest picture (SC0002-2)` |
| Repair ran once | `Blank shots:` appears 1× in `plan.log`, **0×** in part 1, part 2 and the join |
| Parts 1–2 + join (`--timeline`) | 2 parts, joined `out/film.mp4`, 8.000 s, h264 320×180 10 fps + aac |
| Saved `out/film.timeline.json` vs the plan | **byte-identical**, SHA-256 `aa6d1bed65b625858e2ca47b2686b0c3e9dbecb02e8956ba25f0a1e1ecf4b239`, 4/4 shots with the same ids, URLs and times |
| Re-pick (autofix path) | `media-C1.json` re-pointed SC0002-2 at a third clip, plan rewritten (`90e9796e…`), **part 2 only** redrawn, rejoined; saved timeline again byte-identical to the new plan, SC0002-2 now the new clip |
| Release gate on the joined film | **BLOCK**, honestly: `critic.short` (8 s film), `CARD SHARE 25%`, `critic.relevanceUnmeasured`, `critic.artifact` (test pattern is neon), `finish.still-frozen`. None of these is a plan/part disagreement; the fixture is a test pattern, not a documentary. |

What this proves: one plan is written once, the parts and the join render exactly it, the autofix rewrite
reaches the parts, and the gate still reads the joined film. What it does not prove: a real production run
(no workflow dispatch: `403 Resource not accessible by personal access token`), and the designed-graphics plan
path (no Chromium here). Definition of DONE items 2–8 remain open exactly as in §6.

## 8. Repaired stills now carry the move the frames draw (9 Dec 2026)

**Root cause, from the code:** `guardTimeline()` fills an unusable shot from the film's bank or a spare
(`engine/src/blank-shots.mjs`, `repairOnce`). The timeline's own planner (`engine/src/timeline.mjs:796`) has
already given moves to the shots it planned, but a shot created later by the repair gets no `move`. The
renderer then uses its older rota fallback (`stillMove()` in `render/render-film.mjs`), so the picture does
move on screen, while `motionBreath()` (`engine/src/motion.mjs:416`) sees `v.still === true` and no move and
reports the shot as frozen. `finish-report.mjs` turns that into `finish.still-frozen`, which the release gate
reads. The plan and the frames disagreed; the film was not frozen.

**Change:** `assignRepairedMoves()` in `render/render-film.mjs` is pure. It takes the repair's own `changes`
list (now stored in `timeline.blankShots.changes`), and for each `spare`/`bank` repair that is a still of
1.2 s or more with no move, it assigns the move the film's motion language asks for through the existing
`decideMove()`. A planned move is never replaced; moving footage and very short shots get none.

**Evidence:** `node --test render/render.test.mjs` — **28 tests, 6 pass, 22 skipped** (ffmpeg is not
installed here), 0 fail; the new test "a repaired still gets the film's own move" passes. `node --test
engine/test/film-motion.test.mjs engine/test/motion.test.mjs engine/test/blank-shots.test.mjs
engine/test/finish.test.mjs` — **40 / 40 pass**. `node --check render/render-film.mjs` — clean. No threshold,
gate or critic rule was changed. This is a unit-level proof: no real film was rendered, so the effect on a
production `movingShare` is **not measured**.

### 8.1 The defect on a real plan (pr144 Hyatt, 19 shots, 72 s)

Measured with `motionBreath()` on `docs/missions/proof/pr144/out/film.timeline.json`: **11 stills, 8 moved,
3 frozen** (`SC0002-1` 5 s, `SC0004-1` 3.5 s, `SC0007-1` 5 s); the same 3 stills have no `move` field. So the
frozen shots are the ones no planner wrote a move for. This is a plan-level measurement of an existing
plan, not a new production run. The fix above applies at the plan job, so a new plan cannot leave them empty.

**A real render of that plan, locally (not production):** `renderFilm()` with `canonical: true` on the same
pr144 plan drew `/tmp/hyatt/film.mp4` — **72.000 s, h264 1920×1080 30 fps, aac audio, 35,962,462 bytes**, from
the plan's own Wikimedia pictures (ffmpeg 7 static, real downloads). 22 warnings, including the logo the
critic already names on `SC0003-1` and `SC0006-1`. Frames from the MP4:
`docs/missions/proof/vpr-02/hyatt-frame-30s.jpg` (La Rochelle harbour light) and
`docs/missions/proof/vpr-02/hyatt-frame-55s.jpg` (cliff light); measurements:
`docs/missions/proof/vpr-02/hyatt-local-render.json`. This proves the pictures draw and the plan renders; it
does **not** prove a production run, a critic pass, narration or candidate provenance.

## 9. Candidate supply: a judged shot no longer stops at its first picture (9 Dec 2026)

**Root cause, from the code:** in `chapterMedia()` (`engine/src/film-media.mjs`), a shot's search loop ran
`if (o.judge) { pools.set(row, usable); break search; }`. The first query that returned any usable picture
ended the whole search, and `fetchShotMedia` was called with `minCandidates: 1`. The vision judge then saw a
pool of often one candidate, while `JUDGE_POOL` is 4 — it had nothing to compare (the mission's "one picture
is not a decision").

**Change:** the judge path now adds each query's usable candidates to the row's pool (deduplicated by id,
first query's order kept) and continues to the next query until the pool reaches `JUDGE_POOL`; a full pool
still stops the search. The 10-minute repeat rule, the topic lock, the licence and logo filters, and the
length filter are unchanged.

**Evidence:** `node --test engine/test/film-media.test.mjs` — **21 tests, 20 pass, 1 fail**; the failure is
`more legal sources: the Library of Congress, ...` and it is a network timeout in `verifyArchiveItem` in this
sandbox (no relation to the judge path). The new test "a judge sees a real pool" passes: a provider that
returns one picture on the first query and three on the next gives the judge **3 candidates**, and the search
asks again (`calls > 1`). Not measured: request cost on a real run, and the effect on a production
`rank-C1.json` (no workflow dispatch).
