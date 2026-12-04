# Motion audit (3 Dec 2026, origin/main 7cccf7a)

Method: `git grep` on `render/`, `render/graphics/`, `render/depth/`, `engine/src/`; "in a film" means a path in
`render/render-film.mjs` that a real film reaches. Scores are my opinion (1-10) of the look for an
engineering-disaster documentary, not a measurement. PR #161 (`map-anim*`) is untouched.

| Effect | Where | Exists | In a film | Score | Note |
| --- | --- | --- | --- | --- | --- |
| Still move: push, pull, pan, drift (eased) | `engine/src/motion.mjs` `moveFilter`, render-film ~l.640 | yes | yes | 6 | Tasteful but it is still a zoom on a flat picture |
| Punch-ins and shakes on beats | `motion.mjs`, render-film l.398 | yes | yes | 6 | Rationed by genre |
| 2.5D depth camera (dolly, orbit, rack focus) | `render/depth/depth.mjs` + `depth.py`, wired at render-film l.655 | yes | yes, when python has onnxruntime (CI installs it, `render-chunked.yml` l.99) | 7 | Depth Anything V2 small, edge-safe check, falls back to the still move |
| Transitions: whip, slide, zoom, flash, glitch, leak | `XFADE` render-film l.469 | yes | yes | 6 | Only three xfade kinds; no reveal for a place or a before/after |
| Kinetic type, counter, quote, chapter, lower third | `render/graphics/templates.mjs` | yes | yes (`graphicFor`) | 8 | Frame-exact Playwright, house fonts and grain |
| Document / newspaper reveal | `templates.mjs` `document` | yes | yes | 8 | Highlighter sweep |
| Timeline (rule draws, camera travels) | `templates.mjs` `timeline` | yes | yes | 7 | Years and labels only |
| Mechanism diagrams (well, bop, cement, bridge, pier, dam, collapse, rocket, crack, scale) | `templates.mjs` l.183-290, `diagramFor` | yes | yes (TYPE diagram) | 3 | Rectangles and dots; no draw-on, no failure, no step captions |
| Bar chart (FX-CHART) | `templates.mjs` `chart`, ffmpeg bars in render-film | yes | ffmpeg bars only (`graphicFor` returned null for charts) | 4 | No counting numbers, no source line |
| Map: country lit, pin, eased zoom | `render/maps.mjs`, ffmpeg `zoompan` render-film l.749 | yes | yes | 5 | Raster zoom, one pulse, palette is green |
| Route map (line draws between two pins) | `maps.mjs` `routeSvgs`, render-film l.720 | yes | yes | 6 | Kept as is |
| Grade: documentary, cinematic, archive | `render/look.mjs` | yes | yes | 6 | No grade made for this niche |
| Grain and vignette | `look.mjs` fixed grain, `templates.mjs` per-frame turbulence | yes | yes | 6 | |
| Motion proof reel (Apollo) | `render/motion-reel.mjs` | yes | no (proof only) | n/a | Shows the older grammar |
| Map animation module | `engine/src/map-anim*` | only on unmerged PR #161 | no | n/a | Not touched |

## Top gaps, in order

1. Mechanism diagrams (3/10): the niche is explaining how a thing failed.
2. Animated data (4/10): charts never reached the Playwright path and showed no source.
3. Map zoom (5/10): raster, green, one pin pulse.
4. Transitions (6/10): nothing that opens a place or a before/after.
5. Grade (6/10): no navy / paper / cyan / orange look; no big-number moment with counted digits.

Depth parallax (7/10) is real and wired; it was left as it is. What is left to do there is outside this audit:
it needs onnxruntime on the machine and the model download (27 MB), and falls back to the flat move otherwise.
