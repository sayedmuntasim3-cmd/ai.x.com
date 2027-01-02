# Hanging walkway — six-shot standalone schematic

**Illustration, not incident footage or a photograph.** The room is an original
hotel-atrium setting. The actual connection detail is schematic and
source-constrained; the speed, deflections, dust plume, furniture, scale figures,
lighting, camera and final resting pose are illustrative, not evidence of the
historical event. No person appears during the deformation, fall or aftermath.

## What is being explained

- Whole: three suspended decks in a daylit atrium, with scale people off the
  falling footprint. The middle deck is offset, suspended independently.
- Connection: track toward the upper cross-beam, with a local removable
  architectural slab section to expose its attachment.
- Load path: an explicit forensic cutaway of the near channel web, two separate
  offset rods, and separate hollow hex nuts and washers. The roof rod bears
  below the upper beam; the lower-deck hanger bears above that same beam.
- Deformation: the upper hanger's local bearing flange opens and bends; the
  lower hanger's attachment remains in place. This is not a snapped roof rod.
- Pull-through: the box beam moves downward past the fixed roof hanger nut
  and washer; the lower hanger follows the failing beam. The sectional opening
  is a teaching device, not a depiction of a pre-existing missing web.
- Aftermath: the upper deck meets the lower one and both descend; the offset
  middle deck remains suspended. No actors, bounce, sparks or gore.

| Proportion | Evidence / usage |
|---|---|
| Atrium 117 × 145 × 50 ft | NBS BSS 143 pp. 19,31; the normalized room footprint is approximately 39 × 45 m and its height 15.24 m, not a surveyed plan. |
| Clear width 8.25 ft | NBS BSS 143 p. 244; modeled as 2.5146 m with illustrative rail/deck margins. |
| Two MC8 × 8.5 channels, 8 in deep, toe-to-toe | NBS BSS 143 p. 33; 0.2032 m section depth. Web and flange thicknesses, weld profile, washers and nuts are proportional schematics, not fabrication drawings. |
| Hanger offset 4 in | NBS BSS 143 p. 33; 0.1016 m offset. |
| Rod diameter 1.25 in | Repository Hyatt fact pack E48 (secondary); modeled 31.75 mm diameter. |
| Approximate span 120 ft | Repository Hyatt v5 facts (secondary sources citing NBS); 36.576 m model span. |
| Failure path | NBS BSS 143 pp. 7,33,55: load transferred to upper box-beam connection; insufficient capacity; roof hanger pulled through flanges. |

Source: [NBS Building Science Series 143](https://nvlpubs.nist.gov/nistpubs/Legacy/BSS/nbsbuildingscience143.pdf);
repository `docs/voices/v5/27-hyatt-regency-walkway-v5.facts.md` and
`engine/data/fact-packs/hyatt-regency-walkway.json`. No exact failure
time, force, measured deformation or historical decorative detail is claimed.
The geometry is not a finite-element simulation and not a design/capacity check.

## Six clean frames

| Whole | Connection |
|---|---|
| ![Whole atrium](01-whole.jpg) | ![Connection](02-connection.jpg) |
| **Load path** | **Deformation** |
| ![Offset rods and bearing](03-loadpath.jpg) | ![Deformation](04-deform.jpg) |
| **Pull-through** | **Aftermath** |
| ![Pull-through](05-pullthrough.jpg) | ![Aftermath](06-aftermath.jpg) |

All six are actual Blender output, with spatial noise reduction for review,
no text overlays. Shot 5 is the native 1920 × 1080 candidate still, not
a thumbnail decision. The other five use 1280 × 720.

## Reproduce, standalone only

From the repository root, on a runner with Blender, Python+NumPy+Pillow and ffmpeg:

```sh
python render/cinema/hanging_walkway_spec_test.py
blender -b --factory-startup --python-exit-code 1 --python render/three-d/walkway_geometry_test.py
python render/cinema/failure_delivery.py --spec render/cinema/failures/hanging-walkway.json --out /tmp/walkway-review --size 480x270 --fps 8 --samples 4
blender -b --factory-startup --python-exit-code 1 --python render/cinema/walkway_failure.py -- --spec render/cinema/failures/hanging-walkway.json --out /tmp/walkway-stills --size 1280x720 --fps 8 --samples 14 --stills
blender -b --factory-startup --python-exit-code 1 --python render/cinema/walkway_failure.py -- --spec render/cinema/failures/hanging-walkway.json --out /tmp/walkway-hero --size 1920x1080 --fps 8 --samples 14 --stills --still-shot 5
```

Standalone dispatch validates exact kind, part, cause, facts and dimension
source entries; mismatches reject instead of silently representing another
cause. This does not implement general story selection or automatic
narration alignment. Lead owns real-film integration and film-level evaluation.

## Honest craft review

The existing measured reference ledger gives 4.5 s median shot duration and a
4.1–5.4 s interquartile band. Our 5.5 s inserts slightly exceed this band
deliberately to expose the two-rod bearing relationship without narration.
The ledger does not establish comparable frame-by-frame realism; no external
film frames or designs were copied. Our largest gap (mechanism visibly buried
behind the web) was addressed by a local forensic section, closer camera and
separate bearing parts. Remaining gaps: path-tracing grain in low-sample
preview and schematic global deck descent/dust (not a calculated fracture
and impact simulation). Aesthetic parity with the best films and retention
are **not** demonstrated by this standalone proof.

No film run, no change to picture choice, judges, scores, thresholds or general
explanation routing. No merge.

## Local receipt and playable review

[Silent review MP4](preview.mp4) · [Render receipt](receipt.json).

264 source samples at 8 fps, 6/6 unchanged Cinema join QC, actual encoded
131 frames per clip at 24 fps (32.75 s total). Eight spec/dispatch tests,
seven Blender geometry tests and five existing dam-spec tests pass.
The first full standalone pass took 612.56 s including join; the interval
from that pass's start through the final corrected join was about 850.91 s
(reconstructed from receipt mtimes; includes parallel rerenders of the
deformation, pull-through and aftermath). The final join itself took 34.53 s.
This was an incremental local proof, not a fresh uninterrupted full run on
the free production runner. The existing 900 s hard budget is unchanged.
The low-resolution preview is spatially/temporally denoised and compressed
for repository review; it is not the six original join outputs. Direct
delivery regenerates those outputs with their original QC.

The final aftermath pass additionally lowers the decks to the floor,
compresses rail geometry and adds soft dust and illustrative concrete edge
spalls. These details and the ending pose are not presented as historical
measurements.
