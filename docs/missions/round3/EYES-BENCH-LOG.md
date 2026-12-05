# EYES-BENCH-LOG (Box 2, 5 Dec 2026)

The local eyes (SmolVLM-500M, `render/asset-rank/eyes.mjs` `runLocalEyes`, CPU) on 50 labelled pairs
(`docs/research/data/eyes-pairs.json`: 25 pictures with the kind that is really in them, 25 the same pictures with a wrong kind).
Run on a GitHub runner by `.github/workflows/eyes-bench.yml` (run 47527088981, 159 s, model load included), code in `local/eyes-bench.mjs`.

An earlier unpushed bench gave "50%" because nothing ran (it said yes to everything). This one is real.

| measure | number |
|---|---|
| pairs | 50 (25 true, 25 false) |
| **accuracy** | **64%** |
| true-yes rate (right pair, eyes say Yes) | 32% (8 of 25) |
| false-yes rate (wrong pair, eyes say Yes) | 4% (1 of 25) |
| unread (no Yes/No answer) | 2 |

## What the numbers say (choose the cut by them)
- A **Yes is trustworthy**: 8 Yes answers on right pairs against 1 on a wrong pair (89% precision).
- A **No is not**: 15 of 25 right pairs were answered No (old photographs, a tilted bridge, a figure from a report). A small
  model's No is a doubt, not proof. This matches the rule already in `eyes.mjs` (a "does not show the subject" is doubt for
  a named place) and the bank rule (`bankTrusted`): a picture the archive's own record names is never overruled by a No.
- So the cut stays: **Yes accepts; No alone never rejects a picture whose own record names the event; No rejects only with a
  filler/flag/logo kind answer** (the `kind` answers, e.g. "Logo.", "Fire." were mostly informative on what is in the picture).
- Nothing was lowered or raised in code in this box: the bench only measures.

Re-run: dispatch `eyes-bench.yml`; the log prints every pair.
