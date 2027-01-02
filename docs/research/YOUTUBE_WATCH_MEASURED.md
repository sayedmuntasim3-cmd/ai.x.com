# What Gemini measured by watching winning films [measured]

Written by `local/youtube-watch.mjs` (daily). Gemini watched **70** films (video input, public YouTube URLs). The platform uses these numbers as targets only from 20 films on (`engine/src/watch-measured.mjs`). These are the model's counts, not exact frame counts: use them as medians, not as law.

| Measure [measured] | Number |
|---|---|
| Films watched | 70 |
| Length, median | 31.4 min |
| Words per minute (25th / median / 75th) | 140 / 142 / 145 |
| Seconds per shot (25th / median / 75th) | 4.1 / 4.5 / 5.3 |
| First number spoken at, median | 10.5 s |
| First stake clear at, median | 39 s |
| Maps, diagrams, animation share (25th / median / 75th) | 35% / 45% / 55% |
| Share of footage: archive / on-screen text / talking heads / stock | 8% / 5% / 0% / 20% |
| Gap between chapter turns, median | 281 s |
| Gap between reveals, median | 376 s |
| First / last reveal at (share of the length) | 24% / 73% |

Targets in force: ```{"shotSeconds":[4.1,5.3],"graphicsShare":[0.35,0.55],"hookBySeconds":11,"revealAt":[0.24,0.73]}```

## Per film

| Video id | Length | wpm | s/shot | First number | First stake | Graphics | Reveals |
|---|---|---|---|---|---|---|---|
| _bDXXWQxK38 | 51 min | 139 | 3.4 | 159s | 834s | 35% | 3 |
| _FFNz2q7F88 | 27 min | 145 | 4.1 | 32s | 38s | 22% | 3 |
| _m6SEKNgxno | 22 min | 138 | 5.4 | 4s | 11s | 52% | 4 |
| -PL32ea0MqM | 39 min | 145 | 4.1 | 6s | 1374s | 45% | 2 |
| 0k9wIsKKgqo | 25 min | 142 | 6.8 | 34s | 339s | 40% | 3 |
| 1lCOgFPtaZ4 | 38 min | 142 | 4.1 | 16s | 204s | 85% | 3 |
| 1zjcnnx7igc | 28 min | 133 | 5.4 | 1s | 8s | 58% | 4 |
| 3hYSnyVLmGE | 31 min | 140 | 4.5 | 8s | 18s | 85% | 2 |
| 4BmRrbxQCos | 40 min | 140 | 4.5 | 1s | 29s | 58% | 2 |
| 4Tq6jSwGzHk | 41 min | 139 | 6.8 | 15s | 42s | 45% | 2 |
| 59A8-rKRs-0 | 46 min | 142 | 6.8 | 7s | 25s | 42% | 3 |
| 6B96xetwrqI | 34 min | 145 | 4.1 | 11s | 122s | 45% | 3 |
| 6LcGrLnzYuU | 25 min | 149 | 4.1 | 1s | 42s | 35% | 3 |
| 7OpM_zKGE4o | 30 min | 139 | 10.0 | 17s | 146s | 65% | 2 |
| 7zR26e504uI | 52 min | 147 | 6.8 | 102s | 106s | 30% | 3 |
| aICaAEXDJQQ | 52 min | 142 | 4.1 | 111s | 137s | 55% | 3 |
| b_EoZzE7KJ0 | 36 min | 145 | 3.4 | 15s | 39s | 35% | 3 |
| BKm45Az02YE | 29 min | 140 | 4.1 | 5s | 35s | 45% | 5 |
| bY1E2IkvQ3k | 14 min | 142 | 12.4 | 1s | 17s | 53% | 2 |
| BzK0ydOF0oU | 25 min | 142 | 4.1 | 4s | 36s | 42% | 3 |
| cZINeaDjisY | 14 min | 142 | 14.3 | 3s | 31s | 15% | 2 |
| d1TpqmQ0I7U | 40 min | 145 | 4.5 | 31s | 122s | 25% | 3 |
| Dsk0aIRrHb4 | 28 min | 142 | 3.7 | 3s | 7s | 65% | 2 |
| DT6KJIARP9U | 20 min | 142 | 6.5 | 15s | 725s | 52% | 2 |
| Dtocpvv88gQ | 16 min | 135 | 5.5 | 1s | 15s | 25% | 5 |
| EhhOin2p5Qs | 68 min | 140 | 4.0 | 10s | 39s | 65% | 4 |
| elfCDnMx3Ug | 19 min | 142 | 4.8 | 17s | 66s | 22% | 4 |
| EVwlTsa9oMM | 44 min | 142 | 4.5 | 1s | 29s | 55% | 3 |
| eXXwN_TDdLU | 45 min | 173 | 4.2 | 3s | 51s | 25% | 3 |
| FPIGu0anfAE | 18 min | 148 | 4.1 | 1s | 28s | 35% | 4 |
| fvVeslmt1-E | 35 min | 110 | 4.5 | 32s | 35s | 5% | 3 |
| g-gGeAe-PJA | 24 min | 144 | 4.1 | 51s | 12s | 44% | 3 |
| Gb4UBK53sGQ | 44 min | 142 | 4.8 | 2s | 178s | 38% | 3 |
| geIhl_VE0IA | 19 min | 145 | 4.5 | 9s | 30s | 85% | 3 |
| gF9kkB0UWYQ | 33 min | 142 | 3.9 | 1s | 42s | 28% | 2 |
| GIGlQBx4tys | 32 min | 138 | 4.5 | 9s | 10s | 55% | 4 |
| hid7EJkwDNk | 21 min | 178 | 4.5 | 10s | 248s | 35% | 2 |
| hnrpXxbVhME | 44 min | 139 | 3.7 | 14s | 121s | 45% | 3 |
| HRx_dZawN44 | 28 min | 143 | 9.4 | 7s | 11s | 35% | 3 |
| IC32zBGdJok | 33 min | 161 | 4.1 | 3s | 8s | 35% | 3 |
| INIpzE20d3Y | 50 min | 142 | 5.7 | 1s | 242s | 55% | 3 |
| ivLX9o6Ayl8 | 46 min | 145 | 3.8 | 8s | 8s | 82% | 3 |
| IwqTN5fhMR8 | 30 min | 142 | 6.8 | 5s | 1475s | 50% | 1 |
| jiWtrVL4tmA | 35 min | 141 | 4.1 | 38s | 19s | 81% | 2 |
| lapFQl6RezA | 32 min | 138 | 5.4 | 7s | 69s | 49% | 4 |
| lkikVAcRjNk | 27 min | 140 | 4.5 | 18s | 16s | 45% | 2 |
| LklUVkMPl8g | 27 min | 142 | 4.1 | 22s | 49s | 35% | 4 |
| MMLgJlJX0Rk | 36 min | 150 | 4.5 | 1s | 102s | 55% | 3 |
| NlYXqRG7lus | 30 min | 143 | 4.5 | 113s | 5s | 55% | 4 |
| NR5pWBy-6Fk | 43 min | 145 | 3.7 | 3s | 45s | 45% | 4 |
| nyG8XAmtYeQ | 22 min | 154 | 4.9 | 41s | 2s | 35% | 2 |
| obcya0ze6Zo | 29 min | 147 | 4.5 | 30s | 19s | 40% | 4 |
| OpEB6hCpIGM | 23 min | 145 | 4.5 | 60s | 55s | 40% | 3 |
| pOZhPz92Dic | 33 min | 142 | 4.1 | 13s | 232s | 53% | 3 |
| R2tgByRCLzM | 49 min | 138 | 3.7 | 1s | 10s | 8% | 2 |
| RVxgyz_avQM | 30 min | 140 | 4.1 | 20s | 10s | 65% | 2 |
| S4L_0CDsd1I | 29 min | 140 | 4.5 | 7s | 45s | 35% | 4 |
| Sf6H8kSunRA | 30 min | 147 | 4.1 | 12s | 51s | 45% | 2 |
| SIif11QOsRI | 33 min | 140 | 4.1 | 13s | 178s | 45% | 2 |
| SUdHzKRiBX8 | 25 min | 140 | 4.5 | 13s | 3s | 15% | 3 |
| UcBc0l7IrZU | 47 min | 147 | 3.7 | 22s | 31s | 45% | 4 |
| vqgTcb8DqfY | 37 min | 140 | 4.0 | 19s | 35s | 25% | 2 |
| W4EMf_MTXVc | 32 min | 142 | 8.1 | 1s | 523s | 54% | 3 |
| wk6Qr6OO5Xo | 27 min | 142 | 4.5 | 35s | 51s | 45% | 3 |
| XcMy2QIYR34 | 42 min | 141 | 7.4 | 18s | 1s | 72% | 1 |
| yqqaW8DCc-I | 33 min | 145 | 4.5 | 44s | 112s | 55% | 2 |
| yrc632oilWo | 70 min | 147 | 3.7 | 41s | 58s | 45% | 4 |
| yVOnHWnLSeU | 28 min | 142 | 4.5 | 8s | 15s | 45% | 1 |
| ZOGf4LTB118 | 16 min | 143 | 4.1 | 11s | 112s | 65% | 1 |
| zRM2AnwNY20 | 29 min | 143 | 7.3 | 3s | 28s | 45% | 2 |


## Hook anatomy: the first 60 seconds [measured in 67 films]

Gemini watched only the first 75 s of each film, once (cached under research/youtube-hook/). Targets apply from 10 films on; they feed `engine/src/film-recipe.mjs`, the one recipe the planner and the judge share.

| On screen at | Most common [measured] | Share of films |
|---|---|---|
| 0-5 s | real-footage | 34% |
| 5-15 s | real-footage | 33% |
| 15-30 s | real-footage | 45% |
| 30-60 s | real-footage | 45% |

| Moment [measured] | Median |
|---|---|
| Opens on the film's own climax (cold open) | 30% of films |
| Picture cuts in the first 30 s (25th / median / 75th) | 5 / 6 / 7 |
| Music first heard | 1 s (in 96% of films) |
| First sound effect | 1 s (in 54% of films) |
| First map, diagram or animation | 25 s (in 34% of films) |
| First real footage | 7 s (in 87% of films) |
| The title's promise first paid | 12 s (in 91% of films) |
| First re-hook | 32 s (in 99% of films) |

Hook targets in force: ```{"windows":[{"id":"w0","from":0,"to":5,"visual":"real-footage","share":0.34},{"id":"w1","from":5,"to":15,"visual":"real-footage","share":0.33},{"id":"w2","from":15,"to":30,"visual":"real-footage","share":0.45},{"id":"w3","from":30,"to":60,"visual":"real-footage","share":0.45}],"cutsFirst30":{"lo":5,"median":6,"hi":7},"musicBySec":1,"sfxBySec":1,"realFootageBySec":7,"promisePaidBySec":12,"rehookBySec":32,"coldOpenClimaxShare":0.3}```

### The 5 best hooks (my ranking: opens on the climax, cuts fast, pays the title early, re-hooks inside the minute, music early)

| Video id | Score | Cold open on climax | Cuts in 30 s | Title paid at | Re-hook at | Music at | Opens with |
|---|---|---|---|---|---|---|---|
| BzK0ydOF0oU | 4.2 | yes | 12 | 0 s | 18 s | 0 s | The film opens with footage of a nuclear fusion reactor in operation. |
| RVxgyz_avQM | 3.85 | yes | 8 | 1 s | 17 s | 1 s | A rocket engine test stands firing with powerful exhaust flames. |
| _m6SEKNgxno | 3.82 | yes | 11 | 21 s | 15 s | 0 s | A cinematic shot of a crashed airplane in a field at sunrise. |
| lkikVAcRjNk | 3.7 | yes | 11 | 22 s | 21 s | 0 s | A man in a hospital bed with an oxygen tube is shown with the text 'decomposed' and 'alive'. |
| Dsk0aIRrHb4 | 3.68 | yes | 6 | 1 s | 17 s | 1 s | A rocket falling through the sky with orange smoke. |
