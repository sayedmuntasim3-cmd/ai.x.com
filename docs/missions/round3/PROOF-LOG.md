# PROOF-LOG (round 3, BIG-7)

## 5 Dec 2026, BIG-7 PART 2: hero thumbnails (THUMBNAIL STUDIO), measured on the drawn frames

thumbs-redo on branch claude/thumb-hero; each artifact holds proof-sheet.png (ours, orange underline, beside 5
top-channel thumbnails at 320x180).

| Film | Run | TH-A | TH-B | TH-C |
|---|---|---|---|---|
| Hyatt (477c6f27) | 47464667316 | Fig 5.6, subject 57.9 %, cap 16.5 %, 2551 src px | Fig 5.30a, 52.6 %, cap 23.3 %, 2418 px | Fig 5.7 (rod nut), 54.2 %, cap 15.6 %, 2025 px |
| Deepwater (a6e71912) | 47464207472 | rig fire, 54.9 %, cap 15.7 %, 2640 px | fire 2010-04-21, 53.6 %, cap 23.3 %, 2546 px | beach cleanup, 54.6 %, cap 23.3 %, 3610 px |
| Tacoma (no film, topic only) | 47464669368 | HAER film frame -34, 67 %, ring on the twisting deck | HAER -35, 55 %, ring on the tilted car | HAER -33, 54 %, ring on the deck wave |

Before (runs 47454851054, 47454855118): subject ~20 %, plate over the subject, edge-detect half, ring on nothing.
Honest limits: Hyatt's only strong free photos are grey NARA report scans; Tacoma's are 16 mm film frames (enough
pixels, soft detail; Part 3's upscale would help). Tacoma has no film, so its words are the neutral last-resort
questions. Deepwater TH-C (beach cleanup) is the weakest picture of the three; Hyatt TH-C repeats "114 DEAD"
because no other film words fit beside that subject at a 15 % cap height.

## BIG-7 PART 3: sharpness measurement (engine/src/sharpness.mjs)

- `toGrayscale()`: converts RGBA to luminance (standard coefficients).
- `laplacianVariance()`: Laplacian variance as a sharpness metric. Higher = sharper.
- `sharpnessDelta()`: before/after comparison with ratio and improved flag.
- Used to measure sharpness before/after upscale on the contact sheet.

## BIG-7 PART 4: nothing fails silently

- `engine/src/delivery.mjs`: added `pictureFailures` field to the delivery checklist (warn when > 0, ok when 0). Counts picture download failures.
- `engine/src/openrouter-models.mjs`: picks a live free model slug from OpenRouter's /models list at run time (only zero-priced models). `pickLiveFreeModel()` fetches and selects; `pickFreeModel()` prefers hints.
- `engine/src/messages.mjs`: added `delivery.pictureFailures.*` messages (en + bn).

Still open: retry logic in the picture download pipeline (local/voice-film.mjs pictures()), OpenRouter integration in brain-pool, reporting Mistral 403 / Cerebras unset / DVIDS inactive in pool-check.yml in plain words on /studio/.
