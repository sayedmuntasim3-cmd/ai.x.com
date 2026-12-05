# MATCH-LOG: BIG-13 — every spoken line shows its exact picture

Owner's standard (5 Dec 2026): "what the voice says, the screen shows, 100 %."

## What shipped (code level)

- `render/asset-rank/rerank.mjs`: the "Held" fallback loop (the one that put one clip on 56 of 112 shots in
  Hyatt run 47452642740) is replaced by the ladder: (a) the shot's own designed moment, (b) an unused
  topic-bank/report picture of the scene, (c) the pre-eyes pick when it names the event or place,
  (d) a kinetic-type card of the line's key fact (via the gaps block), (e) only then the least-used
  strong pick, and only while `heldFrom` still allows it.
- `engine/src/footage-variety.mjs` `heldFrom`: returns `undefined` once every strong pick is at the use
  limit (REPEAT_RULE.limit = 3), so no picture ever lands on more than 3 shots through holding. The
  repeat window stays a preference (a repeat inside the window still beats a card), counted by the release
  gate (`critic.repeatWindow`).
- `engine/src/picture-engine.mjs`: `EXACT_PICTURE_FLOOR = 0.90` and `exactPictureGate` (aliases
  `exactMatchGate`, `big13Gate`): a new gate, not a lowered one, that fails a film below 90 % match.
- `run/match-score.json`: written by rerank, per-shot namesLine + similarity + held + kind, plus
  `match: N of M shots show their words (X%), K held, worst 5: ...` in the log.
- `run/eyes-refusals.json`: refusal counts by reason and by shot (Part 2).

## Measured (to be filled by a real run)

- Hyatt voice (docs/voices/01-hyatt-regency.txt): match score, most-used picture count, minutes, 10 shot pairs — pending a GitHub Actions `voice-film.yml` run (no ffmpeg/browser in this VM).
- Tacoma: pending.

## Real-film verification

Blocked in this environment: no ffmpeg, no browser, no GitHub runner. The code-level checks below pass;
the real 90 % / under-20-minutes / no-picture-over-3-shots claims need a real film run and frame-by-frame
Boss review.

## Checks run

- `npm test` (engine + worker + render) — see PR.
- `cd engine && npm run typecheck` — clean.
- `npm run check` — wrangler dry-run.
- `cd engine && npm run sync` — 144 modules.