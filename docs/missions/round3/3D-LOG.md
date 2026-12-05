# BIG-9: 3D reconstructions and 3D maps (freebuff, 5 Dec 2026)

The task: show the structure in 3D the way the niche's top films do (Real Engineering, Plainly Difficult,
Practical Engineering, Disaster Breakdown): the building, the camera flying in, a cutaway, the part failing in
slow motion, a label freezing on the failure. Blender is free and runs headless on a runner's CPU.

Four parts, in order, one commit each, PRs left open for CI (see "Merged" at the end).

## Part 1: a Blender render path on the runner

New files (nothing existing was replaced):

| File | What it does |
|---|---|
| `render/three-d/spec.mjs` | The 3D spec schema and the preset link. One spec names ONE `MECH_PRESETS` id; a spec for an id the kit does not have is refused, so 3D is a second RENDER PATH, never a second preset list. Also the budget maths and the rule the film uses to pick a clip. |
| `render/three-d/build_scene.py` | The scene builder (bpy): parametric primitives (box, beam, rod, pipe with a wall, nut with a real bore, bolt, plate, deck, tapered tower, dam body, sphere, crack), the kit's materials, a camera move (orbit / push / fly-in / cutaway), the failure step (rigid break, crack, buckle, flow), labels and the honest "Schematic, not to scale" note. |
| `render/three-d/bpy_launcher.py` | Runs the same builder with Blender as a Python module (`pip install bpy`), so a machine without a Blender install renders the identical clip. |
| `render/three-d/render-3d.mjs` | The runner's path: writes each spec, renders it, encodes with ffmpeg, measures seconds per frame, runs the check, writes one `manifest.json`. Renders clips in a pool (`--jobs`) and can merge several runners' manifests (`--merge`). |
| `render/three-d/qc.mjs` | The animation check on the real file: the clip length, a freeze (mean pixel difference between sampled frames), and the failure red after the failure frame. Thresholds are constants; none was lowered. |
| `render/three-d/install-blender.sh` | Downloads the official Blender LTS tarball (4.5.9), verifies the published sha256, unpacks it; the mirror is the fallback and a checksum mismatch stops the run. |
| `.github/workflows/render-3d.yml` | Installs Blender (actions/cache), renders groups of clips on parallel runners like `render-chunked.yml`, then one collect job merges the manifests into the artifact a film reads. Manual only. |

The house look is the kit's: navy ground with its faint one-metre grid, steel and concrete parts, cyan for
fluid/data, ONE orange accent on the part under load, red only for the failure, thin outlines. Outlines are a
solidified shell drawn only on its rim (`render/three-d/build_scene.py` `outline_material`): Freestyle did the
same job but its per-frame visibility pass cost more than the render itself (measured below), so it was dropped
for the cheap geometry that gives the same one-pixel edge.

The failure lands on a fraction of the clip (`failure.at`), so the film can line it up with the narrator's verb
within 0.3 s. `render/render-film.mjs` now takes a rendered clip for a mechanism shot **only** when it exists and
passed the check (`threeDClipForShot` → `threeDClipFor`); otherwise it draws the flat preset exactly as before,
so no shot can be lost to a missing clip and no shot is ever a blank.

## Part 2: 3D versions of the 25 presets

`engine/data/mech-3d.json` holds one 3D spec per motion-kit preset id (25 of 25), and a test holds the file to
the kit's own ids. Every spec says where its proportions come from and lists what was left out.

Sources used, per film:

| Preset | Source | Left out (not sourced, so not drawn) |
|---|---|---|
| well, cement, bop-stack, drilling-window | Deepwater Horizon joint investigation report (2011); CSB report (2016) | exact casing/riser diameters, BOP stack height and ram arrangement, reservoir pressure and mud weight numbers, the well's real deviation |
| hanger-rod-single, hanger-rod-double, box-beam-weld, rod-nut-pull | NBS investigation of the Hyatt Regency walkways (1982) | the rod diameter (1¼ in) is known but the scene is drawn schematic, the real box-beam section and weld detail, the exact walkway spans |
| torsional-flutter, deck-stiffness | Federal Works Agency report on Tacoma Narrows (1941) | the real span, girder depth and the wind speed at failure (the scene shows the twist, not the measured numbers) |
| eyebar-crack, eyebar-pin | NTSB report on the Silver Bridge (1968) | eyebar 330's exact section, the pin diameter, the corrosion detail |
| gusset-plate, truss-load-path | NTSB report on I-35W (2008) | member sizes and the full truss geometry; the gusset plate's half inch IS drawn and the spec is marked `measured` |
| spillway-headcut | Independent forensic team report on Oroville (2018) | chute width, slab thickness, the head cut's real depth and rate |
| spillway-clog, overtopping | ASCE report on the South Fork Dam (1889) | dam height and spillway capacity, the fish screen's real construction |
| punching-shear, rebar-corrosion | NIST investigation of Champlain Towers South (2024) | the pool deck reinforcement layout, the exact slab thickness, the corrosion extent |
| tank-fatigue, hoop-stress | Massachusetts Superior Court inquiry (1919-1925) | tank diameter and capacity, plate thickness, the manhole's real size |
| piping-tunnel | Independent panel report on Teton Dam (1976) | the core trench geometry, the measured seepage |
| uplift, abutment-slide | State of California report on St. Francis Dam (1928) | dam height and section, the schist's measured strength |

Only `gusset-plate` claims `proportions: "measured"` (the half-inch plate). Every other scene renders with the
"Schematic, not to scale" note in the frame, exactly as the flat drawings do.

## Part 3: 3D maps, globe to site

The kit's own `GEOMAP` was extended, not copied (`render/graphics/motion-kit.mjs`, `MAP_STYLE`): three vector
layers drawn around the same place — the globe (300° of longitude), the country (60°), the site (13°) — each
zooming while the next cross-fades in, a pin and the place name landing on the last stage, and an optional route
or flow line drawn on the site layer's own projection (`render/maps.mjs` `projectPoint`, so a flood path or a
ship track starts and ends exactly on the places it names). The style is one exported constant and the drawing
is a pure function of `{lat, lon}`, so the same place always comes back in the same style: a test asserts it.

Maps are still Natural Earth (public domain) only; no tile service, no key, no fee. The task's free elevation
data (SRTM / Copernicus GLO-30) and OpenStreetMap extracts are NOT used yet: nothing in the repo can fetch them
on a runner without a new download step, and a half-sourced "3D terrain" would be a claim we could not stand
behind. The fly-in is the 3D camera move; the terrain relief is the next step, named under "Still open".

## Part 4: proof

`render/three-d/reel-3d.mjs` + the new jobs in `.github/workflows/motion-reel.yml` build the 90-second reel:
one 3D reconstruction per film (11) plus two map fly-ins, joined with the film's own transitions, written with
`3d-reel.json` (what passed, what was left out) and a contact sheet. A clip that failed the check is left out and
named, never shown as a blank.

Measured on this session's machine (2 vCPU, Blender 4.5.9 as the bpy module, Cycles CPU, denoise on):

| Setting | Seconds per frame |
|---|---|
| 480×270, 4 samples | 1.6 – 2.3 |
| 640×360, 16 samples, Freestyle outlines | 12 – 15 (Freestyle dropped) |
| 640×360, 16 samples, shell outlines | 7.0 |
| 960×540, 8 samples, shell outlines | 9.0 |
| 960×540, 12 samples, shell outlines | 16.6 |

Two real clips were rendered end to end and passed the check (`buckling`, `gusset-plate`, 480×270, 30 frames,
1.7 s/frame): the manifest carries `ok: true`, the freeze check found motion at 8 of 8 sampled steps and the
failure red covered 0.48 % / 0.52 % of the frame. A 1920×1080, 6-second clip at 6 samples is roughly 180 frames;
at this machine's rate that is over an hour per clip, and on a 4-core runner the estimate is 12–20 minutes per
clip — an estimate, not a measurement: no 1080p clip rendered in this session.

Honest comparison with a top channel's equivalent scene: ours is a procedural schematic — flat materials, one
camera move, a single rigid failure or a crack, dot flows for water, no textures, no debris simulation, no smoke,
no camera shake, no lens effects. A Real Engineering or Practical Engineering reconstruction of the same failure
is textured, lit like a photograph, simulated (rigid bodies, fluids), and cut over 8–12 seconds with several
camera angles. Ours is accurate to the beat and sourced; it is not yet as beautiful. That gap is the next work,
not something this log can claim away.

## Still open (said plainly)

- No 1920×1080 clip, no 90-second reel and no real voice film with a 3D shot has been rendered in this session:
  they need the GitHub runner (Blender + actions minutes). The workflow and the reel script are written, and
  the builder was run for real at small sizes (above).
- The 3D map fly-in was checked by its tests (layers, windows, route projection, determinism); it was not drawn
  in a browser here, because Playwright is not installed in this session.
- Terrain relief (SRTM / GLO-30) and OSM roads inside their licence: not built, see Part 3.

## Merged

Nothing. The four parts are pushed as four commits on this chat's branch, one per part, so each can be its own
PR. CI, the Cloudflare preview (`/`, `/studio/`, `/api/health`) and production have not been checked, so no PR
was merged: the merge rule needs green checks and a checked preview, and neither can run from here. The owner (or
the Boss) opens the PRs from the branch and merges once CI is green.
