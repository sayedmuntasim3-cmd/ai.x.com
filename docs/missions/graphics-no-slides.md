# Graphics without slides (26 Dec 2026, branch claude/graphics-no-slides)

Owner: the designed graphics looked like office slides (independent judge, films 750/751/752: 4 to 5.5 of 10).

## Done (steps 1 to 4)
`render/on-picture-plan.mjs` (one pass, late in the plan repair) and `render/graphics/on-picture.mjs` (the see-through layer,
drawn by the existing designed-moment path). Old card types stay in the code.
1. A dial stays only for a figure with a unit. Wordy dials become labels on a picture; a mixed dial keeps only its readings.
2. Box-and-arrow, step (timeline) and barrier cards: labels on a real, dimmed, slowly moving picture. A stock, AI, general or
   days-after picture, or one whose title names neither the film's subject nor the card, plays alone with no words.
3. One figure or quote never on two cards in a row.
4. At most 5 full-screen number cards (deaths first, then people, money/water, sizes); the others are set on a picture.

Offline replay of the plan pass on the three films' timelines (no bank, no topic lock):
750: 23 number cards set on pictures, 2 repeats. 751: 33 slides, 32 numbers, 2 repeats, 9 dials. 752: 20 slides,
22 numbers, 3 repeats, 3 dials.

Before (left) and after: `graphics-no-slides/step1-3-dials-and-boxes.jpg`, `step3-4-numbers.jpg`, `phone-size.jpg`.
Pictures in them are the films' own picks (credits in each film's credits.txt).

## Not proven
- No full film was rendered; samples use the same graphic renderer and overlay filter, not a whole `renderFilm` run.
- That a picture shows the card's subject is judged from its title only; nothing looks at it. Some are weak (a 751
  "Heavy mud" list over a wildlife officer at a berm).
- Pointer lines: the layer can draw one, but no step of the pipeline knows where a part is, so none is drawn.

## Next
Step 5: bare outline mechanism drawings get ground texture, moving water, larger labels and a moving consequence.
