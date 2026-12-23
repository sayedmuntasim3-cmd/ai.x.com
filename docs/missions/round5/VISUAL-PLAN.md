# Explanations planned with the script (render/visual-plan.mjs)

`<script>.visuals.json` beside a script: a quoted line, the drawing (`geomap`, `datachart` or a `mechanism` spec), its
data and its source in the fact table. `voice-film.mjs --script` copies it to the run folder; the renderer puts each
drawing on the line's first spoken word, before the animation planner, inside the same film law (3 of a kind in 5 min).
A film without the file is unchanged. Written so far: `22-old-river-control-v5` (39 moments, no new preset code; the file's order is its priority).

## Measured without a film run
The v5 script timed at 143 words a minute, every other shot a moving clip.

| | before | after |
|---|---|---|
| Screen time that is map, diagram or chart | 0.0 % | 6.3 % (23 drawings, about 2.4 min of 37.6), plus 3 timelines |
| Judge "mechanism" score | 0 | 1.7 |
| Film laws broken | none | none |

The 0 % "before" is this stand-in timeline, not a film: a real film also has the planner's and the gazetteer's drawings.
Every drawing was rendered and looked at (visual-plan-sheet.png).

## Still weak
- The maps now show simplified rivers and town names (`geomap` takes `span`, `rivers`, `places`); the river lines are hand-placed, not survey data, and the frame says "Rivers simplified".
- 13 of 39 moments are dropped by the 3-of-a-kind law, among them Shreve's cut, the salt wedge and the falling wall.
- Timelines are plain (two years and four words).
- Longest stretch with no planned drawing: 2.9 min.
- Reaching 35 % would need about 130 drawings of 6 s, not 26; the law allows about 22 mechanisms in this length.

## Unverified
No film was run: the path from `voice-film --script` through a chunked render, and line matching on real speech-to-text.

## Layout law

`render/visual-plan-layout.test.mjs` draws every planned moment in a browser and fails when words, the step line,
the title, the credit or the drawing print on each other (13 drawings did before; none now). A planned schematic
keeps to the band between the title and the step line; map words sit on plates, and a town name with no free side
is left out (its dot stays). The test looks at 2.2, 3.8 and 5.4 s of a 6 s drawing, not at every frame.
