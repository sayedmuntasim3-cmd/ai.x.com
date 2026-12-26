# Graphics without slides (26 Dec 2026, branch claude/graphics-no-slides)

Owner: the designed graphics looked like office slides (independent judge, films 750/751/752: 4 to 5.5 of 10).

## Done (steps 1 to 4, with the Boss's six corrections)
`render/on-picture-plan.mjs` (one pass, late in the plan repair) and `render/graphics/on-picture.mjs` (the see-through layer,
drawn by the existing designed-moment path). Old card types stay in the code.
1. A dial stays only for a figure with a unit. A mixed dial keeps only its readings.
2. Box-and-arrow, step and barrier cards go. In their place a real picture; at most two short labels, each on its spoken
   word, at most 8 label sets a film and never two within 60 s. No labels over people or officials, none when the words
   are not heard or the picture is not of the subject (a fault or state needs a title naming the thing itself). Then the
   picture plays alone.
3. One figure or quote never on two cards in a row.
4. At most 5 full-screen number cards: drawn sizes first (a length beside something known), then deaths, people,
   money/water; the others are set on a picture.
The shade is only behind the words; the rest of the picture keeps its own light. No black bars: the earlier stills had
them from the sample script, the films do not.

Offline replay on the three films' timelines (no bank, no topic lock): label sets 0 / 8 / 8 (750/751/752), number cards
set on pictures 23 / 32 / 22, pictures alone 0 / 25 / 12.

Moving proof, 751 from 0:46, silent: `graphics-no-slides/751-0m46-before.mp4` and `-after.mp4`.
Earlier stills (`step1-3-dials-and-boxes.jpg`, `step3-4-numbers.jpg`, `phone-size.jpg`) show the first version, before
the corrections. Pictures are the films' own picks (credits in each film's credits.txt).

## Not proven
- No full film was rendered; samples use the same graphic renderer and overlay filter, not a whole `renderFilm` run.
- That a picture shows the card's subject is judged from its title only; nothing looks at it (752: a label lands on a
  Snake River and Tetons view).
- Pointer lines: the layer can draw one, but no step of the pipeline knows where a part is, so none is drawn.

## Step 5 (done)
`render/graphics/ground-look.mjs`, used by flat drawings of a dam or a well only (all other drawings, the hand-painted sections and 3D are unchanged):
ground under a floor line or a wide standing shape, rock / stone / concrete / water fills, a moving water surface and
running water lines, force arrows that keep pushing, and, when a step says something goes (gives way, carried, breaks),
that body moving to the last frame. Labels are set larger (up to 4.9 % of the frame height) where the drawing has room;
crowded ones keep the old size.
Before (left), mid-way and last frame after: `graphics-no-slides/step5-drawings.jpg` (film 750's own drawings).

Limits: the materials are read from the drawing's colour tones, not known facts; which body moves and which way is
read from the step's words and its arrow. A plan that draws the wrong shape still draws it, only better.

Now (dam and well drawings only), last frames: `graphics-no-slides/step5-dam-after.jpg`. The ground is left out where a
label would stand on it, and labels grow only where no line runs under them.

## Checks
26 Dec, on the last commit: `npm test` (engine 1808, root 1357, no failures), engine typecheck and `npm run check` pass.

## Next
A full film render on this branch, watched, before any merge.
