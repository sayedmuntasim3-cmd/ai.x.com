# Lane B (pictures): state on 31 Dec 2026, stopped on the lead's order

Branch `claude/lane-b-pictures` (includes `claude/join-31dec`, PR #833). No PR of its own yet.

## Done
- Cause of "the eyes refused it and it is still on screen": `render/last-look.mjs` changed pictures only with
  `ZUPONA_LAST_LOOK_ACTS=on` (off on purpose since 24 Dec, when the only eyes were the 2B model: docs/missions/pictures10/d1.md).
- Now the **two judges'** refusals act by default: another still is put on only when the record judge gives at least 50 % "yes"
  (`REPLACE_SURE`); with none, the line goes to `explainWeakShots` (drawn from its own words); else it stays, marked.
  2B eyes alone still only mark. `=on` acts on those too, `=off` changes nothing. Release block and autofix are unchanged.
- Tests: `render/last-look.test.mjs` (2 new). With shot-caps, autofix and frame-judge-two: 42 pass. `npm run check` passes.

## Measured (replay of the last look on Surfside run 52930021242, real Qwen3-VL-4B + Gemma 4, code before the #833 merge)
- Refused 13. Changed 5, drawn 0 (no line held anything drawable), 8 still on screen (was 13).
- T4 distinct 0.885 -> 0.918; T5 returns 9 -> 7; T3 weak 40.7 % -> 38.5 %, mean 0.245 -> 0.247.
- T9 reads 3 -> 0 only because the replay judged the after-autofix timeline; that is NOT a fix.
- The 5 changes seen by eye: 4 better (Nantucket postcard, 1960 TV still, mayor's reception, census page -> photos of the
  collapse). 1 not better: census page -> "Surfside ca-kmf", a California beach town (record judge 61 %).
- The 13 refusals seen by eye: 11 plainly wrong, 2 are the event's own photo (weak for the line; they stayed).
- A replay is not a film score. St. Francis was NOT replayed. About 20 min a short film here (shared CPU).

## Not done / risks
1. St. Francis (56 refused): many refusals are the event's own period photos (weak rather than wrong). Replay and look at
   them by eye BEFORE trusting this on a long film; if swaps or drawings make it worse, keep the event's own pictures.
2. A same-named other place can pass the record judge (the California case). Next fix: refuse a replacement whose record names
   no word of the film's subject or place, or ask the picture judge too.
3. Replacements are often the collapse aftermath, also under lines set before the collapse. Not checked in code.
4. T3 cause: St. Francis has 15 distinct unused candidates at 0.25 or more for 55 weak shots; Surfside 33 for 11, but only
   2 of the 11 had one among their own candidates. Mostly the pool.
5. T4/T5/T6 St. Francis: 335 pictured shots, 145 bank stills of which 115 already on screen. Pool (bank thread, #815).
   Surfside bank: 200 stills, many only share the word "Surfside" (TV series, Nantucket, Texas, census). Also #815.
6. T9: Surfside's 3 unjudged shots are autofix re-picks (repair job has no eyes); St. Francis: 2 of 10 are, the other 8 are not
   explained yet (6 are held/playsOn clips). Not started.
7. T1/T2 (said things on screen): not started.
8. `beats.json` has no `topic` in voice runs, so the judges are asked about "this story". Not changed.

## Next step
Replay the last look on St. Francis (`--run` a copy of its run folder, `--timeline` a copy of its film.timeline.json with `eyes`
removed; `bash scripts/own-models.sh start brain see`), view every swap, then fix item 2.
