# AGENT MAP: where every agent lives, and how to add or move one (4 Dec 2026)

Give this file to any coder (freebuff, Claude, another AI). It is the one place that says where the
owner's agents are. Keep it true: whoever adds, moves or wires an agent updates this file in the same PR.

**Owner's decision, 4 Dec 2026:** the main product is **Voiceover → video** (the owner records the
narration, the platform makes the film for his YouTube channel). Idea → video comes second for now.
So every agent should work in the voiceover film first.

**Boss's decision, 4 Dec 2026:** **reuse before building**. The owner already paid for 151 designed roles.
When the voiceover film needs a job done, first check whether a role already describes it (places 1-2 below). If one does, wire
that role's existing words or code into the voiceover film (place 5). Build a new role only when no role
describes the job, and add it to the roster (place 1) so it is never lost.

## The 7 places agents live

| # | Place | What it is | Size |
|---|---|---|---|
| 1 | `engine/src/agent-roster.mjs` | **The list of all 151 roles.** `AGENTS` holds one line per role: its mission and deliverable. `ROLE_STATUS` holds each role's status, `code` / `model` / `planned`, plus a note naming the file that does the job. `rosterStatus()` counts them. | 61 KB; grep it, never open it whole |
| 2 | `prompts/4-zupona-squad-brains.txt` | **The long written instructions:** 10 squads × 10 roles. 1 Media Hunters, 2 Rights Guards, 3 AI Creators, 4 Viral Story Builders, 5 Visual Enhancers, 6 Audio Engineers, 7 Timeline Composers, 8 Quality Checkers, 9 Render Optimizers, 10 Viral SEO & Thumbnails. | 57 KB; find a squad with `grep -n "^##### " prompts/4-zupona-squad-brains.txt` |
| 3 | `engine/src/role-craft.mjs` | The lines of place 2 that actually reach a brain, per stage. It is **generated**: edit `local/role-craft-build.mjs`, then run `node local/role-craft-build.mjs`. | 13 KB |
| 4 | `prompts/1-zupona-master-engine-full.txt` | The master manual. Cut per stage by `engine/src/lean-manual.mjs` `STAGE_SECTIONS`, Idea → video only. | 73 KB; never open whole |
| 5 | **Voiceover film agents** | `local/voice-film.mjs` runs the film. The modules below each do one job in it. | |
| 6 | **Idea film agents** | `engine/src/film-run.mjs` runs 15 model stages (S1-S7, research, QA, viewer). `engine/src/bossism.mjs` and `engine/src/supervise.mjs` are the **Boss**: graph, preflight, gates, review, one revision round, release. | |
| 7 | **The Boss at the end of every film** | `render/release-gate.mjs` decides release or draft, using bossism `masterGate`. `render/critic.mjs` gives the critic verdict. `render/autofix.mjs` re-picks failing shots. | |

### Place 5 in detail: who works in the voiceover film

| Step | Agent / file | Kind |
|---|---|---|
| V1 words and timings | `voice-stt.yml`, `engine/src/voice-understand.mjs`, `voice-scenes.mjs` | code |
| Script coach (before he records) | `engine/src/script-coach.mjs` `coachScript` (code) and the optional `coachWithBrain` (one free-brain pass, `POST /api/coach`); studio tab **Script coach**; reports in `docs/missions/round3/script-coach/` | code + optional brain |
| V3 director (beats, hook, shot plan) | `engine/src/shot-plan.mjs` `DIRECTOR_SYSTEM` + role-craft V3 (Hook Writer, cadence) | brain + code |
| V4 pictures (queries, picks) | `engine/src/voice-visuals.mjs` `planVoiceVisuals` + role-craft V4 (Query Engineer, Literalness Judge, Visual Enhancers, colourist); `film-media.mjs`; `render/asset-rank` (OpenCLIP); `rerank.mjs` | brain + code |
| Picture banks | `engine/src/topic-banks.mjs` `BANK_TOPICS`, `scripts/build-bank.mjs`, `bank-build.yml` | code |
| Eyes (vision check of picks) | `worker/vision-pool.mjs`, `worker/vision-relay.mjs` | free vision models |
| No repeats | `engine/src/footage-variety.mjs` `REPEAT_RULE`, `timeline.mjs` `enforceVariety` | code |
| Picture in the story's place | `render/film-agents.mjs` `storyPlace` | code |
| Picture names its line (BIG-6) | `render/film-agents.mjs` `pictureMatch` + `engine/src/picture-engine.mjs` (`namesLine`, `pictureAudit`, `matchGate`): 85 % floor, stock within the measured share + 10 points, a refused line gets a designed graphic | code |
| The top films' own visual recipe (BIG-6) | `engine/src/visual-recipe.mjs` + `tools/research/measure-visuals.mjs` (storyboard stills, captions, local eyes) → `engine/data/craft-ledger.json` targets | code |
| How the top films hold a viewer (BIG-8) | `engine/src/visual-recipe.mjs` `holdRecipeOf` + the same `tools/research/measure-visuals.mjs` run: first stake, promise kept, loops and payoffs, re-hook spacing, no-fact and no-change stretches, interrupts, clocks, ending → `engine/data/craft-ledger.json` targets (weekly, `youtube-watch.yml`) | code |
| The holding rules on every voice film (BIG-8) | `engine/src/holding.mjs` (`applyHolding`, `holdMarkdown`): promise card, flash-forward cold open, loop markers, clock, chapter cards, no slow zone, sound hits, ending — each carved out of the scene's own picture time, in `local/voice-film.mjs` before the edit | code |
| The predicted holding curve and its gate (BIG-8) | `engine/src/retention-proxy.mjs` (`holdingCurve`, `holdingVerdict`, `holdFindings`) → `voice-boss.mjs` re-plans the worst windows once → `render/release-gate.mjs` blocks a film below the floor → `hold.json`, `delivery.md`, the film page | code |
| V5 edit (cuts, transitions, sound hits) | `engine/src/edit-director.mjs` `directEdit` + role-craft V5 (Edit-Grammar) | brain + code |
| Pacing and sound | `engine/src/pacing.mjs`, `render/dynamics.mjs`, `sound-kit.mjs`, `music-kit.mjs` | code |
| Sync with his voice (BIG-5 part 3) | `engine/src/sync-audit.mjs` `syncAudit` (role `quality-timeline-qc`): every cut, number card and sound cue measured against the owner's own `words.json` (0.3 s, 5 % late blocks) → `sync-audit.json`, message `voice.sync`, findings into `agents-plan.json` | code |
| Attention every 5 s (BIG-5 part 4) | `engine/src/retention-proxy.mjs` `attentionCurve` / `ATTENTION` (role `audience-retention`): 5-second windows scored on picture change, a figure, movement, a sound event and an open question; first-30 rules, the 15 s no-change rule; weak windows become the Boss round findings → `attention.json`, message `voice.attention` | code |
| Graphics (maps, numbers, mechanisms) | `render/graphics/from-shot.mjs`, `motion-kit.mjs`, `maps.mjs` | code |
| 3D reconstruction and 3D map fly-in (BIG-9) | `render/three-d/build_scene.py` (Blender/bpy scene builder) + `render-3d.mjs` (render, measure, check, manifest) + `qc.mjs`; specs in `engine/data/mech-3d.json`, one per `MECH_PRESETS` id; `render-film.mjs` uses a clip only when `manifest.json` says it passed, otherwise the flat preset. Map fly-in is `motion-kit.mjs` `GEOMAP` + `MAP_STYLE` (globe → country → site, routes) over `maps.mjs` `projectPoint`. Runner: `render-3d.yml`, `install-blender.sh`; reel: `reel-3d.mjs` via `motion-reel.yml` | code |
| V6 QA audit | `engine/src/shot-plan.mjs` `auditVoiceFilm` + role-craft V6 (Hook/Sync/Cadence auditors) | brain |
| Script agents | `engine/src/script-agents.mjs` (freshness, geography, peer review, exposition, first minute, hallucination) via `voice-crew.mjs` | code |
| Viewer panel, packaging (V7) | `engine/src/voice-crew.mjs` `voicePanel`, `packagingPack` | brain + code |
| Upload kit (squad 10: 10 titles, description with sources, chapters, tags, hashtags, pinned comment, re-hook, 3 thumbnail briefs) | `engine/src/upload-kit.mjs` via `voice-crew.mjs` `packagingPack` → `upload-kit.json`, `upload-kit.md`; film page section "Upload kit" | code |
| Safe for YouTube and advertisers (defamation, sensitive context, claim language) | `engine/src/film-safety.mjs` via `voice-crew.mjs`; advice in `upload-kit.md`, findings in `upload-kit.json` | code (advice, never an edit of his words) |
| Captions (.srt from the real word timings) | `engine/src/subtitles.mjs` via `voice-crew.mjs` → `film.srt` | code |
| Voice repair judgement (keep the original when the cleaning measures worse) | `engine/src/voice-repair.mjs`; `local/voice-film.mjs` `master()` → `voice-repair.json` | code (the chain itself is `voice-chain.mjs`) |
| Shot variety, chapter openings, provider coverage, archive grade | `engine/src/picture-craft.mjs` via `voice-crew.mjs` → `picture-craft.json`; `render/render-film.mjs` grades archive stills | code (ffmpeg + the plan) |
| Picture/edit agents on the master | `render/film-agents.mjs` `measureAgents` (tilt, hold, cast, exposure, glitch, open black, diagram) | code (ffmpeg) |
| The finish (BIG-11): era grade, exposure match, motion, type, transitions, Shorts | `engine/src/era.mjs` (a picture's year and era), `render/look.mjs` (`ERA_LOOKS`, `lookForShot`, `exposureMatch`), `engine/src/motion.mjs` (`energyOf`, `subjectMove`, `handheldMove`, `impactSync`), `render/graphics/templates.mjs` (`datestamp`, thumbnail palette accent), `engine/src/transitions.mjs` (`planTransitions`), `render/shorts.mjs` (`subjectTrack`, `captionCoverage`, `loopReport`); the card is `engine/src/finish-report.mjs`, role `editing-finish` in `render/film-agents.mjs`, written beside the master as `.finish.json` / `.finish.md` | code |
| Thumbnails | `render/voice-thumbnails.mjs` runs it: `render/thumb-pictures.mjs` (true pictures of the subject, Commons, free licences), `engine/src/thumb-variants.mjs` `thumbConcepts` (stake / mechanism / story, all in "The Seam") + `seamReadout`, `render/thumb-compose.mjs` (draws The Seam, measures contrast and phone size), gated by `thumbnail-style.mjs` `checkThumbnailPlan`; words from `engine/src/packaging.mjs` `filmThumbWords`; fallback the film's frames via `render/thumbnails.mjs` (style gate). Redo any film: `thumbs-redo.yml` | code |
| Craft ledger (learns from the niche's 30 best films) | `youtube-watch.yml` (Monday job), `tools/research/build-craft-ledger.mjs` → `engine/data/craft-ledger.json` + `engine/src/craft-targets.mjs`; read by `engine/src/craft-ledger.mjs` (measure, targets, "behind the best"), `pacing.mjs` `ceilingsFor`, `upload-kit.mjs` (titles, chapter cadence) and `film-judge.mjs` `behind` | code |
| Release | `render/release-gate.mjs`, `critic.mjs`, `autofix.mjs`, `engine/src/film-judge.mjs` | code |
| Being built 4 Dec | `engine/src/research-crew.mjs`: the research roles find names, places, dates, numbers and objects, which become exact picture queries and graphics. Also a Boss review round before render: panel + QA + agents' findings, the weak scenes re-planned once. | brain + code |

## How to find any agent fast (copy these)

```sh
# Is there a role for this job? (place 1)
grep -n -i "<job word>" engine/src/agent-roster.mjs | head
# Its long instructions (place 2)
grep -n -i "<role name>" prompts/4-zupona-squad-brains.txt | head
# Where its code runs today
git grep -n -i "<role-id or job word>" -- engine/src local render worker | grep -v test | head
# Count: code / model / planned
node -e 'import("./engine/src/agent-roster.mjs").then(m=>console.log(m.rosterStatus?.() ?? Object.values(m.ROLE_STATUS).reduce((c,[s])=>(c[s]=(c[s]||0)+1,c),{})))'
```

## Recipe: move an Idea-film role into the voiceover film

1. Find the role in place 1 (its id and note) and place 2 (its long words).
2. Code job: call the existing function from `local/voice-film.mjs` or `engine/src/voice-crew.mjs`. Do not copy it.
3. Brain job: add the role's lines to a voice stage in `local/role-craft-build.mjs`, then run it. Respect the
   free brain's limits (`worker/groq.mjs` prompt limit; add the stage to `engine/src/brain-budget.mjs`).
   Always keep a code-only fallback when there is no brain.
4. Its result must **change the film** (picture, cut, graphic, title), not only a report.
5. Update its `ROLE_STATUS` note (where it runs in the voiceover film), this file, and `docs/AGENTS_AT_WORK.md`.
6. Add a test, mirror with `cd engine && npm run sync`, then run `npm test`, `cd engine && npm run typecheck`, `npm run check`.

## Recipe: add a brand-new agent

1. Check the recipe above first; a role probably exists.
2. Add the role to `AGENTS` and `ROLE_STATUS` in place 1 (squad, mission, deliverable, status, file).
3. If it needs written instructions, add them under its squad in place 2, then wire them as in step 3 above.
4. Do steps 4-6 of the recipe above.

## Where the source and score agents live (BIG-10, 5 Dec 2026)

These are code jobs, not model jobs: each is one function in the file that already owned the job (nothing was copied).

| Job | File | Function |
|---|---|---|
| Newspapers of the day (headline close-up) | `engine/src/newspaper-shot.mjs` (pure) + `scripts/bank-sources.mjs` + `scripts/build-bank.mjs` | `parseAltoHeadline`, `newspaperCrop`, `newspaperCropFilter`; `parseChroniclingAmerica`; `harvestNewspapers` |
| The official report's figures (page, figure number, caption) | `scripts/build-bank.mjs` | `harvestReport`, `figureCaption`, `REPORT_CATALOG`, `resolveReportPdf` |
| Whose own record names the event (trust without the eyes) | `engine/src/topic-banks.mjs` | `bankTrusted` (honours `bankTrusted` from the builder, #233) |
| Newsreels and government film | `engine/src/film-media.mjs` | `internetArchiveProvider` (public-domain collections) |
| Cuts on a scene (a shot starts on the event's footage) | `render/clip-probe.mjs` + `scripts/build-bank.mjs` | `detectSceneCuts`, `firstSceneAfter`; `fetchExcerpt` |
| The licensed score and its credits | `render/music-kit.mjs` | `moodOf`, `readMusicLibrary`, `chooseLibraryTrack`, `composeMusicKit`, `musicAttribution`, `musicCreditsFromRun` |
| The description's Music block | `engine/src/upload-kit.mjs` + `engine/src/voice-crew.mjs` + `render/kit-redo.mjs` | `descriptionFor` (music lines), `packagingPack` (passes `music`) |

Licences, counts and gaps: `docs/missions/round3/SOURCES-LOG.md`.

## Rules that always hold
Free only, no paid API, no Claude API in the product. Never lower a gate, critic or test threshold. Never change
the landing page look. Merge only through a PR: CI green, preview 200 on `/`, `/studio/`, `/api/health`, then
check production.

## BIG-14 (5 Dec 2026): the moat, topic packs (code)

- `engine/src/topic-packs.mjs`: loads `engine/data/topic-packs/index.json` (500 topics), helpers `topicPackIndex`, `topicPackBySlug`, `topicPackForQuery`, `topTopicPacks`, `markKnownBad`, `markKnownGood`.
- `engine/src/topic-packs-data.mjs`: the index as a module (architecture rule).
- `engine/data/topic-packs/<slug>.json`: one verified pack per topic (pictures, key numbers, timeline, map point, mech + 3D preset, shot script, knownBad/knownGood).
- `scripts/build-topic-pack.mjs`: builder (`--all-voices`, `<slug>`, `--check`).
- `.github/workflows/topic-packs.yml`: nightly, 10 packs.
- `local/voice-film.mjs`: uses the pack first, logs `topic pack: <slug>, N pictures, M shots from the pack`.
- Role: research-topic-pack (code).

## BIG-16 (5 Dec 2026): source army (code)

- `engine/src/source-registry.mjs`: loads `engine/data/sources/registry.json` (217 sources), helpers.
- `engine/src/source-harvester.mjs`: generic harvester driven by a registry entry (normalise, cache, harvest/harvestAll).
- `engine/src/source-scout.mjs`: scout proposing new collections (Wikidata, Openverse, DPLA, re3data).
- `engine/src/source-picker.mjs`: picker ranking by BIG-13 match score + names-event + kind fit + sharpness + source trust.
- Roles: research-source-scout, research-harvester-<kind>, quality-picker. Weekly workflow `.github/workflows/sources-check.yml`.
