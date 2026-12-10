# The one winning recipe (W16)

Planner and judge read the same numbers from `engine/src/film-recipe.mjs` (`filmRecipe()`), which reads
`engine/src/watch-measured.mjs` (written daily by `local/youtube-watch.mjs`). Nobody keeps a private copy.

| Who reads it | What |
|---|---|
| `film-judge.mjs` `referenceTargets()` | shot length, graphics share, first number, first stake, chapter gap, reveal positions |
| `pacing.mjs` `ceilingsFor()` | first-30-s shot ceiling (from the measured cuts in the first 30 s; can only tighten the house 3.2 s) |
| `attention.mjs` `attentionRules()` | number-by second, first-30-s picture-change gap |
| `local/voice-film.mjs` | `recipe-deviations.json` per film + Boss-round findings (`recipe.deviation`, advisory) |
| studio (Voiceover tab) | the recipe table, en + bn, each number tagged measured or house floor |

Hook anatomy (first 60 s): `youtube-watch` asks Gemini once per film about the first 75 s (`videoMetadata` clip, stored at
`research/youtube-hook/<id>.json`, never asked twice, same 15-requests-a-day budget; films already watched are hooked first).
Hook numbers become targets from 10 films on; before that the recipe says `house floor`.
Medians and the 5 best hooks are written to `docs/research/YOUTUBE_WATCH_MEASURED.md` by the daily run.
