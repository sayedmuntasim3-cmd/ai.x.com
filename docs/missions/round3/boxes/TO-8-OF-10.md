# Road to 8/10 (BOSS 7, 6 Dec 2026). One box = one PR. For freebuff, Jules or any free coder.

Rules for every box: read CLAUDE.md first. Delete nothing. Never lower a gate. Wire it into the VOICE film
(local/voice-film.mjs, .github/workflows/voice-film.yml). Put one MEASURED number in the PR body (before -> after).
Search before building: `git grep -n -i "<word>" -- engine/src render local scripts`. Extend, never copy.

## T1 Search recipes for the free sources (biggest gap)
About 180 of 217 entries in the source registry have no query recipe (box 7 log). Add a recipe (URL template +
JSON path to the file URL + licence field) for the 40 sources most likely to hold disaster/engineering photos and film
(NARA, LOC, Internet Archive, NASA, USGS, NOAA, FEMA, DVIDS, Europeana, state archives). File: engine/src/open-archives.mjs.
Number: sources that return >=1 real file for "Hyatt Regency walkway collapse 1981" (before vs after).

## T2 Real moving clips
Cut 3-6 s clips from archive films (Internet Archive, NARA, Prelinger, DVIDS) that match a spoken line, using
render/clip-probe.mjs. Number: share of shots in the Hyatt film that are moving footage (target >= 40%).

## T3 Eyes helper: trust the record, not only the small vision model
Box 2 measured true-yes 32%. A picture whose source caption/title/date names the event should count as a match
even when the vision model says no; the model only rejects clear off-topic pictures. Number: true-yes and
false-yes on the box 2 test set (target true-yes >= 70%, false-yes <= 5%).

## T4 Sound to 7/10
Box 10 measured 3.6/10. Free music bed under the voice (ducked), hits on cuts, room tone, loudness -14 LUFS.
Number: the box 10 sound score on the same fixture.

## T5 Mechanism animation for every disaster
Each topic pack names a mechPreset. Make sure every film shows the "how it failed" animation at the line that
explains the failure (Hyatt: the rod-and-box-beam change). Number: films of the 10 packs that render it.

## T6 Hook and pace
First 30 s: the strongest real picture + a question; a cut every 3-5 s. Number: from film-proof (first 30 s, cuts).

## T7 Learn from every film (the loop the owner asked for)
After each voice film, write what failed (repeats, cards, weak shots, sound) to a ledger the next film reads first.
Check engine/src/forever-loop.mjs and the craft ledger before building. Number: the same fault in two films in a row = 0.

Owner's part (free): request NARA_API_KEY; reconnect freebuff's GitHub login.
