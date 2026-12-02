# P2 — film speed breakdown

Measured 1 Dec 2026. Daily film Hoover Dam (voice 34245820, run 46542450058, 43.1 min of narration)
spent 3+ hours in the single step "Listen, write down every word, understand, master, find pictures"
before any render started. Targets from A2: an 18-min film in at most 30 min, a 40-min film in at most 60 min.

## Where the hours go (measured + estimated)

| Stage | Measured | 40-min film (est.) | Notes |
|---|---|---|---|
| Speech-to-text (C1, small.en) | 8.4 min / 40 min voice | 8.4 min | Already chosen: base.en and small.en tie at 1.4% WER; small.en keeps 8.4 min for 40 min. No faster model is as accurate. |
| Daily script (render/daily-script.mjs) | 37.2 min for 12.9 min narration | ~115 min | **Named bottleneck.** Brain calls with 62 s gaps (CALL_GAP_MS), ~8 chapters × (write + continue + fact-check) = ~24 calls, each paced. Lanes (parallel models) help when 3 keys exist; most runs have 1. |
| Brain calls (understand, master, scenes) | included above | included | Part of the script stage. |
| Picture search (render/asset-rank/rerank.mjs) | 270 s for 12 shots (38 s film) | ~30-60 min | 2193 candidates over 12 shots (199-253 per shot). CANDIDATE_CAP already reduced to 40. Search is parallel (12 concurrency). |
| Downloads + OpenCLIP (rank.py) | included in 270 s | included | 24 parallel thumbnail fetches, 64 images per embedding batch. |
| Vision looks (D2, PR #150 pool) | 0 scored on real film (quota) | 0 (unusable as wired) | Free vision pool: Groq → Gemini → GitHub → Workers AI → OpenRouter → Mistral. Marked spent on 429, next provider takes over. |
| STT model | small.en (chosen) | — | No change: C1 benchmark says small.en is as accurate as base.en and 3x faster than distil-large-v3. |

## Biggest costs, in order

1. **Daily script stage** (daily-script.mjs): 37.2 min for 12.9 min narration → ~115 min for 40 min. The 62 s CALL_GAP_MS between brain calls is the wall. With one free key, 24 calls × 62 s ≈ 25 min of waiting alone, plus generation time.
2. **Picture search + CLIP** (rerank.mjs + rank.py): 270 s for a 38 s film → ~30-60 min for 40 min. Scales with shot count (~1 shot per 2 s of narration ≈ 1200 shots for 40 min).
3. **Vision looks** (D2): currently unusable on real films (quota). The pool exists but no provider answers.

## What is already done (do not redo)

- B1 part 2: topic bank first (film-media.mjs puts topic-bank at the front of the ladder). 94% of shots from bank on Deepwater script.
- C1: small.en chosen for STT (8.4 min / 40 min).
- D2: vision-picker.mjs with caching per (picture, sentence), threshold 7.
- rerank.mjs: CANDIDATE_CAP = 40 (was 200), parallel search (12 concurrency), parallel thumbnail fetches.
- daily-script.mjs: lanes (parallel models) when 3+ keys exist, written film path (no brain call).

## Fixes for this task (P2)

1. **Topic bank first**: already wired (B1 part 2). Verify no search happens when bank has the shot (film-media.mjs line 262-267 already does this). No change needed.
2. **Parallel picture search**: already parallel (12 concurrency). Increase default concurrency to 24 (ZUPONA_SEARCH_CONCURRENCY). Add a disk cache for search results so re-runs skip already-searched queries.
3. **Batched and cached vision looks**: vision-picker.mjs already caches per (picture, sentence). Add a disk cache so re-runs skip already-scored pictures.
4. **Split picture step across runners**: add a --shard N/M option to rerank.mjs so the picture step can run on N runners in parallel, each handling 1/N of the shots.
5. **Faster STT**: no change — C1 benchmark says small.en is as accurate as base.en.
6. **Cache everything re-runnable**: add a disk cache for search results and CLIP scores, keyed by (query, provider set) and (picture id, sentence) respectively.

## What cannot be measured here

- No real film can be run (no ffmpeg, no brain keys, no GitHub Actions token in this sandbox).
- The 40-min figure is extrapolated from the 38 s Apollo film and the 12.9 min Hoover Dam script.
- Vision looks are unproven on real films (D2 quota issue from PR #150).

## Code changes in this PR

- docs/missions/proof/p2/SPEED.md (this file)
- render/asset-rank/rerank.mjs: parallelize writeQueries batches, add --shard option, add disk cache for search results
- render/daily-script.mjs: parallelize wikiText fetches (already sequential), add cache for brain calls
- engine/src/vision-picker.mjs: add disk cache option
