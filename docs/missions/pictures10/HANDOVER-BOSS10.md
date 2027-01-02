# Handover, Picture Boss 10 (2 Jan 2027)

## Done and on main (details: story-time.md beside this file)
- #913 no picture from a later time than its line; no protest, cartoon or airship the sentence does not name.
- #923 the last look judges every picture before trying replacements; its time grows with the film.
- #928 the story-time rule also runs in the plan and render jobs of a segment test. #930 general footage is offered to its cards. #931 notes.
- None of #923, #928, #930 has been seen in a rendered film. The Deepwater segment run 53217443717, then the full film, are the proof:
  read the log lines "Out of their time", "General footage", "Last look", and count word cards on screen.

## Next (order from the lead)
Largest picture fault: too few true pictures from BEFORE the event, so wrong ones become word cards (replay: 14 of 59, without drawings).
- Let the bank build (scripts/build-bank.mjs, engine/src/topic-banks.mjs) search by phase of the story: built, in service, people at work,
  the days before. Own queries and own minimum per phase, for every story, so a bank is not 90 % aftermath.
- Free, rights-clean sources only. Record each picture's time; never guess it.
- Count the phases per bank before and after: Deepwater, Skyway, Buffalo Creek, Willow Island, Old River.
- Deepwater first, one topic per run. No bank write for Deepwater while its full film is choosing pictures.

## Known facts that save time
- engine/src/story-time.mjs pictureStage(p, year) gives 0 before, 1 during, 2 after; usable for the count. An undated picture with no
  telling word reads as 0, so the count of "before" is an upper bound.
- The Deepwater bank has 966 assets; 290 read as before, but many of those have unreadable titles (scrambled letters, probably text
  taken from report PDFs), so no line can ever match them. Worth checking in the same build.
- Only 4 of those 290 titles would pass as a wide view.
