# Lane C (retention and safety): state, 31 Dec 2026

## 1 Jan 2027: #845 merged (main 0326a533), production opened
- Films on its code (91bfdda8): Hyatt @0-4 run 53086324803, overall 8.5; Surfside @4-8 run 53086326775, overall 8.0 (main before: 7.6, run 53024931803).
  Surfside: hook 7.7, retention 6.8, pictures 5.4, animation 3.5, colour 9, sync 8.2, safety 8. Hyatt: hook 9, retention 9.4, pictures 4.3, animation 5.8, colour 8, sync 8.5, safety 10.
  The cut target and the retention ruler changed with it, so hook and retention before and after are not one ruler.
- Seen in the frames: no box glyph in two-line titles; no borrowed clip; no Drive library picture on screen in either film.
- Sync moves by itself between runs of one film (Surfside 9, 8.2, 9, 8.2): do not read a change under 1 as a result.
- Next: stock clips under lines they do not show (most of Surfside's misses, line match 68.1 %); the repeated weld picture (Hyatt) and beach picture (Surfside); Hyatt's 21 brightness jumps; Surfside's two unsourced lines;
  one full film with outside brains on, to see a voice question closed by its answer.

## Branches
- `claude/lane-c-retention-safety`: the work, with `claude/join-31dec` (PR #833) merged in. No PR opened.
- `claude/lane-c-safety-scoring`: on top of it, only the new safety scoring rule (can be refused alone).

## Done
- `engine/src/screen-beats.mjs`: the stated death toll or money figure by 33 s; a re-hook line at most every 32 s in the first 3 minutes; questions shown and, where the voice answers them, the answer; one takeaway. All are lower-thirds in the voice's words, placed last in `render/render-film.mjs` (after shot caps and the opening title).
- Why it was lost: the holding plan's question, clock and takeaway cards were turned back into pictures by later render passes.
- `engine/src/open-loops.mjs`: an answer in the very next sentence counts.
- `engine/src/retention-proxy.mjs`: a figure in a lower-third counts as a figure.
- `engine/src/source-lines.mjs`: SOURCE: / AS OF from the run's `fact-pack.json`; `film-score.mjs` counts such a finding answered only while the line is on the timeline.
- `engine/src/script-agents.mjs`: "death toll ... was 385" has its unit; "You will also see ..." is a preview, not a claim about today; "St." ends no sentence.

## Measured (replay of the stored timelines and runs; not a film score, no render, no film run)
| | Surfside fast test | St Francis 22 min |
|---|---|---|
| Longest stretch with no words or graphic, first 3 min | 90.8 to 29.9 s | 29.2 to 29.2 s |
| Stated toll on screen | none stated | 27 s (voice says it at 46 s) |
| Attention proxy (winners 71) | 48 to 48 | 52 to 52 |
| Scorecard retention | 6.8 to 6.8 | 6 to 6 (capped by longest shot 8.27 s) |
| Safety, old rule | 8 to 8 | 2 to 2 (fact-check reading 3 to 7) |
| Safety, new rule (other branch) | 8 to 8 | 5.1 to 6.9 |

A made-up 22-minute film with one wrong figure scores 3 under the new rule; the old rule did not read `fact-check.json`.

## Not done
- The attention proxy did not move. Its "question" signal counts only questions the ledger can prove answered (St Francis 20 of 24 are not), and "change" counts only a new picture.
- Surfside SC0032 ("Engineers said") stays a finding: no page names anyone. St Francis "today" lines SC0148, SC0156, SC0173 stay: no page supports them. SC0156 is also split across two scenes at "St." by the understanding step.
- St Francis's four "unsourced superlative" warnings are unchanged.
- Attention, hold and recipe plan files do not include the screen lines; only the rendered timeline does.
- The replay does not apply the join's shot caps (`render/shot-caps.mjs`), which now run just before the screen lines.
- The full root `npm test` was not run to the end on this branch. Full engine tests passed before the merge (1933). 19 browser tests in render/ fail here the same way on origin/safety-numbers. Thumbnail test 822 failed once (teton TH-C) and was not checked against the base.

## Next step
1. Lead decides on the scoring branch, then merges through a PR with CI.
2. Run one film and check by eye: the lower-thirds (size, place, reading time), the SOURCE / AS OF plates, and `film.attention-seen.json`.
