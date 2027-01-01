# Pictures Boss 9 (1-2 Jan 2027): what was measured

## 1. A stopped harvest saved nothing (fixed)
Skyway downloaded 26-35 pictures in runs 53096661503, 53124781061 and 53134460150, was stopped at 12 minutes, and started each film with 0.
The manifest is now written every 30 s and on SIGTERM (main also uploads new files). Test: `engine/test/bank-save.test.mjs`.

## 2. Banks that start empty or tiny (the last films' logs)
| Run | Story | Bank at start | Cause | State |
|---|---|---|---|---|
| 53134460150 and two earlier | Skyway | 0 | stopped before saving | fixed (1) |
| 53099089402 | Buffalo Creek | 0, then 26 | film started before the "ask every source" fix (c17e38a7) | already fixed |
| 53130095495 | Willow Island | 0, then 37 | the same: 18 sources "not asked" | already fixed |
A bank under the film's gate (40) now gets the full harvest even when it was built today (a stopped harvest would leave exactly that).
Not measured: a new film with an empty bank after these fixes.

## 3. Report sentences added to each figure's record: failed, left out
58 keyed lines, the real matcher (`local/bank-lines.mjs`, same floor), Hyatt's 32 figures given the NBS report's sentences that name them.
| Record text | Found of 22 | Wrong first pick on the 22 | Picks on the 36 that have none |
|---|---|---|---|
| as it is | 3 | 15 | 29 |
| title, caption, then report sentences | 3 | 15 | 29 |
| title, then report sentences | 3 | 15 | 28 |
Bar was 12 found with at most 2 wrong. The image-text model reads about 77 tokens and matches short descriptions; more words did not move the ranks.

## 4. Deepwater sync (run 53134580227)
The film's 29 % (4 of 14) is measured on the picture plan, before pictures are seated. The same measure on the finished timeline gives 36 % (5), with the bank's captions 43 % (6), and with the one new record word 50 % (7).
The 8 missed before it:
- steel, pipe, floor: on screen in the drawings (labels "Steel pipe lines the hole", "Sea floor"), which the shot's record does not carry. For the drawing session.
- pump: on screen (valve and line manifold); its record now says "pump lines", so it counts (`engine/src/bank-captions.mjs`).
- engineers (twice), Halliburton: not on screen. One line (3:24) has no picture for "Halliburton".
No bar or judge changed. Suggested for whoever owns the judge: measure sync on the finished timeline.
