# Handover: 3D night, shots 4, 10, 11, 12, 13 (2 Jan 2027)

- Done: `render/cinema/night_inside.py`, six shots in `engine/data/cinema/deepwater-horizon.json`, stills `inside-sheet.jpg`
  (cabin, cabin from the door, corridor, empty davits, generator, under the rig).
- Clips: one `cinema-3d.yml` run on branch `claude/deepwater-night-inside` (12 parts, 10 at a time, 10 samples), about 5-6 hours.
  Its last job asks `main` to store the joined clips in the bank `deepwater-horizon` (job `hand-over`). Nobody need act.
- To check: that run's `cinema-clips` artifact, then the `keep` run on `main`. If it failed, on main:
  `cinema-3d.yml` with `place=deepwater-horizon`, `clipsRun=<the render run's id>`. Failed parts: re-run failed jobs.
- Not done: nobody has watched the finished clips. The spec lines and `shoot.py` reach `main` only when the PR is merged
  (with or after `claude/deepwater-night-3d`, which this branch starts from); a film cannot place the clips before that.
