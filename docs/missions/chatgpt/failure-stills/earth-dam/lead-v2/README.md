# Lead review: revised valley and failure moment (same sequence / same PR)

The six original stills and preview remain in the parent directory. This is the second review, not a new failure sequence. The location and geometry remain **schematic**, not a named or surveyed dam. The crest truck and vegetation are only illustrative scale cues; no people or actual incident particulars are inferred.

## Compare all six
| Beat | First proof | Revised proof | What changed |
|---|---|---|---|
| Whole | [old](../01-whole.jpg) | [new](01-whole.jpg) | Daylight valley, lake, abutments, road and truck, vegetation and distant haze |
| Cutaway | [old](../02-cutaway.jpg) | [new](02-cutaway.jpg) | Section cut meets terrain; water runs against upstream slope; exposed compaction lifts |
| Erosion | [old](../03-erosion.jpg) | [new](03-erosion.jpg) | Much closer camera; muddy seepage depth, irregular cavity, individual detached grains |
| Enlarged void | [old](../04-cavity.jpg) | [new](04-cavity.jpg) | Ragged void, stratified earth and embedded stones; continuity with whole-view surroundings |
| Break | [old](../05-break.jpg) | [new](05-break.jpg) | Lower downstream camera, widening torn gap, steep fall, spray, falling bank fragments |
| Outflow | [old](../06-outflow.jpg) | [new](06-outflow.jpg) | Reservoir surface extends into breach; brown aerated discharge runs into and follows valley |

[Side-by-side contact sheet](comparison.jpg) · [silent standalone review](review-preview.mp4) · [actual receipt](receipt.json)

## Honest review / remaining limits

The first two visual passes were rejected: the ground was too uniform, the road intersected the crest, the cavity was too far away, and the initial flood surface remained a strip. The next pass uses irregular foliage and boulders, embossed granular compaction bands, a closer tunnel camera, a torn notch, a continuous water envelope that overlaps the reservoir, aeration shading, airborne spray and bank fragments. A subsequent pass removed faces where water would climb above the dry breach bank and reduced the overly white foam. A geometric test verifies the lake and torrent overlap at the same approximate free-surface elevation at two representative failure times. Narrow shadows remain near the lip; geometric continuity is verified, but the shading is still stylized. The background remains an illustrative procedural valley rather than photogrammetry.

Self-review of all six native stills: (1) the whole now gives a clear valley and truck scale; (2) the section retains a flat intentional section face; (3) the close view makes the irregular wet tunnel and grains legible, though individual stones still look stylized; (4) the enlarged cavity shows progression relative to the earlier section; (5) the low breach delivers a visible steep torn fall, but some foam facets still look synthetic and narrow dark shadows remain at the lip; (6) the outflow is a broad muddy stream following the valley rather than a flat rectangular sheet. The break and outflow have a much stronger visual payoff than the floating-model first proof, but a stranger’s attention has not been independently measured. Still not equivalent to documentary-grade measured fluid dynamics or a surveyed terrain. Full-film audience/8.5 score, runtime on a GitHub free runner, and unseen-story integration remain the lead's test. **No film runs or merge by this session.** Do not infer dimensions, actual truck presence, trees, geological beds or discharge rate from these views. The video is marked schematic/time compressed; text-free stills are illustrations only.

## Reuse

`render/cinema/failure_place.py` contains deterministic valley/ground and daylight/haze helpers, layered stone/earth and water shaders, batched foliage/rocks, spray and falling debris. An optional time-bounded dry-grit helper is available for later dry failures; not used to invent a dust cloud in this wet erosion. Existing three-d builder and Cinema join/QC are retained. Their thresholds and scores are unchanged.

## Standalone reproduction

```sh
python render/cinema/earth_dam_spec_test.py
blender -b --factory-startup --python render/cinema/failure_place_test.py
python render/cinema/failure_delivery.py --spec render/cinema/failures/earth-dam.json --out /tmp/earth-dam-lead-review --fps 8 --size 480x270 --samples 4
blender -b --factory-startup --python render/cinema/earth_dam_failure.py -- --spec render/cinema/failures/earth-dam.json --out /tmp/earth-dam-lead-stills --size 1920x1080 --fps 12 --samples 12 --stills
```

Measured local review: 264 sampled frames, 625.44 s rendering plus 25.94 s join/verification (651.38 s combined), all six existing Cinema QC checks passed, decoded runtime 32.75 s. Nine local regression tests passed (five evidence, four landscape). The first four shots were rendered before a discharge-only masking adjustment; the final two were rendered with the final discharge code. Six native stills took 442.49 s separately. The existing delivery command has a hard 900 s budget and refuses to promote partial or failed clip sets. The review preview is compressed, silent, low resolution and not a production asset. Full HD stills are actual native renders, with spatial grain reduction and JPEG compression only (no upscaling). No scores, global picture choice, general explanation files, sound or landing page changed.
