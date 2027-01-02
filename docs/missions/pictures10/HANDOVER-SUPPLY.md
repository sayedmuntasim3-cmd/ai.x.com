# Pictures, supply: handover (1 Jan 2027, branch claude/pictures-supply-count)
Measured: see supply-replay-jan1.md. No code changed.
Open:
1. Choosing report drawings (Hyatt): the matcher has the right one first for 3 of 22. Untried: a better record text per figure (the report's sentences around it), then match on that.
2. Deepwater 53134580227: sync 29 % is spoken things (pump, steel, pipe, engineers, rig, floor) that no shot's record names (film.sync.json, matchShotIndex -1). Not fixed; no bar changed.
3. Skyway 53134460150: bank 0 pictures (harvest stopped at 12 min before saving). The full harvest on branch films is joined; check the next Skyway run keeps pictures.
4. scripts/build-bank.mjs saves nothing when stopped at the time limit; a manifest written as it goes would keep what it has.
Replay tools were in the session's scratchpad only.

## Chooser by looking (test A, 1 Jan, PR #878): failed
Own free eye (Gemma 4 E4B), sheet of the matcher's top 20 with titles, 58 lines: 5 of 22 found (only 14 had a right one in the top 20), 13 other picks, a picture named on 16 of 36 lines that have none. Bar was 12 found, at most 2 wrong. Not built.
The outside free eye (Groq qwen3.8-27b) was not measured: 200,000 tokens a day, already used up when tried; one film of 95 lines needs about that much.

## Next
- Test B (one call per bank picture names the things seen; match on the names) is not run. About 90 pictures for Hyatt and Surfside on our own eye is about 30 to 90 minutes; Deepwater's 572 is hours, so name them once per bank, not per film.
- Until a chooser holds, a line with no sure picture goes to the drawing list.
- Tools and answer key: docs/missions/pictures10/tools/supply/. results-eye-gemma.partial.json is an earlier, shorter copy.
