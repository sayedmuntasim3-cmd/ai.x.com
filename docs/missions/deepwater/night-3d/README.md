# Night of Deepwater Horizon in 3D: step 1

`step1-sheet.jpg`: shot 1 (rig at night, wide) above, shot 8 (first explosion) below, each rendered at 1920x1080, 48 samples.

Scenes: `render/cinema/night.py` (shots 1, 7, 8) and `more.py` `sinking` (shot 14); the rig: `render/cinema/rig.py` with
`CITED` heights; the shots `night-rig`, `night-gas`, `night-blast`, `night-sinking` (30 fps) in
`engine/data/cinema/deepwater-horizon.json`, rendered by the existing `cinema-3d.yml`.

Measures: hull 121 x 78 m, 23 m operating draught, keel to main deck 41.5 m (Transocean rig specification as cited by
https://en.wikipedia.org/wiki/Deepwater_Horizon). Derrick over 20 storeys above the top deck (National Commission report p.1),
drawn 62.5 m. Schematic: deck-box depth, drill floor height, columns, braces, deck modules, lamp places, weather, where
the blast rose. No source of ignition, no people, no text.
