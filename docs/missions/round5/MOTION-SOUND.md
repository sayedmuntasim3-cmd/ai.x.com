# MOTION-SOUND (round 5)

## Cause (proven)
- Run 51181647116 (branch `claude/amazing-allen-2402q5`, c555d978) was cut before 44161af0 (sound) and b5996894
  (frozen cards). Run 51131939625 (819fb1b) had both. Both are on main. Not a regression on main.
- Sound 6: effects 0 (34 pairs closer than 8 s or on a number), story 6 (the collapse was taken from a boom at 101 s,
  so three of four acts; 1 unasked effect). Replaying that film's own timeline: c555d978 gives story 6, 34 breaks;
  main gives story 10 (collapse read at 690.6 s from the narration), 0 breaks, 0 unasked. No sound code changed here.
- Motion 2.5 = 10 - 1.5 x 5 frozen stretches (`measured-judge.mjs`). Real frames from the film:
  74 s and 679 s a NASA "time lapse for a banner" clip that stands still; 388 s a date card (fixed on main by
  b5996894); 1149 s and 1295 s stand-in paper cards after a picture was refused or failed (paper cards drift on main).

## Changed on this branch
- A clip whose footage stands still (`heldWindow`, freezedetect's own -60 dB) gets a 7 % push over its shot.
- `judge-execute.mjs` no longer turns a photograph into footage (`still = false`) when it gives it a move: ffmpeg
  cannot seek into a .jpg, so the shot would fall to a text card. Read from the code; not seen in these two runs.

## Proof
Local render of the five frozen shots: main freezes 0.4-2.4 s and 2.7-5.2 s (the NASA clip), this branch none.
The other three did not freeze on main or here. No full film was run.

## Left for others / unproven
- Why SC0153-2 (a .jpg) failed with ffmpeg 234 on the runner: not reproduced locally.
- Pictures: the NASA banner in a Teton film; SC0172-1 (a leaf bud on flat grey) refused as a "text slate".
- Card text on the runner shows a box glyph at each line end (seen in film.mp4 at 1149 s); not reproduced here.
