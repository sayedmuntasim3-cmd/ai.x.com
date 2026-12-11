# Unwired audit: what is built but not on the voiceover path (11 Dec 2026, W11)

Method (measured, scripts not reading): a throwaway walker followed every `import`, every string path to a
`.mjs` file, and every `node <file>` call from `local/voice-film.mjs`, `.github/workflows/voice-film.yml` and
`render-chunked.yml`. Of 348 modules in `engine/src`, `render`, `local`, `worker` (tests excluded), **245 are
reached, 103 are not** (engine 34, local 35, render 22, worker 12). For each unreached file the walker also
listed which other files or workflows mention it.

## 1. Not reached, grouped (nothing is deleted; all stay)

**A. Worker / Idea / job-queue path (not the voice film, by design): 24 files.** `worker/index.mjs`, `jobs-api`,
`r2-job-store`, `quota-step`, `films`, `health-api`, `banks-api`, `media-api`, `site-lock`, `youtube-analytics`;
`engine/src/jobs`, `job-runner`, `device-profile`, `film-page`, `scene-remake`, `studio`, `pipeline`, `supervise`,
`topic-radar`; `local/jobs`, `device`, `folder-store`, `remote-queue`, `run-film`, `light-studio`.
Not useful for voice films today (the Cloudflare studio is what starts a voice run).

**B. Run by their own workflow, not by the film (fine): 14 files.** `local/health-digest`, `health-report`,
`pool-check`, `eyes-bench`, `stt/bench`, `youtube-watch` (also a step in voice-film.yml), `archive-probe`,
`render/motion-reel`, `three-d/render-3d`, `thumb-proof-sheet`, `kit-redo` (thumbs-redo.yml), `daily-script`,
`daily-voice`, `render/voice.mjs` (daily film). They feed the platform, not one film.

**C. Measuring tools (useful, run by hand): 15 files.** `render/ssim`, `asset-rank/relevance-eval`, `topic-eval`,
`video-edge`, `local/picture-audit`, `sound-proof`, `quality-check`, `prompt-sizes`, `research-sources-check`,
`gemini-check`, `coach-voices`, `copy-check`, `film-faults`, `render/narrator-bench`, `graphics/*`.

**D. Quran path (separate product mode): 7 files.** `local/quran-*`, `engine/src/quran-review`.

**E. BUILT, NOT CALLED BY ANYTHING (no importer, no workflow). This is the list that matters: 19 files.**

| module | what it does | verdict |
|---|---|---|
| `engine/src/sync-retime.mjs` | audits and retimes shots, cards, SFX against the voice | twin: `sync-audit.mjs` and `visual-sync.mjs` are wired; keep, study `retime()` |
| `engine/src/yt-description.mjs` | description + chapter timestamps | twin: its 1.5-3 min rhythm was folded into `packaging.mjs:244`; keep |
| `engine/src/media-search-opt.mjs` | niche search terms per archive | superseded by `research-queries.mjs` + `archive-researcher.mjs` (W11) |
| `engine/src/source-harvester.mjs`, `source-picker.mjs`, `source-scout.mjs` | BIG-16 generic harvester, candidate scorer (match, names-event, kind fit, sharpness, trust), source proposals | not wired. `source-picker` score is the closest thing to a picture-quality tie-break (sharpness, trust) that the live path lacks |
| `engine/src/majority-vote.mjs` | run the model twice, keep the agreeing answer (hook, picture choice) | not wired; costs free-brain quota, which is the thing that runs out (R6) |
| `engine/src/release-board.mjs` | independent release checklist | overlaps `render/release-gate.mjs` (live); keep |
| `engine/src/voice-quality.mjs` | scores a narrator against documentary standards | not wired; the owner records the voice, so mostly advice |
| `engine/src/upload-plan.mjs` | exact YouTube `videos.insert` body (private/scheduled), Shorts schedule, 48 h lesson | not wired; needs the owner's OAuth connection, so it can only say "needs-oauth" today |
| `engine/src/map-anim.mjs` | animated route data for map films | not wired; the film already has `FX-MAP` |
| `engine/src/dvids-video.mjs`, `federal-archive.mjs` | real DVIDS / federal-archive motion plans | real FOOTAGE: Pack D owns it |
| `engine/src/brain-budget.mjs`, `role-eval.mjs`, `openrouter-models.mjs`, `topic-score.mjs`, `niche-market.mjs`, `topic-radar.mjs`, `voice-test-signal.mjs` | budget calculator, role scorer, free-model picker, topic ranking, test signal | tools; `brain-pool.mjs` already lists OpenRouter models at run time |
| `render/narration-master.mjs`, `own-media.mjs`, `edit-reel.mjs` | free-narrator voice master (Idea path), own-media, edit reel | Idea path / by hand |

**F. BUILT AND RUN NEVER, so the voice film cannot use it (the finding with real quality weight).**
`render/three-d/*` (3D mechanism clips) is read by the renderer through `ZUPONA_3D_CLIPS`
(`render/three-d/spec.mjs:236`, `render/render-film.mjs:1065`). `voice-film.yml` and `render-chunked.yml` never set
it, and `render-3d.yml` has **zero runs** (GitHub API, 11 Dec), so no clip library exists. Every mechanism shot is
the flat 2D drawing (the Boss rated those "4/10", `docs/missions/round3/BIG-9-3d-reconstructions-and-maps.txt:14`).
Wiring it is not a one-line change: it needs one real 3D render, then an artifact fetch in `render-chunked.yml`
(its `permissions: contents: read` and the caller's permissions would need `actions: read`; a reusable workflow
cannot raise the caller's permissions, so a blind edit can stop the whole film from starting). Left for a Boss/owner decision.

## 2. Closed, unmerged PRs (4) and open PRs (14)

| PR | what | logic on main? |
|---|---|---|
| #143 motion proof reel | `render/motion-reel.mjs`, `motion-reel.yml` | yes, re-landed |
| #116 designed moments (names, numbers, dates) | `voice-moments.mjs` | yes, `engine/src/voice-moments.mjs` is reached by `voice-film.mjs` |
| #31 QA per chapter for Groq | `promptLimit` | yes (`promptLimitTokens`, `film-split.mjs`) |
| #118 phone upload page (Voice -> Video tab) | `voice-upload.mjs`, landing page | **NOT on main.** It changes the landing page, which nobody may change without the owner |

Open, unmerged on purpose (CLAUDE.md): #4, #6. Open and live: #382, #381, #380, #379, #314, #313, #312, #302, #275
(BIG-14 topic packs, dirty/conflicting, 21 files), #241, #137, #95. #275's pack code is already on main
(`engine/src/topic-packs.mjs` is used by `voice-film.mjs`); its remaining value is the 21 pack JSON files.

## 3. Regression: was an earlier film better?

No film in `docs/` is scored above 4/10 by the Boss: Deepwater Horizon 3/10 ×2, Hyatt 2/10
(`docs/missions/round3/FILM-LAB-STATE.md`), mechanism drawings 4/10 (BIG-9), thumbnails 6/10 after #234/#235
(`REMAINING-WORK.md`). The "~4/10" film the owner remembers has no commit or score in the repo, so no
regression can be proven by code archaeology; I do not claim one. What can be read from the workflow today:

- `ZUPONA_ILLUSTRATE` defaults to **off** (`voice-film.yml:330`) on purpose (#205).
- `ZUPONA_3D_CLIPS` unset (section 1F).
- Secrets are passed (PEXELS, PIXABAY, NARA, NYPL, FLICKR, EUROPEANA, DVIDS, DIGITALNZ, SMITHSONIAN, FREESOUND,
  OPENROUTER, MISTRAL) but production reports `pexels: false` and NARA/NYPL/Unsplash need keys
  (`docs/missions/permanent-improvement/AUDIT-2026-12-10.md` R7): a secret that is not set is a silent source.
- Steps that end in `|| echo "::warning::"` (never block): craft ledger, picture memory, local eyes install,
  own-media placing, Freesound sounds, music library, free score, Shorts, edit pack. Each makes a film worse
  without failing it; the film summary already lists `missing:`, but no one reads it as a failure.

## 4. Top 10 by impact on film quality

| # | item | why it matters | action |
|---|---|---|---|
| 1 | Keys not set in the repo secrets (Pexels, NARA, NYPL, Unsplash) | pictures are the 2/10; the Hyatt bank is blocked on NARA | owner sets the free keys; no code |
| 2 | 3D mechanism clips never rendered or fetched | mechanism shots stay flat 2D | one `render-3d.yml` run, then a reviewed workflow change |
| 3 | Free brain daily quota (R6) | the film stops, no film at all | `majority-vote` must NOT be wired (more calls); budget with `brain-budget.mjs` |
| 4 | `source-picker.mjs` score (sharpness, trust) not used | soft or untrusted pictures win ties | wire as a tie-break after W11's evidence tier |
| 5 | Warn-and-continue steps (section 3) | a missing sound/music/eyes layer ships as a "done" film | make the summary say "degraded: <layer>" (small, safe) |
| 6 | `upload-plan.mjs` | no upload preparation exists | needs the owner's YouTube OAuth first |
| 7 | `sync-retime.mjs` | the 33.6 % late-sync defect (R1+R3) | read its `retime()` before writing a new retimer; do not build a third |
| 8 | PR #118 (phone upload page) | owner's friend cannot upload from a phone | owner decision: it touches the landing page |
| 9 | PR #275 topic-pack JSON (21 files) | more verified topics in the bank | rebase, then merge |
| 10 | `dvids-video`, `federal-archive` | real footage | Pack D owns it |

Nothing here was built twice by this audit; nothing was deleted. Not verified: modules reached only through a
runtime-built path (a template string) would show as unreached; the walker saw string literals only.
