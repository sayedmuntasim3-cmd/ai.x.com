# WORK BOARD: one owner per job, no job done twice (BOSS 4, 4 Dec 2026)

Read this before starting any work. If your job is here under someone else, do not do it. If code for a
job already exists (column 2), WIRE and FIX it; never write a second copy (`scripts/dup-guard.mjs` checks).

**freebuff, 5 Dec:** after BIG-3 do BIG-6 (pictures), then BIG-5, BIG-2, BIG-4, then BIG-7. Missing work: `REMAINING-WORK.md`. Task files: `docs/missions/round3/BIG-*.txt`.

| Job | Code that already exists (reuse) | Measured problem (Hyatt 47316881380, Deepwater 47316873219) | Owner |
|---|---|---|---|
| Pictures match the words | film-media.mjs, voice-visuals.mjs, asset-rank/rerank.mjs (bank first, #219), eyes (#212), otherEventOf (#220), open-archives-lib.mjs, PR #4 (30 archives, kept unmerged) | slate frames as pictures, other-event footage, generic stock, blank downloads | freebuff BIG-6 — **done in PR (5 Dec)**: the measured visual recipe, the picture audit and the 85 % release rule. Still open: a real film watched frame by frame |
| Eyes answer (BIG-5-CINEMATIC Part 4) | worker/vision-pool.mjs, render/asset-rank/local-eyes.py | GitHub Models answers "OK" | DEPT PICTURES |
| Hook, first 30 s, attention, re-hooks | opening-hook.mjs, open-loops.mjs, retention-proxy.mjs (all wired NOWHERE until now), script-agents.mjs audience-first-minute, pacing.mjs, craft-ledger | opens on a garage and graffiti; panel "leaves" changed 0 shots | DEPT HOOK |
| Hold the viewer to the end (BIG-8) | holding.mjs (new), retention-proxy.mjs holdingCurve, voice-boss.mjs, release-gate.mjs | 2/10 pictures; a film with no measured holding craft | freebuff (BIG-8) — **built in commits (5 Dec)**: holding measures in the BIG-6 weekly run, the rules on every voice film, the 5 s curve and its release gate, `HOLD-LOG.md`. Still open: the three real films (Hyatt, Deepwater, Tacoma) watched, and the first real retention to replace the prediction |
| Boss runs every voice film (CINEMATIC Part 3) | bossism.mjs, supervise.mjs, voice-boss.mjs | Boss round re-plans 0 shots | DEPT HOOK |
| Motion never freezes (CINEMATIC Part 1) | motion.mjs easeExpr, render-film.mjs freezedetect | 31 freezes | DEPT EDIT |
| Designed cards/diagrams (CINEMATIC Part 2) | render-film.mjs holdOverCards, fallback-card.mjs, graphics/from-shot.mjs, motion-kit.mjs (non-mechanism) | black cards, photo instead of diagram | DEPT EDIT |
| Thumbnails: "The Seam" (decided 3 Dec) | docs/research/THUMBNAIL-STYLE.md, engine/data/thumbnail-style.json, thumbnail-style.mjs, voice-thumbnails.mjs, thumb-variants.mjs | plain photo + words; "600 PEOPLE" (is 1,600) | DEPT THUMBNAIL |
| Upload kit, titles, delivery checklist | upload-kit.mjs, packaging.mjs, delivery.mjs | checklist says fine while gate blocks | DEPT THUMBNAIL |
| Duplicates, unused modules, closed PRs | scripts/dup-guard.mjs (#221), SALVAGE-LOG.md | 38 duplicate functions | SALVAGE |
| Sound 10/10, score card autopilot, speed | BIG-2 Part 1 done | | freebuff (BIG-2) |
| 25 mechanism animations, fx-qc, reel | motion-kit.mjs MECH_PRESETS (3) | | freebuff (BIG-3) |
| Brain pool, few-shot, 0.3 s sync auditor, 5 s attention curve | brain-pool.mjs, groq.mjs | | freebuff (BIG-5 strong models) |
| Script coach (rest), auto shot script, retention loop | script-coach.mjs | | freebuff (BIG-4) |
| 3D reconstructions + 3D maps | motion-kit presets, geomap | | freebuff (BIG-9) — **built in PR (5 Dec)**: Blender render path on the runner (`render/three-d/`, `render-3d.yml`), 25 3D specs (`engine/data/mech-3d.json`), globe→site map fly-in in `GEOMAP`, reel + `3D-LOG.md`. Still open: a real 1920×1080 render, the 90 s reel, and two real voice films watched frame by frame |
| Newspapers, report figures, newsreels, licensed music | bank-sources, open-archives-lib, music-kit, score-synth | | freebuff BIG-10 — **code in (5 Dec, PRs #251/#252/#253)**: Chronicling America close-ups cut to the ALTO headline, report figures with caption/figure/page and a report catalogue, newsreel/government-film collections and scene-cut excerpts, a licensed mood-matched score (library + Freesound CC0) credited in the description. **Still open: no real film watched with them** (`SOURCES-LOG.md`) |
| Cinematic finish (era grade, motion, type, transitions, Shorts captions) | look.mjs, motion.mjs, templates.mjs, shorts.mjs | | freebuff BIG-11 — **code done in PR (5 Dec)**: era grades + measured exposure match, motion by subject box and line energy, date stamp + chapter card in the thumbnail palette, meaningful transitions rationed against the target, subject-following Shorts crops with a 1 s hook, and the finish card (`finish-report.mjs`, role `editing-finish`). Still open: a real film rendered with it (no ffmpeg here) — `FINISH-LOG.md` says so |
| Topic radar, packaging, upload, learning | topic-radar.mjs, upload-kit.mjs, youtube-analytics.mjs | | freebuff (BIG-12) |
| Every line its exact picture: kill the 2-clip "Held" loop, real record to the shots, match score gate, pictures in minutes | rerank.mjs, eyes.mjs, rank.py, picture-engine.mjs | | freebuff (BIG-13), code in (5 Dec): Held ladder + 3-use cap in heldFrom, match-score.json + 90 % gate, eyes-refusals.json; real film run + frame review pending (MATCH-LOG.md) |
| Source army: 200+ free archives, harvester per source, scout, exact-picture picker | source-registry.mjs, source-harvester.mjs, source-scout.mjs, source-picker.mjs, registry.json | | freebuff (BIG-16), code in (5 Dec): 217 sources in registry, generic harvester, scout, picker, weekly sources-check.yml; real film runs pending (SOURCE-ARMY-LOG.md) |
| The moat: 500 verified topic packs, nightly harvester, pack-first voice film, learning from every refusal | topic-packs.mjs, build-topic-pack.mjs, topic-packs.yml, MOAT-LOG.md | | freebuff (BIG-14), code in (5 Dec): 500-topic index, 10 packs, nightly workflow, pack-first voice film, learning helpers; real film re-runs pending (MOAT-LOG.md) |
| Moving clips like the top films: measure moving share and clip length, show the right seconds of a clip, moving beats still, a picture every 4-5 s, 2.5D stills | clip-probe.mjs, footage-variety.mjs, rerank.mjs, motion.mjs, youtube-watch.mjs | | freebuff (BIG-17), task written (5 Dec, CLIPS-STUDY.md); after BIG-13 |
| Watch every finished film, score, decide Ready (>= 8/10) | FILM-LAB-STATE.md | | BOSS 4 |

Rules: delete nothing; free only; never lower a threshold; PR + CI green + preview 200 + production check.

## BLOCKED (Box 15 report, 5 Dec)
- BLOCKED: Hyatt bank 60+ trusted pictures needs NARA_API_KEY (docs/missions/round3/BANK-TRUST-LOG.md).
- BLOCKED: 180 registry sources have no query recipe (docs/missions/round3/FINAL-BOXES-LOG.md).
