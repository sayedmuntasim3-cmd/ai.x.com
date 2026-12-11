# Why viewers stay through a 20-40 minute documentary, and what our voiceover film does about it (W16)

Everything marked [measured] was counted from the stored Gemini watches of the winners (`GET /api/youtube-watch?all=1`: 28 films,
23 of them 20 min or longer, median length 35.4 min) and the hook records (17 first minutes, `?hooks=all`). The counts are the
model's, so read them as medians, not law. Anything not in that data is marked **not measured**.

## What the winners do [measured], per minute of a 20+ min film (25th / median / 75th)

| Lever | Number |
|---|---|
| Picture changes (shots per minute) | 9.0 / 13.3 / 14.5 (a shot every 4.1 / 4.5 / 6.7 s) |
| Maps, diagrams, animation share of the film | 32% / 45% / 56% |
| Chapter turns per minute | 0.11 / 0.13 / 0.17 |
| Reveals per minute | 0.06 / 0.07 / 0.10 |
| Turns and reveals together per minute | 0.17 / 0.21 / 0.24 (a median gap of 211 s; the longest stretch with neither is a median 603 s) |
| First chapter turn at | 124 / 145 / 212 s |
| First reveal at | 349 / 521 / 880 s |
| Reveals by fifth of the film | 9% / 31% / 23% / 28% / 9% (the middle three fifths carry 82%) |
| Chapter turns by fifth | 30% / 20% / 18% / 22% / 11% (front-loaded) |
| First stake clear at | 23 / 45 / 117 s |
| Music | under the voice in every film (23 of 23 long films describe it as low or under) |
| Ending names a lesson / what changed | 35% of films; 48% point to the channel, a like or the next video; 4% end on a question |

## The first minute [measured, 17 hooks]

| Moment | Median |
|---|---|
| Opens on the film's own climax (cold open) | 41% of films (so 59% open on real footage, a presenter or a graphic) |
| Picture cuts in the first 30 s | 6 (Gemini's count; our house floor of 10-12 is stricter than the winners) |
| Music first heard / first sound effect | 1 s / 2 s |
| The title's promise first paid | 9 s |
| First re-hook (a question, twist or open loop) | 24.5 s, found in 94% of films |
| First map, diagram or animation | 28.5 s |

## Not measured (and how we would)

Open loops and when they pay off, the "how it failed" value moment per chapter, a takeaway card and the end-screen space are not
fields of the stored watch records. Adding them is one more Gemini question per film on the same 15-a-day budget; it was not done
here, so our rules for them follow the owner's targets (below), not a winners' number.

## Reading of the data (my opinion, from the numbers)

1. Winners do not hold a viewer with chapters: a turn or reveal comes every ~3.5 minutes. They hold with a picture change every 4.5 s,
   a graphic in nearly half the film, and a first re-hook inside 25 s. The long-film levers are the small, frequent ones.
2. The middle of the film carries the reveals (82% between 20% and 80% of the length). The first reveal is not early (median 8.7 min):
   what keeps people before it is the stake (45 s) and the visible mechanism, not the answer.
3. The owner asked for a re-hook at least every 60-90 s: that is stricter than the winners' turn gap and is met with cards and graphics
   that are already part of the film, not with new cuts.

## What the voiceover film now does (the words stay the owner's; every lever is a picture, the edit, sound, text or structure)

All in the existing holding rules (`engine/src/holding.mjs`, run by `local/voice-film.mjs`) and the existing retention planner
(`engine/src/retention-planner.mjs`); no second planner.

| Lever | Rule | Limit |
|---|---|---|
| Cold-open teaser (voice) | `engine/src/teaser-voice.mjs` + `teaserRecording()` in `local/voice-film.mjs` (narration only; `--teaser off` turns it off). The owner's strongest whole sentence(s), 5-10 s, found at least 60 s in and 90 s before the end (drama words, numbers, a sentence that stands alone), is cut from the recording the film uses, laid in front of it with a 0.9 s pause, and the word list moves with it by one constant, so captions, chapters, music cues and moments stay true. The planner sees one more first scene (the same sentence), so the picture search finds the strongest climax pictures for it and the title comes after it. Nothing is written or synthesised. Checked with ffmpeg: new length = old length + teaser + pause to the millisecond, and the pause is silent. | 5-10 s |
| Re-hook at least every 90 s | rule 9: a stretch with no chapter card, graphic, loop marker or question gets the owner's own strongest sentence on screen, verbatim | 90 s |
| Chapter cards at real turns | rule 5 (existing): the upload kit's chapters; chapter headings follow `chapter-headings.mjs` | by chapter |
| "How it failed" per chapter | rule 11: reported (chapters with no diagram, timeline or mechanism animation) and sent to the Boss round; never drawn from nothing | 1 per chapter |
| Takeaway and end-screen space | rule 10: the owner's closing sentence is a word card before the end-screen area; rules 6 and 3 no longer put cards into the last 20 s | 20 s clear |
| Open loops and value moments | `longformReport` derives them from the narration only: loops (question or promise and the scene that answers it) and sentences that explain ("because", "that means", "the answer"), per minute. Unpaid loops go to the Boss round as advice. | advice |
| Gate | `film.retention.json` gets a `longform` block (score, re-hooks per minute, longest stretch, chapter rhythm, mechanism coverage). Only a stretch over TWICE the limit (180 s without a re-hook) stops the film; the rest is advice. No existing gate was loosened. | 180 s |

## Before to after (measured by `longformReport`, engine/test/retention-longform.test.mjs)

| Plan | Re-hooks per minute | Longest stretch with none | Longform score | Gate |
|---|---|---|---|---|
| 10-minute plain film (60 equal pictures, no cards) | 0.1 -> 2.6 | 400 s -> 30 s | 10 -> 65 | stopped -> passes |
| Hyatt voice film (fixture of run 47621529965, scenes rebuilt from its captions, 4 evenly spaced chapters) | 3.2 -> 4.1 | 41.4 s -> 28.5 s | 80 -> 80 | passes -> passes |

Hyatt already met the 90 s limit; its before and after score is the same because the end-screen area stays clear (the first rule
version had put a card there and dropped it to 70). Its teaser stays missing (the first scene reports the collapse) and one of
its four chapters has no how-it-failed picture; both are reported, not invented. These are plan measurements: no Hyatt film was
re-rendered, so nothing here says the finished film holds viewers longer. No view counts are promised.

## Teaser voice and loops, before to after (Hyatt fixture, words rebuilt from its captions by even spacing; a plan, not a render)

| | Before | After |
|---|---|---|
| Film opens on the owner's own line | no (opens on the date line) | yes: "In the end, 114 people died and 216 were injured." (5.2 s, cut from 280.3 s: stake and number, the best line at least 60 s in and 90 s before the end); the film itself starts at 6.1 s |
| Open loops in the narration | 3 opened, 1 paid by the heuristic (the words do not answer the other two in the same wording) | unchanged: the rule only measures, it does not write |

Ranking: stake first (deaths, collapse, failure verbs), then a number, then drama words; a window that holds the voice coach's strongest line (engine/src/voice-coach.mjs, its scorer is reused, not copied) gets a bonus. A teaser is a flash-FORWARD: the line must lie at least 60 s into the recording and end 90 s before its end, so it is never heard twice within a minute. For Hyatt the coach's own strongest line sits at 12.6 s, so it is not used; the best later stake line is. Other strong later lines: "The nut slipped through the gap ... and then that failed too" (245 s, the failure moment).
The picture side (the strongest climax pictures for that first scene) is the normal picture search on the new first scene and was not run here.
