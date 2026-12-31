# Cinema 3D: Deepwater Horizon (branch `claude/cinema-deepwater`)

Film-quality Blender scenes for the lines no photograph can show. Same engine as Teton (`cinema-3d.yml`, clips bank,
`cinema-shots.mjs`), new place `deepwater-horizon` (`"sea": true`).

## Files
- `render/cinema/sea.py` (shots 1-4a), `more.py` (rams, sinking, oil), `parts.py` (shared helpers)
- `rig.py` one rig used by every shot; `water.py` swell and sky; `deep.py` riser, preventer, sea floor, well
- `plume.py` our own fire/smoke/gas/oil solver (numba; Blender's own cannot bake headless in bpy 5.2); `gas.py` puts it in Blender as volume
- `engine/data/cinema/deepwater-horizon.json` shots, cameras, spoken lines, report pages

## Shots (6 s each)
burning (opens the film) · blowout · preventer · sinking · oil · mile · well · rams

## Run
Change `.github/cinema-request.json` on this branch and push, e.g. look:
`{"place":"deepwater-horizon","size":"640x360","samples":"12","step":"3","runners":"16"}`,
full: `{"place":"deepwater-horizon","size":"1600x900","samples":"24","step":"1","runners":"20"}`.
Locally: `python render/cinema/sea.py <spec> <folder with the two .hdr skies> <shot> <out> --frames 72:73 --size 960x540`.

## State
- Stills: docs/missions/cinema-deepwater-stills/ (the first round; the review's fixes to mud, fire, water, cut ground, reservoir and boat jets are in the code).
- Final render at 1080p, 20 samples: run 51905414745 (burning, preventer, rams, sinking, oil) and run 51907664023 (blowout, mile, well).
  The first of the two started before the seam fix for fire with smoke: look at burning and sinking for a flat bright stripe.
- A second ask by the request file would cancel a running one; a `workflow_dispatch` on this branch with its own `shots` runs beside it.
- Seated on the v5 script, whole and first 300 words alike: burning 0 s (opening), blowout 34, preventer 43, sinking 50, oil 60, mile 121; whole script also well 142, burning again 1078, rams 1270.
- Not done: negative pressure test (5) and cement at the bottom (6), held until the clips are seen; not yet seen in a whole film.
- The bank takes clips only from `main`: after a merge, run the workflow with `clipsRun` = each render's run id.

## Honest limits
- The rig is built from the public class figures; its deck layout, cranes, boats and colours are generic.
- The preventer's outside is simplified. Strata under the sea floor are illustrative, no layer is named.
- A thin line of light marks the riser and the well where the true pipe is thinner than a pixel.

## The pressure test (branch `claude/cinema-deepwater-test`)
- `render/cinema/ptest.py`: `test-reading` (two cut pipes, two gauges), `test-gauges` (the same scene close up, for the test chapter), `test-meaning` (down the drill pipe to gas and oil coming through the cement).
- No pressure figure is drawn: none is in the script's facts file. Widths and depth are illustrative.
- Seated on the v5 script (2.4 words a second): 16 s, 783 s, 1860 s.
- Done: three 1080p clips, 6 s each, run 52971539124 (artifact `cinema-clips`); contact sheet `cinema-deepwater-stills/14-test-contact.jpg`.
- Weak: `test-gauges` crops the drill pipe dial at its very end; the bubbles read as small drops; widths are illustrative.
- Next: merge, then bank the clips from main with `clipsRun`.
