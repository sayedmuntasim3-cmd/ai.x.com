# Pictures 10: a picture may not stand before its time (1-2 Jan 2027)

Film 53135727203 (pictures 1/10). Rule: `engine/src/story-time.mjs` (filter at picking in rerank and last look; last word `render/story-time.mjs`).

## Records: what main before this change already stopped (of 228 faulty shots)
23: after-event on the line 2+3+5+4+7+2 (names, protest, blimp, later, officials, weak). Wrong-time pictures were not stopped at all (F 0 of 9).

## Replay on that film (faulty shots still showing the same picture)
| Group | Before | After |
|---|---|---|
| A false name | 6 | 0 |
| A2 number card | 3 | 0 |
| B protest, cartoon | 16 | 1 |
| C blimp, rubble | 7 | 0 |
| D aftermath before it happens | 96 | 2 |
| E offices as the crew | 50 | 2 |
| F fire before the blast | 9 | 1 |
| G weak | 41 | 14 |
A and A2 are counted only as pictures swapped; labels and number cards belong to the film session.

**Limit of the replay:** 251 shots are replaced, but the saved records hold few true pictures of the time before the blast, so about 200 of them
became word cards. In a real run the picker takes stock and drawings instead (the filter works there too). Not measured yet.

30 random shots the eye had not marked: 9 removed, 7 of them in fact later than their line, 2 fair wide views lost.
Second story, Teton (26 min, not used to write the rule except to fix the flood word): 86 shots held back, flood pictures before the break.
Hyatt and Skyway saved films are 4-5 minute windows: nothing held back.
40 replaced places looked at on one sheet: every removed picture was wrong; the fallbacks of the owner library gave a city fire engine, so that
tier was taken out.

## Segment run 53194788324 (Deepwater v5, minutes 6-10, on main; outside eyes off, the day's share was used)

8.6/10, 13/13 measured, not Ready. Pictures 6.0, animation 5.7, thumbnail 6; 42 of 46 pictures judged.
On screen, 59 shots: 45 pictures of the event, 9 drawings or number graphics, 3 word cards, 2 stock.
By eye, fire, spill satellite pictures and a press conference still stood under lines from before the blast:
the rule had not run in the plan and render jobs, which did not know the script the segment was cut from.

Fixed after it: the whole script is kept in the run folder for the later jobs; a wide view must itself be of the
line's time; general footage is offered to the cards this pass makes (PRs #928, #930). Replay on that film: 27 shots
replaced (3 bank, 10 held, 14 word cards, of which 2 take a general clip). Not yet seen in a rendered film.

Largest fault left: too few true pictures from before the event, so wrong pictures become word cards.

## Last look (PR #923)
Skyway 53177869534 had 12 of 43 pictures judged: the fixed 45 minutes went on replacement candidates. Every picture is
now judged first, a fifth of the time is kept for changed ones, and the time grows with the film (45 to 135 minutes).
Not yet measured on a real film.
