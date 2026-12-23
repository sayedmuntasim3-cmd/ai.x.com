# [Animation 2/5] Reveal cross sections, filter layers and force paths on causal cues

[PR #578](https://github.com/sayedmuntasim3-cmd/ai.x.com/pull/578) · [Verified replay](https://github.com/sayedmuntasim3-cmd/ai.x.com/actions/runs/51221725727) · [Engine checks](https://github.com/sayedmuntasim3-cmd/ai.x.com/actions/runs/51221725643) · [Rendered revision](https://github.com/sayedmuntasim3-cmd/ai.x.com/commit/ac9e6ff28682fd34dfc40633ba646a28ae9089b0)

**Animation coverage score 2.2 → 2.5 / 10.** The film contains 8 cumulative replacement shots totalling 32.53 seconds. The before value comes from [phase 1](https://github.com/sayedmuntasim3-cmd/ai.x.com/actions/runs/51221779394). Each replay uses the same immutable [Teton master](https://github.com/sayedmuntasim3-cmd/ai.x.com/actions/runs/50524753032) with baseline 1.9. The existing frame judge measures the timeline share of maps, diagrams and animation against a 35–55% target. It does not assess visual fidelity or editorial quality.

## Findings

Five additional shots show flow through rock joints, sealing, load transfer, fracture flow and filter layers. They use the existing motion-kit cutaway, x-ray and exploded modes. The geometry is schematic. Lead and tail limits can shift the visual change away from a word close to a cut.

## Verification

The original overlay method failed a frame comparison. The multi-input replacement hit the time limit in earlier trials. The verified pass encodes one interval at a time and joins the segments, keeping the original audio stream. The pinned input SHA-256 was checked before the run.

- Full output measured 1304.908000 seconds, 39146 frames, 1920 × 1080 at 30 fps.
- The audio stream hash matched the input. Original assets and sound generation were left untouched.
- Every insert passed three decoded frame comparisons, at 10%, 65% and 92%. Each pair of 160 × 90 grayscale samples had mean absolute error below 6 on a 0–255 scale.
- The video was re-encoded inside the runner. No media was uploaded. The replay logs remain available after temporary runner storage is released.

## Insert timings

Times are seconds from film start. The cue column gives the narration anchor when available. A dash indicates a map. The comparisons test that clips reached the film. They do not test every frame or independently verify the words.

| Shot | Drawing | Start | Frames | Cue |
|---|---|---:|---:|---:|
| SC0003-3 | dam | 23.100 | 102 | 25.380 |
| SC0032-1 | joint-flow | 255.533 | 92 | 256.120 |
| SC0033-2 | seal | 265.733 | 140 | 267.340 |
| SC0090-1 | dam | 682.000 | 150 | 685.810 |
| SC0092-1 | surge | 696.500 | 117 | 699.790 |
| SC0125-2 | arching | 943.000 | 123 | 945.540 |
| SC0130-1.2 | crack-flow | 974.570 | 102 | 976.090 |
| SC0135-1 | filter | 1000.833 | 150 | 1004.590 |
