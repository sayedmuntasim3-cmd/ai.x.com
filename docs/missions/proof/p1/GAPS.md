# P1 — what separates the first film from the measured winners

Two sets of numbers are used here and they are never mixed:

- **[measured]** — taken from a real film by the watcher or the critic. Source named on every row.
- **[plan]** — read from `docs/first-film/deepwater-horizon/script.json` (2,391 words, 10 chapters,
  16.8 minutes of speech at 142 wpm). A plan number is what the film *will* be if the renderer does what the
  script asks; it is not a film measurement.

## 1. The reference set, named

`engine/src/watch-measured.mjs` (15 films watched by Gemini, updated 2026-11-30) holds medians only; the
film ids were resolved to names with YouTube's public oEmbed endpoint (no key):

| id | channel | title |
|---|---|---|
| XcMy2QIYR34 | Plainly Difficult | The Grenfell Tower Disaster 2017 |
| ZOGf4LTB118 | Plainly Difficult | Concrete and Steel Tower Falls Over Without Any Warning |
| DT6KJIARP9U | Plainly Difficult | Abandoned Concrete and Steel Tower Full of Squatters Collapses |
| vqgTcb8DqfY | ColdFusion | Boeing's Downfall [Greed Over Safety] |
| eXXwN_TDdLU | ColdFusion | Why Building AI Data Centres Isn't Working Anymore |
| d1TpqmQ0I7U | ColdFusion | How China Won the Thorium Nuclear Energy Race |
| 7zR26e504uI / aICaAEXDJQQ / 1lCOgFPtaZ4 / 3hYSnyVLmGE / wk6Qr6OO5Xo | Real Engineering | The Insane Engineering of the X-15 / James Webb / F-35B / SR-71 / A-10 |
| bY1E2IkvQ3k / cZINeaDjisY / HRx_dZawN44 / zRM2AnwNY20 / zRM2AnwNY20-class | Practical Engineering | Groundwater / Concrete / Landfills / Taum Sauk Dam |

**The like-for-like comparator for Deepwater is Plainly Difficult's Grenfell (XcMy2QIYR34)** — same genre
(a disaster, US/UK audience, one film, one failure), same house length band, and the only disaster film in
the set with a measured graphics share. ColdFusion's Boeing's Downfall is the second comparator (a safety
failure inside a large company, which is exactly the Deepwater shape).

The niche's own offshore reference is **Wendover Productions, "How Offshore Oil Rigs Work" (ABIkWS_YavM,
3,088,533 views, 12.1 min)** — in `docs/research/data/engineering-reference-videos.json`, the highest
offshore-rig film in the sample of 2,734. It has not been through the watcher's video pass, so no
second-by-second numbers exist for it; adding it to the watch list is the next measurement (see §5).

## 2. Side by side

| Measure | Grenfell [measured] | Boeing's Downfall [measured] | 15-film median [measured] | Deepwater [plan] | Verdict |
|---|---|---|---|---|---|
| Length | 42 min | 37 min | 30.9 min | 16.8 min | **short** — inside the 14–20 min band the niche also runs (bfY1E2IkvQ3k 14, ZOGf4LTB118 16), not a blocker |
| Words per minute | 141 | 140 | 142 | 142 (at the narrator's pace) | **on the bar** |
| First number spoken | 18 s | 19 s | 15 s | 0 s ("Nine-forty at night, April 20th, 2010") | **better than the bar** |
| First stake clear | 1 s | 1 s | 51 s | 41 s ("Eleven men will not come home") | **inside the bar**, softer than the two closest films which stake in the first second |
| Seconds per shot | 7.4 | 6.8 | 4.5 (4.2–7.4 quartiles) | 12.5–17.7 per chapter *hint* (6–8 visual hints per 91–124 s chapter) | **unmeasured risk**: the hint list is not the shot list; the shot planner decides. If it plans one shot per hint the film is a slideshow (critic blocks above 12 s average) |
| Graphics / diagrams / maps | 72 % | 30 % | 45 % (27.5–60 %) | not yet decided by the script | **P1's 35–55 % target is inside the measured band**; the plan must be verified on the film |
| First reveal | 1 | 3 | 29 % of length, 419 s apart | 10 chapters, a turn every ~101 s | **far faster than the bar** — a turn every 101 s vs a measured 383 s chapter gap |
| Archive share | — | — | 5 % | script asks for USCG/DVIDS/NOAA/CSB stills (public domain) | unverified until pictures are picked |

## 3. The four numbers the critic will actually judge

From `render/critic.mjs` `STANDARD` (nothing in this document lowers any of them):

- average shot 2–12 s, no shot over 20 s, first shot ≤ 8 s, ≥ 3 cuts in the first 30 s;
- ≥ 55 % moving picture, ≥ 1.2 designed moments a minute, ≥ 70 % cue coverage;
- relevance ≥ 80 % of shots ≥ 0.25, no footage more than 3 times (and not twice inside 600 s);
- −15 to −13 LUFS, true peak ≤ −1 dBTP, LRA ≥ 3.5 LU (below 2 blocks), ducking ≥ 12 dB.

The Deepwater script is built for these: every chapter carries a designed picture ("paper: 'eleven men'",
"barrels figure rises as a thin line chart", "the well as a drawn cross-section"), which is 1 designed
moment per ~100 s — close to the 1.2/minute floor only if the planner keeps them all. **That is the first
thing to count on the first real film.**

## 4. The start path, as it exists today (this is the real blocker)

- `worker/daily-film.mjs` keeps the handwritten film in `WRITTEN_FILMS` and **deliberately leaves it out of
  `nextDailyTopic()`** — so the daily schedule can never make it, by design.
- `daily-film.yml`'s `voice` job can narrate it (`render/daily-script.mjs --topic deepwater-horizon`,
  `render/daily-voice.mjs --run run --topic deepwater-horizon`), but that job only runs for a film the
  **Worker** named, and `/api/voice/daily` asks for the next daily topic.
- Before this round `writeScript()` ignored `topic.written` and would have **written a new 40-minute script
  from Wikipedia with the free brain** — the exact thing the comment above `WRITTEN_FILMS` forbids. Fixed in
  this round (see `ROUND-1.md`), so every path that names `deepwater-horizon` now narrates the owner's words.
- The live path that needs nothing new is the **Voiceover product**: the owner drops the narration mp3 on
  the landing page and `voice-film.yml` builds the film from it (the same engine, the same critic).

## 5. Ordered gap list

1. **Get a film made and measured.** Everything below is a hypothesis until a run exists (`FINAL.md`).
2. **Add Wendover's offshore-rig film and the two 2024–26 Deepwater Horizon documentaries to the watcher's
   list** so the comparison is same-topic, not same-genre. This is a data change in
   `docs/research/data/engineering-reference-videos.json` plus one `local/youtube-watch.mjs` run; it needs the
   owner's key on that workflow, so it is listed, not done.
3. **Shot length.** Verify the shot planner splits the 6–8 hints per chapter into ~4.5–7 s shots. If a
   chapter's hint list is used one-to-one the average shot is 15 s and the critic blocks the film.
4. **Stake in the first 3 s.** Both closest comparators stake at 1 s; the script stakes at 41 s. The opening
   sentence is strong ("Nine-forty at night…"), so the fix is picture and sound, not words: the fire and the
   eleven men must be on screen inside the first shot, not 41 s in.
5. **Graphics share 35–55 %.** The script's designed pictures must survive the planner; count them on the film.
6. **Sound.** LRA ≥ 3.5 LU is the number the owner's own 3-minute film failed (1.9 LU). Check it on the first
   Deepwater mix; a single bed at one level will fail it.

## 6. The outside review's eight rules (round 3), measured where they could be

`render/film-laws.mjs` enforces them and `render/critic.mjs` blocks on them. Measured on the real B2 reel
(`docs/missions/proof/motion/reel.json`) and on the planner's tests — never on a Deepwater film, because none
has been made yet.

| § | Rule | Result on the artefact we have | Status |
|---|---|---|---|
| 1 | no still held over 5 s | reel: **3 beats over it** — 6.5 s (0:04.5), 6.5 s (0:27), 7 s (0:43); planner now cuts at 5 s | law enforced; film unmeasured |
| 2 | one template not twice in a row, ≤ 3 in 5 min, no run of dark cards | reel: templates alternate (map, route, counter, timeline are four forms); the 0:16–0:43 stretch is four full-frame designs in a row, which the new `cardRun` law blocks at three | partial: the reel's stretch is named, not yet re-cut |
| 3 | ≤ 7 words a card, ≥ 4.5 % type, ≥ 4.5:1 contrast | quote 4.2 → 4.6 em, compact 3.6/4.4 → 4.6, diagram label 4 → 5 units; house palette 15.5:1 (ink/night), 15.8:1 (paper) | primary lines pass; **secondary micro-type still under 4.5 em** (document dateline 2, byline 2.3, kicker 2.4, caption 2.4) — open |
| 4 | subject ≥ 40 % of the frame | the house gate already blocks under 85 % (`picture-taste.MIN_FILLED`) | met by a stricter gate |
| 5 | route map: start, end, route, one plain label each | reel: the route (M05) declares no label at either end — a real gap in its data | law enforced; reel unlabelled |
| 6 | reconstruction labelled, no "real footage" over a still | law + tests; no card in the reel makes the claim | enforced |
| 7 | real motion from the US federal archives | **not done**: needs the owner's YouTube key on `bank-build.yml` | blocked on a key |
| 8 | moving picture in the first second, hook 13 s, stake 33 s, no title before the hook | reel: opens on a picture with a chapter title over it; with no narration, hook and stake cannot be judged | opening law enforced; film unmeasured |

Still open, in order: **(a)** a Deepwater film, so the laws can be measured on it at all; **(b)** the secondary
micro-type floor (§3 above) — needs the Boss's call, not a silent threshold change; **(c)** the US-archive
motion pass (§7), which needs the owner's key; **(d)** re-cutting the B2 reel under the 5 s law (a render job,
needs Chromium and ffmpeg).
