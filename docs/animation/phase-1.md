# [Animation 1/5] Synchronize procedural 3D failure reconstructions with spoken events

[PR #577](https://github.com/sayedmuntasim3-cmd/ai.x.com/pull/577) · [Verified replay](https://github.com/sayedmuntasim3-cmd/ai.x.com/actions/runs/51221779394) · [Engine checks](https://github.com/sayedmuntasim3-cmd/ai.x.com/actions/runs/51221779277) · [Rendered revision](https://github.com/sayedmuntasim3-cmd/ai.x.com/commit/1011fd721ed5f4f7556039ccd7aaeb216512e4b5)

**Animation coverage score 1.9 → 2.2 / 10.** The film contains 3 cumulative replacement shots totalling 12.30 seconds. The before value comes from the original Teton scorecard. Each replay uses the same immutable [Teton master](https://github.com/sayedmuntasim3-cmd/ai.x.com/actions/runs/50524753032) with baseline 1.9. The existing frame judge measures the timeline share of maps, diagrams and animation against a 35–55% target. It does not assess visual fidelity or editorial quality.

## Findings

The breach and surge use a one-dimensional shallow-water solver with a perspective mesh. Bridge spans rotate about a hinge, and floor impacts use an inelastic stack. The bridge and building were previewed separately. Teton exercises only the dam and surge models. Erosion, spray, dimensions and compressed time are illustrative. These models cannot establish a particular failure sequence.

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
| SC0090-1 | dam | 682.000 | 150 | 685.810 |
| SC0092-1 | surge | 696.500 | 117 | 699.790 |
