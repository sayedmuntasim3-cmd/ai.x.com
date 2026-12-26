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
- Done: the eight shots as stills (docs/missions/cinema-deepwater-stills/, items 1-4 and 7 of the list) and a 640x360 motion pass (run 51901922181).
- Improved after the motion pass: thinning sea and mud planes (no hard bands), specks that stream past the lens, laminated rock, a grained oil sand.
- Not done: moving clips and full render; negative pressure test (5) and cement at the bottom (6); not yet seen in a whole film.
- The bank takes clips only from `main`: after a merge, run the workflow with `clipsRun` = the full render's run id.

## Honest limits
- The rig is built from the public class figures; its deck layout, cranes, boats and colours are generic.
- The preventer's outside is simplified. Strata under the sea floor are illustrative, no layer is named.
- A thin line of light marks the riser and the well where the true pipe is thinner than a pixel.
