# Ship impact — six-shot standalone schematic

An original daylight engineering explanation, **not incident footage** and not
a reconstruction of either incident's exact path, speed, timing or weather.
The bridge topology, vessel type and principal dimensions come from the
selected data spec. The same geometry/state and Cinema renderer support both
cases, without treating the two bridges as interchangeable.

## Evidence and proportions

| Parameter | Key Bridge (continuous through-truss) | Sunshine Skyway (cantilever / suspended truss) |
|---|---|---|
| Vessel | Containership, 299.9 × 48.2 m; draft 12.2 m (NTSB MIR-25-40 Table 2) | Bulk carrier, 609 × 85 ft (NTSB MAR-81-3 Vessel Information); draft schematic |
| Main support span | 1200 ft (DCA24MM031 bridge protection factual report p.21) | 864 ft between channel piers (MAR-81-3 Fig. 2) |
| Spans beside channel | 721.5 ft back spans (DCA24MM031 preliminary report p.19) | 360 ft anchor arm, 252 ft cantilever, 360 ft suspended span, 289 ft 3 in deck truss (MAR-81-3 Fig. 2) |
| Bridge length | About 9086 ft (MIR-25-40 §1.5.1) | 22,373 ft twin structures (MAR-81-3 Bridge Information); simplified equal-length twins |
| Vertical scale | 185 ft clearance (MIR-25-40 §1.5.1) | About 150 ft fall height used as a schematic deck level, not surveyed clearance (MAR-81-3 synopsis) |
| Pier | Four-column concrete rigid frame (MIR-25-40 bridge description and analysis) | Two-column concrete anchor (MAR-81-3 bridge information and analysis) |
| Failure | Loss of a supporting pier disrupts continuous truss | Loss of anchor support disrupts deck truss, cantilever arm and suspended span; opposite arm and parallel bridge are not animated as part of that collapse |

Primary sources: [NTSB MIR-25-40](https://www.ntsb.gov/investigations/AccidentReports/Reports/MIR2540.pdf),
[NTSB MAR-81-3](https://www.ntsb.gov/investigations/AccidentReports/Reports/MAR8103.pdf).
The exact SI values and source beside **every** modeled dimension are in
[Key spec](../../../../../render/cinema/failures/ship-key-bridge.json) and
[Skyway spec](../../../../../render/cinema/failures/ship-skyway.json).
Unsurveyed beam cross-sections, pier widths, cap shapes, freeboard, approach
placement, shoreline, paint, daylight, camera, wake, deformation curves and
final resting pose are schematic. The independent Skyway twin is deliberately
simplified. No finite-element, naval dynamics or fluid solver is claimed.

## Six primary native 1920 × 1080 stills

| 1 · Whole bay | 2 · Outside channel |
|---|---|
| ![Long bridge and vessel](key-bridge/01-whole.jpg) | ![Vessel alongside bridge](key-bridge/02-off-channel.jpg) |
| **3 · Contact** | **4 · Pier failure** |
| ![Bow meets pier](key-bridge/03-contact.jpg) | ![Support gives way](key-bridge/04-pier-failure.jpg) |
| **5 · Deck falls** | **6 · Open gap** |
| ![Deck loses support](key-bridge/05-deck-drop.jpg) | ![Open gap](key-bridge/06-gap.jpg) |

## Alternate geometry check (also six native 1920 × 1080 stills)

| 1 · Whole bay | 2 · Outside channel |
|---|---|
| ![Twin bridges](sunshine-skyway/01-whole.jpg) | ![Bulk carrier](sunshine-skyway/02-off-channel.jpg) |
| **3 · Contact** | **4 · Anchor pier** |
| ![Bow at anchor](sunshine-skyway/03-contact.jpg) | ![Anchor fails](sunshine-skyway/04-pier-failure.jpg) |
| **5 · Deck falls** | **6 · Open gap** |
| ![Affected trusses descend](sunshine-skyway/05-deck-drop.jpg) | ![Parallel bridge remains](sunshine-skyway/06-gap.jpg) |

A single body moves through the shots; the illustrative ship trajectory does
not freeze at contact. Support failure precedes the falling spans; concrete
fragments, exposed reinforcement and water disturbances make the sequence
readable. Water is an animated mesh with bow and stern wave fields, foam
streaks and additional surface disturbance from deck entry, not rigid splash
cards. Cars appear only on surviving approach decks; no people or falling
vehicles are depicted. Haze and a long shoreline prevent a black stage.

## Standalone reproducibility

Blender, Python+Pillow+NumPy and ffmpeg; no network/film calls. Run from root.
The two source specs must pass explicit mechanism/topology/part/fact and
dimension-source validation; unsupported combinations reject.

```sh
python render/cinema/ship_pier_spec_test.py
blender -b --factory-startup --python-exit-code 1 --python render/cinema/ship_pier_failure.py -- --spec render/cinema/failures/ship-key-bridge.json --out /tmp/ship-stills --size 1920x1080 --fps 8 --samples 12 --stills
blender -b --factory-startup --python-exit-code 1 --python render/cinema/ship_pier_failure.py -- --spec render/cinema/failures/ship-skyway.json --out /tmp/skyway-stills --size 1920x1080 --fps 8 --samples 8 --stills
blender -b --factory-startup --python-exit-code 1 --python render/cinema/ship_pier_failure.py -- --spec render/cinema/failures/ship-key-bridge.json --out /tmp/ship-native --size 1920x1080 --fps 8 --samples 2
```

For the native review, independently filter the 44 frames of each shot using
ffmpeg at native raster (do not blend across the cut), then feed the complete
264-JPEG sequence to the existing Cinema delivery:
```sh
mkdir /tmp/ship-filtered
for shot in 0 1 2 3 4 5; do
  first=$((shot*44))
  ffmpeg -v error -threads 3 -filter_threads 3 -framerate 8 -start_number "$first" -i /tmp/ship-native/%05d.jpg -frames:v 44 -vf 'nlmeans=s=10:p=3:r=5,hqdn3d=7:5:14:10' -q:v 3 -start_number "$first" /tmp/ship-filtered/%05d.jpg
done
python render/cinema/failure_delivery.py --spec render/cinema/failures/ship-key-bridge.json --rendered-frames /tmp/ship-filtered --out /tmp/ship-joined --size 1920x1080 --fps 8 --samples 2
```

The 5.5 s shot schedule is deliberately a little slower than the existing
craft ledger's 4.5 s median / 4.1–5.4 s interquartile range, to let the support
loss read without narration. It is illustrative time compression, not an
incident time line. Daylight/haze are shared craft choices rather than
historical weather. Native stills are higher sample than the native source
motion pass; low sample motion uses the documented denoise step. The water
surface, hull, fragment and steel motions are procedural illustrations rather
than a measured hydrodynamic or structural solution. No score, threshold,
general scene selection or real-film runs were changed; lead owns actual film
tests and any integration decision.
