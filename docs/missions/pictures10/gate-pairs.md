# Release gate: same-picture pairs and pictures out of place (branch claude/pic-gate-pairs)

Films: Deepwater run 51662354523, Johnstown 51658502740. Every verdict below is one judge's eye (the session that wrote the code).

## Sorted by eye
**40 random `critic.samePicture` pairs:** 30 one photograph twice (same file, or a copy/crop); 3 two different photographs that look
alike (two oil burns, two slicks); 7 nothing alike; 0 drawings of one style; 0 held over neighbouring shots.
All 62 Deepwater and 7 Johnstown hash-only pairs were looked at too: 17 true, 52 false.

**20 `critic.pictureOutOfPlace`:** the finding judges the shot plan's search brief, not the picture on screen. By eye on screen: 4 wrong
(ruins of the flood on lines from before it; none of them for the word named), 2 weak, 14 fine. 6 of the 20 were drawn cards.

## Causes and fixes
1. The film's vignette makes every flat picture (sea, haze, a page) hash alike. A pair only the 9x8 hash calls the same must now also
   look the same (`sameSight`, picture-taste.mjs). Different photographs scored <= 0.33, one photograph >= 0.93; bar 0.6.
2. A numbered series ("May 6 Open Water Oil Burn (459...)") was one picture by its title. The number now stays in the title key.
3. A crop named after its file ("... (cropped 3 to 2)") is now the same picture, so choosing counts it once.
4. A report page laid on a shot kept the old photograph's title (own-pictures.mjs): counted as that photograph, wrong credit.
5. An out-of-place finding now needs a picture on screen for that shot (`onScreen`); "standing beside", "spread across" and the like
   no longer count as words that place a picture (storyPlace).

## Old beside new
| | Deepwater old | new | Johnstown old | new |
|---|---|---|---|---|
| samePicture pairs, the rendered film measured again | 137 | 76 | 56 | 56 |
| of them back to back | 3 | 1 | 0 | 0 |
| out of place, saved findings on the film as rendered | 4 | 1 | 16 | 6 |
| the same, with the new words as a new run would find them | 4 | 1 | 16 | 4 |
| replan: file/record pairs (no pixels) | 92 | 91 | 74 | 74 |
| replan: repeats kept, "nothing fitting was free" | 55 | 48 | 70 | 69 |
| replan: T4 distinct | 0.786 | 0.789 | | |

Replan changed 3 shots (Deepwater), none on Johnstown. Blind: new better 1, about equal 1, both wrong 1. No more wrong pictures.

## Still blocks: lack of pictures
What remains is mostly one photograph shown twice because no unused bank picture fits the line: about 48 (Deepwater) and 69 (Johnstown)
more fitting pictures are needed. The target of 3 pairs is not reached.

## Not proven
A render or a GitHub run of this branch; the 0.6 bar and the word list on a third topic; a second judge. Of the 4 wrong-on-screen
shots, one picture (flood ruins on "fix that dam", 2 findings) is no longer flagged: it was flagged only for the word "beside". No check
judges the picture's own time against the line here.
