# Agents at work (28 Nov 2026)

The owner paid for a team of 151 roles (`engine/src/agent-roster.mjs`, `ROLE_STATUS`). The rule since 28 Nov: the team works on
**every film, in both products**. This page says who runs where. `rosterStatus()` is the count; each role's note names its file.

**Roster before → after:** code 75 → 88, model 42 → 42, planned 34 → 21 (13 roles built; none lowered, no paid API).

## Who runs in which film

| Squad of checks | Idea → video (`film-run.mjs`, `bossism.mjs`) | Voiceover → video (`local/voice-film.mjs`, `render/voice-runner.mjs`) |
|---|---|---|
| Research, facts, sources (model stages, `source-check.mjs`) | yes (S1, S2, research, sources) | partly: the facts are the owner's recording, but six research roles (people-orgs, date-check, statistics, fact-ledger, primary-source, counterevidence) run as the **research crew** (`engine/src/research-crew.mjs`, stage RC): they read the transcript for every named person, organisation, place, date, number and mechanism, write exact archive searches that go first in each shot, and may turn one shot of a scene into a map, callout or mechanism card (`research-crew.json`) |
| Story arc, hook, loops, narration (model stages) | yes (S3, S5) | hook scored in code (`shot-plan.mjs`), arc not rewritten |
| Holding the viewer after the click (**BIG-8**, `holding.mjs`, `retention-proxy.mjs`) | the hook score only | yes: `applyHolding` adds the promise card, the flash-forward cold open, a marker per loop, the clock, chapter cards, no-slow-zone cards and sound hits **inside the scene's own picture time** (his words never move); `holdingCurve` predicts the hold every 5 s and the release gate blocks a film below the floor → `hold-rules.json`/`.md`, `hold.json`, `delivery.md`, the film page |
| Script coach, before he records (**new**, `script-coach.mjs`) | not yet | yes: the studio's **Script coach** tab marks his draft for the hook, loops, pace, clarity, facts and safety, then one optional free-brain pass; advice only, his words are never rewritten; ten reports in `docs/missions/round3/script-coach/` |
| Freshness, geography, named sources, clarity (**new**, `engine/src/script-agents.mjs`) | yes, in the QA stage → `crew.json` | yes → `agents.json`, `agents.md` |
| Picture plan, picks, rights (footage squad, OpenCLIP `render/asset-rank`) | yes (media stage) | yes (`pictures()`, then the eyes) |
| Picture in the story's place (**new**, `film-agents.mjs` `storyPlace`) | not yet (needs the shot plan's subjects) | yes → `agents-plan.json` |
| Viewer panel (`audience-panel-review`) | yes (viewer stage, model) | yes, APPLIED (`voice-crew.mjs` `voicePanel`; the Boss round in `voice-boss.mjs` re-plans the scenes it names once before render, then re-runs the panel: `boss-review.json`/`.md`) |
| Boss revision round (`bossism.mjs` LIMITS, `revisionPlan` style) | yes (`supervise.mjs`: review, redo weak stages) | yes, before render (**new**, `voice-boss.mjs`: panel leaves, QA, story-place and script findings re-plan the named scenes once; code-only when no brain) |
| Title, description, chapters, tags (`audience-title`, `audience-metadata`) | yes (S7, model) | yes (`voice-crew.mjs` `packagingPack` → `packaging.json`) |
| Upload kit: 10 titles, description with sources, chapters, tags, hashtags, pinned comment, re-hook, 3 thumbnail briefs (**new**, `upload-kit.mjs`) | yes (S7) | yes → `upload-kit.json`, `upload-kit.md`, film page section "Upload kit" |
| Safe for YouTube and advertisers: defamation, sensitive context, claim language (**new**, `film-safety.mjs`) | yes (QA rights pass) | yes, advice with timecodes (never an edit of his words) → `upload-kit.md` |
| Captions `.srt` from the real word timings (**new**, `subtitles.mjs`) | yes (S8) | yes → `film.srt` |
| Voice repair judgement (**new**, `voice-repair.mjs`; the chain already `voice-chain.mjs`) | — | yes → `voice-repair.json`; the original voice is kept when the cleaning measures worse |
| Shot variety, chapter openings, provider coverage, archive grade (**new**, `picture-craft.mjs`) | yes (`film-agents.mjs`, `render/asset-rank`) | yes → `picture-craft.json`; archive stills are graded first in `render/render-film.mjs` |
| Picture and edit agents on the master (**new**, `render/film-agents.mjs`) | yes (`render-film.mjs` runs them on any film it renders) | yes (same renderer) |
| Taste: full frame, logos, repeats, black text cards (`picture-taste.mjs`, #123/#126) | yes | yes |
| Critic and release gate, auto-fix re-pick (`critic.mjs`, `release-gate.mjs`, `autofix.mjs`) | yes | yes |
| Sync with the voice (**new**, `engine/src/sync-audit.mjs`, BIG-5 part 3) | not yet (the Idea film has no recording) | yes: every cut, number card and sound cue measured against his own word timings (0.3 s; more than 5 % late blocks the release) → `sync-audit.json`, the `voice.sync` line |
| Attention curve every 5 s (**new**, `engine/src/retention-proxy.mjs` `attentionCurve`, BIG-5 part 4) | not yet | yes: 5-second windows scored on the picture, a figure, movement, sound and open questions; the first-30 s rules and the 15 s no-change rule; weak windows go to the Boss round → `attention.json`, the `voice.attention` line |

## The script coach (4 Dec, BIG-4 part 1)

The owner records the narration himself before the voiceover film exists, so the desks that only
ran on the Idea film now run on his words in the studio (`engine/src/script-coach.mjs`): the hook
(the disaster and a number in the first 30 s), an open loop every 90 s, a re-hook near the middle,
sentences over 38 words, acronyms never written out, absolute claims, a blamed person or company
with no source, a number with no source in the draft or its own shot script, a year the shot script
does not carry, and the chapters he marks against the ledger's 121 s. Every finding is a mark with
one suggested rewrite; the owner accepts or ignores it and the platform never rewrites his words.
A rule that cannot be measured is named, never passed. One optional free-brain pass adds advice
whose quote must be in the draft word for word.

## The thirteen roles built on 28 Nov (all free code; ffmpeg frames and text rules)

| Role | File and check | Fault of the Apollo film it catches | Result |
|---|---|---|---|
| cinematography-composition | `film-agents.mjs` `tiltOf` (a framed picture's edge is a straight slanted line) | tilted polaroid stills | block `critic.tilted`, re-picked |
| cinematography-visual-metaphor | `storyPlace` (subject words said only far from the shot) | Moon pictures over the launch lines | block `critic.pictureOutOfPlace`, re-picked |
| editing-continuity-match | one still or one url held over 9 s; brightness jump at a cut | the same Moon picture about 14 s; no common grade | block `critic.hold`; warn `critic.gradeJump` |
| color-white-balance | cast against the film's own median cast | no unifying grade | warn, block over 0.6 `critic.cast` |
| color-exposure | pure-white share, hazy flat picture | — | block `critic.exposure` (burnt) |
| color-artifact-check | neon saturation, banding | — | `critic.artifact` |
| quality-artifact-qc | one-frame jump inside a shot (frame difference) | — | block `critic.glitch` |
| editing-intro-outro | opening on black; bright end with no fade-out | — | block `critic.openBlack`; warn `critic.closing` |
| animation-diagram-builder | a designed card with nothing drawn, or drawing cut at the edge | text on black | `critic.diagram` |
| research-freshness | "currently / the latest / still the largest" with no year | — | warn (report) |
| research-geography | a place said inside a state it is not in; unknown places listed | — | warn (report) |
| research-peer-review | "a study found" with no named institution, journal or year | — | warn (report) |
| story-exposition | sentence over 38 words, 5+ numbers, unexplained acronym | — | warn (report) |

Already merged and untouched (#123, #126): `unfilled` (more than half the frame black), `logo` (TV logo), `samePicture`, `textOnBlack`.
New in this change: the auto-fix loop re-picks those four too (they were blocks no re-pick could answer before).

## How a failing shot is fixed before a film is blocked
`render-film.mjs` runs `measureAgents` on the finished master → `report.agents`; `critic.mjs` turns each finding into a critic finding
with the shot numbers; `autofix.mjs` `failingShots` reads `report.agents` and `report.taste` and re-picks only those shots from the
candidates already found (never below the relevance floor); only a block that is not a single-shot picture fault stops the film.

## Still planned (21)
Left: cinematography-lighting, cinematography-accessibility, animation-2d-animation, animation-3d-visualization,
animation-fx-qc, color-skin-tone, quality-accessibility-qc, intake-rights-intake, voice-repair-engineer, six Quran roles
(translation, meaning, visual-matcher, adab-guard, typographer, reviewer) and six version roles (Arabic, Bangla writers and reviewers,
numerals, packaging localizer).

## BIG-13 (5 Dec 2026): quality-picture-match (code)

- `render/asset-rank/rerank.mjs`: the "Held" fallback replaced by the ladder (designed moment → unused topic-bank picture → pre-eyes pick → kinetic card → held only inside the repeat rule).
- `engine/src/footage-variety.mjs` `heldFrom`: returns `undefined` at the 3-use cap, so no picture lands on more than 3 shots through holding.
- `engine/src/picture-engine.mjs`: `EXACT_PICTURE_FLOOR = 0.90` + `exactPictureGate` (new gate, not a lowered one).
- `run/match-score.json` + `run/eyes-refusals.json` written per run; log line `match: N of M shots show their words (X%), K held, worst 5: ...`.
