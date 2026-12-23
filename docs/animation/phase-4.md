# [Animation 4/5] Animate narrated equipment operations in motion-kit

[PR #580](https://github.com/sayedmuntasim3-cmd/ai.x.com/pull/580) · [Verified replay](https://github.com/sayedmuntasim3-cmd/ai.x.com/actions/runs/51221770676) · [Engine checks](https://github.com/sayedmuntasim3-cmd/ai.x.com/actions/runs/51221770629) · [Rendered revision](https://github.com/sayedmuntasim3-cmd/ai.x.com/commit/08e09bf4a1a7aa0ddf2cfd5cdef75a369d5eeb41)

**Animation coverage score 2.6 → 2.7 / 10.** The film contains 14 cumulative replacement shots totalling 54.47 seconds. The before value comes from [phase 3](https://github.com/sayedmuntasim3-cmd/ai.x.com/actions/runs/51221744481). Each replay uses the same immutable [Teton master](https://github.com/sayedmuntasim3-cmd/ai.x.com/actions/runs/50524753032) with baseline 1.9. The existing frame judge measures the timeline share of maps, diagrams and animation against a 35–55% target. It does not assess visual fidelity or editorial quality.

## Findings

The bulldozer animation starts on the word “rock” immediately after the existing title. The five other machines are absent from this part of the narration. Independent samples exercised a turbine, centrifugal pump, lift gate, crane and rocket engine. The turbine was revised to show axial rotor rows. The mechanisms illustrate motion and flow without predicting equipment performance.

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
| SC0002-3 | geomap | 13.233 | 84 | – |
| SC0003-3 | dam | 23.100 | 102 | 25.380 |
| SC0032-1 | joint-flow | 255.533 | 92 | 256.120 |
| SC0033-2 | seal | 265.733 | 140 | 267.340 |
| SC0071-1 | Earth dam seepage | 543.967 | 84 | 544.460 |
| SC0079-1 | Slope movement | 610.967 | 150 | 612.900 |
| SC0079-2.2 | dozer | 618.980 | 120 | 618.980 |
| SC0090-1 | dam | 682.000 | 150 | 685.810 |
| SC0092-1 | surge | 696.500 | 117 | 699.790 |
| SC0125-2 | arching | 943.000 | 123 | 945.540 |
| SC0130-1.2 | crack-flow | 974.570 | 102 | 976.090 |
| SC0135-1 | filter | 1000.833 | 150 | 1004.590 |
| SC0165-2 | geomap | 1249.700 | 129 | – |
| SC0166-2 | geomap | 1257.000 | 91 | – |
