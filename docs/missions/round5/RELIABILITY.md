# R5 RELIABILITY (branch `claude/r5-reliability`)

## Done
1. **Dead GitHub token.** `/api/health` now asks GitHub (`worker/github-token.mjs`, cached; `github: false`,
   `githubToken: ok|bad|no-permission|unknown|missing`). The film says in en + bn what happened, that the recording is
   safe, and the one thing to do. The film doctor never starts such a film; the owner's one tap ("Try again" in
   My films) does. A retry with a dead token is refused before the old film or kit is dropped.
2. **Failure causes** (GET /api/voice, 23 Dec: 96 recordings, 59 failed; the list holds at most 100):

| cause | n | dates | state |
|---|---|---|---|
| daily film's script (free brain day used up, story critic) | 30 | 27 Nov – 16 Dec | platform's own daily films, not the owner's uploads; code fallbacks since 19 Dec; none since 16 Dec (unproven) |
| resumed run read teaser words ("scenes end at") | 11 | 20 Nov – 12 Dec | fixed earlier (`withoutTeaser`) |
| `design-gap` stops a brain-planned film | 4 | 29 Nov – 14 Dec | **not fixed**: a plan finding still stops the film; none since 14 Dec |
| re-make: saved words on another cut | 3 | 13 – 14 Dec | fixed earlier (`inferTeaser`) |
| watchdog cancelled a long render | 3 | 15 – 17 Dec | fixed earlier (02e59928) |
| brains out, film still failed | 3 | 14 – 16 Dec | fixed earlier (7959f4b1) |
| re-make join asked for a dropped film (404) | 1 | 18 Dec | fixed earlier (retry drops swaps) |
| draft could not reach 8/10 | 1 | 12 Dec | now delivered as a draft |
| daily narrate log tail | 1 | 28 Nov | cause not readable; no repeat |
| **GitHub token expired** | 2 | 19, 23 Dec | **live: the owner renews the token** |

3. **Clip window picker.** Run 51181647116: 105 clips, every one "No module named open_clip". Measured here
   (4 cores, 60 s 720p clip): about 18 s a clip, 26 s the first; model 578 MB; venv 841 MB. So a part spends
   about 2 min on average, and 4 min at most (`BEST_WINDOW_BUDGET_SECONDS` 240), plus the install. Parts now install
   torch CPU + OpenCLIP (cached; a failed install only warns). Without it one log line, not 105.

## Proof
`node --test worker/voice-api.test.mjs render/clip-probe.test.mjs`; a real `windowPicker` run with and without
open_clip.

## Unproven
The install step on a GitHub runner; whether the picked windows make a better film; the health probe on the live
Worker (GitHub's answer to a read does not prove the Actions write permission). A part redrawn by the autofix round
on the join machine has no open_clip and keeps the old in-point. `narrate-text` (Text → Voice) still shows GitHub's
raw answer for a dead token.

## Next
Owner renews `GITHUB_TOKEN`, then taps Try again on the two recordings.
