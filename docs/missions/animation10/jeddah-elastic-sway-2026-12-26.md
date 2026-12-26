# Jeddah tower elastic motion — 26 December

## Actual source, not a synthetic narration

Historical run 50233509756 edit-pack artifact 17198658467 and final report 17199364606. The former is a word-clock edit pack, not independently decoded audio. SC0032-1 (240.700–244.667) says gravity and wind; it is not a suitable slot for an entire sway cycle. SC0033-1 (250.100–256.000, 177 frames at 30fps) says the structure must resist forces while controlling movement. The word "controlling" starts at 253.24, "movement" 253.82. The historical final slot is a Jeddah map. No claim that the current matcher automatically selects the new shot.

The original tower preset said the top sways but its tower was an undeformed eight-vertex prism; it also claimed a vortex explanation not shown by its straight-flow dots. The new optional schematic elastic sway has 32 connected sections and one shape key. All sections share a smooth normalized deflection and recovery, with the foundation fixed and zero slope at the base. This is a symbolic, deliberately exaggerated optical illustration, not a wind simulation or measured tower displacement.

## Actual render and checks

- Native candidate: 142 frames, 1280×720, 24fps, 5.916667 seconds, Blender 4.3.2, 16 samples, rendered in 363.23s. SHA-256 `d23f4364a5a2852d00c9ceabf52addbb6bfd2df5d9f15c75adc2d3ee7309d5d1`.
- All-frame geometry audit `elastic-sway-audit.py`: 142 frames, base/axis/pre-cue/recovery errors zero, maximum profile error 1.465e-7 schematic units, peak error 2.623e-8, no time reversal on either motion leg, minimum image margin .1608, peak projected top shift 49.429 px. First nonzero geometry displacement 3.208s, close to source word-clock cue 3.14s but not independent audio verification.
- Decoded native MP4 every frame: pre-cue top drift 0 px, peak top shift 45.930 px, max base drift .0424 px, recovery drift .0671 px, projection error .2513 px, minimum top and base cyan support 1842 / 3862 pixels. Existing QC passed, 4/8 sampled intervals move; the camera is deliberately locked and the tower intentionally stationary until the cue.
- Isolated historical source fixture initially kept its inherited map, and the renderer correctly produced zero 3D shots. For an explicitly substituted engineering graphic, the fixture removes the competing map and transition, then the canonical part renderer produces exactly 177 frames, 1280×720 30fps, one 3D shot, no fallback, dropped or failed clips, silent by design. SHA-256 `23cc8491921f1adf114f6c725c61a0cb91fa4ef06da08a85eb386aed47336180`. Actual decoded contact of opening, prior-cue, peak and recovered frames inspected. This is a fixture-only placement, not an automatic plan or full-film render.
- Final preset is explicitly phase-only, after this fixture proof: an ordinary bank asset and ordinary mechanism card must not select it. No production bank registration. Future source-aware placement requires a proven exact cue and no competing map; do not bypass the guard. No claim of accurate Jeddah geometry, actual measured movement, final cinematic quality, or a synced narration.
- 27 scoped tests (including rejecting a generic bank and invalid parameters), strict typecheck.

As of 07:12 BD, main landed #737 (a07b1bf3) changing visual-plan reconstruction placement around titles/maps. It can shift an event earlier or later, so test the existing phase guard against this new behaviour before integrating. #611, #674, #726, #733 and #697 remain open; do not edit their branches.
