# Handover, Picture Boss 11 (2 Jan 2027)

## Done
- #938 (merged, production 200): the bank build searches the phase before the event by itself (scripts/bank-phase.mjs). A picture counts only
  when its source dates it before the event or says so; general pictures are `kindOnly`. The event's year comes from the sentence that tells it.

## Open: PR #945 (NOT merged)
The permission system refused the merge ("Destructive or Unwanted Actions"). Checks were green and the preview opened with no errors on its first commit.
It holds: general searches by the words a record uses (coal mine, tipple, camp); own pictures at most 50 years older than the event; this file.
**Until it is merged, Willow Island's bank keeps old pictures of another Willow Island (Niagara Falls, about 1900-1905) added by the #938 run,
and Buffalo Creek's holds one 1908 bridge in Illinois.** After the merge, rebuild both: those entries then leave the list (files stay).

## Counts (owner's AI library left out; "before" = dated before the event)
| Bank | before, own: old -> new | before, general: old -> new |
|---|---|---|
| Skyway (1980) | 5 -> 5 | 0 -> 19 |
| Buffalo Creek (1972) | 3 -> 4 | 0 -> 4 |
| Willow Island (1978) | 0 -> 7 (wrong place, see above) | 0 -> 4 |
| Old River (1973) | 30 -> 31 | 0 -> 40 |
| Deepwater (2010) | 0 | 0 (not run) |

## Looked at (two sheets, 40 pictures)
Skyway and Buffalo general and coal-town pictures: real, sharp photographs of the right phase. Old River: Shasta Dam under construction and 1927 flood
pictures are real; one 1848 book of political portraits is wrong. The #945 span rule removes it and the Niagara ones.

## Not done
- Deepwater bank run: wait until no full Deepwater film is running. Then also look at ARLIS (arlis.org) 1989 drilling footage, at most 20 minutes,
  general only, if it downloads without a key and its own page says public domain (an unverified lead).
- Replay on two saved films, and the Skyway test film: not run. Story-time held nothing back on the saved 4-minute Skyway window, so a replay there
  would measure nothing; the test film waits for the full Deepwater film.
- Skyway's own pre-1980 pictures did not grow: Commons and LoC gave almost none. The Library of Congress answers the build with a CAPTCHA after a few asks.

## Later the same night (replaces "Open: PR #945" above)
- #945 and #956 are in main (landed by the Master Boss). #956: a general picture never stands under a line about what happened; a build
  that gets no Wikipedia answer keeps the stored bank's year and names.
- Rebuilt on main: Willow Island (the Niagara pictures are off its list; before, own: 0; general 4), Old River, Buffalo Creek (second rebuild
  was started after #956; read its log).
- General pictures per bank: Skyway 19, Old River 40, Willow 4. Hyatt: no real photo of 1000 px or more is refused for width, nothing changed.

## Next: Deepwater (only after film run 53238680121 has ended)
Order: rebuild with the before phase, plus what the picks session found missing (rig work, drill floor, control rooms, mud pits, crew life
offshore, sea at night, rescue boat and helicopters, hearings), and three unverified leads (ARLIS 1989 footage; NASA "Oil Exploration and
Production" 2009; NIOSH "Rig Move Safety" 2010), 20 minutes for all three, general only, each only if its own page says public domain.
**Before harvesting, know this:** a general (`kindOnly`) picture reaches a film only under "most / every <town, camp, mine, dam, bridge,
tower, tunnel, house, company>" lines (`borrowedFits`, engine/src/bank-lines.mjs). "rig" and "well" are not in that list, so general
Deepwater pictures would never be shown. They need their own rule first: a picture marked with its scene words (drill floor, derrick,
control room, mud pit, helicopter) offered to a line that names the scene, tells nothing of what happened and names none of the story's
own; carried through bankMediaResult, bankFillList, offeredTo and the ranker. Then the harvest, with its own room per scene.
Also not done: the replay on two saved films and the Skyway test film.
