# GAP vs the niche's films: Champlain Towers (runs 49092343416 and 49114327602, one film) [measured]

Everything below is read from the run's own files (`film.timeline.json`, `film.proof.md`, `film.sheet-C1.jpg`, `thumbnails.json`, judge log) and
from data we already hold. **What the data can and cannot compare:** per-film picture, motion, effects and hook numbers exist only for the 28 films
Gemini watched (all 1M+ views; medians in `YOUTUBE_WATCH_MEASURED.md`, `RETENTION_LONGFORM.md`, `FILM_RECIPE.md`) and the 17 first minutes
(hook records). The mid-tier films (100K-600K views) in the craft ledger carry only metadata: CERN upgrade (The B1M, 19.5 min, 13 chapters of 80 s,
cold open 74 s), "The Internet JUST Went Dark" (Infographics Show, 36 min, 10 chapters of 200 s), Denmark's gas grid (Rosie, 15.7 min, 9 chapters of 92 s),
two blancolirio films (16 min, no chapters). So the mid-tier comparison is length, chapters and title; every other row is against the winners' medians,
which is the stricter bar. Nothing here was watched frame by frame by a person except the contact sheet.

## The film in numbers
5.6 min (the owner's recording), 84 shots, 4.0 s a shot. 79 of 84 shots are cards, 65 of them plain text on black. 2-3 distinct pictures. 7% of the film moves.
Frame judge 1.2-1.3 of 10 (pictures 1.2, variety 4.5, textPages 0). `distinctPictures` 0.33 (target 0.9), `freezes` 5, `soundScore` 6.1-6.7 (target 8),
`wordsUnderPictures` 50% (80%), `repeatsWithin60` 3 (0). Release gates BLOCK: critic.still, critic.repeatWindow.

## The 10 lines, ranked (gap, then the EXISTING module that fixes it)

| # | Area | Champlain | Winners / mid-tier | Existing module that fixes it |
|---|---|---|---|---|
| 1 | Pictures (why "every picture looks the same") | 79 of 84 shots are cards, 124 of 135 planned shots found no picture, 2 distinct pictures; the one topic-bank picture (rubble) was added by hand as a swap. Cause not proven: every brain agent reports "no recorded answer" and the run's `media-C1.json` holds no queries, yet the code plan gives queries for all 54 scenes of the same words (reproduced) | winners: maps/diagrams/animation 45%, the rest archive and stock footage; text on screen 5% | `render/asset-rank/rerank.mjs` + `engine/src/footage-variety.mjs` + `engine/src/topic-banks.mjs` (a `champlain-towers` bank exists and was used once); `voice-film.mjs` `pictures()` |
| 2 | Text-card fallback | 65 of 84 shots are kinetic text cards ("no clip picked, a text card stands in", 6 shots + all unfound ones) | on-screen text 5% | `engine/src/shot-plan.mjs` (fallback), `engine/src/card-text.mjs`: cap the text-card share and prefer a bank or map picture |
| 3 | Motion | 7% of the film moves (needs 55%), 5 freezes, stills with motion 67% | median shot 4.5 s, cut or move every few seconds | `engine/src/motion.mjs`, `engine/src/pacing.mjs` (already BLOCKs the release: critic.still) |
| 4 | Thumbnail | "07 THE CAUSE" over a Helsinki construction photo (the wrong building), 1 of 3 variants (the set check fails: "1 thumbnails, need 3") | style is permanent (THUMBNAIL-STYLE.md); the subject must be the film's | `engine/src/thumb-hero.mjs`, `engine/src/thumb-variants.mjs`; the wrong building came from the picture search (#1) and the "07" from the topic slug (fixed here) |
| 5 | Title | the title card reads "07-champlain-towers-surfside"; the picture search used the slug as its second query | title 8 words, a name or a number | `cleanTopic` in `engine/src/upload-kit.mjs`: now applied at the source (`worker/voice-api.mjs`, `local/voice-film.mjs`); **fixed in this PR** |
| 6 | Mechanism animation | 4 diagrams drawn, but the preset is wrong: a dam "Uplift under the dam" card in a condo collapse; a Helsinki crane photo three times as "title" | winners show the real mechanism (punching shear is the NIST finding) | `render/graphics/pack-mechanism.mjs` (the topic pack's own mechanism preset), `engine/data/topic-packs/` (a Champlain pack with "punching shear" as the mechanism) |
| 7 | Sound | score 6.1-6.7 of 10, only synthesised effects (no FREESOUND_API_KEY on the runner), 17 impacts, 15 shakes, one generic music bed per 50-90 s | music under the voice in every winner (23 of 23) | `engine/src/sound-score.mjs`, `render/sound-kit.mjs` (needs the Freesound key secret), `render/music-kit.mjs` |
| 8 | Words under pictures | 50% of picture shots show a word they say (needs 80%), 5 sync offsets over 0.3 s | n/a (our own bar) | `engine/src/word-lower-thirds.mjs`, `engine/src/sync-snap.mjs` |
| 9 | Hook | opens on the owner's own teaser (two sentences from 280 s) as text cards (first number at 6 s, first stake early: both better than the winners' 14 s and 45 s); a cold open on a real picture is missing because there is none (#1) | cold open on the climax 41% of winners; first re-hook median 24.5 s | `engine/src/teaser-voice.mjs`, `engine/src/holding.mjs` (flash-forward needs a picture from #1) |
| 10 | Length and chapters | 5.6 min and no chapter list in the timeline | mid-tier 15.7-36 min, 9-13 chapters of 80-200 s | `engine/src/chapter-plan.mjs`, `engine/src/chapter-headings.mjs` (length is the owner's recording; chapters follow it) |

At par or better: shot length (4.0 s against 4.5 s), pattern breaks per minute (14.8), cold-open sound hit before the title, loudness (-14 LUFS, true peak ok), first number (6 s).

## Teaser and re-hook check on this film
The film opens on the teaser line as two text cards at 0-6 s, the line repeats at SC0032 (about 280 s). A re-hook (card, graphic or number) comes every 3-6 s,
so the 90 s rule holds trivially, but with text, not pictures. The teaser rule cannot show a climax picture because the film has none (#1).
The teaser cut worked: scenes SC0001 ("Four more were pulled from the rubble. One of them died shortly after arriving at the hospital.") are the owner's own two sentences from SC0032, cut to the front, then the film starts at about 6 s with the date line. Two weaknesses: the line is a stake line without the collapse itself, and it shows as text cards on black because no picture was found.

## What this PR fixes (gap 5, and part of 4 and 1)
A slug typed or derived as the topic is turned into the event's name once, at the source. Measured on this film's real words: the code picture plan's second query
changes from `"07-champlain-towers-surfside"` to `"Champlain Towers Surfside"`-based terms, the title card and the thumbnail words lose the "07".
Not fixed and not proven: why 124 of 135 shots found no picture (gap 1). The next run needs `brain-coverage.json`, `brain-calls.json` and `rank-C1.json` in the downloadable artifact to tell.
