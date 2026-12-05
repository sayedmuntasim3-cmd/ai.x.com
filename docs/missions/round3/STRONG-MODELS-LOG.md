# STRONG MODELS AND SYNC — BIG-5 log

**What this PR does (5 Dec 2026): Part 3 (sync with the voice) and Part 4 (attention every 5 s), both as code
that measures and fails.** Parts 1 and 2 (the always-answering brain pool with budgets in R2, the few-shot and
majority-vote asking) are not in this PR and are listed at the end with what they still need.

---

## Part 3 — every picture, number and cue measured against his own voice

`engine/src/sync-audit.mjs` (new) takes the shot plan and the recording's words (`run/words.json` — the words
carry their own start and end, so the recording **is** the clock) and measures:

| Item | Measured against | Rule |
|---|---|---|
| every picture cut | the word its cut lands on (inside a word's own span counts as on it, 0.02 s slack) | within 0.3 s |
| every number card (the plan's designed types: stat, kinetic-type, quote, document, timeline, diagram, or a counter) | the moment the voice says that number — digits, or "sixteen hundred" for 1600 | within 0.3 s |
| every sound cue | the picture change it belongs to (or its own `at` when it names one) | within 0.3 s |

- `syncFindings()` turns that into the `quality-timeline-qc` agent's report: a warning per item over the rule,
  and **one block** when more than 5 % of the measured items are late — the task's own gate, not a new one.
  The block reaches the critic through `agents-plan.json`, which is what the auto-fix loop and the release gate
  already read.
- `local/voice-film.mjs` runs it on the finished plan, writes `run/sync-audit.json`, prints one line
  (`voice.sync`: items measured, share within, how many late) and adds the findings to the crew's findings
  **before** the Boss round, so a late scene can be re-timed in the same round.
- No word timings (an Idea film, a resumed run without words) → the audit says so and claims nothing; it never
  reports a pass it did not measure.

**Tests:** `engine/test/sync-audit.test.mjs`, 7 tests — words from `words.json` or a bare array; a moment inside
a word is on it and a moment in a pause is not; a number found in digits and in words; a cut on a word start
passes and a cut two seconds after the last word fails; a card on the spoken number is 0.00 s off and a card six
seconds later is 6.1 s off (and fails the film); a cue 0.05 s after its cut passes; no timings means no claim.

## Part 4 — attention measured every 5 seconds

`engine/src/retention-proxy.mjs` keeps the old per-scene proxy untouched and adds `ATTENTION` (frozen: 5 s
windows, 15 s without a change is a gap, the first 30 s needs a change every 3 s, the disaster by 10 s, a number
by 20 s, a re-hook every 180 s, a window under 2 points is weak) and `attentionCurve()`:

- a **5-second window** scores up to 5 — a picture change in it, a figure on screen, movement in the frame, a
  sound event, an open question still unpaid (`open-loops.mjs` supplies them);
- **findings** in the house's own words: `attention.hookCuts` (how many cuts the first 30 s actually had, and
  how many it needed), `attention.disaster`, `attention.number`, `attention.gap` (with the from/to seconds);
- the **weak windows** carry the fix the task asks for — "re-plan with a stronger picture, a mechanism
  animation or a designed card (the Boss round)" — and are appended to the crew's findings, so the Boss round
  in `voice-boss.mjs` sees them;
- the **curve** (`curve: [{ at, points }]`) is written to `run/attention.json` next to the score, the changed
  share, the gaps and the first-30 record; the run prints `voice.attention`.

**Tests:** `engine/test/attention-curve.test.mjs`, 7 tests — the old proxy is untouched; a film cutting every
3 s passes the first-30 rule with 10 changes and no gaps while a 60 s single picture fails with one 60 s gap;
windows are 5 s and count the five things (a paid question stops counting); the disaster/number rules produce
findings when missed; a weak window carries the Boss-round advice; an empty film is empty, not a pass; the
numbers are the task's own and frozen.

**A bug the tests found and this PR fixes:** `Number(null)` is `0`, so a film that never showed a number was
read as showing one at second 0 and passed its own rule. Both `disasterAt` and `firstNumberAt` now treat
`null`/`undefined` as "never" before converting.

## Part 5 — report

- This file; `docs/AGENT_MAP.md` (place 5 gains the two rows); `docs/AGENTS_AT_WORK.md` (the two rows, marked
  as voiceover-only for now).
- `engine/src/agent-roster.mjs`: the `quality-timeline-qc` note now names `sync-audit.mjs`.
- Messages added in English and Bengali: `voice.sync`, `voice.attention`, and the finding codes the gates emit
  (`critic.sync`, `attention.hookCuts`, `attention.disaster`, `attention.number`, `attention.gap`). The
  architecture test that requires every code in both languages is why this is part of the same PR.

## Not done, and exactly what it needs

1. **Part 1, the brain pool that always answers.** Needs each provider key on the runner and a real network;
   this VM has neither, so numbers from here would be invented. It also needs `worker/brain-pool.mjs`'s real
   provider list and the R2 budget store read, and `pool-check.yml`'s result shown on `/studio/`.
2. **Part 2, few-shot and majority vote on the model stages.** Needs the 50-line fixed test set and actual
   answers from the free providers to measure before/after; the 11 shot scripts and the craft ledger are in the
   repo, the answers are not.
3. **Part 3's other half:** the SFX and the music drop are placed by `render/dynamics.mjs` at render time, so
   the cue half of the audit runs on the plan's own cues here; measuring the mix's real cue list needs a render
   (no ffmpeg on this VM).
4. **The film page chart** for `attention.json` is not drawn yet; the data is written and the run prints the
   score.
5. **No real film was measured here.** There is no `run/` with `words.json` in this VM. The numbers in this
   log are test outcomes, not a film's sync rate — a real one comes from the next voiceover run's
   `sync-audit.json` and `attention.json`.

---

## Second pass (freebuff, branch freebuff/big5-strong-models-sync, landed by the Boss in a separate PR)

Its sync module duplicated the one above (#250, which had been stranded on the BIG-6 branch until #255), so it is kept, not deleted, as `engine/src/sync-retime.mjs` (test `engine/test/sync-retime.test.mjs`). Its attention curve is `attentionWindows` in `engine/src/attention.mjs` (renamed from `attentionCurve`, which `retention-proxy.mjs` already exports). Neither is wired into the film yet; the wired ones are `sync-audit.mjs` and `retention-proxy.mjs`.


### Part 1 — brain pool that always answers
- `worker/brain-pool.mjs`: added a JSON-repair step (one retry with "answer only JSON" on the same provider before cross-provider repair), a runner-local fallback brain (Qwen2.5-1.5B-class via an OpenAI-compatible local endpoint, used when every remote provider is out), per-film stats (`stats()` → calls, byProvider, localFallbacks), and the log line `brains: fell back to local model ...`.
- `worker/brain.mjs`: passes `localBrain` from BRAIN_URL/BRAIN_MODEL into the pool.
- `.github/workflows/pool-check.yml`: now runs on a daily cron (06:00 UTC) in addition to manual dispatch.

### Part 2 — stronger free models through better asking
- New modules: `engine/src/few-shot.mjs` (few-shot block + withFewShot), `engine/src/self-check.mjs` (names/numbers extraction, selfCheck, selfCheckInstruction), `engine/src/majority-vote.mjs` (majorityVote, majorityVoteStrings).
- `local/quality-check.mjs`: measures valid JSON, names/numbers present, query specificity, no invented facts on a JSONL of {line, output}.

### Part 3 — picture, number, graphic and sound in sync
- New module: `engine/src/sync-retime.mjs` — auditSync (5% / 0.3 s release rule), measureItem, retime (autofix), itemsFromShots, itemsFromCards, itemsFromSfx. Tests in `engine/test/sync-retime.test.mjs`.

### Part 4 — attention every 5 seconds
- New module: `engine/src/attention.mjs` — attentionWindows (5 s windows, 5 signals), attentionRules (first-30s, no-15s-gap, re-hook). Tests in `engine/test/attention.test.mjs`.

### Checks
- `npm test` (touched tests pass), `cd engine && npm run typecheck` (clean), `npm run check` (dry-run ok), `cd engine && npm run sync` (135 modules).

### Not done in this pass
- Wiring few-shot/self-check/majority-vote into every model stage and the hook/picture-choice majority vote (stage prompts untouched; modules ready to call).
- Wiring sync auditor and attention curve into render-film/release-gate and the film page (modules ready; integration pending).
- Runner-local model download/cache in the GitHub Actions workflow (local endpoint assumed reachable).
