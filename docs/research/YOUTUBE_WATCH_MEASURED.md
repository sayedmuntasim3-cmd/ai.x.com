# What Gemini measured by watching winning films [measured]

Written by `local/youtube-watch.mjs` (daily). Gemini watched **23** films (video input, public YouTube URLs). The platform uses these numbers as targets only from 20 films on (`engine/src/watch-measured.mjs`). These are the model's counts, not exact frame counts: use them as medians, not as law.

| Measure [measured] | Number |
|---|---|
| Films watched | 23 |
| Length, median | 35.4 min |
| Words per minute (25th / median / 75th) | 140 / 142 / 142.5 |
| Seconds per shot (25th / median / 75th) | 4.1 / 4.5 / 7.1 |
| First number spoken at, median | 15 s |
| First stake clear at, median | 45 s |
| Maps, diagrams, animation share (25th / median / 75th) | 28% / 45% / 60% |
| Share of footage: archive / on-screen text / talking heads / stock | 5% / 5% / 10% / 15% |
| Gap between chapter turns, median | 316 s |
| Gap between reveals, median | 396.5 s |
| First / last reveal at (share of the length) | 26% / 70% |

Targets in force: ```{"shotSeconds":[4.1,7.1],"graphicsShare":[0.28,0.6],"hookBySeconds":15,"revealAt":[0.26,0.7]}```

## Per film

| Video id | Length | wpm | s/shot | First number | First stake | Graphics | Reveals |
|---|---|---|---|---|---|---|---|
| _bDXXWQxK38 | 51 min | 139 | 3.4 | 159s | 834s | 35% | 3 |
| 1lCOgFPtaZ4 | 38 min | 142 | 4.1 | 16s | 204s | 85% | 3 |
| 3hYSnyVLmGE | 31 min | 140 | 4.5 | 8s | 18s | 85% | 2 |
| 4Tq6jSwGzHk | 41 min | 139 | 6.8 | 15s | 42s | 45% | 2 |
| 7OpM_zKGE4o | 30 min | 139 | 10.0 | 17s | 146s | 65% | 2 |
| 7zR26e504uI | 52 min | 147 | 6.8 | 102s | 106s | 30% | 3 |
| aICaAEXDJQQ | 52 min | 142 | 4.1 | 111s | 137s | 55% | 3 |
| bY1E2IkvQ3k | 14 min | 142 | 12.4 | 1s | 17s | 53% | 2 |
| cZINeaDjisY | 14 min | 142 | 14.3 | 3s | 31s | 15% | 2 |
| d1TpqmQ0I7U | 40 min | 145 | 4.5 | 31s | 122s | 25% | 3 |
| DT6KJIARP9U | 20 min | 142 | 6.5 | 15s | 725s | 52% | 2 |
| EhhOin2p5Qs | 68 min | 140 | 4.0 | 10s | 39s | 65% | 4 |
| elfCDnMx3Ug | 19 min | 142 | 4.8 | 17s | 66s | 22% | 4 |
| eXXwN_TDdLU | 45 min | 173 | 4.2 | 3s | 51s | 25% | 3 |
| FPIGu0anfAE | 18 min | 148 | 4.1 | 1s | 28s | 35% | 4 |
| fvVeslmt1-E | 35 min | 110 | 4.5 | 32s | 35s | 5% | 3 |
| HRx_dZawN44 | 28 min | 143 | 9.4 | 7s | 11s | 35% | 3 |
| NR5pWBy-6Fk | 43 min | 145 | 3.7 | 3s | 45s | 45% | 4 |
| vqgTcb8DqfY | 37 min | 140 | 4.0 | 19s | 35s | 25% | 2 |
| wk6Qr6OO5Xo | 27 min | 142 | 4.5 | 35s | 51s | 45% | 3 |
| XcMy2QIYR34 | 42 min | 141 | 7.4 | 18s | 1s | 72% | 1 |
| ZOGf4LTB118 | 16 min | 143 | 4.1 | 11s | 112s | 65% | 1 |
| zRM2AnwNY20 | 29 min | 143 | 7.3 | 3s | 28s | 45% | 2 |
