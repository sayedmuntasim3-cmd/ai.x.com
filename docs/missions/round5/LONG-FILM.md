# Round 5, LONG-FILM (branch claude/r5-long-film)

State: done, PR to main open, not merged. Proof is planning rehearsals only (local/topic-rehearsal.mjs); no film rendered.

## Causes and fixes
| Seen | Cause | Fix |
|---|---|---|
| Open questions that are not questions; slack middle | `open-loops.mjs`: any wh-word + verb opened a loop ("who had seen"), and any "because" however late paid it, so a fake question stayed "open" for up to 20 min and blocked the planted ones | Only questions, stakes, denials, indirect questions; paid within 240 s by an answer about the thing asked, or the affirmation after a denial |
| Planted questions misled | 1839 read as a death count; "reported" read as a warning | Both removed; three kinds added (found, decided, the answer) |
| Fragment chapter names | any short line passed | Lines pointing back, general rules, bare names, shades are refused; another year's dead carry their year |
| Disaster films "biography" | any name said 3 times | a life story needs the title or a childhood; never a built thing |
| Tacoma "NO PEOPLE DIED" twice | exact-match dedupe | same meaning is one line |
| Next film Chernobyl for every film | first measured topic | closest topic to the narration's words |
| Built shot script always refused | one kind for every beat, "<topic> 12" searches | not run unless ZUPONA_BUILT_SHOT_SCRIPT is set (passing it would replace the crew's searches) |

## Before / after (rehearsal; genre, chapters, next, questions)
- Old River, Johnstown, Teton, Silver Bridge, Surfside, Tacoma: biography before; documentary or history after.
- Next film: Chernobyl for all six before; now levee, store collapse, reactor lid, Citicorp, Golden Gate.
- Old River chapters: "About 500 People Died" -> "1927: About 500 People Died", "The Engineers Had Expected That" -> "Nobody Could See What It Was Doing", "A Bridge Can Be Completed" -> "The Door Stays Open".
- Attention proxy (not tuned): 33/36/39/36/37/36 -> 33/31/35/35/36/33 (Johnstown, Teton, Silver, Surfside, Tacoma, Old River). Lower because a question no longer counts as open for ten minutes.
- Retention plan 96-97 and hold: unchanged verdicts.

## Unproven / left
- No rendered film; whether viewers stay longer is unknown.
- The Old River middle has the voice's own questions but no planted one between 8 and 27 min: the planner's answer kinds do not fit that script well.
- Old River thumbnail "500 DEAD" is fixed on claude/r4-joint, not here.
- npm test: engine 1652 pass; 7 browser render tests fail here both with and without this change.
