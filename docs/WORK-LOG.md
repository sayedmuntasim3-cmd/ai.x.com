# Work log (both teams: BOSS 9 and BOSS 10)

One line per piece of work: date, team, branch/PR, what, proof. Newest first.

## 2026-12-18 · BOSS 10 · claude/keen-cori-yq7syc
- Film c9260a04 (Golden Gate, 740 shots, run 49996811846) died in the pictures step (eyes killed at 25 min, step
  limit 60). BOSS 9's #476 already saves partial verdicts and fits the eyes before the step's end; not duplicated.
  Added on top: **one eyes budget for all 3 rounds** (each round got the full budget again, so it could still outrun
  the step), and **Groq vision's 3-picture limit** (batches of 4+ skip Groq without a wasted 400 call).
- Proof: tests pass (eyes, vision-pool, full `npm test`); real long-film proof pending.
- Not taken (other team): #477 re-make teaser bug (606.9 s vs 596.6 s), #478 motion/sound.
