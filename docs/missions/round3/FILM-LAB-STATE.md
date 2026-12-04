# FILM LAB state (BOSS 5 handoff, 4 Dec 2026)

The film lab's loop: film → download artifacts (`voice-<id>-film`, `voice-<id>`) → watch every frame (contact
sheet, 3 thumbnails, upload kit, Shorts, srt, delivery.md) → honest score vs the niche's best → fix the top
non-freebuff blocker → next film. Report to the owner in Bangla. Ready only at >= 8/10.

## Last 3 films watched frame by frame (all on 825a948 or earlier, before #218 #219 #220)
| run | voice | score | notes |
|---|---|---|---|
| 47316873219 | Deepwater Horizon | 3/10 | 59 distinct pictures / 265 shots, critic block, 31 freezes; local eyes rejected 28 of 223 |
| 47316881380 | Hyatt Regency walkway | 2/10 | 25 distinct / 130 shots, ~20 shots of Key Bridge 2024 footage + its title slates |
| 47291657798 | Deepwater (DW3) | 3/10 | 63 distinct / 264, Trump/flag/eagle frames, black cards, "R2 …" card text |

Running now on main (d24ac47+, with all fixes below): Hyatt **47362989695** (voice 477c6f27-0bd8-4891-8f16-e18a391d1363),
Deepwater **47362980975** (voice a6e71912-efa5-426f-9927-4aacdb9c629b). Watch these first.
Check in their logs: bank pictures in ranking (> 0 of the candidates), "another event" refusals, eyes line,
"Real CC0 sounds: N", minutes per stage.

## Top 5 blockers (file:line)
1. Repeats: few distinct pictures. `render/render-film.mjs:526` `holdOverCards` copies the nearest picture into
   every kinetic card (BIG-5 Part 2). Bank was absent from ranking until #219 (`render/asset-rank/rerank.mjs`).
2. Freezes and stop-start motion: `engine/src/motion.mjs:215` `easeExpr` inOut reaches zero speed at each cut;
   measured by freezedetect at `render/render-film.mjs:113` (BIG-5 Part 1).
3. Diagram / kinetic shots render as photos or black cards (BIG-5 Part 2); `render/fallback-card.mjs:17`.
4. Archive video clips start on their title slate (Key Bridge slates seen in Hyatt). No trim past the opening
   card yet; the clip start is chosen in `engine/src/film-media.mjs` (~line 290, clip use by film time). Mine to fix.
5. Thumbnails weak: `engine/src/packaging.mjs:272` `filmThumbWords` gave "600 PEOPLE" (narration says sixteen
   hundred: spelled-out numbers not read), "THAT PHRASE SOUNDS TECHNICAL". Picture behind the words is random.

## Fixed today (PRs, all merged with CI green + preview + production 200)
#200 bank build pool + deadline · #201 6-way picture search · #202 bank found by film topic · #203 stand-in card
text · #205 FLUX drawings off by default · #209 NOT_FOOTAGE (Trump/flags/eagle) + month-number false alarm ·
#210 boss keeps panel-leave scenes · #211 thumbnail words from narration · #218 real CC0 sounds (Freesound) ·
#219 bank inside rerank · #220 refuse footage of another event (`otherEventOf`).

## Still broken (freebuff's, in docs/missions/round3/BIG-5-CINEMATIC.md)
Part 1 smooth motion · Part 2 designed words/diagrams · Part 3 Boss (bossism + supervise) runs every voice film ·
Part 4 GitHub Models eyes answer "OK" (`worker/vision-pool.mjs:295`), 187 thumbs unfetched · Part 5 speed
(16-min voice ≤ 60 min). BIG-2/3 parts 2-4 also freebuff's. Do not start them.

## Keys / APIs
Working: Groq, SambaNova, YouTube, Smithsonian, Pixabay, Europeana, LoC. Not working: DVIDS (key not activated,
optional), Mistral 403 (tier), OpenRouter 404 (free model slug retired: code fix), Gemini daily quota spent,
Cerebras not set. Unverified: Pexels, Freesound (check "Real CC0 sounds" in the runs above), NARA.

## Banks
deepwater-horizon 400 · i-35w 284 · hyatt 219 · champlain 163 · Tacoma, Teton, Oroville, Boston molasses rebuilt.
Check Johnstown, Silver Bridge, St. Francis finished (bank-build.yml runs; `/api/banks/index.json`).

## Next 5 fixes, in order
1. Watch 47362989695 + 47362980975 frame by frame; score; confirm #219/#220/#218 worked.
2. Trim archive clips past their opening slate (detect a text card in the first seconds, start after it).
3. `filmThumbWords`: read spelled-out numbers ("sixteen hundred" → 1,600); put the best ranked bank picture behind.
4. OpenRouter: pick a live free model slug (code fix, free).
5. Review/merge freebuff's BIG-5 PRs as they land (Part 1 first), then re-run the 9 voices in docs/voices.

Rules: free only; PR + CI green + preview 200 (/, /studio/, /api/health) → merge → production check; never
force-push/reset/delete; delete nothing; landing look never changes without the owner.
