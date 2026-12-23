# Explanations planned with the script (render/visual-plan.mjs)

`<script>.visuals.json` beside a script: a quoted line, the drawing (`geomap`, `datachart` or a `mechanism` spec), its
data and its source in the fact table. `voice-film.mjs --script` copies it to the run folder; the renderer puts each
drawing on the line's first spoken word, before the animation planner, inside the same film law (3 of a kind in 5 min).
A film without the file is unchanged. Written so far: `22-old-river-control-v5` (22 moments, no new preset code).

## Measured without a film run
The v5 script timed at 143 words a minute, every other shot a moving clip.

| | before | after |
|---|---|---|
| Screen time that is map, diagram or chart | 0.0 % | 5.5 % (20 drawings, about 2 min of 37.6) |
| Judge "mechanism" score | 0 | 1.2 |
| Film laws broken | none | none |

The 0 % "before" is this stand-in timeline, not a film: a real film also has the planner's and the gazetteer's drawings.
Every drawing was rendered and looked at (visual-plan-sheet.png).

## Still weak
- The four maps show a coastline and a simplified line or a pin, with no river or town names to read them against.
- Two moments are dropped by the 3-of-a-kind law: Shreve's cut (1831) and the salt wedge.
- Longest stretch with no planned drawing: 4.3 min.
- Reaching 35 % would need about 130 drawings of 6 s, not 22.

## Unverified
No film was run: the path from `voice-film --script` through a chunked render, and line matching on real speech-to-text.
