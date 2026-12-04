# ROUND-5 — the film is still not made, so there is nothing to measure

**Read this line first: this round has no film measurement, because no film exists.** Every number a
ROUND-5 would carry (contact sheet, black frames, seconds per shot, graphics share, relevance %, LUFS,
LRA, cue coverage, D1 score, minutes per stage, the side-by-side with the winners) is missing on purpose.
Inventing one of them would be worse than this file.

Round 5 in this session did two things that can be done without a film, and both are proven by tests:

1. the useful half of the unmerged PR #161 is folded into modules the film already calls (below), and
2. the channel's signature thumbnail style is now enforced on every thumbnail a film ships.

## 1. What changed in the film path this round

| folded from (PR #161, never imported) | into (already on the film path) | what it now does on a film | test |
|---|---|---|---|
| `voice-quality.mjs` | `engine/src/film-judge.mjs` | LRA is scored: 1.7 LU (the voice alone) earns 5 of 10 and names `render/mix.mjs` as the gap; 3.5 LU earns all 10; a report with no LRA is **unmeasured**, never zero | `engine/test/film-judge.test.mjs` |
| `release-board.mjs` | `engine/src/film-judge.mjs` | one release decision: critic **pass** AND judge **≥ 80/100 (8/10)**, with the failed checks named | same file |
| `yt-description.mjs` | `engine/src/packaging.mjs` | `chapterRhythm()`: YouTube's structural rules are problems (≥ 3 chapters, 0:00 first, ≥ 10 s apart, ≤ 15, labels ≤ 60 chars); the winners' 90–180 s rhythm is a warning | `engine/test/packaging.test.mjs` |
| `thumb-variants.mjs` | `engine/src/packaging.mjs` + `render/thumbnails.mjs` | every thumbnail brief is planned and checked against `engine/data/thumbnail-style.json` before a frame is drawn; a breaking brief is redrawn (fewer words, words at ≥ 15 % of frame height), and if it still breaks it is **refused, never shipped** | same file |
| `open-loops.mjs` | `render/film-laws.mjs` | a question the film asks and never answers is reported (`unpaidLoop`, warn) | `render/film-laws.test.mjs` |
| `story-arch.mjs` | `render/film-laws.mjs` | a stretch of picture with no narration over 60 s is reported (`narrationGap`, warn); a timeline with fewer than 12 spoken lines is **unmeasured**, not passed | same file |

Not folded, with the reason, so the decision is on the record:

- `doc-style.mjs`, `film-quality.mjs` — a second style score and a second 0–100 film score. The critic
  already measures shots per minute, variety, density and designed moments, and the judge is one score.
- `retention-proxy.mjs` — its scene score is built from shot length and designed moments, which the judge's
  `cuts`/`graphics` checks already compare against measured films; a proxy of a proxy.
- `progress-motif.mjs` — its quantity match reads numerals (`4.9 million`), and this script spells every
  number as words (`four point nine million`), so on this platform it would report nothing.
- `jit-context.mjs` — a just-in-time card check needs a `subject` on each shot; the timeline a film builds
  carries none, so it would report "subject not found" for every card.
- `media-search-opt.mjs`, `dvids-video.mjs`, `license-check.mjs` — the bank and the ranker already refuse
  small files, non-public-domain sources and unsourced pictures (`engine/src/topic-banks.mjs`,
  `render/asset-rank/`); a second copy of those rules would be the second copy the owner forbids.
- `map-anim.mjs` — the route template already draws from place to place with names; its haversine timing
  can only be judged by looking at a rendered map, and no renderer runs in this sandbox (see §3).

## 2. who-worked.json — every film now writes it

`engine/src/who-worked.mjs` (pure) + `render/who-worked.mjs` (reads the run) are wired into
`render/render-film.mjs`: a finished film writes `who-worked.json` and `who-worked.md` next to the mp4. A
row says **ran** only when that stage's report is on disk, and carries the numbers from that report; a
stage that exists but produced nothing is listed as **did not run** with the missing file as its reason.

This is the table such a film will carry (the thirteen stages the film path owns). **None of them has run
on a Deepwater film yet, because no film has been rendered** — so the table below is empty of numbers by
design, and is shown as the shape the record takes:

| module | role | ran | what it decided | numbers |
|---|---|---|---|---|
| voice intake (local/voice-film.mjs) | voice | **no** | did not run — no film was rendered in this session | – |
| speech-to-text (render/voice-runner.mjs) | words | **no** | did not run — no film was rendered | – |
| understanding (render/voice-runner.mjs) | story | **no** | did not run — no film was rendered | – |
| pictures plan (local/voice-film.mjs) | pictures | **no** | did not run — no film was rendered | – |
| pictures (local/voice-film.mjs) | pictures | **no** | did not run — no film was rendered | – |
| script agents (engine/src/script-agents.mjs) | story | **no** | did not run — no film was rendered | – |
| motion vision pool (worker/vision-pool.mjs) | eyes | **no** | did not run — no film was rendered | – |
| film laws (render/film-laws.mjs) | laws | **no** | did not run — no film was rendered | – |
| critic (render/critic.mjs) | critic | **no** | did not run — no film was rendered | – |
| mix (render/mix.mjs) | mix | **no** | did not run — no film was rendered | – |
| packaging (engine/src/packaging.mjs) | packaging | **no** | did not run — no film was rendered | – |
| thumbnails (render/thumbnails.mjs) | packaging | **no** | did not run — no film was rendered | – |
| judge (engine/src/film-judge.mjs) | judge | **no** | did not run — no film was rendered | – |

The narration itself is measured, and is the only real film artefact that exists (`FINAL.md` §1):
2,391 words, 968.08 s, −16.5 LUFS, true peak −1.2 dBFS, **LRA 1.7 LU**. That last number is why the judge
now scores LRA: the mix has to supply the dynamics the voice cannot.

## 3. Why no film could be made in this session — exactly

1. **No way to start a run.** This sandbox has no `gh`, no GitHub token and no studio key, so
   `gh workflow run` and `POST /api/films` are both unavailable. Only `main` is fetchable (via the chat's
   git bridge); other branches were read as public tarballs.
2. **No brain.** No `GROQ_API_KEY`, `GEMINI_API_KEY`, `OPENAI_API_KEY`, `PIXABAY_API_KEY` in the
   environment, and the Boss's own note says 3 Dec's free quota was spent. A film needs many brain calls
   for the shot plan and the picture queries.
3. **No renderer.** `ffmpeg`, `ffprobe` and Chromium are absent and there is no `sudo` to install them, so
   even a hand-built timeline could not become an mp4, a contact sheet, or an `ebur128` reading.
4. **The narration is here** (`deepwater-narration.mp3`) — the one input a Voiceover → video run needs.

So Part 2's film, Part 3's measurement, Part 4's fix loop, and Part 6's second film are blocked on
credentials and a renderer, not on code. What the next run must do, in order, once it exists:

1. start the Voiceover → video film with `deepwater-narration.mp3` and topic `Deepwater Horizon, 2010` at
   1920×1080 (or close GAPS §4 so `daily-film.yml` can be pointed at the written film);
2. take `who-worked.json` from that run and paste its table into ROUND-6;
3. measure with `render/critic.mjs` + `render/film-judge.mjs` (the LRA check now included) and write the
   contact sheet, the black-frame/logo/repeat/fit list, and `ebur128` at the top of ROUND-6;
4. fix the biggest blocker with a test, re-render, and keep going until the critic passes and the judge
   is ≥ 80/100. Every threshold in `render/film-laws.mjs`, `render/critic.mjs` and
   `engine/src/film-judge.mjs` is untouched by this round.
