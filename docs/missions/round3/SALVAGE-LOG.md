# Salvage log (4 Dec 2026)

Owner's order: work that was written and never landed must not be written twice.
Checked: 8 closed/open unmerged PRs, 34 remote branches with commits not on main, and the failed Actions runs of the last 3 days.
Method: `git diff origin/main...<branch>` tested with `git apply -R` (already on main?), then a grep of main for the feature.

## Brought in

| Source | Decision | PR |
|---|---|---|
| `freebuff/big4-script-coach` (BIG-4 part 1: script coach, 10 worked examples, studio panel, Worker route) | VALUABLE for voice (marks the draft before he records). Cherry-picked clean, `npm run sync`, 16 tests pass | #214 |
| `claude/test-film-3min` (render-film change only: limiter when loudness is on target but true peak is above -1 dBTP; its mp4 and contact sheet are proof artefacts, not ported) | VALUABLE (every film's master) | #213 |
| Failed run: Bank st-francis-dam (4 Dec): one `ECONNRESET` on upload lost a 30-minute harvest | FIXED: `putFile` retries resets, 408, 429 and 5xx (4 tries), never a 4xx refusal; test added | #213 |

## Already on main in another form (nothing to port)

| Source | Where it is on main |
|---|---|
| #143 / `b2-motion-reel` / `freebuff/b08e2ab…` (motion proof reel) | `render/motion-reel.mjs`, merged as #145 |
| #116 / `freebuff/voice-designed-moments` | `engine/src/voice-moments.mjs` |
| #118 / `freebuff/voice-upload-page` | resumable upload in `src/voice-film.tsx` (`PENDING_STORE`), `public/studio/voice-upload.js` |
| `freebuff/p1-proof-loop` | `engine/src/federal-archive.mjs`, #159 |
| `zupona/gemini-watch-data`, `idea-film-pass2`, `first-video-plan`, `b2-log`, `p2-speed`, `p2-log`, `p3-log`, `p3-agents-at-work` | `watch-measured.mjs`, `daily-script.mjs` rest log, `script-agents.mjs` (audience-first-minute) |
| `zupona/audience-and-beats` | `audienceFromRetention` in `craft-memory.mjs`, `holdCaptions` in `timeline.mjs`, critic edge guard |
| `ci-bisect-engine`, `ci-bisect-worker` (temporary bisects of PR #68) | `archiveKeys`, `NO_STORE_SOURCES` in `open-archives.mjs`; never meant to merge |
| `freebuff/q4-quran-no-surah` | #138 |
| `claude/m2-shot-plan` | one log line; PR #49 is merged |

## Refused or left open

| Source | Why |
|---|---|
| #4 `ccr-c21902ce-p7sii2`, #6 `ccr-3f6f211f-agtnzh` | owner's order: open, untouched (each sets another Worker entry). #4's archives are ported by `claude/more-archives` |
| `ccr-00e313f2`, `ccr-2867bb13`, `ccr-5d51ed58`, `ccr-d2a6b2aa`, `ccr-cd4452ea`, `ccr-cb190ece`, `ccr-c97a0fe4`, `ccr-48feac19`, `claude/studio-first-screen`, `freebuff/6053529…` | no merge base with main: the earlier build the owner told us to forget (2 Dec). Never restored, never compared |
| #95 `feature/quran-film-typography-look` | Quran-only, skipped by rule; stays open |
| #137 `zupona/round3-log-39` | a 28 Nov log of work already on main; stays open |
| #31 `claude/zupona-studio-audit-stabilization-wrtgn1` | Groq chapter QA on the older build; Groq is now the Worker's brain |

## Failed runs of the last 3 days

| Run | Cause | Action |
|---|---|---|
| Daily film hyatt-regency-walkway (3 Dec) | Gemini free day limit (20/day), Groq busy: a limit, not a bug | none |
| Voiceover film cc9c19a4 (3 Dec) | plan check `shots-unplanned` on SC0097 | already fixed on main by 6e06052 (14:54 the same day) |
| Engine checks on `claude/offtopic-stock`, `freebuff/mech-animations` | work in flight | left to their owners |
| Bank st-francis-dam (4 Dec) | upload `ECONNRESET` | fixed in #213 |

## Unused modules (4 Dec, owner: "keep what helps, drop what harms")

Nine modules written on 2 Dec were imported by nothing. Read in full, each against its live twin.

| Module | Decision |
|---|---|
| `jit-context` | WIRED: `local/voice-film.mjs` reports how many designed cards land while the voice names them (never stops a film). Improved: a card is on time anywhere inside the scene that names it, not only in its first seconds. |
| `progress-motif` | WIRED as a report (`voice.motif`): the recurring quantity and where it belongs. Putting the card on screen is the next step. |
| `map-anim` | KEPT, not wired yet: multi-stop routes and zoom/pan keyframes are what `render/maps.mjs` (two-place routes) lacks. |
| `dvids-video` | KEPT: `scripts/bank-sources.mjs` already reads DVIDS video (`parseDvids`, `parseDvidsAsset`). |
| `thumb-variants`, `media-search-opt` | KEPT, unwired: the live thumbnails are better; the search optimiser is hard-wired to one niche. |
| `license-check` | REMOVED: it accepts CC BY-SA (the live `FREE_LICENCES` never keeps share-alike) and rejects Pexels; wiring it would lower the licence gate. |
| `film-quality` | REMOVED: a second score with invented weights that would contradict the measured `film-judge`. |
| `retention-proxy` | REMOVED: invented numbers that look like real retention; `retention.mjs` reads the real curve. |

The three removed files stay in git history.

## Duplicate work: what was read and decided (4 Dec, owner: "delete one only if the same big job was done twice, and only after thinking")

Guard: `scripts/dup-guard.mjs` (#221) fails `npm test` on a NEW exported function name in two files; the 38 existing ones are in `scripts/dup-guard.allow.json` and the list only shrinks.
Each BOSS-listed candidate was read. Result: none is a big job done twice; nothing was deleted.

| Candidate | What it really is | Decision |
|---|---|---|
| `toSrt`/`toVtt` in `captions.mjs` and `timeline.mjs` | `timeline.mjs` writes the film's .srt/.vtt from caption cues (live, `render-film.mjs`). `captions.mjs` takes scenes, splits time evenly, and also has `toSdh`, `toTranscript`, `audioDescriptions` (accessibility the live path lacks). | KEEP both. Next step if wanted: wire SDH/transcript into the upload kit, rename the scene-based pair so the names stop clashing. |
| `masterVoice`/`measureVoice` in `voice-master.mjs` and `narration-master.mjs` | Different jobs: `narration-master` is the ffmpeg chain for the free synthetic narrator; `voice-master` is the DSP for the owner's uploaded human voice. | KEEP both. Same name, different work. |
| `parseLedger` in `bossism.mjs` | Parses the claims ledger (markdown table of C01...), not the craft ledger. | KEEP. |
| `craft-ledger.mjs` vs `craft-memory.mjs` | `craft-ledger`: the niche's 30 best reference films from public data (read by `film-judge`). `craft-memory`: the ledger of our own films and their audience (read by the voice film, critic, worker). Two ledgers, two jobs. | KEEP both. Only their shared names (`parseLedger`, `ledgerJson`) clash. |
| `splitSentences` (`narrator.mjs`, `scene-lines.mjs`), `sentencesOf` (`script-agents.mjs`, `shot-plan.mjs`), `spokenValue` (`research-crew.mjs`, `story-critic.mjs`) | `sentencesOf` differs completely (text vs timed words). `splitSentences` and `spokenValue` are true twins with different edge rules and return shapes. | KEEP for now: merging could change a film's output; each needs a table of cases proving identical results first. Small jobs, not worth the risk today. |
| `hookScore`, `contrastRatio`, `cardText`, `understand`, `words`, `decide`, `hamming`, `parseArgs`... | Same name, different meaning (checked by reading the signatures). | KEEP. |
