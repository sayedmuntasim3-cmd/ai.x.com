# Night of Deepwater Horizon in 3D: handover (2 Jan 2027)

**Open: PR #980 is not merged** (CI green, preview answered 200; the worker's merge was blocked by its permission mode). Until it is merged, A's clips are not stored.

Branch `claude/deepwater-night-3d`. Shot list: `NIGHT-3D-SHOTS.md`. Lead's answer on step 1: go.

## Group A (shots 1, 7, 8, 14): rendering
Cinema 3D run **53283022530** (shots `night-rig`, `night-gas`, `night-blast`, `night-sinking`, 30 fps, 16 samples). Finished
clips are its artifact `cinema-clips` (kept 30 days). Not yet watched at full size: look at each before trusting it.
**They store themselves:** merging this branch pushes `.github/cinema-keep.json` to main, and `cinema-3d.yml` then puts
that run's clips into the bank `cinema-deepwater-horizon` (renders nothing). If the run was not finished at merge time, or
did not run: `gh workflow run cinema-3d.yml -f place=deepwater-horizon -f clipsRun=53283022530` on main.
Failed part: "Re-run failed jobs" on the run. Join by hand: `python render/cinema/join.py engine/data/cinema/deepwater-horizon.json <frames> <clips>`.

## Group B (shots 2, 3, 5, 6, 9): modelled, not rendered
`render/cinema/nightb.py`: `night-floor`, `night-screens`, `night-mud`, `night-rain`, `night-bridge`; each seen as one small
frame (floor, screens, mud, rain, bridge). Left: start/middle/end frames of each, fix, then render (one render at a time,
`max-parallel` is 10):
`gh api -X POST repos/<owner>/<repo>/actions/workflows/cinema-3d.yml/dispatches -f ref=<branch> -f 'inputs[place]=deepwater-horizon' -f 'inputs[shots]=night-floor,night-screens,night-mud,night-rain,night-bridge' -f 'inputs[samples]=16' -f 'inputs[runners]=20'`
then change the run number in `.github/cinema-keep.json` and merge.

## Group C (4, 10-13)
Another worker, branch `claude/deepwater-night-inside` (not seen on origin at 10:38 UTC).

Small test frames: `python render/cinema/sea.py engine/data/cinema/deepwater-horizon.json <lib> <shot-id> <out> --frames 90:91 --size 960x540 --samples 12`
(bpy 5.2.6, numba, scipy, pillow; `libegl1`; skies from Poly Haven into `<lib>`).
