# What Gemini measured by watching winning films [measured]

Written by `local/youtube-watch.mjs` (daily). Gemini watched **28** films (video input, public YouTube URLs). The platform uses these numbers as targets only from 20 films on (`engine/src/watch-measured.mjs`). These are the model's counts, not exact frame counts: use them as medians, not as law.

| Measure [measured] | Number |
|---|---|
| Films watched | 28 |
| Length, median | 31.4 min |
| Words per minute (25th / median / 75th) | 139.8 / 142 / 142.5 |
| Seconds per shot (25th / median / 75th) | 4.1 / 4.5 / 6.8 |
| First number spoken at, median | 14 s |
| First stake clear at, median | 43.5 s |
| Maps, diagrams, animation share (25th / median / 75th) | 29% / 45% / 56% |
| Share of footage: archive / on-screen text / talking heads / stock | 8% / 5% / 0% / 18% |
| Gap between chapter turns, median | 262 s |
| Gap between reveals, median | 391 s |
| First / last reveal at (share of the length) | 25% / 71% |

Targets in force: ```{"shotSeconds":[4.1,6.8],"graphicsShare":[0.29,0.56],"hookBySeconds":14,"revealAt":[0.25,0.71]}```

## Per film

| Video id | Length | wpm | s/shot | First number | First stake | Graphics | Reveals |
|---|---|---|---|---|---|---|---|
| _bDXXWQxK38 | 51 min | 139 | 3.4 | 159s | 834s | 35% | 3 |
| _m6SEKNgxno | 22 min | 138 | 5.4 | 4s | 11s | 52% | 4 |
| 1lCOgFPtaZ4 | 38 min | 142 | 4.1 | 16s | 204s | 85% | 3 |
| 1zjcnnx7igc | 28 min | 133 | 5.4 | 1s | 8s | 58% | 4 |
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
| lapFQl6RezA | 32 min | 138 | 5.4 | 7s | 69s | 49% | 4 |
| NR5pWBy-6Fk | 43 min | 145 | 3.7 | 3s | 45s | 45% | 4 |
| SUdHzKRiBX8 | 25 min | 140 | 4.5 | 13s | 3s | 15% | 3 |
| vqgTcb8DqfY | 37 min | 140 | 4.0 | 19s | 35s | 25% | 2 |
| wk6Qr6OO5Xo | 27 min | 142 | 4.5 | 35s | 51s | 45% | 3 |
| XcMy2QIYR34 | 42 min | 141 | 7.4 | 18s | 1s | 72% | 1 |
| yqqaW8DCc-I | 33 min | 145 | 4.5 | 44s | 112s | 55% | 2 |
| ZOGf4LTB118 | 16 min | 143 | 4.1 | 11s | 112s | 65% | 1 |
| zRM2AnwNY20 | 29 min | 143 | 7.3 | 3s | 28s | 45% | 2 |


## Hook anatomy: the first 60 seconds [measured in 17 films]

Gemini watched only the first 75 s of each film, once (cached under research/youtube-hook/). Targets apply from 10 films on; they feed `engine/src/film-recipe.mjs`, the one recipe the planner and the judge share.

| On screen at | Most common [measured] | Share of films |
|---|---|---|
| 0-5 s | real-footage | 35% |
| 5-15 s | real-footage | 24% |
| 15-30 s | real-footage | 41% |
| 30-60 s | stock | 41% |

| Moment [measured] | Median |
|---|---|
| Opens on the film's own climax (cold open) | 41% of films |
| Picture cuts in the first 30 s (25th / median / 75th) | 3 / 6 / 6 |
| Music first heard | 1 s (in 94% of films) |
| First sound effect | 2 s (in 53% of films) |
| First map, diagram or animation | 28.5 s (in 35% of films) |
| First real footage | 0 s (in 88% of films) |
| The title's promise first paid | 9 s (in 88% of films) |
| First re-hook | 24.5 s (in 94% of films) |

Hook targets in force: ```{"windows":[{"id":"w0","from":0,"to":5,"visual":"real-footage","share":0.35},{"id":"w1","from":5,"to":15,"visual":"real-footage","share":0.24},{"id":"w2","from":15,"to":30,"visual":"real-footage","share":0.41},{"id":"w3","from":30,"to":60,"visual":"stock","share":0.41}],"cutsFirst30":{"lo":3,"median":6,"hi":6},"musicBySec":1,"sfxBySec":2,"realFootageBySec":0,"promisePaidBySec":9,"rehookBySec":25,"coldOpenClimaxShare":0.41}```

### The 5 best hooks (my ranking: opens on the climax, cuts fast, pays the title early, re-hooks inside the minute, music early)

| Video id | Score | Cold open on climax | Cuts in 30 s | Title paid at | Re-hook at | Music at | Opens with |
|---|---|---|---|---|---|---|---|
| ZOGf4LTB118 | 3.58 | yes | 3 | 0 s | 9 s | 1 s | The video opens with a shot of a collapsed apartment building. |
| SUdHzKRiBX8 | 3.23 | yes | 11 | - s | 11 s | 0 s | A close-up shot of a burnt and damaged military truck with smoke rising from it. |
| XcMy2QIYR34 | 3 | yes | 8 | 6 s | 48 s | 16 s | The date and timestamp appear on a black screen alongside an audio recording of a 999 call reporting a fire in Flat 16. |
| 1lCOgFPtaZ4 | 2.88 | no | 11 | 16 s | 16 s | 0 s | An F-35 jet on the runway with a pilot talking about the aircraft's incredible maneuverability. |
| cZINeaDjisY | 2.83 | yes | 6 | 23 s | 30 s | 17 s | The host speaks to the camera about a previous video on concrete. |
