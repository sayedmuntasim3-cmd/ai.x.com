# R1: a delivered quality-gate draft must fail the Actions run

Status: **code written and tested; delivery is blocked by the session token** (no `workflow` scope).

## The problem

`voice-film.yml`'s `finish` job already delivers a film that fails the release gate as a marked private
draft (`voice-runner.mjs deliver --draft`, `worker/voice-api.mjs` records `draft: true` and the reasons).
But the run itself still ends green: the gate's failure is only an Actions `::warning::`. So "the film was
delivered for inspection" and "the film passed" look the same in Actions.

## The change (in `quality-gate-verdict.patch`)

- `render/quality-verdict.mjs` (new): `runVerdict({ gatePassed, delivered })` returns `pass`,
  `quality-gate-blocked` or `technical-failure`. The CLI writes a `QUALITY_GATE_BLOCKED` step summary in
  English and Bangla and exits 1 only for a deliberate quality block.
- `engine/src/messages.mjs`: new `release.qualityGateBlocked` message (en + bn), synced to
  `public/studio/engine/messages.mjs`.
- `.github/workflows/voice-film.yml`:
  - the delivery step gets `id: deliver`;
  - one new last step runs only when `success() && steps.gate.outputs.passed == 'no' &&
    steps.deliver.outcome == 'success'`, so a real render/upload failure keeps the existing generic
    handler and is never relabelled;
  - the step is placed **after** "Tell the studio what stopped it", so the Studio's `done + draft` state
    is never overwritten by a generic "film machine stopped" message;
  - the `if: always()` artifact upload stays after it.
  - Thresholds, `GATES_VERSION`, `LIMITS`, `CRITICAL_GATES` and `release-gate.mjs` are untouched.
- `render/quality-verdict.test.mjs` (new): 5 tests — the verdict table, the summary text and exit code,
  the workflow contract (draft delivered first, generic handler before the verdict, verdict last, artifact
  `if: always()`), and a no-threshold-drift guard.

## Why this is a patch and not a normal commit

The session token is refused on push:

```
! [remote rejected] ... (refusing to allow a Personal Access Token to create or update workflow
  `.github/workflows/voice-film.yml` without `workflow` scope)
```

A token with `Workflows: Read and write` (or classic `workflow` scope) can apply it:

```sh
git checkout -b freebuff/quality-gate-workflow-verdict
git am docs/missions/patches/quality-gate-verdict.patch
```

## Checks run (on the patched tree, base `main` = `1cba44c`)

- `node --test render/quality-verdict.test.mjs`: 5 pass, 0 fail.
- `cd engine && npm test`: 1338 pass, 0 fail.
- `cd engine && npm run typecheck`: 0 errors.
- `render/voice-runner.test.mjs` + `worker/voice-api.test.mjs`: 35 pass, 0 fail.
- Root suite (627 tests): 574 pass, 5 fail — all environmental: 3 need `ffmpeg`/`ffprobe` and 2 need
  Playwright Chromium; neither is installed in this VM.
- `npm run check` (wrangler dry-run): passed.
- YAML parses (`js-yaml`).

## Not verified

No real workflow was dispatched (no owner authorization, no studio token). The red/green behaviour is
proven by the workflow contract test and the pure verdict function, not by a live Actions run.
