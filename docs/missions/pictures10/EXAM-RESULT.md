# Picture exam — result of the present judges (Job 4, part 3)

Exam: `eye-exam.json` (open 400) and `eye-exam-blind.json` (blind 200, nobody may tune on it), 100 pairs per story.
Judges: own brain (Qwen3-VL 4B) + see (Gemma 4 E4B), started by `scripts/own-models.sh`, asked by `judge-bench.mjs --exam`.

Runs (GitHub Actions, no key, no paid API):
- Open set, four variants: `judge-proof.yml` run 53277159293 (2 Jan 2027, ten shards).
- Blind set, `lines`: same run (the variant with the fewest mistakes on the open set).
- Blind set, `base`: `exam-base-blind.yml` run 53282544598 (2 Jan 2027, four shards), run once.

Numbers are added from each shard's own printed table, so every pair counts once. They match the exam files:
open 31 right + 369 other, blind 19 right + 181 other. (The run's own MERGE line showed 42/550 for open; that total counted pairs twice and is not used.)
0 pairs were unread in every run.

## The table
Each cell: **right pictures thrown away** (of right ones) · **wrong pictures let through** (of wrong or off-line ones).
"Wrong" here means every pair not labelled `shows`: topic (right story, not this line), wrong, draw.

| row | open base | open lines | open strict | open reverse | blind base | blind lines |
|---|---|---|---|---|---|---|
| **all** | 9/31 · 153/369 | 17/31 · 48/369 | 14/31 · 70/369 | 8/31 · 160/369 | 2/19 · 64/181 | 8/19 · 24/181 |
| deepwater | 0/0 · 33/66 | 0/0 · 5/66 | 0/0 · 18/66 | 0/0 · 34/66 | 0/4 · 14/30 | 0/4 · 7/30 |
| hyatt | 3/9 · 21/57 | 8/9 · 2/57 | 6/9 · 6/57 | 2/9 · 28/57 | 0/1 · 6/33 | 1/1 · 0/33 |
| surfside | 0/7 · 29/60 | 2/7 · 5/60 | 1/7 · 11/60 | 0/7 · 29/60 | 0/6 · 14/27 | 4/6 · 2/27 |
| buffalo | 0/4 · 20/63 | 0/4 · 7/63 | 0/4 · 15/63 | 0/4 · 29/63 | 0/3 · 12/30 | 0/3 · 8/30 |
| skyway | 5/7 · 18/60 | 4/7 · 20/60 | 5/7 · 5/60 | 5/7 · 13/60 | 2/3 · 7/30 | 2/3 · 5/30 |
| johnstown | 1/4 · 32/63 | 3/4 · 9/63 | 2/4 · 15/63 | 1/4 · 27/63 | 0/2 · 11/31 | 1/2 · 2/31 |
| fault: text | 1/3 · 20/70 | 3/3 · 1/70 | 1/3 · 3/70 | 1/3 · 25/70 | 1/2 · 2/34 | 1/2 · 1/34 |
| fault: cartoon | 2/5 · 15/18 | 3/5 · 8/18 | 3/5 · 6/18 | 1/5 · 16/18 | 0/4 · 13/15 | 1/4 · 8/15 |
| fault: repeat | 1/2 · 35/87 | 1/2 · 6/87 | 1/2 · 17/87 | 1/2 · 43/87 | 0/1 · 17/43 | 0/1 · 6/43 |

## What it says (facts from the table)
- No variant is good at both jobs. `base` keeps right pictures (blind: 2 of 19 thrown) but lets 35 % of wrong ones through (64 of 181).
  `lines` stops most wrong ones (blind: 24 of 181, 13 %) but throws away 42 % of right ones (8 of 19). Blind mistakes: base 66, lines 32 of 200.
- `reverse` is no better than `base`; `strict` sits between base and lines.
- Cartoons are the weakest fault: base lets 83–87 % of wrong cartoon pictures through, lines still 44–53 %.
- Sunshine Skyway right pictures are thrown away by every variant (5 of 7 on open, 2 of 3 blind).
- Text pages (reports, posters) are caught well by lines and strict (1–3 of 70 let through), badly by base (20 of 70).

## Limits (said plainly)
- Only 50 of 600 pairs are right pictures (31 open, 19 blind; Deepwater open has none). So "right thrown away" rests on small counts;
  one pair moves a blind story row by 17–100 %. The wrong-let-through side (550 pairs) is the solid half of this exam.
- Opinion: the next exam round should add about 100 more `shows` pairs in a new set, without touching the locked blind 200.
- The blind `base` run came from branch `claude/pictures-boss12`; I did not check that its `judge-bench.mjs` is byte-for-byte the one on main.
- This is the judges on single pairs, not a rendered film; no film score is claimed from it.
