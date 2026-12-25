# Release gate: broken-frame blockers (films 724 Johnstown, 725 Deepwater)

Branch `claude/pic-gate-frames`. Frames of both finished films looked at by eye.

| blocker | verdict | cause and fix |
|---|---|---|
| empty, Johnstown 4 | false | 3 white "flash" cuts, 1 card fading in. `designedDip` (critic.mjs): one half-second only; black (16) and longer stretches still block |
| empty, Deepwater 1398 s, 1457 s | false | card fade-out; flash cut |
| empty, Deepwater 1404.5 s | true | night still, median 13.7, kept because it had no spare. Now the picture beside it is held |
| empty, Deepwater 1440 s | true | tilted satellite strip; already refused on main (4ae29ea4), checked on the file |
| flicker, 4 + 2 | false | light leak, zoom, whip: smooth frame by frame. `transitionBetween` (designed-events.mjs) |
| unfilled 4 | false | night footage, man at a screen, bottle on navy cloth. Flagged shots are read again, seek and full range (`drawnBorder`) |
| tilted SC0001-1, SC0002-4.2 | false | dark parts of night pictures; `tiltOf` now needs a drawn ground |
| tilted SC0189-2 | true | the strip above |
| SC0001-2 "could not be downloaded ()" | true, not a download | clip length less shot length, rounded, passed the probe: no window tried, refused with no reason (`planStart`). One still stood 10 s |
| SC0067-2 "nothing drawn" (724) | true | document framing on the caption strip: paper trimmed, a sliver of photograph filled the screen. Framing dropped (`cropOffPicture`) |

Downloads already retry 7 times, then a spare, then the neighbour's picture; no change there.

## Proof
- New measuring on both finished films: flicker 0 and 0, unfilled 0, empty 0 (724) and 2 (725: the two true ones).
- Real renderFilm of 5 of the shots, main beside this branch: main shows the empty reason, the black night still
  and the specks; this branch shows the opening clip, the neighbour's picture and the whole river photograph.
- engine tests 1790/1790, typecheck clean. 18 local/worker tests fail here and on main (a package is not installed).

## Not proven
- No full film was made or re-gated. Autofix may change which shots are flagged.
- `tiltOf` was checked on the film's frames, not by a whole agents run.
- The proof had no colourised copy, so the river photograph is shown in black and white.
- A held neighbour can show one picture for about 9 s (seen in the 5-shot proof, SC0184-2).
