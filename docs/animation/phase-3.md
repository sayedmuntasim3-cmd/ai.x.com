# [Animation 3/5] Compose engineering explanations from unfamiliar narration

[PR #579](https://github.com/sayedmuntasim3-cmd/ai.x.com/pull/579) · [Verified replay](https://github.com/sayedmuntasim3-cmd/ai.x.com/actions/runs/51221744481) · [Engine checks](https://github.com/sayedmuntasim3-cmd/ai.x.com/actions/runs/51221744472) · [Rendered revision](https://github.com/sayedmuntasim3-cmd/ai.x.com/commit/4c6790bfc84a70922dbef029e072c61086f81c14)

**Animation coverage score 2.5 → 2.6 / 10.** The film contains 13 cumulative replacement shots totalling 50.47 seconds. The before value comes from [phase 2](https://github.com/sayedmuntasim3-cmd/ai.x.com/actions/runs/51221725727). Each replay uses the same immutable [Teton master](https://github.com/sayedmuntasim3-cmd/ai.x.com/actions/runs/50524753032) with baseline 1.9. The existing frame judge measures the timeline share of maps, diagrams and animation against a 35–55% target. It does not assess visual fidelity or editorial quality.

## Findings

The eleven-script regression used 893 six-second beat slots. Unresolved candidates fell from 13 to zero, with 21 added drawings overall. The legal settlement is outside engineering. Reported hypotheses retain their qualifications.

The Teton timeline had a separate set of 14 audit gaps after phase two. Five received inserts, including three maps, normal seepage and slope movement. One completion diagram was already handled by the existing template. Eight matched a mechanism but kept protected material. Two other cues were protected before this pass. The ten protected rows do not count as new shots.

Five short scripts on Vajont, Morandi, Big Dig, Ariane 501 and Hoover diversion were checked without topic identifiers, authored geometry or scene directions. The five isolated cues were also encoded at 640 × 360, 12 fps and 72 frames each. The new topics were short tests, with only Teton rendered at feature length. Matching remains rule-based and English-specific.

| Narration sample | Selected animation |
|---|---|
| A rockslide entered the reservoir. | Displacement |
| The bridge span fell. | Span collapse |
| Concrete ceiling panels fell. | Panel movement |
| The launcher veered off course. | Trajectory deviation |
| Water flowed from the river through a tunnel to the channel. | Flow route |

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
| SC0090-1 | dam | 682.000 | 150 | 685.810 |
| SC0092-1 | surge | 696.500 | 117 | 699.790 |
| SC0125-2 | arching | 943.000 | 123 | 945.540 |
| SC0130-1.2 | crack-flow | 974.570 | 102 | 976.090 |
| SC0135-1 | filter | 1000.833 | 150 | 1004.590 |
| SC0165-2 | geomap | 1249.700 | 129 | – |
| SC0166-2 | geomap | 1257.000 | 91 | – |
