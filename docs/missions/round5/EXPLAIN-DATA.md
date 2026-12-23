# Explanations from the script's checked facts (second part of EXPLAIN.md)

## What changed
- `local/fact-pack.mjs` `tableStatements`: the checked rows of a `.facts.md` table (extends what #614 reads; removed rows are not facts).
  `voice-film.mjs` writes them to `table-facts.json`; the renderer passes them to `render/explain-shots.mjs`.
- A mechanism or cutaway for a weak shot comes from the animation planner's own `candidate` (#577-#581), no second matcher.
- The pass now runs after `planAnimations`, so it only adds drawings and never takes a cutaway's neighbouring slot.
- A softened number stays softened on screen ("≈", "+"); a date card's words are at most seven and carry no doubt.

## Measured without a film run
Teton: the saved timeline of run 51247132161. Old River v5 has no film, so its script was timed at 143 words a minute
and EVERY picture was counted as weak: that is an upper bound, not a prediction.

| Screen time that is map, diagram or mechanism | before (ddfaca42) | after |
|---|---|---|
| Teton | 7.7 % | 7.7 % |
| Old River v5 (upper bound) | 1.3 % | 1.6 % |

**The fact tables changed nothing in these numbers**: the same drawings come out with and without them.
The pass also draws number, date and timeline cards (24 on Old River v5); they are not counted above.

## Every new drawing looked at (explain-data-sheet.png, 25)
No wrong number. Weak ones: "60 pounds", "145 places" and "19 years" say little without the rest of the sentence; the
wall diagram (17) shows a wall moving down while the line is about the repair that followed.

## Why the share stays low, and what would move it
The winners' 35-55 % is drawings made for their script, line by line. Ours are matched by fixed wording rules, and most
explaining lines match none. More data does not help a line that no drawing can show: the next step is a drawing
chosen per line by the script's author (a column in the fact table naming the drawing), not more matching.
