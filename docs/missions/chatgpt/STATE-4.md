# Job 4 · picture exam · state (2 Jan 2027)

## Done
- Part 1: 600 labelled pairs in `docs/missions/pictures10/eye-exam.json` (open 400) and `eye-exam-blind.json` (locked blind 200).
  100 per story: Deepwater, Hyatt, Surfside, Buffalo Creek, Sunshine Skyway, Johnstown. 50 shows, 414 topic, 135 wrong, 1 draw.
  437 hard. 4 used pairs came from saved films (Deepwater run 53097949687, Hyatt run 52329050440); the rest from public banks + scripts.
  Looked at every picture on contact sheets, judged by eye, never by title. Faults: text 109, cartoon 42, soft 9, repeat 133.
- Part 2: 100 pairs labelled again blind (shuffled, new ids): 95/100 agreed. The 5 disagreements and 1 unclear pair were removed before choosing 600.
  Report: `docs/missions/pictures10/eye-exam-selfcheck.json`. Blind file says nobody may tune on it.
- Could not open: 3 candidate pictures failed download (deepwater-041 a .mp4 URL, deepwater-057 and deepwater-098 Wikimedia 429); not in the exam.

## Next
- Part 3: `judge-bench.mjs --exam` (open set) and `--check` in CI; run the judges on the open set is RUN NEEDED (no llama server here).
- Part 4: `WHY-RIGHT-PICTURES-LOSE.md` from 60 lost lines in saved films, grouped by cause, exact code change under FOR THE LEAD.

## Notes
- Truth rules: pictures from the story's own bank/film; no other place shown as this story.
- The 3 failed downloads and the 1 unclear pair are written here, as the job asks.
