# Film killers: one asset never stops a film (branch claude/r5-film-killers)

## Where one thing could stop the whole film, and what stands in now
| Stage | Failure | Before | Now |
|---|---|---|---|
| part | a shot's filters refused | film died (runs 51221128867, 51227907365) | plain picture or dark ground (`safe-encode.mjs`), `clipsFailed` |
| part | anything else in one shot (card, chart, camera move) | film died | card with its spoken words, else dark ground, `clipsFailed` |
| part | a transition cannot be made | film died | straight cut, `assetsDropped` |
| join | unreadable voice piece, music or effect file | film died | left out, `assetsDropped` |
| join | music/effects mix fails | film died | voice alone, `assetsDropped` |
| join | repair round fails or runs past the job's time | the finished film was lost | film as before that round, delivered as a draft |
| finish | own-models start or prep download fails after delivery | thumbnails, kit, subtitles skipped | carried on |

A full disk, no memory or a missing tool still stops. No gate or threshold changed.

## Where the join's time goes (run 51181647116, 72 min)
First join 18.5 min (music 0.5, mix and master 14, score and report 4.5). Repair round 1 (2 shots) 52 min:
plan 14, two parts 10 + 10.6, re-join 18. Two rounds do not fit in 120 minutes. The rounds now stop at minute 105,
and one that needs more than the time left (2.5 x first join) is not started, so a 23-minute film gets one round.

## Proof
`render/fault-injection.test.mjs` (broken picture, clip, backdrop, chart, voice, music, effect, missing clip) and
`render/repair-rounds.test.mjs` (the workflow's own script with a stand-in `node`).

## Unproven / left
- Not run on GitHub: no film was started.
- Transition and mix fallbacks are not fault-injected.
- Not audited for the same kind: the plan stage in `local/voice-film.mjs`. Thumbnails and Shorts already cannot fail a film.
- The join itself is still slow (14-min plan, 18-min re-join).
