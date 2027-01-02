# Night of Deepwater Horizon in 3D: step 1

`step1-sheet.jpg`: shot 1 (rig at night, wide) above, shot 8 (first explosion) below, each rendered at 1920x1080, 48 samples.

Scenes: `render/cinema/night.py` (shots 1, 7, 8) and `more.py` `sinking` (shot 14); the rig: `render/cinema/rig.py` with
`CITED` heights; the shots `night-rig`, `night-gas`, `night-blast`, `night-sinking` (30 fps) in
`engine/data/cinema/deepwater-horizon.json`, rendered by the existing `cinema-3d.yml`.

Measures: hull 121 x 78 m, 23 m operating draught, keel to main deck 41.5 m (Transocean rig specification as cited by
https://en.wikipedia.org/wiki/Deepwater_Horizon). Derrick over 20 storeys above the top deck (National Commission report p.1),
drawn 62.5 m. Schematic: deck-box depth, drill floor height, columns, braces, deck modules, lamp places, weather, where
the blast rose. No source of ignition, no people, no text.

## Inside and close: shots 4, 10, 11, 12, 13

`inside-sheet.jpg`: cabin (4), corridor (10), lifeboats and then the empty davits (11), generator panel (12), under the
rig (13). Scenes: `render/cinema/night_inside.py`; shots `night-cabin` (phone close), `night-cabin-door` (the same room from the door), `night-corridor`, `night-boats`,
`night-generator`, `night-under` in the same spec, each with `"film": "night_inside.py"`. Render with 10 samples.
Schematic: room, deck, davit and raft layouts; no people, no text. The far shape in shot 13 is a small dark form only.
