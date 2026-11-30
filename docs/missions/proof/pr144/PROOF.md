# PR #144 proof: one real film through `voice-film.yml`

Run: [46346019218](https://github.com/sayedmuntasim3-cmd/ai.x.com/actions/runs/46346019218) — the workflow's
own `selftest` path (`espeak-ng` speaks a lighthouse script on the runner; nothing is sent to the studio), on
`main` at `2eb3ef3`. Every job ended green (film, plan, part 1, part 2, join, finish).

| Measured | Value |
| --- | --- |
| Film | 71.97 s, 1920×1080, 30 fps, 19 shots, 9 scenes |
| Vision-picked (D2) | **0 of 16** — `summary.vision = {scored: 0, banned: 0, shots: 3, stopped: "the free vision model stopped answering (quota or an error)"}` |
| Illustrations (D3) | 0 — the self-test has no Worker endpoint, so the stage never ran (`illustrations: {cap: 0, made: 0, failed: 0}`) |
| Diagram cards (B3) | 0 — no sentence in this script matched `MECHANISM`, so no `diagram` shot was planned |
| Duck (B4) | 14 dB, and the critic received it (`mix.duckDb: -14`); the 12–18 dB check runs |
| Critic verdict | **block**, 13 findings |
| Black stretches | 2 (at 39.5 s and 64 s) — inside two Wikimedia WebM clips (`Rubjerg Knude`, `Cape Neddick`), which carry black frames |
| Flicker | 4 sudden brightness jumps (SC0002-1, SC0006-1, SC0009-2 ×2) |
| Picture relevance | 16 shots scored by OpenCLIP, mean 0.20 (floor 0.80 → 44 % of shots "relevant") |
| Loudness | −13.9 LUFS, true peak −1.6 dBTP, **LRA 0.6 LU** (target ≥ 3.5) |
| Designed moments with a sound cue | 50 % (target 70 %) |
| Clip too big to fetch | 1 (3289 MB, over the 400 MB limit → a text card stood in) |
| Depth camera | off for this render (`python3` failed in `render/depth/dept…`) |
| Contact sheet | `out/film.sheet-C1.jpg` |

Files kept here: `out/film.report.json`, `out/film.timeline.json`, `out/film.sheet-C1.jpg`, `out/film.srt`,
`out/autofix.json`, `out/film.master-gate.json`. The film MP4 itself stays in the run's artifact
(`voice-…-film`, 20 MB) and is not committed.
