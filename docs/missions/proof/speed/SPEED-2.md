# SPEED-2: film speed, measured on a real voiceover

Brief: a film must come out much faster with exactly the same quality; every agent and check still runs.

## Before (measured, 3 Dec 2026)

Owner's Voiceover film, Deepwater Horizon, 968 s (16.1 min) of narration, run 47119938218
(workflow `voice-film.yml`, job `film`, step "Listen, write down every word, understand, master, find pictures"
= 53.6 min). Times come from the log lines of that run.

| Stage (log marker) | Minutes | Share |
|---|---|---|
| Install ffmpeg + faster-whisper | 0.9 | |
| Voice check + speech-to-text (small.en, 2395 words) | 1.5 | 3 % |
| Master the voice (dry) | 3.0 | 6 % |
| Brain V3 + V4 (understand, scenes; Groq 8,000 tokens a minute, paced) | 3.5 | 7 % |
| **Picture search (between V4 and V5; film-media.mjs chapterMedia)** | **42.0** | **78 %** |
| Brain V5 (Edit Director) + shot plan + crew | 3.3 | 6 % |
| Step total | 53.6 | |

The run then stopped on a plan check, not on time: `SC0097: shots-unplanned (4 shots on the line, 3 planned)`
(`engine/src/shot-plan.mjs:777`). Render, mix, critic, judge, packaging and upload therefore have no
numbers for this film. Not changed here: the gate is not mine to lower.

Earlier runs agree: the Hoover Dam film (run 46542450058, 43 min of voice) sat 2 h 45 min between its last V4
call (00:43) and its first V5 call (03:28), and a 38-second film (run 47023516669) spent 12 of its 14 minutes
there. The search ran shot after shot: for each shot, each query of its ladder, each provider, with a 9 s limit
on every call. `ZUPONA_MEDIA_CONCURRENCY=6` searched 6 shots at a time but with no shared cache, and a wait over 15 s
for a provider's rate slot made that search skip the provider (`skipped_busy`).

## Change (PR #172)

`engine/src/film-media.mjs`, `chapterMedia`: when concurrency is above 1, a first pass searches every shot at
once (12 at a time) into an in-memory cache with a throw-away use history. Each provider's rate limiter still
paces it, and a wait is queued (up to 5 min) instead of skipped. The second pass is the old sequential pass in
film order, so the 10-minute no-repeat rule and every pick are the same; its searches and its "is the file
reachable" checks are cache hits. A search the first pass could not answer is asked live, as before.
`.github/workflows/voice-film.yml`: `ZUPONA_MEDIA_CONCURRENCY` 6 to 12.

Same quality: test `SPEED-2` in `engine/test/film-media.test.mjs` (the same shots get the same pictures at
concurrency 1 and 6, and no extra provider call). No gate, critic, film-law or threshold was touched; every
agent still runs.

## After

(filled in after the proof run; see the table below)

## Unlimited voiceover (goal 2, PR "voice-unlimited")

Measured: the Deepwater film made 13 free-brain calls (gpt-oss-120b 10, qwen 3, about 3.3k prompt tokens each);
each Groq model allows 1,000 requests a day (worker/groq.mjs:5), the daily token limit is not in the code and
was not measured. The Worker's pool already rotates Groq, Gemini, Workers AI, Cerebras, Mistral, OpenRouter,
SambaNova. New: `neverStopBrain` (local/voice-film.mjs): when every free brain reports its day spent, the film
no longer stops (exit 4) but each later brain stage takes its existing code fallback, and the film writes
`brain-coverage.json` plus a log line naming the stages that ran on code. `ZUPONA_BRAIN_STOP=on` restores the old stop.
