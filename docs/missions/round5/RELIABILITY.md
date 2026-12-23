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
| `design-gap` stops a brain-planned film | 4 | 29 Nov – 14 Dec | fixed here: a quality note in en + bn, the film is made (release gate unchanged) |
| re-make: saved words on another cut | 3 | 13 – 14 Dec | fixed earlier (`inferTeaser`) |
| watchdog cancelled a long render | 3 | 15 – 17 Dec | fixed earlier (02e59928) |
| brains out, film still failed | 3 | 14 – 16 Dec | fixed earlier (7959f4b1) |
| re-make join asked for a dropped film (404) | 1 | 18 Dec | fixed earlier (retry drops swaps) |
| draft could not reach 8/10 | 1 | 12 Dec | now delivered as a draft |
| daily narrate log tail | 1 | 28 Nov | cause not readable; no repeat |
| **GitHub token expired** | 2 | 19, 23 Dec | **live: the owner renews the token** |

3. **Clip window picker**: split out to `claude/r5-clip-picker` (PR #603).
4. **Text → Voice** with a dead token shows the same plain en + bn words.

## Proof
`node --test worker/voice-api.test.mjs worker/tts-api.test.mjs local/voice-film.test.mjs`.

## Unproven
The token probe on the live Worker (a read cannot prove the Actions write permission). A real film with a design gap
has not been run after the fix.

## Next
Owner renews `GITHUB_TOKEN`, then taps Try again on the two recordings.
