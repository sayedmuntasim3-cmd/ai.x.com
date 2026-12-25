# Free moving footage for the Deepwater Horizon film (24 Dec 2026)

Looked at by contact sheet, 6 to 32 frames each. Nothing is in the bank yet. Scene numbers are those of run 51461947355.

## Usable: Coast Guard, each page on dvidshub.net says PUBLIC DOMAIN
| DVIDS id | Seconds | Best size seen | Taken | What is seen | Fits |
|---|---|---|---|---|---|
| 315070 | 28 | 720x406 | 21 Apr 2010 | The rig burning at night, fireboats' water arcs | SC0146, SC0132, SC0004 |
| 315074 | 90 | 640x480 | 21 Apr 2010 (text says 20 Apr) | The rig burning at night, close and far | SC0132, SC0146, SC0004 |
| 315069 | 30 | 720x406 | 21 Apr 2010 | A survivor hoisted by helicopter at night | SC0150, SC0149 (check that no face can be recognised) |
| 315073 | 134 | 640x480 | 21 Apr 2010 | The burning rig by day, fireboats, smoke | SC0175 (two days of water), SC0176, SC0004 |
| 315573 | 160 | 720x480 | 25 Jun 2010 | Drillships and flaring over the well, slick | relief well and capping lines only |
| 315405 | 87 | 720x406 | 13 May 2010 | Drillship from the air, aircrew | spill weeks only |
| 315507 | 54 | 640x360 | 9 Jun 2010 | Oil burned on the water | SC0182 only, never as the rig's fire |

Not looked at (no file link on the page): 83785 (fire, 21 Apr), 84936 (6 May), 85187 (7 May). 316321 (29 Apr, overflight) not opened.
The pages mention larger sizes (1280x720, 1920x1080); not confirmed as real files.
DVIDS asks users to follow its restrictions page (no suggestion of endorsement): read it before the bank step.

## Best on the mechanism, rights NOT proven
- U.S. Chemical Safety Board, "Deepwater Horizon Blowout Animation", 2014, 684 s, 1920x1080, archive.org Deepwater_Horizon_Blowout_Animation. Blowout preventer, rams, buckled pipe, yellow and blue pods, battery: SC0156-SC0174. The credits name outside contractors (Sandy Gilmour Communications, Rebel Arts), so "government work" alone does not settle it. It also holds BP and wildlife footage of others. Use only after the Board's own terms are read.

## Usable with care
- "Science Nation: Hidden Oil and Gas Plumes in the Gulf", 154 s, 640x360, marked CC0 by its uploader: seabed and oil on water, for the spill part. Holds pictures by others and a named student: not those parts.
- California, "BOPE Inspection Procedures", 2387 s, 640x480, marked CC0: a land blowout preventer's control panel and gauges. General picture only.

## Not to use
- "Birth of an Oil Field" (Shell, 1948): copyright line on its title card, no licence.
- BP live-camera copies marked public domain by uploaders who do not own them; TV news copies.
- "Science in Action: Drilling for Oil" (1956): no licence stated.

## Why the film never found the fire
`engine/src/film-media.mjs` opens only the first 4 results of archive.org (`details ?? 4`). For "Deepwater Horizon" the first ones are Congress hearings; the fire film is number 30 of 38. That holds for every topic. DVIDS search is already built (`engine/src/open-archives-lib.mjs`) and needs the free DVIDS_API_KEY; whether that key is set could not be seen from here. If it is set, the search still brought none of these clips.
