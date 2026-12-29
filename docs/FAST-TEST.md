# Fast test: score a change on 3-5 minutes instead of a whole film

A whole self-test film (Deepwater v5, about 28 minutes) takes about 4.5-5 hours on GitHub (run 52313561972: film job
101 min, canon 55, 16 parts 77, join 43, finish 17). A segment test films only a few minutes of a v5 script through the
same path (narrator, listen and plan, pictures, look, canon, parts, join, fix, finish) and writes the same 13-dimension
scorecard in the finish log.

## Start one

```
gh api -X POST repos/sayedmuntasim3-cmd/ai.x.com/actions/workflows/voice-film.yml/dispatches \
  -f ref=YOUR-BRANCH -f 'inputs[voice_id]=00000000-0000-4000-8000-5e6000000001' -f 'inputs[ticket]=selftest' \
  -f 'inputs[kind]=narration' -f 'inputs[ext]=wav' -f 'inputs[topic]=Deepwater Horizon' \
  -f 'inputs[selftest]=script-26-deepwater-horizon-v5@0-4'
```

- `@<from>-<to>` is minutes of the script (whole paragraphs, at the narrator's 156 words a minute). `@0-4` is the opening,
  so hook and thumbnail are judged. A middle window such as `@12-16` tests pictures, motion and sync elsewhere in the film.
- Use a voice id that starts `00000000-0000-4000-8000-5e6`, and a new number each time: these runs never count as one of
  the day's full self-tests, and the window itself always runs on our own models (no outside eyes, brain or drawings), so
  segment scores compare with each other and spend no free quota.
- Same topic as the full film you compare against (its picture bank is chosen by topic).
- Read the result: the `finish` job log, step "The 13-dimension scorecard".

## What a segment can and can't judge

Read docs/FAST-TEST.md's table in handoff (project files) for the measured agreement with full films. In short:
dimensions that look at shots (pictures, sync, motion, grade, sound, animation share) and the opening (hook, thumbnail)
are judged on the segment. Whole-film things are not: retention over the full length, the story arc, chapters and the
upload kit, and fact checks of lines that are not in the segment. Always confirm on a full film before calling a dimension done.
