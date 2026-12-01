# Motion proof reel (task B2)

`reel.mp4` — 60 seconds, 1920×1080, 30 fps — is the proof that the house motion language exists and is cut
the way the winning documentaries in this niche are cut. `reel.sheet.jpg` is one frame every 2 s, for
looking at; `reel.json` is the reel's own report (every scene, and the master's black / frozen / empty
measurement).

## What it shows

| time | element | built by |
| --- | --- | --- |
| 0:00 | chapter card — number, title, accent rule — over a moving rocket picture | `chapter` moment, `engine/src/motion.mjs` |
| 0:04.5 | living photo: eased push on a real archive picture, house grade + fixed 35 mm grain, lower third over it | `engine/src/motion.mjs` (`moveFilter`), `render/look.mjs`, `lowerThird` |
| 0:11 | kinetic type as a moment: each word rises out of a mask over a moving picture, the key word in the accent | `kinetic` moment, `engine/src/motion.mjs` |
| 0:15.5 | map: eased fly from the region to the place, pin, name | `render/maps.mjs` (`MAP_FLY`, Natural Earth 1:50 m) |
| 0:22.5 | route: the track draws itself between two places | `render/maps.mjs` (`routeSvgs`) |
| 0:27 | big number as a moment: counter with unit and label over a moving picture | `counter` moment, `engine/src/motion.mjs` |
| 0:33.5 | timeline: the rule draws across, the years arrive, the camera travels | `timeline` |
| 0:43 | report quote in large type over a darkened real picture (never text on plain black) | `quote` + a graded photo |
| 0:50 | document reveal: paper under a raking light, the key line highlighted | `document` |
| 0:56.5 | closing card over a moving picture; the only fade to black in the reel | `kinetic` moment |

Hard cuts everywhere except one light leak at the map (`render/render-film.mjs` `lightLeak`), as B2 §7 asks.

## How it is made (no second copy)

The reel is rendered by the *film's own* modules: the same Playwright frame-exact template renderer, the
same `motion.mjs` moves, the same `render/look.mjs` grade, the same map and route drawings, the same overlay
and light-leak code. Only the filter assembly for a scene (which the film builds inline) lives here.

```
node render/motion-reel.mjs           # writes reel.mp4, reel.sheet.jpg, reel.json here
node --test render/motion-reel.test.mjs
```

Requires ffmpeg and Playwright's Chromium (`npx playwright install chromium`). `work/` is scratch space
and is not committed.

The reel is measured with `measureMaster` (the film's instrument): a black, frozen or empty stretch fails
the build (`exit 1`), exactly as it would fail a film.

## Not in this reel

- **2.5D parallax** (`render/depth/depth.mjs`, Depth Anything V2 small): needs the ONNX runtime and the
  model on the machine that builds the reel; it is wired into films and proven separately in
  `render/depth/samples/`. The reel shows the still moves it falls back to.
- **Sound**: the reel carries a silent stereo track only; the mix is task C's proof.
- **Charts**: the bar chart stays an ffmpeg drawing in a film (not a template); B3 covers diagrams.
