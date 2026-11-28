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
