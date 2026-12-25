# Seating the ordered pictures (branch `claude/pic-commission-seat`)

## When a folder link arrives
1. Put the folder id (the part after `/folders/`) in `engine/data/owner-library.json` → `orderedFolders` → its set.
2. On a machine with ffmpeg, OpenCLIP (`pip install torch open_clip_torch pillow numpy`) and our eyes
   (`scripts/own-models.sh start eyes`, `pip install -q "transformers>=4.49,<5" accelerate num2words` if asked):
   `ZUPONA_OUTSIDE=off ZUPONA_OWN_VISION_URL=http://127.0.0.1:8091/v1 node local/commissioned-index.mjs`
   (one set again: `--set 1A-IMAGES-JOHNSTOWN`; files already on disk: `--dir <set>=<folder>`).
3. Read `commission/REPORT.txt` (Bangla and English: usable, left out and why, missing scenes). **Look at the kept files yourself**
   before committing: the matching floor and margin have never met real files.
4. Commit `engine/data/commissioned-files.json`, the report and the folder id. Films use them from then on; `ZUPONA_ORDERED_PICTURES=off` turns it off.

## How a film seats them
`engine/src/ordered-pictures.mjs`, called at the end of `guardTimeline` (after every pass that picks or holds a picture).
- A film's list applies when the captions say at least 5 of its lines. A line is found with 4 of 5 of its words in order.
- Kept out: a drawing; a real record the line matcher or our eyes tie to those words (stock footage never counts); a sentence with
  deaths, or a named person, under the shot; the cold open; 30 % AI shots reached; a third AI shot in a row; no file.
- A later showing of a picture already shown ("nothing fitting was free") is not protected: an ordered picture whose words are there
  takes it. The real picture stays at its first showing.
- A scene whose own shot is a drawing or a tied real picture takes a free shot of the same sentence (nearest first), else one of the
  next sentence when that shares 2 telling words with the scene's line or description. All scenes take their own shots first.
- A clip: 0-5 s and 5-10 s on the line's shot and a neighbour of the same or next sentence; one piece when the shot is over 5.2 s.
- Always `ai`, chip "Illustration", counted in `aiIllustrations`. SHARED sets (no line) are not indexed or seated.

## Replay (24 Dec plan of run 51658502740, stand-in files)
Counts are in `docs/WORK-LOG.md`. Re-run: the plan from `prep-<voice>` (as `tools/bench.mjs --replan`) with `ZUPONA_ORDERED_FILES=<files.json>`.

## Not proven
No real ordered file has been matched, checked or rendered. The floor 0.2 and margin 0.01 are guesses. No film has been drawn with them.
