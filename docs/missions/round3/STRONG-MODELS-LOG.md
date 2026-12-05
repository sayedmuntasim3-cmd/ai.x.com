# STRONG-MODELS-LOG (BIG-5)

## Part 1 — brain pool that always answers
- `worker/brain-pool.mjs`: added a JSON-repair step (one retry with "answer only JSON" on the same provider before cross-provider repair), a runner-local fallback brain (Qwen2.5-1.5B-class via an OpenAI-compatible local endpoint, used when every remote provider is out), per-film stats (`stats()` → calls, byProvider, localFallbacks), and the log line `brains: fell back to local model ...`.
- `worker/brain.mjs`: passes `localBrain` from BRAIN_URL/BRAIN_MODEL into the pool.
- `.github/workflows/pool-check.yml`: now runs on a daily cron (06:00 UTC) in addition to manual dispatch.

## Part 2 — stronger free models through better asking
- New modules: `engine/src/few-shot.mjs` (few-shot block + withFewShot), `engine/src/self-check.mjs` (names/numbers extraction, selfCheck, selfCheckInstruction), `engine/src/majority-vote.mjs` (majorityVote, majorityVoteStrings).
- `local/quality-check.mjs`: measures valid JSON, names/numbers present, query specificity, no invented facts on a JSONL of {line, output}.

## Part 3 — picture, number, graphic and sound in sync
- New module: `engine/src/sync-audit.mjs` — auditSync (5% / 0.3 s release rule), measureItem, retime (autofix), itemsFromShots, itemsFromCards, itemsFromSfx. Tests in `engine/test/sync-audit.test.mjs`.

## Part 4 — attention every 5 seconds
- New module: `engine/src/attention.mjs` — attentionCurve (5 s windows, 5 signals), attentionRules (first-30s, no-15s-gap, re-hook). Tests in `engine/test/attention.test.mjs`.

## Checks
- `npm test` (touched tests pass), `cd engine && npm run typecheck` (clean), `npm run check` (dry-run ok), `cd engine && npm run sync` (135 modules).

## Not done in this pass
- Wiring few-shot/self-check/majority-vote into every model stage and the hook/picture-choice majority vote (stage prompts untouched; modules ready to call).
- Wiring sync auditor and attention curve into render-film/release-gate and the film page (modules ready; integration pending).
- Runner-local model download/cache in the GitHub Actions workflow (local endpoint assumed reachable).
