# FREE-POWER: more voiceover films a day, same or better quality, free models only

Measured 3 Dec 2026 on the owner's Deepwater film (16.1 min, run 47119938218) and the code's own limit notes.

## Per film (16 min voice, 248 shots)
- **Brain: 13 calls** (V3 x2, V4 x3, V5 x6 Edit Director batches, V6, V7; gpt-oss-120b 10, qwen 3), about 3.3k prompt tokens each: ~45k prompt + ~15k reply tokens. A 40-min film is ~35 calls (~150k tokens).
- **Vision: not measured.** The film died before the eyes step; D2 scored 0 pictures on the Hoover film (quota). The code caches per (picture, sentence), so the count is up to shots x 4 candidates (~1,000 looks for 248 shots) unless OpenCLIP decides first. Measure this first.
- The picture search uses no brain.

## Limits (from code; "doc" = vendor page, not re-checked today)
| Provider | Limit | Source |
|---|---|---|
| Groq gpt-oss-120b / qwen3.8-27b / gpt-oss-20b | 1,000 req/day, 8,000 tokens/min each; tokens/day not in code (vendor doc: ~200k/day on 120b, **unverified**) | groq.mjs:5 |
| Gemini free | 20 req/day per model (measured) | brain-pool.mjs:38 |
| Workers AI | 10,000 Neurons/day, 300 req/min | brain-pool.mjs:48 |
| SambaNova free | 20 req/min, 20 req/day, 200k tokens/day per model (4 models) | brain-pool.mjs:88 |
| Cerebras | $5 trial, 30 days, 5 RPM, 1M tokens/day; not renewing | brain-pool.mjs:58 |
| Vision pool (Groq, Gemini, Workers AI, OpenRouter, Mistral) | Groq vision 1,000 req/day; Gemini 20/day/model | groq.mjs:160, vision-pool.mjs:177 |

## Films per day today (16-min film)
- By Groq requests: ~75 per model. By Groq tokens (if ~200k/day/model): **~3 per model, ~8-9 across the three**. SambaNova adds ~6 (20 req x 4 models / 13). Gemini adds 1. So **about 8-15 a day, bounded by tokens, not requests**; 40-min films: a third of that. Time is the other wall: 8,000 tokens/min means ~13 calls take ~8 min.

## Top 5 changes, by films/day gained per hour of work
1. **Measure the real daily tokens per provider** (log the 429 text and the headers `x-ratelimit-*` per film, 1 h). Turns the unverified rows above into facts.
2. **Cache brain answers per (stage, input hash) in R2** (2-3 h). A re-make, a resume or a second film on the same topic then costs 0 calls; the Deepwater film has 3 V4 and 6 V5 calls that re-run on every resume.
3. **Trim prompts: send each batch only what the stage reads** (the role-craft text is repeated in every call; 2-3 h). Fewer prompt tokens is directly more films a day, quality unchanged if the answer checks stay.
4. **Code does what code can** (3-4 h each): 56 director problems were repaired in code anyway; V6/V7 (1.1k tokens) and the QA squad can be rules first, brain only for what rules flag.
5. **Add the free keys not yet set** (30 min each, owner creates the account): SambaNova (+~6 films/day), Cerebras trial (+~15/day for 30 days, then gone), NVIDIA NIM free tier (not in the pool; ~1 h to add a provider; its limit must be read from its page first). For vision: a local OpenCLIP score decides clear cases so only unclear pictures cost a vision call (rerank.mjs already does part of this; 3-4 h to finish).

Rule for all five: no gate, critic or threshold is lowered; PR #174 makes a spent pool finish in code and says which stages did, so a quality loss is visible.
