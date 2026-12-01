# What Gemini measured by watching winning films [measured]

Written by `local/youtube-watch.mjs` (daily). Gemini watched **15** films (video input, public YouTube URLs). The platform uses these numbers as targets only from 20 films on (`engine/src/watch-measured.mjs`). These are the model's counts, not exact frame counts: use them as medians, not as law.

| Measure [measured] | Number |
|---|---|
| Films watched | 15 |
| Length, median | 30.9 min |
| Words per minute (25th / median / 75th) | 142 / 142 / 142.5 |
| Seconds per shot (25th / median / 75th) | 4.2 / 4.5 / 7.4 |
| First number spoken at, median | 15 s |
| First stake clear at, median | 51 s |
| Maps, diagrams, animation share (25th / median / 75th) | 28% / 45% / 60% |
| Share of footage: archive / on-screen text / talking heads / stock | 5% / 5% / 10% / 13% |
| Gap between chapter turns, median | 383 s |
| Gap between reveals, median | 419.5 s |
| First / last reveal at (share of the length) | 29% / 72% |

Targets in force: none yet (15 of 20 films)

## Per film

| Video id | Length | wpm | s/shot | First number | First stake | Graphics | Reveals |
|---|---|---|---|---|---|---|---|
| 1lCOgFPtaZ4 | 38 min | 142 | 4.1 | 16s | 204s | 85% | 3 |
| 3hYSnyVLmGE | 31 min | 140 | 4.5 | 8s | 18s | 85% | 2 |
| 7zR26e504uI | 52 min | 147 | 6.8 | 102s | 106s | 30% | 3 |
| aICaAEXDJQQ | 52 min | 142 | 4.1 | 111s | 137s | 55% | 3 |
| bY1E2IkvQ3k | 14 min | 142 | 12.4 | 1s | 17s | 53% | 2 |
| cZINeaDjisY | 14 min | 142 | 14.3 | 3s | 31s | 15% | 2 |
| d1TpqmQ0I7U | 40 min | 145 | 4.5 | 31s | 122s | 25% | 3 |
| DT6KJIARP9U | 20 min | 142 | 6.5 | 15s | 725s | 52% | 2 |
| eXXwN_TDdLU | 45 min | 173 | 4.2 | 3s | 51s | 25% | 3 |
| HRx_dZawN44 | 28 min | 143 | 9.4 | 7s | 11s | 35% | 3 |
| vqgTcb8DqfY | 37 min | 140 | 4.0 | 19s | 35s | 25% | 2 |
| wk6Qr6OO5Xo | 27 min | 142 | 4.5 | 35s | 51s | 45% | 3 |
| XcMy2QIYR34 | 42 min | 141 | 7.4 | 18s | 1s | 72% | 1 |
| ZOGf4LTB118 | 16 min | 143 | 4.1 | 11s | 112s | 65% | 1 |
| zRM2AnwNY20 | 29 min | 143 | 7.3 | 3s | 28s | 45% | 2 |
