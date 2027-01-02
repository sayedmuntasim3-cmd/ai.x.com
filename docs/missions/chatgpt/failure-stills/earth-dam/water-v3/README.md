# Earth dam — water-only lead review (after merged #944)

The valley, daylight, sky, road, truck, vegetation and cutaway from #944 remain the established setting. This follow-up changes only the two final shots and the specifically requested rounded stones in shot 3. The dam and its deformation are **schematic**, not surveyed geometry, and the debris is representative rather than historical evidence.

| Moment | Before (#944) | After | What to inspect |
|---|---|---|---|
| Opening break (24.5 s) | [before](01-early-before.jpg) | [after](01-early-after.jpg) | Opening develops, connected brown flow meets both banks |
| Peak close break (26.25 s) | [before](../lead-v2/05-break.jpg) | [after](02-break-after.jpg) | Glassy crest turning into turbulent lower fall, fine droplets and wet bank line |
| Downstream (30.25 s) | [before](../lead-v2/06-outflow.jpg) | [after](03-outflow-after.jpg) | Advancing flood front, twisted wood, variable width and soft margin |

[Three paired stills](comparison.jpg). The before/after camera framing of shots 5/6 is intentionally different to reveal the toe and leading front. The 26.25 s and 30.25 s before stills are the original #944 HD rasters; the 24.5 s baseline is a new render of the exact #944 source at the same timestamp.

Requested shot 3 stone correction: [before](../lead-v2/03-erosion.jpg) · [after](04-stones-after.jpg). Stones use deterministic irregular rounded solids, diverse aspect ratios, smooth surfaces and varying sizes rather than six-vertex diamonds.

## How the water changes

- Single connected free-surface mesh from the lake into the gorge and the propagating flood front. There are no separate foam strips or white polygon chips. Water bends over the crest with low roughness; advected multi-scale foam colour and roughness are blended into the water material lower down and at the front.
- Independent bank intersections with a slight buried margin; darkened wet soil near the free-surface elevation. No opaque black sheet between water and banks.
- Fine volumetric mist near the impingement, small rounded droplets with velocity-aligned shutter-length streaking (analytic, not a motion-vector simulation), sliding irregular bank clods and fine impact spray. No diamond or square water particles.
- The bank opens using the existing growing torn cross-section. A tapered, uneven front advances downstream with a raised bore and a translucent shallow margin. Broken branches travel with the current.
- The new surface is a deterministic kinematic approximation, not a Mantaflow or measured flow simulation. It avoids the unstable/clipping particle overlay in #944. A baked fluid solve was not necessary to remove the visible chips. Foam, soil, and water shapes remain illustrative. The wide flood front is softer and visibly advancing but not a surveyed inundation boundary; the water is still stylized, especially at the wide shot scale. The rendered droplets use analytic streaks rather than physically integrated motion blur. The initial opening was revised again after the first pass left a visible dry strip in the gorge; the final centerline stays attached to the bed.

## Offline reuse

The separate `render/cinema/failure_bake.py` command prepares **only** the final two shots with independent 7200 s limits, calls the existing unmodified Cinema join/QC, and verifies the stored files. The ordinary 900 s standalone fallback, scoring, picture choice and film planner remain unchanged. Stored schematic clips and manifest are at `render/cinema/failures/baked/earth-dam/`. The lead can use these pre-rendered clips directly; no film-bank integration or full-film tests are implied.

```sh
python render/cinema/earth_dam_spec_test.py
blender -b --factory-startup --python render/cinema/failure_place_test.py
python render/cinema/failure_bake.py --out /tmp/earth-dam-offline --size 1280x720 --fps 8 --samples 6
```

Comparison stills are native 1280×720 at the opening and downstream, 1920×1080 at the peak, and 960×540 for the rounded-stone detail; mild spatial noise reduction and JPEG compression only. The original opening and peak/outflow before stills are 1920×1080. Final stored clips are 1280×720 at 24 fps with 8 source samples per second, no fabricated intermediate frames. A local environment recycle interrupted the first final bake, so the complete clips were rendered after restart; the completed proof is from the final source and the bake receipt is recorded.

No full film was started. No score, judge or threshold was changed. No merge by this session.
