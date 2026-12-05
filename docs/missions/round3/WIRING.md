# Wiring map: what a real film actually runs (task A2)

A module nobody calls is not built. Two round-2 PRs were merged half-wired, so this file answers one
question for every module: **did it run in a real film?** — with the evidence, not with an import line.

## How this was measured

1. **Static reachability.** Every `.mjs` under `render/`, `engine/src/`, `worker/` and `local/` was
   followed by import from the entry points the workflows really run (`node <file>` in
   `.github/workflows/*.yml`, plus `worker/index.mjs`). 148 of 178 modules are reachable; the 31 that
   are not are listed below with a reason each.
2. **A film's own artifacts.** What a film wrote is proof it ran: `run/agents.json`,
   `run/edit-C1.json`, `run/rank-C1.json`, `out/autofix.json`, `out/film.timeline.json`, `out/film.srt`.
3. **V8 coverage, from now on.** `.github/workflows/voice-film.yml` sets `NODE_V8_COVERAGE` and runs
   `local/coverage-report.mjs`, which writes `run/coverage.md` into the film's own artifact: one line
   per module, `ran in this film: yes/no`. This is the first film after this commit; the file below
   says what is proven today and what waits for that artifact.

### Films used as evidence

| film | run | date | length | outcome |
| --- | --- | --- | --- | --- |
| voice `a67cce80` (Apollo 11 launch, owner's mp3) | 46144113525 | 28 Nov | 37.8 s, 11 shots | delivered as a **draft** (master gate blocked: 3.5 s of black at 15.1 s) |
| voice `7f3c1a2b` (self-test, espeak narration) | 46209724191 | 29 Nov 01:08 UTC | 72 s, 19 shots | delivered as a **draft** (critic blocked: 2 logo shots, 2 agent blocks) |
| daily idea film `52d3b759` (st-francis-dam) | 46193379104 → 46197652849 | 28 Nov | 40 min script | script 37.2 min, narration 12.9 min, then the voice film stopped at `words` (free brain daily quota) |

## The modules A2 named

| module | wired into the real film | ran in a real film | evidence |
| --- | --- | --- | --- |
| `render/film-agents.mjs` | yes — `render/render-film.mjs` (measureAgents), `render/critic.mjs`, `render/autofix.mjs` | yes | `out/film.report.json` has `agents` with per-role pass/findings on both films |
| `engine/src/voice-crew.mjs` | yes — `local/voice-film.mjs:621` | yes | `run/agents.json` (roles `research-freshness`, `research-geography`, `story-exposition`, `audience-title`, `audience-panel-review`) |
| `engine/src/script-agents.mjs` | yes — through `voice-crew.mjs` (voice) and `engine/src/film-run.mjs` (idea) | yes | the same `agents.json` roles name `engine/src/script-agents.mjs` as their file |
| `engine/src/reference-bar.mjs` — `barBrief` | yes — `engine/src/shot-plan.mjs`, `engine/src/voice-visuals.mjs`, `engine/src/film-run.mjs`, `render/daily-script.mjs` | yes (prompt text) | the voice plan's shot briefs carry the bar's rules; `run/pictures.md` is written from them |
| `engine/src/reference-bar.mjs` — `practiceCheck` | yes — `render/critic.mjs:512` (advisory only, never a block) | yes | critic notes on both films |
| `engine/src/story-map.mjs` (`storyMap`) | yes — `engine/src/timeline.mjs` | yes | `settleSound`'s own lines in `out/film.timeline.json` notes: "sound: 8 hit(s) left out", "6 hit(s) moved off a spoken word" |
| `settleSound` | yes — `engine/src/timeline.mjs:859` | yes | same notes |
| `engine/src/voice-moments.mjs` (`planMoments`, `attachMoments`) | yes — `render/render-film.mjs:1371` | yes | `out/film.timeline.json` carries `moment` on `SC0001-1` (Apollo) and `SC0005-2` (self-test); critic counts 2 and 4 designed moments |
| edit pack | yes — `render/edit-pack.mjs` from the `finish` job | yes | the pack is written to the studio record (`voice-runner editpack`); a re-make path exists (`--join`, `--swaps`) |
| shot swap (`#122`, `#134`) | yes — `voice-film.yml` `swaps` input → `render/edit-pack.mjs --swaps` | **not yet** | no re-make has been run since the swaps went in; PR #120 (own pictures) is still open |
| `render/autofix.mjs` | yes — `render-chunked.yml` join job, 2 rounds | yes | `out/autofix.json` (Apollo: round 1 changed `SC0004-1` and one more to pixabay picks) |
| picture rerank checks (`#131`) | yes — `render/asset-rank/rerank.mjs` step | yes | `run/rank-C1.json`: 1686 candidates found, 79 kept, 15 s total; `run/candidates-C1.json` per shot |

## Modules no film reaches (and why each is fine, or is not)

| module | reason |
| --- | --- |
| `engine/src/studio.mjs`, `engine/src/pipeline.mjs`, `engine/src/job-runner.mjs` | the browser studio's own path (`local/jobs.mjs` → job-runner); a film run never opens the studio |
| `local/jobs.mjs`, `local/remote-queue.mjs`, `local/folder-store.mjs`, `local/device.mjs` | the owner's job queue on his own computer; the runner uses workflows instead |
| `local/bar-check.mjs`, `local/picture-audit.mjs`, `local/prompt-sizes.mjs`, `local/copy-check.mjs`, `local/claims.mjs`, `local/experiment-context.mjs`, `local/research-sources-check.mjs`, `local/role-craft-build.mjs`, `local/topic-ranking.mjs`, `local/light-studio.mjs` | command-line checks and builders the owner or the Boss runs by hand; none belongs in a film |
| `local/quran-review.mjs`, `engine/src/quran-review.mjs`, `local/quran-meaning.mjs`, `local/quran-short.mjs` | the Quran review desk (a scholar's screen and its data); a narration film never enters it |
| `local/media/visual-eval.mjs` | an offline picture-quality experiment |
| `render/asset-rank/bench.mjs`, `render/graphics/samples.mjs`, `render/ssim.mjs` | measuring and sample tools: bench for the rank pass, samples for the graphic templates, ssim for a re-encode check |
| `render/contact-sheet.mjs` | **was** unrun; now a step in the `finish` job of every voice film (this pass) |
| `engine/src/brain-budget.mjs` | **no reason yet.** Nothing calls it; the free pool's own accounting (`worker/brain-pool.mjs`, `healthDigest`) already reports the same numbers. Open: use it in the film's preflight or delete it. |
| `engine/src/voice-test-signal.mjs` | **no reason yet.** Nothing calls it; open: wire it into the voice self-test or delete it. |
| `engine/src/topic-score.mjs` | used by `local/topic-ranking.mjs`, the topic table's builder — not a film |

## What this pass fixed (evidence: two real films)

1. **A joined film's counters were lost.** `render/render-film.mjs` built the final report on the join's
   own empty counters, so both real films said `transitions: 0, designedShots: 0` while their timelines
   asked for transitions (Apollo: `slide`, `whip`, `flash`; self-test: `leak`, `whip`) and a moment.
   The gate and the critic read that report. Now `render/part-stats.mjs` adds every part's counters and
   warnings into the film's report (5 unit tests; `render/part-stats.test.mjs`).
2. **Coverage now exists.** `NODE_V8_COVERAGE` + `local/coverage-report.mjs` write `run/coverage.md`
   into every voice film's artifact (5 unit tests; `local/coverage-report.test.mjs`). The folder is
   deleted after the report, so the artifact stays small.
3. **Every film leaves a contact sheet.** `render/contact-sheet.mjs` runs in `finish` (one frame a shot,
   the weak ones named) and its JPG/JSON now travel in the artifact.
4. **The `.vtt` now travels with the film's artifact** (`out/*.vtt`), beside the `.srt` it already did.

## Speed, measured (not promised)

| film | stages | wall clock |
| --- | --- | --- |
| self-test 72 s (29 Nov) | listen+plan 2.8 min, pictures 2.6 min, prepare 0.1, parts 0.7–2.1 (2 runners), join 0.4, autofix+gate 3.7, finish 1.6 | **15.5 min** |
| Apollo 37.8 s (28 Nov) | listen+plan 3.1, pictures 0.9, prepare 0.1, parts 1.2+1.6, join 1.2, finish 1.2 | **7.5 min** |
| daily idea film, 40-min script (28 Nov) | script **37.2 min**, narration 12.9 min, upload — then the voice film stopped at `words` (quota) | **50.8 min** before any picture |

- Target "18 min of voice → 30 min": **not measured** — no 18-minute recording has been run. The fixed
  floor before any picture is about 6 minutes (model install is cached, planning is 2.8–3.1 min).
- Target "40 min of voice → 60 min": **not measured**, and the idea path cannot meet it today: its script
  stage alone is 37.2 min through the free brain. The bottleneck named exactly: `render/daily-script.mjs`
  writes a 40-minute script in one pass of ~30 brain calls; it must go chapter by chapter in parallel.
- Fixed cost worth attacking next: autofix + gate took 3.7 min on a 72-second film (two rounds, each
  re-joining every part).

## First film on the new wiring (run 46211929431, 29 Nov 01:36–01:46 UTC, self-test, succeeded)

- **The counter fix is proven in a real film.** Its joined report says `segmentsRendered: 19`,
  `audioRendered: 13`, `transitions: 1` — before this pass every joined report said 0 for all three.
- **Coverage ran but measured nothing:** `run/coverage.md` says "Modules seen: 0" (the step exited 1 and
  only warned). Cause not found yet: either `NODE_V8_COVERAGE` did not reach the film's Node processes or
  the folder was empty when read. Next step: print `ls -la "$NODE_V8_COVERAGE" | wc -l` before the report,
  and set the variable on the steps themselves instead of the job.
- **The contact sheet ran** (`out/film.sheets.json`: 1 sheet, 19 shots, 5 weak shots named,
  `out/film.returns.json`), but its JPG (`out/film.sheet-C1.jpg`) and `sheet.log` did **not** land in the
  artifact.
- **The `.vtt` did not land in the artifact** either, though `out/film.srt` did — both are written by the
  same two lines in `render/render-film.mjs`, so this needs a look at the upload step, not the writer.

## Verified in a real film (run 46214807364, 29 Nov 02:17–02:30 UTC, succeeded)

- **Coverage measures the film:** `run/coverage.md` — "Modules seen: 91. Ran: 91." That table is now the
  answer to "did it really run?" for every module in this folder.
- **The `.vtt` ships beside the `.srt`:** `out/film.vtt`, a real WebVTT file (header `WEBVTT`, timed cues),
  next to `out/film.srt` — both in the film's own artifact.
- **Every film leaves a contact sheet:** `out/film.sheet-C1.jpg` (615 KB, 19 shots) and `sheet.log`
  ("1 contact sheet, 19 shots, 0 weak"); a copy is in `docs/missions/proof/round3/selftest-chicago-46214807364/`.
- **The joined report carries its parts:** `segmentsRendered: 19`, `audioRendered: 13`, `transitions: 1`.

### What the contact sheet shows (looked at, not assumed)

`docs/missions/proof/round3/selftest-chicago-46214807364/film.sheet-C1.jpg` — 19 frames of the 72-second
self-test film (the words are the workflow's lighthouse sample, the pictures follow the `--topic`):

- **`SC0008-1` is a black frame.** `stats.clipsFailed: 1`: that shot's clip did not download, and the
  stand-in card has no text, so the frame is the renderer's dark ground — the same defect the Apollo film
  had for 3.5 s at 15.1 s (there it was a title still taken from a clip's first, black frame).
- **The same aerial photograph repeats:** `SC0002-1`, `SC0003-2`, `SC0004-1`, `SC0004-2` are one
  photograph; `SC0001-2`/`SC0002-1` are one bridge. The critic's repeat window is 600 s, so a 72-second
  film cannot catch it.
- **The designed moment works:** `SC0005-2` carries the "Augustin Fresnel" overlay on the picture.
- **The critic blocks this film** (3 logo shots) and the master gate blocks it (`master.warnings`).

## New wirings (task 15, 5 Dec 2026)

| module | wired into | evidence |
| --- | --- | --- |
| `engine/src/autopilot.mjs` (`runAutopilot`, `draftMessage`) | `local/voice-film.mjs` main(), after pictures(): scores the film on hold.json, runs the loop, writes autopilot.json, logs draftMessage when below 8/10 | code-level wiring; needs a real film run to measure |
| `engine/src/shot-script.mjs` (`scriptToShotScript`) | `local/voice-film.mjs` pictures(): when no hand-written shot script matches the topic, builds one from the narration and adds it to the scripts list | code-level wiring |
| `engine/src/retention-doctor.mjs` (`classifyDips`, `lessonFromDip`) | `engine/src/voice-boss.mjs`: collectFindings classifies retention dips; exported `retentionDoctorLessons` helper | code-level wiring; unit tests pass |
| `engine/src/sharpness.mjs` (`laplacianVariance`, `sharpnessDelta`) | already in render/voice-thumbnails.mjs (edge density); film-media candidate tie-break pending image bytes | partial |

## Not verified

- Nothing in this file is unmeasured any more for these four wirings; the next unknown is the black
  stand-in card, the repeats above, and the 3 logo shots that block the film.
- The shot-swap re-make path has not been run since it was written.
- Both proof films were delivered as **drafts** (blocked by a real defect: 3.5 s of black; 2 logo shots),
  so A2's "both proof films pass the gate" is **not** met.
