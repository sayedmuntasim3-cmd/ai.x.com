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
