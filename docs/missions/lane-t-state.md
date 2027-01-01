# Lane T: thumbnails, state (31 Dec 2026)
Branch `claude/lane-t-thumbnails`, from `claude/lane-a-stage3`. Rules and reasons: `docs/research/THUMBNAIL-STYLE.md` section 13.y.

**Done:** natural look, letters that fill the side, print mats cut (`rims`), quiet colour for old prints, `whole` / `point` / `colourised` from the moments step, a dozen candidates scored and the best different three kept,
ten-point scorer in the scorecard (old reading in the detail), winner record and command, new true lines (`thumb-claims.mjs`), reference numbers as data, `tools/research/thumb-refs.py`.

**Measured:** 21 thumbnails of 7 films drawn from their real scripts and picture banks: 6.2 to 9.7, median 8.5, 9 of 21 at 9 or more. The 15 old ones: 3.7 to 8.3, median 3.9. Hit above weak film: 0.64 on the 24 and 20 the bars were
set on, 0.54 within a channel (nearly a coin). Drawing one film's set: 25 to 65 s here on 4 cores.

**Not run:** the GitHub film job itself. The moments step now needs opencv for the colouriser (added in `voice-film.yml`) and its limit went from 900 to 1200 s.

**Open:** not every thumbnail reaches 9 (the brief's aim); weak ones are named in 13.y. The lead decides whether the saliency bar of #821 stays: the numbers speak against it.

**Next:** one real film through the job; read `moments.json` for `point` and `colourised`, and the log line "drawn candidates read". After the first Test & Compare, type the winner in.
