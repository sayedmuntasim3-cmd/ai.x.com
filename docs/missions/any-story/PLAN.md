# Drawings for any story: what sentences explain that no camera shows

Code: `render/explain-general.mjs` (meaning rules), `render/explain-scenes-general.mjs` (34 drawings). The prepared scenes still come first.

## Sentences drawn, by what they explain (15 saved stories, latest script of each)
| Drawing | Lines | Stories |
|---|---|---|
| gDate, gClock, gPeople (added later): a year, a time of day, a number of people | about 180 | 15 |
| gTime: a span of time | 72 | 15 |
| gSize: a size beside a person | 40 | 13 |
| gHang: a hanging deck | 31 | 4 |
| gColumns: floor on columns | 20 | 2 |
| gWind: wind on a deck | 20 | 2 |
| gCrack: a crack grows | 18 | 7 |
| gCut: water cuts ground | 17 | 3 |
| gBreach: a dam gives way | 17 | 5 |
| gLevel: water level | 15 | 6 |
| gWell: a well | 14 | 2 |
| gUnder / gGates | 11 each | 3 |
| gRoute, gRust, gPressure, gChannel, gLayers, gFlood, gSilt, gFloors, gLoad | 5 to 8 | 1 to 5 |
| gOver, gBars, gSlide, gSplit | 1 to 3 | 1 to 2 |
| gJoint (plates, rivets), gTank (added after the held-out reading: i35w and molasses are no longer blind for these two) | 7 | 2 |

## Share of film on screen as drawings, by replay (words timed at 2.5 a second, plain pictures between, rule drawings counted in both)
Rules developed on the "dev" stories; "held" stories were only measured, then read for false drawings.

Totals are on main with the pressure scenes (#887); the per-story figures were taken before joining it.

| Set | Stories, before → after (%) | All |
|---|---|---|
| dev | silver 5→21, surfside 18→31, oroville 14→21, hyatt 8→28, deepwater 9→18, st francis 5→22, willow 30→36, tacoma 2→20 | 11.1 → 24.8 |
| held | teton 10→18, i35w 6→13, molasses 2→13, johnstown 6→19, old river 7→19, buffalo 23→36, skyway 26→40 | 7.8 → 18.5 |

False drawings were read in random samples of 30 to 45 and their causes removed; the last sample (30, before its two fixes) had 2 wrong or weak.

## Not reached yet (target 30 to 40 %)
- Old River 19 %: history and decision sentences (laws, who decided, what was feared) have no drawing.
- i35w and molasses: fermentation and cold weather have no drawing.
- Next: reports and warnings as a document timeline, a flow-share diagram from "X of Y".

## Second round (1 Jan 2027)
- Looked at every general scene on one sheet. Fixed: name plates under the heading or caption, a clock whose hands did not move on the hour, number drawings bunching (14 s apart, one kind 45 s apart).
- New: "gReport", a report, letter, memo or study as the paper itself, with the date the voice gives. "Size to scale" redrawn with ground, ruler marks and a shape by what is named.
- Replay share now, per story (%): hyatt 24, tacoma 20, st francis 21, teton 17, silver 18, i35w 13, surfside 29, molasses 14, oroville 23, johnstown 17, old river 19, deepwater 30, willow 38, buffalo 38, skyway 46. Developed 23.8, held-out 18.0. The spacing rule takes about one point off.
- Not built: a flow split from "X of Y" (the saved stories have almost no such sentence beyond the river percent that "gSplit" draws).

## Third round (2 Jan 2027)
- #932: a drawing runs on over the next sentences of the same idea, and a figure or name they say is added on it.
- History lines: dated lines share one timeline (who, a drawing of what happened, shares as bars); places a flood reaches make a route.
- Replay (%): developed 24.2, held-out 18.6; old river 19. Stretching over any next sentence gives old river only 25: 35 % needs new drawings for other kinds of sentence (decisions without a date, causes, comparisons), not longer ones.

## Fourth round (2 Jan 2027): why the rules stall, and our own brain as chooser
- 100 of the 1,477 held-out sentences without a drawing, marked by hand: 27 a scene exists (several are year lines dropped by the spacing rule), 14 a scene is missing (no kind covers more than 2 of them: money, law, a share of a whole), 59 nothing to draw.
- `local/draw-choose-bench.mjs` (run "Own models bench" by hand, job `drawings`): our free brain picks a scene for each undrawn line, code asks for the scene's words, a strict second question must say yes. Result: 583 lines in 25 min, 445 "none", 47 without the words, 79 refused, 12 kept; share gain about 1.7 points; 3 of the 12 false (a general safety rule, a span that does not touch water drawn as water going over, an "if" line). Not used in films.
