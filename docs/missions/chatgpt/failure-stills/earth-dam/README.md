# Earth dam / internal erosion — standalone review

**Schematic, not a photograph, surveyed reconstruction, or engineering simulation.** The three mechanism statements in the spec are the only claims depicted; modeled proportions, grain sizes, water speeds, failure timing and morphology are normalized presentation choices, not observations from a particular report. The reservoir is shown with a safe scale figure only before failure. No people are depicted in harm. The six clean stills are for illustration review and possible thumbnail use, not archival evidence. The video has a persistent schematic/time-compressed label.

## What to review
| Still | Beat |
|---|---|
| 01-whole.jpg | Complete embankment and impounded water, neutral person for scale |
| 02-cutaway.jpg | Section view before the cavity becomes large |
| 03-erosion.jpg | Sediment leaves through the growing opening |
| 04-cavity.jpg | Internal void grows back toward the reservoir |
| 05-break.jpg | Embankment lowers and loose earth falls |
| 06-outflow.jpg | The open breach carries a widening muddy discharge |

`review-preview.mp4` is a compressed, silent 480×270, 8-sampled-fps review, not the production footage. `receipt.json` records all six independently decoded clips and timings from the actual run. Existing Cinema join QC: six passed, 264 sampled frames; 786 decoded 24 fps frames, 32.75 s total. The existing joiner's 8→24 conversion produces one less decoded frame per shot (5.458333 rather than planned 5.5 s); no judge was changed. Six true 1920×1080 renders (JPEG recompression for repository size, no upscaling).

## Reproduce
From repository root with Blender, Python NumPy/Pillow, ffmpeg and ffprobe:
```sh
python render/cinema/earth_dam_spec_test.py
python render/cinema/failure_delivery.py --spec render/cinema/failures/earth-dam.json --out /tmp/earth-dam-review --fps 8 --size 480x270 --samples 4
blender -b --factory-startup --python render/cinema/earth_dam_failure.py -- --spec render/cinema/failures/earth-dam.json --out /tmp/earth-dam-stills --size 1920x1080 --fps 12 --samples 12 --stills
```
The output folder must be new; the standalone command writes a receipt and moves the staged clip directory into place only when all checks pass. Budget 900 s; child-process group terminated on timeout. A real film must use its own evidence and existing Cinema planner; do not match a named dam solely because of the title. The test spec has no place aliases. It refuses a different kind/part/cause, unsupported progression, unsourced dimensions, and wrong shot order. It does **not** claim arbitrary natural-language fact extraction.

## Honest review
The largest visible gap in the first pass was the outflow looking like a suspended strip. The refined pass has irregular banks, side faces, multiple wave scales and moving foam streaks. It is still a stylized fluid surface/kinematic erosion, not a mass-conserving simulation; the opening is too regular, and the setting lacks site-specific terrain. Existing benchmark ledgers record shot-duration and graphics-share statistics, not comparable per-sequence fidelity; 5.5 s shots sit just above the measured 4.1–5.4 s middle half. Do not equate pass of the technical checks with an audience score. Ten-sequence side-by-side comparison belongs to the remaining JOB 6 evaluation, not claimed here.

Local proof actual final frame rendering 300.62 s + delivery 23.77 s; extra still renders 187.97 s. Local total 512.36 s, not a guaranteed GitHub free-runner time. The six clips are available via reproducible local command, not uploaded to a bank. Lead owns real-film integration, score comparison and merge. No scores, picture choice, general explain files, judge thresholds, landing page, hook, voice, or sound touched.

## Lead-review revision
The original stills and receipt above are preserved for comparison. See [revised valley, breach and the six side-by-side stills](lead-v2/README.md). PR #944 is not merged; this remains sequence 1 of JOB 6.
