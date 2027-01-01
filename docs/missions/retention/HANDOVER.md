# Retention and hook: handover, 1 Jan 2027 (second)

All work below is in main: #863, #869, #870, #872.

## What changed
- Explanation-scene drawings count as movement (24 of 24 change pixels every half second).
- A number said in words counts for the cold open.
- Unread questions keep the old reading, marked "not measured"; the film is not Ready.
- A self-test on our own models still asks the free reader its one request (`ZUPONA_READER_KEY`).
- Talk, orbit views and clean-up footage go behind the event's own footage.

## Measured
Replay, attention out of 10, before -> after #870 (no loops passed): 53130805027 6.5->6.8, 53130095495 7.3->7.3,
53134460150 6.9->7.3, 53134476634 7.6->7.9, 53134580227 7.2->7.5. Willow cold open fail -> pass.
Reader replay (ledger -> reader): 53134460150 6.9->9.2 (5 of 5 answered), 53134580227 7.6->8.6 (1 of 1, weak answer).
Real test run 53156064184 (`script-26-deepwater-horizon-v5@4-8`): reader answered 1 of 1. Attention 7.0 (50 of 100
against 71), question share 0.5, change 0.61, movement 0.5. Card: retention 6.9 (predicted hold in the middle 34.4,
floor 50), hook 6 (cold open: no moment). The run ended in the quality gate, as a draft.

## Open, in order
1. Topic naming: fixed and seen on a film. Test run 53172481380 (`script-26-deepwater-horizon-v5@0-4`): subject "Deepwater
   Horizon", 94 pictures and 3 films, cold open on the event's own moments. Total 9.0, retention 9.6 (was 6.9), hook 8.8 (was 6).
   Not Ready: pictures 6, animation 6.9. Attention 68 of 100 against the winners' 71 (short on change and question).
2. The low change (0.61) and movement (0.5) of run 53156064184 came from 20 rejected pictures (72 s of 218 s), searched
   under the wrong name; rejected pictures count for neither. Nothing else was changed for it.
3. "Change" gaps on other films: one photo split into two shots (picture supply).
4. A first number at 0:26 or 0:47 is the narrator's script; the platform does not move it.
5. Not run on a film: #872.
6. Opening research (PR #883, `docs/research/WHY-PEOPLE-WATCH.md` section 9): no new opening rule.

## Tools (`tools/`, run on downloaded `film-<id>` artifacts, each in `<run>/film/`)
`replay.mjs`, `reader.mjs`, `motion-seen.py`.

## Traps
- A segment test (`@a-b`) runs on our own models; only the question reader is outside.
- The script must exist in `docs/voices` on the branch the run is dispatched on.
- The artifacts hold no loop ledger; `reader.mjs` rebuilds it from the captions (ledger rows matched the saved scores).
- Failing without any of our changes: engine `film-media` "more legal sources"; `local/voice-film.test.mjs` here lacks
  `@anthropic-ai/sdk`.
- "Workers Builds: ai-x-com" red is the second account. `npm run sync` after editing `engine/src/`.
- Old branch #697: its rights filter leaves Teton with no film and its rescue-first ranking is wrong; do not take them.
