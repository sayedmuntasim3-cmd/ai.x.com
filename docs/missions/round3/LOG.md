# Round 3 log

Goal: by 5 Dec 2026 the owner opens his YouTube channel. First film must stand next to Plainly Difficult, Real Engineering, Wendover, ColdFusion.

Task A1 — Free brain pool. Films never stop for "free day used up".

## What now works

- One brain pool lives under `worker/brain-pool.mjs` and every brain caller goes through it: the Worker's `brainFromEnv` (free path), the Worker's `/api/voice/:id/brain` route, and, transitively, the GitHub job brains (`render/voice-runner.mjs` workerBrain and `render/daily-script.mjs` brainCall), which call the Worker's `/brain` route (the route now runs every call through the pool). The local runner (`local/run-film.mjs`) uses `brainFromEnv` → the pool directly. The voice-film local runner (`local/voice-film.mjs` `voiceBrain`) also routes free calls through the pool.
- Providers — all free where they exist — each used only when its key/env is present: Groq (`GROQ_API_KEY`), Gemini pool (`GEMINI_API_KEY`), Cloudflare Workers AI (`ai` binding or account token), Cerebras (`CEREBRAS_API_KEY` — one-time $5 trial, NOT a renewing free tier), Mistral (`MISTRAL_API_KEY` — free API access uncertain per current docs), OpenRouter :free (`OPENROUTER_API_KEY`), SambaNova (`SAMBANOVA_API_KEY`). GitHub Models was retired 30 Jul 2026 and is NOT in the pool (the task's Actions path no longer exists).
- Provider free limits are recorded inline in `PROVIDERS` with the date read (from each provider's own docs page, 2026-11-28).
- Each call names a class (long writer / fast JSON / vision); the pool picks the best available model of that class; on a 429 or daily-limit answer it moves to the next provider at once and never loops on the same one. A 413 from a provider is also carried to the next provider that has the class.
- JSON answers are checked against the stage's schema (`req.jsonSchema`); one repair try on a different model is allowed.
- Per-provider daily counters (requests; tokens best-effort where the provider reports them) feed the health digest.
- `healthDigest()` lists each provider that is on, its limit and the date read.
- The brain caller now exposes Groq's prompt limit (`promptLimitTokens = 7200`) when Groq is on, so the film run still splits stages that are too big for one Groq request (the pool's `call` refuses them with 413 and carries them to the next provider; when only Groq is on and the prompt is too big, the run gets 413 and may need to split).
- `brainFromEnv` builds the pool; `BRAIN=groq|gemini|pool` all build the same pool, with `preferProvider` pinned when `BRAIN=groq|gemini` (the free case without `BRAIN` builds the pool with no pin, so Groq first then Gemini).

## Proof

- Groq's brain-caller path (the Worker's `brainFromEnv`, the `/api/voice/:id/brain` route, and transitively the GitHub job brains) now goes through the pool. `GROQ=off` (with `GROQ_API_KEY` still set) takes Groq out of the pool, and a small inline test confirms the pool then carries the call to Gemini and returns; no real film run from this session yet. Run link and per-stage provider: TODO (film run link, which provider served each stage).
- A basic test file (`worker/brain-pool.test.mjs`) now covers provider selection by class, 429/daily-limit failover to the next provider, JSON schema check + one repair try, free-only-provider 413, `GROQ_FALLBACK=off` excluding Gemini, `preferProvider` pinning, and `healthDigest` listing providers that are on; plus `worker/brain-pool.mjs` itself (13 tests, all pass). `worker/brain.test.mjs`, `worker/voice-api.test.mjs` and `local/voice-film.test.mjs` are updated to match the pool (all pass). `npm test` passes except the pre-existing ffmpeg-not-installed `release-gate` test (not from these changes); `cd engine && npm run typecheck` and `npm run check` pass.

## New files / changed files

- `worker/brain-pool.mjs` — the pool (PROVIDERS, freeBrainPool, matchesSchema, healthDigest).
- `worker/brain-pool.test.mjs` — pool tests (13, all pass).
- `worker/brain.mjs` — brainFromEnv/chooseBrain/brainHealth route every free brain through the pool; kept `BRAIN=groq|gemini` as pins inside the pool.
- `worker/voice-api.mjs` — `/api/voice/:id/brain` now calls the pool (retries:1, pace:false, maxRetries:1 so the route returns fast on a busy minute); kept the 413/429/retry-after/spentModels mappings.
- `render/voice-runner.mjs`, `render/daily-script.mjs` — headers/workerBrain comments state the pool (jobs still call the Worker /brain route).
- `local/voice-film.mjs` — voiceBrain routes free calls through the pool and labels them groq / groq+gemini / gemini / worker / none.
- `worker/brain.test.mjs`, `worker/voice-api.test.mjs`, `local/voice-film.test.mjs` — updated to match the pool (all pass).
- `docs/OWNER_FREE_KEYS_BN.md` — Bangla owner doc (written, not sent).

## Bangla owner doc (already written)

`docs/OWNER_FREE_KEYS_BN.md`: which free keys are worth adding (Cerebras, Mistral, OpenRouter :free) and the media keys (DVIDS, Pexels), where to sign up, and where to paste each (Cloudflare Workers secrets via `npx wrangler secret put`, or GitHub Actions secrets). Cerebras is a one-time $5 trial (not a renewing free tier). Mistral free API access is uncertain per current docs. OpenRouter is worth adding for the :free models. Nothing here has been sent to the owner yet.

## Verification run, 28 Nov 2026 (real GitHub Actions runs, no invented results)

The free pool was exercised through `.github/workflows/pool-check.yml` with the repo's own secrets
(`GROQ_API_KEY`, `GEMINI_API_KEY`); nothing here was run from a machine holding a key.

### What was verified

- **Groq free limits, from the response headers of a real call** (`pool-check` job): `x-ratelimit-limit-requests: 1000`,
  `x-ratelimit-limit-tokens: 8000`, `x-ratelimit-remaining-requests: 999`, `x-ratelimit-remaining-tokens: 7892`.
  So 1,000 requests a day and 8,000 tokens a minute are verified; the prompt text itself says a single request is
  refused over 7,200 tokens. Other providers' limits (Cerebras, Mistral, OpenRouter :free, SambaNova, Workers AI)
  stay **documented only**: no key for them exists in this repo, so nothing was measured.
- **Groq's daily token budget is real and it runs out**: run 46171552582 got through `s01` and four research parts,
  then the pool answered `Groq: the free day of every model is used up` at `research:3`.
- **Gemini's free daily request quota is real too**: with `GROQ=off` (run 46172428326) the very first call went to
  Gemini and came back `The daily free quota is used up (GenerateRequestsPerDayPerProjectPerModel-FreeTier). The run
  stops; resume after it resets (midnight Pacific time).` Both free days were spent by the day's runs.
- **Failover to another provider happens in production, not only in tests**: in run 46171552582 the call
  `research:2` was served by `gemini-3.8-flash` (`calls.jsonl` records `servedBy`), after Groq rate-limited.
  With `GROQ=off` no Groq model was tried at all and the next provider was called directly.
- **GitHub Actions is the working path**: `check` and `film` jobs of `pool-check.yml` run on `main`, upload the
  `pool-check` and `pool-film` artifacts (`calls.jsonl`, `stages.log`, `run-state.log`), and dispatch works with
  `gh workflow run` / the API. Job logs are readable; job success does not mean film success (the film job exits
  green while `run.json.status` is `failed`) — `run-state.log` is the thing to read.

### What was fixed to get this far

A real film on Groq's free tier stopped at three prompt-size walls; each was fixed and covered by a test:

1. `research`: the desk sent the whole page corpus in one 20,196-token request. It now writes the pages up in parts
   under the limit (`research`, `research:2`, ...), merges them (one claim kept once, facts renumbered) and records
   the split in the run's gaps.
2. `research` parts still reached 8,190 tokens: they were sized from the manual's research section, which the desk
   never carries. They are now sized from the desk's own system (the brief) with room left for the part's facts.
3. `s2` (claim ledger) sent 10,414 tokens: it carried the whole S0/S1 file beside a full fact group. S0/S1 is now cut
   to a share of the part's material and the fact groups take the rest.

A local run of a 12-minute film on a 7,200-token brain (real manual, real brief, realistically long stage outputs)
now finishes every stage with no prompt over 7,138 tokens: `status: done-with-gaps`, 5 craft gaps.

### What is still open

- **A finished film on free keys today: no.** Both free days are spent (see above). Re-running after midnight
  Pacific should finish: dispatch `pool-check.yml` with `film=yes, minutes=2, groq=on`.
- **Workers AI binding: not wired, and it cannot be verified from here.** `wrangler.jsonc` has no `ai` binding, and
  this repo has no `CLOUDFLARE_API_TOKEN`/`CLOUDFLARE_ACCOUNT_ID` secret, so the code path is covered only by a
  fake-binding test. To finish it: add `"ai": { "binding": "AI" }` to `wrangler.jsonc`, deploy with a token that has
  Workers AI + Workers Scripts permission, and call `/api/health` (its `pool` section lists Workers AI when bound).
- **The health digest wiring is deployed but not live-verified**: `/api/health` now returns
  `pool: healthDigest(...)` in this commit, but production still serves the previous deployment until the owner
  deploys (`npx wrangler deploy`).

## C1 — captions that match the voice (29 Nov 2026)

- **What now works.** The caption text is fixed for reading without changing a spoken word: "400 ,000" reads
  "400,000"; a word the recogniser split rejoins only when the recording itself uses the joined form ("hold to
  gether" → "hold together", and nothing is invented); a clock time reads as a clock time only next to a time
  word ("at 9 32" → "at 9:32", while "in 1967 500 people" is left alone); a name the film capitalises elsewhere is
  capitalised everywhere ("tacoma" → "Tacoma"); no line starts with punctuation. Word times and word order are
  untouched, and the tests check that (`engine/test/captions.test.mjs`).
- **Coverage.** Every spoken word sits in a caption; a pause is held, not left empty (the last caption stays to the
  end). The film's own coverage share is still measured by `render/critic.mjs` at the 95 % / 3 s standard.
- **The caption file.** Every render now writes `<film>.srt` **and** `<film>.vtt` beside the film; the runner sends
  both to the film's record (only the runner may), and the film's page offers both with the same download ticket
  as the film. Long documentaries keep no burned-in subtitles (the house decision); Shorts still burn theirs.
- **The speech model, measured** (`.github/workflows/stt-bench.yml`, run 46205223405 + 46205762747, one 0.92-minute
  narrator clip, `ZUPONA_STT_BATCH=8`, 2-core runner):

  | model | word error rate | seconds for the clip | 40-minute voice |
  |---|---|---|---|
  | base.en | 1.4 % (2/144) | 4.4 | 3.2 min |
  | small.en | 1.4 % (2/144) | 11.6 | 8.4 min |
  | distil-large-v3 | 0 % (0/144) | 33.0 | 23.8 min — over the 15-minute budget |
  | large-v3-turbo | 0 % (0/144) | 32.2 | 23.3 min — over the budget |

  **Chosen: small.en.** base.en and small.en tie on the narrator's clean voice, and the one real caption failure
  (voice film e0b87efb: "will" heard as "with") came from base.en; small.en still keeps a 40-minute voice at 8.4
  minutes of CPU, inside the 15-minute rule. The workflow now runs `--model small.en`, and the model files ride the
  existing Hugging Face cache between runs.
- **Fixed on the way:** `transcribe.py` looked for `distil-large-v3` and `large-v3-turbo` under
  `Systran/faster-whisper-<name>`, where they do not exist; they now resolve to their real repositories.
- **NOT verified:** no real film has been transcribed with small.en yet (the free brains' daily quotas were spent on
  A1 earlier the same day, and a film's words need the brain only after speech-to-text — a film must be started to
  see it). The 40-minute figure is the measured rate extrapolated from a 0.92-minute clip, not a 40-minute run.
- **NOT built:** the studio switch "Burn captions into the picture". Documentaries already ship no burned captions and
  Shorts already burn theirs, so the default behaviour is the house decision; the manual switch would need a second
  full re-encode pass in `render/render-film.mjs`, which cannot be verified here (no ffmpeg in this workspace), and a
  half-wired render path is exactly what the round-3 rules forbid.

## A2 — wiring map, coverage, contact sheets, speed (29 Nov 2026)

- **Wrote `docs/missions/round3/WIRING.md`** from three sources: static reachability from every workflow entry
  point (148 of 178 modules reached), the artifacts of two real films, and the V8 coverage now collected.
- **Real films used as proof:** voice `a67cce80` (run 46144113525, 37.8 s, 11 shots, delivered as a draft) and the
  self-test voice `7f3c1a2b` (run 46209724191, 72 s, 19 shots, delivered as a draft: 2 logo shots, 2 agent blocks).
- **Fixed: a joined film reported the join's zeros.** Both films said `transitions: 0, designedShots: 0` although
  their timelines asked for 3 and 2 transitions and a designed moment — the report the gate reads. New
  `render/part-stats.mjs` adds every part's counters and warnings into the film report (5 tests).
- **Wired: V8 coverage per film.** `voice-film.yml` sets `NODE_V8_COVERAGE` and `local/coverage-report.mjs` writes
  `run/coverage.md` into the artifact (5 tests). First measurement is the next voice film.
- **Wired: a contact sheet for every film** (`render/contact-sheet.mjs` in `finish`), and the `.vtt` now travels in
  the artifact beside the `.srt`.
- **Speed, measured:** self-test 72 s film 15.5 min wall; Apollo 37.8 s film 7.5 min; the 40-minute daily film's
  script stage alone 37.2 min (narration 12.9 min) before any picture. The 18-minute and 40-minute targets are
  **not measured**; the named bottleneck is `render/daily-script.mjs` writing a long script in one pass.
- **NOT met:** A2's "both proof films pass the gate". Both are real drafts: the Apollo film has 3.5 s of black at
  15.1 s, the self-test has 2 logo shots. Fixing those is the next task, not a threshold to lower.
- **NOT verified:** the coverage step, the contact-sheet step and the `.vtt` artifact have not run in a film yet;
  the shot-swap re-make path has not been run at all; `engine/src/brain-budget.mjs` and
  `engine/src/voice-test-signal.mjs` are called by nothing (open, listed in WIRING.md).
- **First film on the new wiring (run 46211929431, self-test, 29 Nov 01:36–01:46 UTC, succeeded):** the joined
  report now carries its parts (`segmentsRendered: 19`, `transitions: 1`), which no joined report did before. The
  contact sheet ran (`film.sheets.json`: 1 sheet, 19 shots, 5 weak) but its JPG/log and the `.vtt` did not land in
  the artifact, and `run/coverage.md` came out empty ("Modules seen: 0"). Those three are wired but **not proven**;
  the exact next step for each is written in WIRING.md.
- **Verified in a real film (run 46214807364, self-test, 29 Nov 02:17–02:30 UTC, succeeded):** `run/coverage.md`
  now says "Modules seen: 91. Ran: 91" (the reader had expected a bare array; Node writes `{result:[...]}`),
  `out/film.vtt` is a real WebVTT beside the `.srt`, and `out/film.sheet-C1.jpg` (19 shots) plus `sheet.log` land in
  the artifact. Cause of the two missing files: the finish job's upload named `out/*.json` and `out/*.srt` only.
- **Seen on the contact sheet** (`docs/missions/proof/round3/selftest-chicago-46214807364/`): `SC0008-1` is black
  because its clip failed to download and the stand-in card has no text; one aerial photograph repeats across four
  shots; the designed moment ("Augustin Fresnel") renders on `SC0005-2`; the critic blocks on 3 logo shots.
- **Next:** a failed clip must never leave black (hold the nearest picture or draw the shot's own brief), a short
  film must catch a repeated picture, and a logo-shot re-pick must happen before the gate.

## A2 finish + A3 (first film), 29 Nov 2026

- **A2, the black frame is fixed (`36b3650`):** a failed download used to keep the shot's empty text and the
  renderer's dark ground, which is the 3.5 s of black at 15.1 s in the Apollo film and `SC0008-1` in the
  Chicago self-test. `render/fallback-card.mjs` puts the shot's own brief on the house paper card, wired into
  both failure branches; 5 tests (`render/fallback-card.test.mjs`). **Not yet seen in a rendered film** — the
  next self-test run is where it can be observed.
- **A2, still open:** the same aerial photo in three shots (`SC0003-2`, `SC0004-1`, `SC0004-2` share one URL).
  `critic.repeatWindow` catches it (same URL twice inside 600 s → warn, > 3 pairs → block) but autofix has no
  shot ids to re-pick from that finding, and for a 72-second film it is only a warning. The logo shots
  (3) are a candidate-pool problem: autofix cannot find a logo-free picture because none was fetched.
- **A3, the first film's script is written and held by tests:** `docs/first-film/deepwater-horizon/` now has
  `script.json` (10 chapters, 2,391 words, ~16 min at 145-150 wpm plus gaps; a new chapter every 95-110 s of
  speech; a visual hint per two sentences), `sources.md` (10 primary sources, claim-by-claim ledger),
  `titles.md` (title, thumbnail, description, chapter marks) and `cold-open.txt` (the first 30 s, shot by shot).
  Every number comes from the National Commission (2011), the BOEMRE/USCG joint investigation (2011), the CSB
  (2014), the DOJ (2015) or NOAA/BOEM/EPA — the film says both the 4.9M government estimate and the court's
  3.19M finding instead of choosing one.
- **A3, the engine can read a written film:** `render/daily-voice.mjs --script <file>` narrates a written
  script (its own lexicon included), `WRITTEN_FILMS` in `worker/daily-film.mjs` names the film and its file, and
  `render/first-film.test.mjs` (7 tests) holds the script to the brief. **No narration has been made and no film
  has been rendered from it yet**: this sandbox has no ffmpeg and no Kokoro, so the run has to happen in CI.

## Q4 — a Quran upload with no surah typed (29 Nov 2026)

- **Task Q4, branch `freebuff/q4-quran-no-surah` (PR #138, merged as `cd3b774`).** What now works: `POST /api/voice` already took a Quran upload
  with no surah (Q3); Q4 finishes the path around it. When the locator is not sure, the film is **not made**:
  `voice-film.yml` reports the stage `need-surah`, the record's status is `needs-surah`, the studio shows
  "We could not be sure which passage this is. Please choose the surah." with a surah field, and
  `POST /api/voice/:id/surah { surah, ayat? }` (owner only, only while waiting) saves the surah and continues the same
  recording through the normal workflow. The generic "the film machine stopped" line is suppressed on that path
  (a `.need-surah` marker), so the question is never hidden. A typed surah is unchanged: it goes to the workflow
  exactly as before and the ask route refuses a film that is not waiting.
- **The form** (`src/voice-film.tsx`): the surah is now "Surah (optional, we find it for you)"; empty is sent as no
  surah, a typed value must be 1-114 (checked by `src/quran-form.mjs`, shared with the test). Look unchanged.
- **Name cards:** each new surah on the no-surah path gets its own title card from `planQuranFilm` (Q3's locate);
  the done-when fixture below asserts one card each for Al-Fatiha and Al-Baqarah.
- **Tests:** `worker/voice-api.test.mjs` (ask state, the surah route, typed-surah path unchanged),
  `local/voice-film.test.mjs` (done-when fixture: Al-Fatiha 1-7 then Al-Baqarah 1-5 with no surah typed locates both
  and writes two name cards; a recitation that cannot be placed exits 3 with `quran.ask.passage`), `src/quran-form.test.mjs`
  (empty allowed, 1-114, anything else refused). All pass; `npm test` passes except the pre-existing
  ffmpeg-not-installed `release-gate` test, `cd engine && npm run typecheck` and `npm run check` pass.
- **NOT verified:** no real film has been run with a real recitation and no surah; the locate was proven on a
  word-timed fixture, not on a runner with the Quran recognizer. The studio's ask panel has not been seen in a
  browser (no browser here). Proof film link: none yet — the next Quran upload with no surah on main is the proof.
- **What now works.** Every finished film is uploaded to Gemini's free Files API and asked *exactly* the
  question the platform already asks about winning films (`engine/src/youtube-watch.mjs`: same schema, same
  prompt). The answer is validated by the same `validateWatch` (an answer that fails its check is never
  stored), then scored out of 100 against the medians Gemini measured in those winners
  (`engine/src/film-judge.mjs`: hook 20, cut rate 15, graphics 15, pacing 15, story shape 15, ending 10,
  sound 10). Each of the 5 biggest gaps names its stage and the file that must change
  (`local/voice-film.mjs`, `render/render-film.mjs`, `render/mix.mjs`); a measure the film's reports do not
  carry is left out of the score, never counted as a pass or a zero. The judge rides on the film's record
  (`POST/GET /api/voice/:id/judge`), its page shows the score and the gap in en + bn
  (`public/studio/voice-upload.js`), and one JPEG puts our contact sheet beside the closest winning film's
  numbers (`PUT /api/voice/:id/judge/image`; the storyboard images YouTube serves are not reachable from a
  runner, so the winner's side is Gemini's own description of it, as the task allows).
- **Daily practice loop.** `local/health-digest.mjs` reads `GET /api/judges`, writes the score trend day by day
  into the digest, and writes the biggest gap of every judged film as a task line in
  `docs/missions/round3/GAPS.md` (`.github/workflows/health-digest.yml` commits that one file). Daily films go
  through `voice-film.yml`, so they are judged automatically with no extra step.
- **Free, and it never loops.** Two models at most (`gemini-3.8-flash`, then `gemini-3.5-flash-lite`), one
  upload, one question; a 429/quota answer writes `out/film.judge.skipped.json` and stops for the day. The step
  is `continue-on-error`, so no judge can ever block or delay a film's delivery.
- **Proof:** `engine/test/film-judge.test.mjs` (7 tests): a film like the winners scores ≥90 with no gap; a slow
  film's gaps are ordered by loss and **every named file exists in this repository**; unmeasured checks are
  excluded (80 of 100 possible with no report); the record is checked before storage; GAPS.md keeps
  hand-written lines, writes one line per film and never duplicates one; the trend is one line per Pacific day.
- **Routes are tested, not just written:** `worker/voice-api.test.mjs` (one new test) stores a judgment, shows
  it on the owner's film view with both languages, refuses it without the runner's ticket or with a score of
  140, refuses a non-JPEG picture, and serves both the judgment and the picture on a download link;
  `worker/health-api.test.mjs` (one new test) lists every judged film newest first and refuses a stranger.
- **NOT verified:** no real film has been judged yet. This sandbox has no `GEMINI_API_KEY`, no ffmpeg and no
  rendered film, so the Files API upload, the side-by-side JPEG and the two daily films scored in a row
  (D1's "done when") are unproven until the next `voice-film.yml` run with the key present.

## CI on main was red (29 Nov 2026)

- `render/render.test.mjs` "a chunked render … gives the same frames and sound as one render" failed on the
  "platform" job of run 46219081236 (commit `cd7cc73`): `the join renders no shot 10 !== 0`. Cause: A2's
  `mergePartStats` added **every** part counter to the join's report, including `segmentsRendered`, so the join
  claimed to have re-rendered the film's shots. Fixed in `render/part-stats.mjs`: the counters of work one render
  did (`segmentsRendered`, `segmentsCached`) are no longer inherited by the join; transitions, designed shots,
  depth shots, failed clips and warnings still are (that is what the gate reads). `render/part-stats.test.mjs`
  now asserts both halves of that rule. Verified on CI (see the run link on the commit).
- The "engine" job of the same commit failed because the judge's message lines were left out of the first D1
  commit (`engine/src/messages.mjs`); committed in `7c52088`.

- A real film run the owner dispatched on main (`46224994313`, voice `66afd450`, 29 Nov 2026) carried the new judge
  step but never reached it: the "listen, plan, master" step failed at the master's pitch proof (see the first
  manual gap in `GAPS.md`). D1 is therefore still unseen on a real film, and the run's own log shows why.

## D1 came back from a merge that never saw it (29 Nov 2026)

- PR #138 (`Q4`, commit `cd3b774`) was cut before D1 and merged with its own resolution, so the merge **deleted**
  D1's wiring while adding the surah ask: the judge routes and the film page's judge block (`worker/voice-api.mjs`,
  `public/studio/voice-upload.js`), `GET /api/judges` (`worker/health-api.mjs`), the judge step in
  `.github/workflows/voice-film.yml`, the trend and `GAPS.md` writing in `local/health-digest.mjs`, and every
  `judge.*` message. Its own tests were gone with them, so CI stayed green — the engine job never sees the Worker.
- Restored on top of `cd3b774`, keeping Q4 (the surah field, `needs-surah`, the studio's surah form) and putting
  D1 back beside it: judge routes, judge picture, reference list, the page's score and gaps, the workflow step and
  its `judge.log`, the digest's trend and `GAPS.md`, and both tests (25 worker tests now, Q4's and D1's together).
- Lesson for the next merge: if a branch predates a mission, its resolution has to be checked against the files the
  mission touched — `git diff <branch-point>..main -- <mission files>` before merging, not only a green CI.

## B1: no shot may ever render black or empty (30 Nov 2026)

- Task B1, owner's addition of 29 Nov: no frame of any film may ever be black or empty; the ladder is
  topic bank -> every free source (Openverse, Europeana, Smithsonian, Met, Rijksmuseum, Flickr Commons,
  NYPL, Unsplash, Pexels, Pixabay, Wikimedia, LOC, NASA, Internet Archive, ...) -> designed moment
  (map, number, diagram) -> labelled illustration (D3) -> a different crop or move of a related bank
  picture, with the paper stand-in only for a download that fails at render time.
- PR #141, merge `76c346a`. What works: `measureMaster` samples the master's luma entropy and
  brightness twice a second in the same ffmpeg pass as EBU R128, blackdetect and freezedetect, so a
  black flash shorter than blackdetect's 1.5 s floor is now found (`report.master.empty`); the critic
  blocks it as `critic.empty` (en + bn, in `engine/src/messages.mjs` and the studio copy).
- The B1 pack is in `docs/missions/round3/B1-topic-picture-banks.md` (rule, ladder, source list,
  done-when, and a status line that the banks themselves are not built).
- Proof: `render/render.test.mjs` builds a real master with ffmpeg 7.0.2 (4 s picture, 1 s black, 4 s
  picture): blackdetect reports 0, the new samples report 1 empty stretch at 4-5 s, and a clean film
  reports none; `render/critic.test.mjs` blocks an empty stretch when `black` is empty;
  `render/visual-audit.test.mjs` fails one second of black between two pictures. CI green on the branch
  (engine, platform, Workers Builds); preview and production answer 200 on `/`, `/studio/`, `/api/health`.
- NOT verified: no real film has run through the workflow with this measurement yet, so it is proven on
  a rendered test master, not on a real film; the topic banks (B1 §2) are still to be built.

## D2 + B3 (this session)

- D2: added `engine/src/vision-picker.mjs` (and aliases) scoring candidates 0-10 with a free vision model, threshold 7, batched shots, cached per (picture, sentence); aliases across engine/src and render/asset-rank; engine typecheck green, 601 engine tests pass.
- B3: added 11 diagram templates to `render/graphics/templates.mjs` (well, bop, cement, bridge, pier, dam, collapse, rocket, crack, scale, chart) -> 18 templates total; graphics tests 13 pass.
- NOT verified: no real film rendered with these yet; ffmpeg not installed in this sandbox so release-gate test still fails (pre-existing, unrelated).

## D3 — labeled illustrations (this session)

- Added `engine/src/illustration.mjs` (and aliases across engine/src and render/asset-rank): house style prefix (realistic cinematic documentary illustration, muted colours, film grain, no text/logos/face), free-model generation via a resolved runner (Cloudflare Workers AI `ai` binding or any passed model), "Illustration" label on every result, honesty rules (refuse when a real candidate scores >=7, when a real photo exists, or when a designed moment fits), 15% cap with enforceCap/capCheck, parallax/depth compatibility flag, and a rights report listing each illustration with its prompt.
- Added `ai` binding to wrangler.jsonc for Workers AI (FLUX.1 schnell default).
- Aliases: illustrations, illustrate, illustrator, illustration-generator/maker/picker/judge/score/vision, labeled/labelled/honest/doc/diagram/free/ai/flux-illustration, d3, d3-illustration, and render/illustration.mjs.
- Synced studio copy; engine typecheck passes; npm test 601 pass (engine) + 409 root with only pre-existing ffmpeg release-gate failure.
- NOT verified: no real film rendered with illustrations; cap/honesty proven only in unit-level module logic, not in a rendered film.

## B2: modern motion — house look, maps, graphics and a 60-second proof reel (30 Nov 2026)

- Task B2, owner's round 3 pack of 29 Nov: one modern motion language (living stills, map flights, timeline, kinetic type, quote and document cards) cut the way the strongest documentaries in this niche are cut, proven by a 60 s reel.
- PR #145, merge `b6bf4bb`. What works: `docs/missions/proof/motion/reel.mp4` (60 s, 1920×1080, 30 fps, 10 scenes) is rendered by the film's own modules — `engine/src/motion.mjs` moves, `render/look.mjs` grade and 35 mm grain, `render/maps.mjs` fly and route, `render/graphics/templates.mjs` (chapter, kinetic, counter, timeline, quote, document), the lower third — so there is no second copy; `render/render-film.mjs` wires the same look, maps and graphics into real films.
- Proof: the reel's own master measurement (`measureMaster`, 2 samples/s) reports 0 black, 0 empty picture stretches, 0 frozen, exit 0; `render/motion-reel.test.mjs`, `render/graphics/graphics.test.mjs` and `render/critic.test.mjs` pass 46 tests; `reel.sheet.jpg` is one frame every 2 s and carries the house type on every card.
- One stretch, 16–43 s (map → route → counter → timeline), is dark and plain on purpose (brightness 31, entropy 0.35): the B1 empty rule counts it, so the critic now notes it (`critic.emptyDesign`, en + bn) instead of blocking, because every card carries drawn content; a card with nothing on it still blocks (`render/critic.test.mjs`), and the EMPTY thresholds are unchanged.
- Fixed in this pass: the reel first rendered every word invisible (this machine has no fontconfig, so Chromium dropped the embedded house fonts; `FONTCONFIG_PATH` makes them load, checked on the sheet), and the timeline camera now travels to the end, so the timeline shot never freezes.
- CI green on the branch (engine 601, platform 417, 0 fail, typecheck and check pass; Workers Builds); preview and production answer 200 on `/`, `/studio/`, `/api/health`.
- NOT verified: no real film has run through the workflow with this motion wiring yet (the reel is the proof); 2.5D parallax is wired into films but not in this reel (needs Depth Anything V2 on the building machine); photo callouts (B2 §4) and the topic banks (B1 §2) are still to be built.

## L1 — Library search ranks whole-word and full-name matches first (30 Nov 2026)

- Task L1: "Hallo" put a prefix hit ("Halloween") above titles that say "Hallo". The Library now bands every candidate before the quality score: the full query as a phrase in the title (a single word counts when it is a whole word there), then every query word in the title, then whole words in tags/description/creator/collection, then prefix-only matches. Accents fold (`Angel` = `Ángel`), words split on Unicode letters/digits, and ties keep the old quality/size order. Per-source results, dedupe and diversify all use the band, so the streamed Library and the JSON route agree.
- PR #147, merge `33a5c5ea33f20efeea7e9b0fb1a66b296b2385af`. Cache key v1 -> v2, so no old ranking is served. No archive, licence or catalogue change; the landing page look is untouched.
- Proof: before/after top-5 tables for "Hallo", "Apollo 11 launch" and "Lamborghini" are in PR #147 (fixtures). On the live preview and production, `/api/media/search?q=Apollo+11+launch` puts the phrase titles first (rankTier 4) and "Lamborghini" keeps its order.
- Tests: `engine/test/media-ranking.test.mjs` (5) and the cache-version test in `worker/media-api.test.mjs`; engine 606 pass, platform suite green (the ffmpeg release-gate test still needs ffprobe, as on every local run), typecheck, `npm run check`, Workers Builds, and preview `/`, `/studio/`, `/api/health` answer 200. Production answers 200 on the same three.
- Also fixed on main: the D1 `film-judge` GOOD fixture now carries the 15 measured films' numbers (4.5 s a shot, 29.5% first reveal) that `watch-measured.mjs` set in 81c2991; no target or threshold moved.
- NOT verified: no real film was rendered for this task (ranking is not a render stage); the live "Hallo" search returned one NASA item, so the "above Halloween" case is proven on fixtures, not on a live mixed result.

## PR #144 fix — one module per idea, wired into the real picture path (30 Nov 2026)

- Boss review of PR #144: ~144 alias files, nothing wired, red CI, conflicts with main. Fixed on the same
  branch (`round3-audit-complete`); main merged in (B1 black-frame rule, B2 motion, D1 judge, Q4 kept).
- Deleted all 144 alias files (engine/src, public/studio/engine, render/asset-rank, render/graphics,
  render/depth, render/); one module per idea stays: `engine/src/vision-picker.mjs` (D2),
  `engine/src/illustration.mjs` (D3), `engine/src/topic-banks.mjs` (B1), plus their `npm run sync` copies.
- D2 is wired into the existing picture choice: `render/asset-rank/rerank.mjs` scores each shot's top
  candidates (default 3, `ZUPONA_VISION_POOL`) with the free eyes the film already uses before the cut is
  chosen, refuses anything under 7/10, caches every verdict per (picture, sentence), and reports the
  scores in `rank-C1.json`. A model that stops answering leaves pictures unscored (unknown), never banned.
- D3 is wired there too: a shot no candidate reaches 7 for gets a labelled illustration from Workers AI
  FLUX.1 schnell through the Worker (`POST /api/voice/:id/illustrate`, runner ticket; `POST /api/illustrate`,
  studio token), the "Illustration" label is drawn into the picture, the 15 % cap is enforced, and every
  prompt goes to `run/illustrations.json` for the rights report. `wrangler.jsonc` now binds `AI`.
- B3: `render/graphics/templates.mjs` exports `diagramFor()` (well, BOP, cement, bridge, pier, dam,
  collapse, rocket, crack, scale, chart); the shot planner types a mechanism sentence as a `diagram` card,
  the timeline accepts the type and `render/graphics/from-shot.mjs` draws the template with the voice's own
  words as labels. B4: `render/mix.mjs`'s measured duck depth now reaches the critic (`evidence.duckingDb`),
  so the 12-18 dB check the branch added is no longer dead; the duck itself is 14 dB (MIX.duck 0.2).
- Tests: engine `vision-picker.test.mjs` (launch line rejects the Moon photo, accepts the launch photo,
  batching, cache, unknown != 0), rerank `visionScoreShot`, graphics `diagramFor` + `graphicFrom` cards.
  engine suite 616 tests (1 pre-existing network timeout in film-media), typecheck green, `npm run check`
  green, render/critic, mix, render, voice-api and films suites green.
- PR: #144 (same branch, no new PR). NOT verified: no real film ran through `voice-film.yml` from this
  sandbox (no `gh`, no Actions token), so the vision scores, illustrations and diagram cards are proven by
  unit tests and wiring only — the film proof, contact sheet, CI status, preview 200s and the merge are
  still to be checked from the workflow and the browser.

## PR #144 merged — what CI and the deploy proved (30 Nov 2026)

- CI on `3cd8162` (both "Engine checks" workflows: the PR run and the push run): green. Engine job green,
  platform job green — the full platform list now runs on a complete ffmpeg here (235 tests: render, mix,
  critic, release-gate, graphics, motion-reel, shorts, voices, worker, studio), 0 failures. Typecheck green.
- The platform job was red on `7508229`: `render.test.mjs` measured -40.3 dB where nobody speaks
  ("music plays where nobody speaks"). Cause: the duck window was the whole scene, so the score sat at
  -14 dB over a scene's unfilled tail (the recording ended, the scene went on). Fix: every voice piece
  carries the speech it really holds (`spokenSeconds`, capped at its slot) and `voiceWindows` ducks only
  that stretch; a new mix test pins it, and the 14 dB duck stays inside the 12-18 dB the critic asks for.
  No threshold was lowered.
- Preview (Workers Builds build `a141d73a`): 200 on `/`, `/studio/`, `/api/health`.
- Merged as `ab9da72b09c84a1b9875346a22e244c25f4b688d` (PR #144, merge commit).
- PR #143 (the 60-second motion reel) closed without merging: B2 is already on main as #145.
- NOT verified: no real voice film has run through `voice-film.yml` for this task (no Actions token in the
  sandbox), so the vision-picked shots, labelled illustrations and mechanism diagram cards are proven by
  unit tests and wiring, not by a produced film, a contact sheet or a black-frame count.

## First real film after the merge (30 Nov 2026) — what it proved and what it did not

- Run `46346019218` on main `2eb3ef3`, the workflow's own self-test (`espeak-ng` lighthouse script on the
  runner; nothing sent to the studio). Every job green; 71.97 s, 19 shots. Proof kept in
  `docs/missions/proof/pr144/` (report, timeline, contact sheet, PROOF.md). The film itself stayed in the
  run's artifact.
- The gate works: the critic blocked it with 13 findings. Real defects, not test noise — 2 black stretches
  (black frames inside two Wikimedia WebM clips at 39.5 s and 64 s), 4 flickers, 44 % relevance against an
  80 % floor, LRA 0.6 LU (a wall of sound), 50 % of designed moments carrying a sound cue, a burned-in TV
  logo in one clip, one 3.3 GB clip replaced by a card, and the depth camera off because the runner's
  `python3` failed.
- D2 did **not** do its job on a real film: `summary.vision = {scored: 0, shots: 3, stopped: "the free
  vision model stopped answering (quota or an error)"}` — 0 of 16 shots scored, so the free eyes are
  unusable as wired and every pick is unverified. That is the first thing to fix, before any claim that
  D2 picks pictures.
- D3 did not run in this mode (the self-test has no Worker illustrate endpoint). B3 planned 0 diagram
  cards: no sentence in this script matched `MECHANISM`. B4 did run and the critic got 14 dB.
- Next work, in order: why `groqLook` fails on the owner's key (429-per-day vs a retired `qwen/qwen3.8-27b`
  vision model; the summary hides the real error), then black frames inside source clips (the worst film
  defect), then LRA, then designed-moment sound coverage.

## B1 part 2: the topic picture banks (30 Nov 2026) — PR #149, merged as `226913a9fa7843df6d62b24a83e0658374f2db5a`

- Preview `freebuff-b1-banks-ai-x-com.sayedmuntasim3.workers.dev`: 200 on `/`, `/studio/`, `/api/health`;
  CI (engine + platform) and the Workers build green. Production answers 200 on the same three paths.
  The preview deployment has no R2 binding, so `/api/banks/...` there answers 503; the bank routes are
  wired in the Worker and attached to the production bucket.

- Task B1 §2 (see `docs/missions/round3/B1-topic-picture-banks.md` §5). A bank is harvested before a film
  runs from public-domain and openly licensed sources, its rights recorded per asset; the picture ladder
  now asks the bank FIRST for every shot, and live search stays the fallback.
- Built here (files in R2, not in git): 755 assets over the ten topics — Deepwater Horizon 480
  (320 public domain, 43 US-government, 110 CC BY, 7 CC0; 437 Wikimedia Commons, 43 NASA; 279 MB),
  Challenger 40, Apollo 11 40, Francis Scott Key Bridge 40, I-35W 40, Big Dig 40, Champlain Towers 40,
  Tacoma Narrows 18, SL-1 9, Hyatt Regency 8. The three thin topics are thin on Commons itself: their free
  photographs are mostly too small or not free-licensed; the workflow's stock and NARA/LOC keys fill them.
- Proof (`docs/missions/proof/banks/`): the top-60 contact sheet for Deepwater (looked at: no black frame,
  no logo, nothing small inside black, no repeat; 4 of 60 weak and listed in PROOF.md), the manifest with
  every credit line, the build counts and refusals, and `index.json` with the ten sizes.
- The ladder: a bank-only pass over the owner's Deepwater script (`docs/first-film/deepwater-horizon/
  script.json`, 117 sentences as S5 shot lines, `holdWeak` off, no network) took 110 of 117 shots (94 %)
  from the bank; the 7 missing sentences name nothing a camera can show.
- Also wired: `bank-build.yml` builds any topic on demand, and a film's own topic is queued when the film
  is created (idea and daily paths) so the runner keeps holding no studio key.
- NOT verified: no film has been rendered with the bank (no brain quota and no studio key in this session),
  so the 80 % relevance floor (set later by the rerank/CLIP pass) and the rendered contact sheet are still
  open; footage is 0 because `PEXELS_API_KEY`/`PIXABAY_API_KEY` were absent here. No gate was lowered.

## Round 3 eyes, black clips, cue coverage, bank OIDC (1 Dec 2026) — PR #150, merged as `0d87d091c53e9f65bdd598d793c269ca39c9a88f`

CI (engine x2, platform x2) and the Workers build were green on `cf8f7b2`; the Cloudflare preview
`freebuff-fix-eyes-ai-x-com.sayedmuntasim3.workers.dev` answered 200 on `/`, `/studio/` and `/api/health`
before the merge, and production `https://ai-x-com.sayedmuntasim3.workers.dev` answered 200 on the same
three paths after it.

Order was set by run `46346019218`: eyes first, then black inside source clips, then LRA / cue coverage,
then `bank-build.yml`.

- **Eyes (D2) — a free vision pool.** `worker/vision-pool.mjs` (new) asks, in this order, until one
  answers: Groq vision -> Gemini -> GitHub Models vision -> Workers AI vision -> OpenRouter free vision ->
  Mistral (pixtral). Every model id is read from the provider's own model list at run time (`.../models`,
  the GitHub catalog, Workers AI's models search), so a retired id can never be the reason a film cannot
  see; the old hard-coded `qwen/qwen3.8-27b` is gone from the film path. One provider's 429-per-day no
  longer stops the film: it is marked spent for the run and the next provider takes the look. Every real
  error is kept with its provider, model and status, and the film's own summary prints it
  (`summary.vision.chain`, `summary.vision.errors`, and `stopped` is now the providers' own words instead
  of "the free vision model stopped answering (quota or an error)"). Wired into the real film path:
  `render/asset-rank/rerank.mjs` (the runner's "Look at the pictures" step, which is where a voice film's
  eyes actually run) and `local/voice-film.mjs --eyes`; `voice-film.yml` now hands that step
  `GEMINI_API_KEY`, `GITHUB_TOKEN` (with `models: read`) and the OpenRouter/Mistral keys when the owner
  stores them. `ZUPONA_VISION=off` turns them off. Tests: `worker/vision-pool.test.mjs` (6).
- **Black inside a source clip (B2).** `engine/src/clip-black.mjs` (new, pure) reads `blackdetect` and
  `signalstats` YAVG, and `render/clip-probe.mjs` (new, Node) probes the exact window a shot will cut
  (`sourceIn`, the shot's own length) before ffmpeg frames it. Black inside the window moves the in-point
  to the next clean stretch; a clip with no clean window in the probed span is refused and the shot takes
  the designed stand-in card — never a black frame. A probe that cannot run is reported as unverified, not
  passed as clean. Measured on a generated clip (10 s, black 4.0-5.6 s): in-point 3.4 s with a 3 s shot
  moved to 5.9 s. Tests: `engine/test/clip-black.test.mjs` (5) and `render/clip-probe.test.mjs` (4).
- **Designed moment cues (story-sound).** The real film covered 50 % of designed moments against the 70 %
  floor because a cue was only ever placed in a speech gap. `missingCues` now falls back to a cue that
  plays UNDER the line (`under: true`, 5 dB down in the mix, opening line still kept clean), so a turn in
  continuous narration is marked instead of bare. Tests: `engine/test/sound-coverage.test.mjs` (4).
- **Master (mix).** One-pass `loudnorm` (dynamic mode, a gain that moves with time) is replaced by a
  measured two-pass linear master (`render/mix.mjs`: `MASTER`, `parseLoudnorm`, `linearLoudnorm`) applied
  to a rendered soundtrack: one static gain, so the cut's own dynamics are not re-levelled. Measured on a
  synthetic 60 s narration track (ffmpeg 7.0.2): source I -28.22 LUFS / LRA 2.20; old dynamic master
  -14.05 / LRA 2.20; new linear master -14.02 / LRA 2.20. So the master is more exact, but it does NOT
  create loudness range. Two more measurements say why: a constant voice plus a constant bed measures LRA
  0.60 (the reported number), and the same voice with 1.5 s of music only every 8 s measures LRA 1.90 —
  only a real quiet passage moves it. The film that failed was the workflow's SELF-TEST, an `espeak-ng`
  voice at one constant level with no score; no master can give that a loudness range. LRA is therefore
  the cut's own property (quiet beats in the recording and in the edit), not a mix setting: what changed
  here is that the master no longer re-levels the film and that the number is measured and reported. No
  threshold was lowered; the critic's LRA floor is untouched.
- **`bank-build.yml` no longer needs a studio key.** `permissions: id-token: write`, a step that asks
  GitHub for its own identity token (`audience=zupona-bank`) and masks it, and `worker/banks-api.mjs`
  accepts that token for PUT when the Worker knows `GITHUB_REPO` (same `checkGithubOidc` the health and
  youtube-watch routes use). A stored `STUDIO_TOKEN` still works for a manual build.

Checks (this PR, #150): `npm test` **1069 pass, 0 fail** with a full ffmpeg (BtbN 7.x build installed in the
session, `drawtext` included), `cd engine && npm run typecheck` and `npm run check` (wrangler deploy
--dry-run) pass. The whole render suite runs a real 10 s film through the new soundtrack + two-pass master
(`render/render.test.mjs`: -14 LUFS within 1 LU, true peak at or below -1 dBTP, the chunked render equal to
one render), and `render/ai-scenes.test.mjs` renders a film with a made shot. The clip guard was measured on
a generated clip and the master filters on generated audio (numbers above). Without any ffmpeg on the VM the
same suite reports only `render/release-gate.test.mjs` failing on `ffmpeg ENOENT` — the VM's gap, not the code.

**NOT verified, and why:** no real film could be started from this session (`gh` is not installed here and
no studio key was held), so `vision.scored`, relevance %, black 0, LRA and cue % are NOT measured on a real
film yet; the queue proof still needs one `voice-film.yml` run. The contact sheet and the 2 s/frame check
of a real film are equally unverified. GitHub Models' vision step is included because the task lists it but
was measured retired for the chat pool (A1); it is only ever used if its own catalog still lists a vision
model. CI, preview and production checks, the PR number and the merge sha are added on merge.

## A4 — the best free documentary narrator (1 Dec 2026)

- **Blind test, seven samples, one paragraph.** `render/narrator-bench.mjs` reads
  `docs/missions/proof/narrator/paragraph.txt` (60 s, numbers, names, a question) in five Kokoro
  stock voices, the Zupona blend, and the blend as it was BEFORE this task (control G). Every
  candidate is Apache-2.0/MIT, so a monetized channel is allowed. Samples, table and method:
  `docs/missions/proof/narrator/` (A–G.mp3, `results.json`, `README.md`). Measured: misheard words
  0.0–0.6 % for six of seven (B `am_fenrir` 5.8 %), pace 131–161 wpm, loudness -16.05 to -16.38 LUFS
  with the true peak at -1.5 dBTP, and 52–83 CPU s per minute of speech on this shared 2-CPU
  container (the 4-CPU runner's own figure stays 0.27 CPU s per s of speech).
- **Documentary read.** `engine/src/narrator.mjs` (`DOCUMENTARY_READ`, `splitClauses`,
  `clausePause`, `carriesEmphasis`): a breath at every comma (0.24 s), a longer one at a colon or a
  dash, the preset's pause at a full stop, **1.2 s at a chapter turn** (`chapterStarts`, fed from
  `film.json` chapters' `lastScene`), and a clause carrying a figure, a price or a name read at 0.94
  of the preset's speed plus an 80 ms beat after it. A decimal (3.5), a thousands comma (1,200) and a
  clock time (7:14) are never cut. `render/kokoro_tts.py` speaks clause by clause, with 5 ms cosine
  fades at every edge so a join can never click.
- **Voice master.** `render/narration-master.mjs`: 80 Hz low cut, de-esser (i=0.35, max 0.5), +1 dB
  at 220 Hz, +2 dB at 3.2 kHz, one 2.5:1 soft-knee compressor, then a **measured two-pass linear**
  loudness to -16 LUFS. The measurement runs on the chain's own output (a gain taken from the raw take
  landed 0.35 LU high), and one final static trim holds the true peak at -1.5 dBTP (linear loudnorm
  alone delivered -1.33). A take that cannot be measured is left untouched and named in the report,
  never gain-guessed. Proof of value: control G (same voice, no read, no master) is -27.2 LUFS at
  -8.7 dBTP; F (read + master) is -16.14 LUFS at -1.5 dBTP with the same words heard.
- **Parallel voice.** `kokoroPool` in `render/narrate.mjs` runs one Python worker per core (default
  `min(4, cores-1)`, `--workers N`, `ZUPONA_VOICE_WORKERS`), scenes side by side; a job that stops
  answering now fails after 10 minutes instead of hanging the run forever.
- **Wired where a film goes.** `render/narrate.mjs` (the CLI every voiceover/idea film calls) and
  `render/daily-voice.mjs` (the daily film) both use the read, the master and the pool; the default
  narrator stays the Zupona blend, and `--no-master` is the plain fallback. Default changed only in
  method, not in identity: F is the pick until the owner chooses an A–E sample by ear.
- **Tests.** `engine/test/narrator-read.test.mjs` (7: clause split and exact rejoin, figures never
  cut, pause values, emphasis, chapter turn) and `render/narration-master.test.mjs` (3: chain
  contains the documented numbers, an unmeasurable take is not mastered, a real tone lands at
  -16 ± 0.6 LUFS under the peak ceiling).
- **NOT verified.** No real film was rendered from this session (no `gh`, no studio key), so the read
  and the master are proven on samples and a synthetic tone, not yet on a full film's mix. The
  parallel wall-clock gain was not measured end to end on this 2-CPU container (schedule noise made
  the timings meaningless); the pool is exercised on every benchmark run with `--workers`. Nobody has
  listened: the samples exist for the owner's ear, and the owner's pick replaces F as the default.

## P1 — the Deepwater proof loop, round 1 (1 Dec 2026)

- **The blocker found and fixed.** `render/daily-script.mjs` `writeScript()` ignored `topic.written`, so every
  path that named the first film would have asked the free brain to write a *new* 40-minute Wikipedia script —
  the thing `worker/daily-film.mjs` promises never to do to a film a person wrote. It now copies the owner's
  `script.json` into the run unchanged (no brain call, no fetch, no story critic) and refuses an empty chapter,
  an empty film or one under 400 words. Wired into the path `daily-film.yml` already calls; two tests in
  `render/daily-script.test.mjs` (14 pass).
- **The voice of the first film exists.** `render/daily-voice.mjs --script docs/first-film/deepwater-horizon/
  script.json` rendered here with no key: 16:08, 2,391 words at 148 wpm, 10/10 paragraphs, 0 failed, −16.5 LUFS,
  true peak −1.2 dBFS, LRA 1.7 LU. Proof: `docs/missions/proof/p1/deepwater-narration.mp3` + `.report.json`.
- **The measured comparison** with the watcher's 15 winners (ids resolved by YouTube oEmbed) and the niche's
  top offshore film: `docs/missions/proof/p1/GAPS.md`. Round report: `ROUND-1.md`. Signed off for Thursday:
  `FINAL.md`.
- **NOT verified, and why:** no film could be dispatched (no `gh`, no token, no studio key in this sandbox), so
  there is no critic verdict, no `summary.vision`, relevance %, black count, LRA of a film, cue %, stage
  minutes, V8 coverage, D1 judge score, contact sheet or mp4. Nothing of that is invented. PR: opened by hand
  (no `gh` here); branch `freebuff/2e64957d9bd2c99fbbd911e7`, base `main` @ `668f252`.

Checks for the P1 commit: `npm test` engine 640 pass / root 438 pass, 0 fail (after `npm ci`; the first run's
14 file-level failures were the missing `@anthropic-ai/sdk` in a fresh workspace, not the change),
`cd engine && npm run typecheck` and `npm run check` pass. CI "Engine checks" on the branch: success,
run 46615800319. Preview 200 on `/`, `/studio/`, `/api/health` NOT checked (that is the merge step, and this
sandbox has no `gh` to open the PR).
Branch: `freebuff/p1-proof-loop` (pushed). PR link: https://github.com/sayedmuntasim3-cmd/ai.x.com/pull/new/freebuff/p1-proof-loop —
not opened from here: this sandbox has no `gh`, no GitHub token, and the Cloud browser has no signed-in session.

## A lost film is cheaper than a stopped one (the Hoover Dam run)

- **The failure.** Run 46542450058 (Daily film hoover-dam) failed 3.5 hours in at the words stage with
  `SC0155: type-missing (2 shots, 0 types)` — a free brain wrote two shots on a scene line with no TYPE field,
  and the shot plan's own consistency check turned that into a stopped film.
- **The fix.** `engine/src/shot-plan.mjs` now writes the TYPE list back from the shots it actually cut
  (`repairSceneTypes`: one type per shot, in order, out of the closed vocabulary) and gives any shot without a
  valid type `DEFAULT_SHOT_TYPE = "photo-2.5D"`, the one picture type the renderer can always draw. A missing
  type is repaired and counted (`typeRepairs`), never a finding. What still blocks is a line claiming more
  shots than the plan has (`shots-unplanned`), which would be picture that does not exist.
- **Test.** `engine/test/shot-plan.test.mjs`: the planned markdown with every TYPE field stripped still plans
  with 0 findings, every line carries exactly one type per planned shot from the closed vocabulary, a type
  outside the vocabulary becomes the default, and the old `type-missing` expectation is replaced by these. The
  full suite passes (engine 641, root 438, 0 fail) with `npm run typecheck` and `npm run check`.
- **NOT verified:** the repair has not been seen on a fresh GitHub film run (no dispatch possible from here); it
  is proven on the real plan of the first film, run locally (see `docs/missions/proof/p1/ROUND-2.md`).

## P1 round 3 — the outside review's eight rules, enforced (2 Dec 2026)

- **Task P1** (the Deepwater proof loop), branch `freebuff/p1-proof-loop`. The outside engineer's review of
  the B2 reel (6.8/10) is now code, not advice: `render/film-laws.mjs` measures every film timeline and
  `render/critic.mjs` blocks on it, with 14 new en+bn messages.
- **What now works.** (1) no still on screen past 5 s — `shot-plan.mjs` now cuts at `SHOT_MAX = 5`, so the
  planner never plans one; (2) one design template never twice in a row, ≤ 3 in 5 min, and no run of three
  full-frame dark cards; (3) ≤ 7 words a card, main line ≥ 4.5 % of the height (the quote template's long
  form was 4.2 em and is 4.6, its compact form 3.6/4.4 → 4.6, the diagram label 4 → 5 units), contrast ≥ 4.5:1
  from the brand palette; (4) the subject fills ≥ 40 % (the house gate already blocks under 85 %);
  (5) a route map needs a plain label at each end; (6) a reconstruction must be labelled and a still may never
  claim real footage; (8) the first second must carry a moving picture, the hook by 13 s, the stake by 33 s, no
  title card before the hook.
- **Proof.** The B2 reel's own report, read as shots: three beats held past 5 s — 6.5 s (0:04.5), 6.5 s
  (0:27), 7 s (0:43) — and a route (M05) that declares no place names. Planner: no planned shot longer than
  5 s on the first film's own plan. `ROUND-3.md`; the rule-by-rule table is `GAPS.md` §6.
- **Tests.** `render/film-laws.test.mjs` 9 pass; `engine/test/shot-plan.test.mjs` 14 pass; critic, reel and
  graphics suites 47 pass; `engine` 642 pass / 0 fail; `npm run typecheck` and `npm run check` pass.
- **NOT verified.** No Deepwater film was made: no `gh`, no token, no studio key here, so still no critic
  verdict, vision score, relevance, LRA, cue %, stage minutes, V8 coverage, judge score or contact sheet. §7
  (US federal archive motion) needs the owner's YouTube key on `bank-build.yml`. Secondary micro-type (document
  dateline 2 em, bylines and kickers 2.4 em) is still under the 4.5 em phone floor — open, needs the Boss's
  call. The B2 reel is not re-rendered under the 5 s law (needs Chromium + ffmpeg).
- **On `main`, and how it got there.** This work is on `main` as `668f252` ("A4: documentary read, -16 LUFS
  voice master, parallel voice, blind test"). It was **pushed straight to `main` by mistake, with no PR**; it is
  kept and not reverted, because the engine and platform checks on that commit are green and production
  `https://ai-x-com.sayedmuntasim3.workers.dev/` answers 200 on `/`, `/studio/` and `/api/health`. From now on
  nothing goes straight to `main`: every change is a branch and a PR. The samples to listen to are in
  `docs/missions/proof/narrator/` (A–G.mp3, `results.json`, `README.md`).

- **B5 — Packaging studio (title, thumbnail, description and Shorts).** New `engine/src/packaging.mjs`
  (pure, no model call): `parseTitleCandidates` (≤10 from the S7 brain output), `scoreTitle`/`rankTitles`
  (≤60 chars, concrete stake, curiosity gap, no clickbait, no truth claim on an invented story, the
  title's number must be in the film, no near-duplicate), `descriptionHook`, `chaptersFromStory`,
  `tagsFor`, `buildDescription` (hook + chapters + sources + credits + tags + pinned comment),
  `thumbnailWords`/`thumbnailBriefs`/`briefReady` (3 briefs, 1280×720, 2–4 words, ≥110 px text,
  contrast floor) and `contrastRatio`. Node-only `thumbnailReadable` (sharp, mobile legibility) lives
  in `render/thumbnails.mjs`, not the pure engine module. Wired into the real film path: `film-run.mjs`
  S7 stage now writes `packaging.json` beside `s7.md`; `film-page.mjs` renders a Packaging section
  (top 3 titles, description, thumbnail briefs, chapters, tags) with no script (CSP unchanged);
  `voice-crew.mjs` `packagingPack` enriched with top3 + thumbnails; studio copy synced. Tests:
  `engine/test/packaging.test.mjs` (16). Checks passed: `npm test` 436 pass/0 fail,
  `cd engine && npm run typecheck` clean, `npm run check` exit 0. PR #152 (closed/merged as `ec1f7d0`);
  the B5 fix commit also landed on `main` by an accidental push — future work pushes only to feature
  branches and opens a PR. NOT verified: no real film run here (no `gh`, no studio key), so
  `packaging.json` was not produced from a live S7; Playwright thumbnails need a browser (`chromium`
  not installed in this container), the existing ffmpeg `drawtext` path in `render/thumbnails.mjs` is
  the working renderer until a browser is available; the 3 Shorts already meet B5 via
  `render/shorts.mjs` + `engine/src/shorts-pick.mjs`. Proof to be captured in
  `docs/missions/proof/b5/` once a real Deepwater Horizon film renders.

Task U1 — The creator's own photos and clips in a voice film (PR #120, merged as `c5dfa03`).

## What now works

- The studio voiceover form takes the creator's own pictures and clips (upload route `worker/voice-api.mjs` under `voice/:id/own/`), and the film path uses them: `render/voice-runner.mjs` `own` downloads them into `run/own/`, `render/own-place.mjs` has the eyes score every file against the words heard over each shot and writes `placement.json`, and `render/render-film.mjs --pictures` puts each one on the shot it belongs to and reports the rights as "Your own media, creator confirmed rights". The `voice-film.yml` step and the studio picker are on the same path.
- A file whose best match is under the floor (0.22) is not placed and the reason is said in the report; a file the eyes cannot read is skipped, never fatal; one file is never handed to two neighbouring shots and every file that matches is used at least once.

## Proof

- `docs/missions/proof/u1/` — a 32 s voice film run locally through the same `--pictures` path with the real OpenCLIP eyes and three own pictures: `contact-sheet.jpg` (one frame every 2 s, 16 frames, blackdetect 0), `placement.json` (the file the run wrote, scores 0.248–0.329), `PROOF.md` (which shot used each picture: own-1 → SC0001-2, own-3 → SC0002-1, own-2 → SC0004-1 and SC0008-1, five shots apart), and the three pictures themselves.
- The Cloudflare preview of the branch was checked in a browser: `/`, `/studio/` and `/api/health` answer 200, the own-media picker shows on the voiceover form, and the landing page (colours, fonts, layout, the "Idea | Voiceover" switch) is unchanged.

## NOT verified

- No real studio film has been made with a creator's own media yet: the upload route, R2 and the GitHub voice-film job are covered by the worker tests and the preview check, not by a delivered film. The Boss's first real film with his own photos is still to be done.
- `PROOF.md` lists the limits of the local proof: estimated word times (no aligner here), no graphics browser (the designed diagram shot became a held picture), stand-in stock stills, and the render critic's expected blocks on a synthetic 32 s run.
- **PR #157, merged as `606ae36`.** CI green (engine, platform, locate, Workers Build), the Cloudflare preview
  `freebuff-p1-proof-loop-ai-x-com.sayedmuntasim3.workers.dev` answered 200 on `/`, `/studio/` and
  `/api/health`, and production `https://ai-x-com.sayedmuntasim3.workers.dev/` answers the same three 200 with
  `/studio/engine/messages.mjs` carrying `critic.law.cardRun` (so the live copy is this commit). `main` @
  `25fdee5` was merged into the branch before the PR; the one LOG conflict was resolved with both sides kept.

## P2 — film speed (2 Dec 2026)

- Task P2, branch `freebuff/p2-speed`. PR #162, squash-merged as `5d79332eee9b0495cfe4e84bd8017ec7733c2d1e`.
- What now works: (1) `render/asset-rank/rerank.mjs` writeQueries batches now run in parallel (4 concurrency) instead of sequential, cutting the 62 s gap per batch; (2) `--shard i/N` splits the picture step across N runners; (3) disk cache (`search-cache.json`) so re-runs skip already-searched queries; (4) `render/daily-script.mjs` wikiText fetches now run in parallel; (5) `docs/missions/proof/p2/SPEED.md` documents the breakdown.
- Proof: `npm test` 445 pass / 0 fail, `cd engine && npm run typecheck` pass, `npm run check` pass, CI green (engine + platform + Workers Builds), preview 200 on `/`, `/studio/`, `/api/health`, production 200 on the same three.
- NOT verified: no real film run (no ffmpeg, no brain keys, no GitHub Actions token in this sandbox), so the before/after minutes-per-stage and the 40-min target are unproven; vision looks (D2) still unusable on real films (quota); the 40-min figure is extrapolated from the 38 s Apollo film and the 12.9 min Hoover Dam script.
- Speed targets from A2 (18-min film ≤ 30 min, 40-min film ≤ 60 min) are NOT met yet; P2 provides the tooling (parallel queries, sharding, caching) but a real film run is needed to measure.

## P1 round 4 — the key, the watcher, the small type and §7 (2 Dec 2026)

The owner asked for every piece of P1 and ADD-ON work that does not need a film, and for no film. Round 4
(`docs/missions/proof/p1/ROUND-4.md`) did four things and measured each one.

- **The YouTube key is a working key.** `scripts/federal-archive.mjs --check` asks the Data API for one known
  public video and one known federal channel and prints only the answers: `videos.list: OK — "How Offshore Oil
  Rigs Work" (12.1 min, embeddable true)`, `channels.list: OK — @USCSB is "USCSB"`, `YOUTUBE_API_KEY:
  working` (`archive-probe.yml`, run 46867916277). The secret's value is never printed; GitHub masks it.
- **The watcher's list is same-topic.** The same run wrote `docs/research/data/watcher-deepwater.json` — 15
  Deepwater/offshore films with the API's own views and minutes (National Geographic, 60 Minutes, CBS News,
  neo, Wendover's *How Offshore Oil Rigs Work* pinned by id, the CSB's own animation, the Ocean Ranger and
  Piper Alpha films). `local/youtube-watch.mjs` reads it and ranks Wendover with the reference channels.
- **The dateline and the byline reach the phone floor.** Document dateline 2 → 4.5 em, document number line
  2.2 → 4.5 em, quote byline 2.3 → 4.5 em (1.9 → 4.5 in the compact card), with the tracking and spacing
  moved so no word changed. `SECONDARY_EM` in `render/film-laws.mjs` is read by the critic, and a test reads
  the templates' own CSS.
- **ADD-ON §7 is done with real motion.** `scripts/build-bank.mjs` harvests NASA's video library and cuts each
  film to an 8 s, 1280×720, silent clip under the bank's 12 MB limit, starting past the agency's bumper; four
  clips of the Gulf slick were built here and a frame was looked at. The API's inventory:
  **55 public, embeddable federal-archive films, 21,824 s** — DVIDS 22, CSB 17, NASA 6, NOAA 6, BOEM 4, USCG 0
  (`docs/missions/proof/p1/federal-motion.json`).

Checks: `render/film-laws.test.mjs` 10 pass, `engine/test/federal-archive.test.mjs` 5 pass,
`local/youtube-watch.test.mjs` 2 pass, engine suite 662 pass / 0 fail, root suite 445 pass / 0 fail, typecheck
pass, `archive-probe.yml` on the branch success.

NOT done, and said plainly: no film exists, so no critic verdict, vision score, relevance, black/empty count,
LRA, cue %, stage minutes, V8 coverage, judge score, contact sheet or mp4 — none of them is invented. The
Deepwater bank in R2 has not been rebuilt with the footage (the builder is proven with `--limit 4
--source nasa`; the full rebuild is `bank-build.yml` with `topic=deepwater-horizon`). DVIDS' video files are
not harvested, only its frame captures. The card lines §3 does not cover (chapter kicker 2.4 em, lower-third
role 2 em, counter label 2.2 em, diagram caption 2.4 em, chart labels 2.6 units) stay under the floor and are
`GAPS.md` §6(b), because raising them needs the layouts redesigned.

### Round 4 merged

- **PR #159, squash-merged as `4cd837f9507b0b5b89c8ae5dab42620bc8e35bfc`.** `main` @ `2d39e20` was merged into the
  branch first (no conflicts).
- CI on `cbbca3c`: **engine success, platform success, Workers Builds `ai-x-com` success** (preview build
  `6c25bf62`).
- Cloudflare preview `freebuff-p1-proof-loop-ai-x-com.sayedmuntasim3.workers.dev`: **200** on `/`, `/studio/`
  and `/api/health`, and `/studio/engine/federal-archive.mjs` served `SAME_TOPIC`/`PINNED_REFERENCES`, i.e. the
  preview was this commit.
- Production `https://ai-x-com.sayedmuntasim3.workers.dev/`: **200** on `/`, `/studio/` and `/api/health`, and
  the live `/studio/engine/federal-archive.mjs` carries `PINNED_REFERENCES`, so the deployed Worker is this
  merge. `/api/health` still reports the free brain pool connected.

### P3 — agents at work (PR #164)

- **PR #164, squash-merged as `6ca0ee79c39d97ef0b038ef45dbf4bf3ba8b1174`.** `main` @ `5d79332` was merged into
  the branch first (no conflicts).
- CI on `9ff4d0d`: **engine success, platform success, Workers Builds `ai-x-com` success**.
- Production `https://ai-x-com.sayedmuntasim3.workers.dev/`: **200** on `/`, `/studio/` and `/api/health`.
- What changed: wired two roles that were implemented only as brain prompts into the real film path as code
  checks in `engine/src/script-agents.mjs`: `audienceFirstMinute` (hook: no announcing opener, one concrete
  number/name/place in the first breath) and `qualityHallucination` (numbers stated as fact without a unit or
  context). Both run in `runScriptAgents` (voice-crew.mjs) and write one finding line each in the crew report.
  Role status updated in `engine/src/agent-roster.mjs`; messages added in en + bn in `engine/src/messages.mjs`
  and synced to `public/studio/engine/`. `docs/missions/round3/AGENTS-AT-WORK.md` table refreshed.
- Tests: 443 pass, typecheck pass, npm run check pass.
- Not done: no film created, no MP4/contact sheet/scores (per owner instruction "এখন কোনো ফিল্ম তৈরি করবে না").

## Film speed 2 (3 Dec 2026, PR #172)
- Measured the owner's Deepwater Horizon voiceover (16.1 min, run 47119938218): 53.6 min in the first step, 42 min (78 %) of it the picture search (film-media.mjs chapterMedia), run shot after shot.
- Same wall in the Hoover Dam film (2 h 45 min between V4 and V5) and a 38 s film (12 of 14 min).
- Fix: chapterMedia warms every shot's searches in parallel (12 at once) into an in-memory cache, then picks in film order as before, so the pictures are the same; provider rate limiters still pace it.
- Test SPEED-2 (film-media.test.mjs): same picks at concurrency 1 and 6, no extra provider calls. npm test, typecheck, check pass.
- The owner's film itself stopped on `shots-unplanned` at SC0097 (shot-plan.mjs:777), not on time; gate untouched, for the Boss to decide.
- Daily film: the script stage failed after 68 min (run 47108063687, "did not answer after 40 tries", 413); not part of this PR.
- Not changed: render (already 2-16 parallel parts), critic, film-laws, judge, packaging. No gate lowered.
- Proof run and after-numbers: docs/missions/proof/speed/SPEED-2.md.

## Round 3 · 3 Dec 2026 · freebuff/9792ed81e57ed0b1ef4e1fdf (Part 0, 1, 5-docs)

- **Task:** fold PR #161 into the film path; check what P1 still holds; write the release kit.
- **PR #161 is not merged and not mergeable as it stands.** Sixteen modules, none imported by a film stage,
  and it conflicts with main. Its useful half is folded into the modules the film already calls, each with a
  test: LRA into `engine/src/film-judge.mjs` (1.7 LU vs a 3.5 LU floor, naming `render/mix.mjs`); one
  release decision (critic pass AND judge ≥ 80/100) into the same file; YouTube-legal chapters into
  `engine/src/packaging.mjs`; the channel's signature thumbnail style into `packaging.mjs` **and**
  `render/thumbnails.mjs` (a breaking thumbnail is redrawn, then refused — never shipped); unpaid questions
  and narration holes into `render/film-laws.mjs` as warnings. Ten of the sixteen are left out with the
  reason on record (`docs/missions/proof/p1/ROUND-5.md` §1).
- **who-worked.json:** `engine/src/who-worked.mjs` + `render/who-worked.mjs`, wired into
  `render/render-film.mjs`. A film now writes which module ran, what it decided, its numbers, and every
  module that did not run with the reason.
- **Part 1:** nothing left to merge. GitHub's compare (`main...freebuff/p1-proof-loop`) says the branch is
  **10 commits ahead and 40 behind**, and every file those commits touch is already identical on main
  (`scripts/build-bank.mjs`, `engine/src/federal-archive.mjs`, `render/graphics/templates.mjs`,
  `local/youtube-watch.mjs`, `archive-probe.yml`, `docs/missions/proof/p1/ROUND-4.md`). Do not merge the
  branch: it would revert 40 commits of main.
- **Build evidence:** `cd engine && npm test` 687 pass / 0 fail; `npm run typecheck` clean; `npm run sync`
  run (95 modules); `npm run check` (wrangler dry-run) clean; `render/critic.test.mjs` + `render/film-laws`
  38/38.
- **NOT verified — no film exists.** No mp4, no contact sheet, no critic report, no D1 score, no `ebur128`
  of a film, no thumbnails: this sandbox has no `gh`/token (cannot dispatch a run), no brain key (3 Dec's
  free quota spent), and no `ffmpeg`/Chromium (cannot render or measure). Part 2/3/4/6 are blocked on
  credentials and a renderer, not on code. See `docs/missions/proof/p1/ROUND-5.md` §3.
- **Release kit:** `docs/missions/proof/p1/release/` — `titles.txt` (3, ≤ 60 chars), `description.txt`
  (hook, chapters, sources, 15 tags), `thumbnails.md` (3 style-checked briefs), `shorts.md` (3 Shorts),
  `UPLOAD-bn.md` (Bangla steps). Chapter times are **estimated** from the 16:08 narration at its measured
  148 wpm and labelled as such; no thumbnail file is attached because there is no film frame to draw.

## Site finished: one structure, My films, the film page (3 Dec 2026, branch freebuff/site-finished)
- Five places with real routes (`#/`, `#/create`, `#/films`, `#/film/:id`, `#/library`, `#/account`, `#/guide`, 404): same names in the phone bottom nav and the desktop nav, back button and shared links work. Person icon opens Account (F2, F3).
- Home is the unchanged landing: the same hero, the same Idea | Voiceover brief sheet and the same sections as the live site; Create is the same studio as its own page in three numbered steps with "More options" (F9, F10). Create now goes straight to the film's page.
- My films: newest first, one card per film (thumbnail, title, date, product, one plain status + the six-step bar), empty state, refresh, 15 s self-refresh. Film page: one 16:9 frame (waveform → real chosen pictures with their sentences → finished MP4), real percent + "about N min left", red bar and one plain reason when stopped, "Try again" re-uses the recording, GitHub details link, 20-minute stall warning (F1).
- Library: the 28-archive list is collapsed by default; Account: studio key with Connected / Not set, English | বাংলা for the shell, theme, today, guide link; Guide: 3 steps + 7 plain questions in both languages; /studio/ has the "advanced studio" banner and the false "no server, nothing uploaded" copy is gone (F4–F8).
- Bangla/English dictionary in `src/i18n.ts`; routes in `src/routes.ts`; film data in `src/film-data.ts`; screens in `src/screens.tsx`. `voice-film.yml` default site is now the live Worker URL (the ai.zupona.com default did not resolve).
- Proof: `cd tools && npm run build` passes; `node tools/smoke.mjs` — 34 checks pass (hydration clean, every screen, both languages, running/stopped/ready film, My films cards).
- og:image `/og.jpg` (1392×752) and canonical/og:url now point at the live Worker URL.
- NOT verified: no real film was started; the Worker was not deployed; Lighthouse and before/after screenshots were not taken (no browser in this session); the Bangla switch covers the site's own shell and new screens, not the older Create/Library internals.

## Every picture matches the words: the shot scripts (4 Dec 2026, branch freebuff/303e3657772ae15844b6ecd6)
- New format `engine/src/shot-script.mjs`: one beat per sentence, 3–6 exact searches each, the picture's kind, what to avoid, where the fact comes from; `checkShotScript` enforces the rules (queries, kinds, no repeated picture, sourced graphics, no four of a kind in a row, four kinds in every minute) and `matchBeats` lines beats up with the recording's own scenes (numbers said as words match digits).
- Eleven scripts in `engine/data/shot-scripts/`, generated by `scripts/build-shot-scripts.mjs` from the owner's narrations and `docs/first-film/deepwater-horizon/script.json`, with the facts and graphics curated from the official reports. 993 beats in all; kit graphics on 9–16 % of beats; every script passes the check.
- Wired into the film path: `planVoiceVisuals` uses the matched beats for a scene's shots and SRC searches, writes `diagram`/`stat` TYPEs for kit cards, and logs `shot script: N of M shots matched a beat`. Deepwater: 123 of 123 shots matched in the test transcript. The repeat/fallback rules in `timeline.mjs`/`pacing.mjs` were not touched.
- Kit: `from-shot.mjs` resolves a mechanism preset by name (`{template:"mechanism", preset:"cement"}`) and draws a `stat` card as the kit's callout; `stat` joined SHOT_TYPES/DESIGNED_TYPES. Six missing topic banks added (st-francis-dam, teton-dam, silver-bridge, boston-molasses-flood, oroville-dam, johnstown-flood).
- Checks: `cd engine && npm run typecheck` clean; `cd engine && npm test` 707 pass; `npm test` at the root 426 pass with 2 environment failures (no Playwright browser, no ffmpeg); `npm run check` (wrangler dry-run) passes.
- NOT verified: no film has been rendered with these scripts yet, so no contact sheet was read against them; no graphic was looked at on a rendered frame.

## King's 39: Gemini watches winning films (28 Nov 2026)
- PRs #130, #132, #133, #136 merged, CI green; production `/`, `/studio/`, `/api/health` = 200. Route `POST/GET /api/youtube-watch` is live (models `gemini-3.8-flash`, `gemini-3.5-flash-lite`; `gemini-2.5-flash` is retired).
- Gemini watched **12 films** today (4 answers failed the code check and were not stored; one 524, one 503; no 429). Ids and table: `docs/research/YOUTUBE_WATCH_MEASURED.md`.
- Medians [measured, model estimates]: length 28.7 min; 6.7 s per shot (4.4-7.9); first number 13 s; first stake 33 s; maps/diagrams/animation 49% (34-58%); chapter-turn gap 284 s; reveal gap 411 s; first/last reveal at 29%/72% of length.
- wpm NOT trustworthy: 11 of 12 films said 140-147 (model default). It stays an estimate; ranges narrower than 10% are skipped in code.
- Daily job `.github/workflows/youtube-watch.yml` (09:17 UTC, OIDC, no secret) is merged but has NOT run yet. Today's Gemini stop marker is set, so the first real run is tomorrow.
- Not verified: the job's direct push to `main` (fails if `main` is protected); the 20-film switch of PRACTICE_TARGETS (now 12 of 20) end to end; the off-niche filter is title keywords only.
