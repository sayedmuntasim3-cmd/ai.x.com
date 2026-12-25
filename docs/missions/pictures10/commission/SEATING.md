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
- A film's list applies when the captions say at least 5 of its lines. A line is found with 4 of 5 of its words in order (two-word lines: both, exactly).
- Kept out: a drawing; a real record the line matcher or our eyes tie to those words (stock footage never counts); a sentence with
  deaths, or a named person, under the shot; the cold open; 30 % AI shots reached; a third AI shot in a row; no file.
- A real picture tied to words somewhere never leaves the film: its last showing stays.
- A real picture that lost its only shot this way is first offered a shot still showing a picture again (`rehomeDisplaced`): the
  fresh-picture rules, no named person, and at least as many shared words as on its own line. Else it leaves.
- A later showing of a picture already shown ("nothing fitting was free") is not protected: an ordered picture whose words are there
  takes it. The real picture stays at its first showing.
- A scene whose own shot is a drawing, a tied real picture, another scene's or a third AI shot in a row takes a free shot of the same sentence (nearest first), else one of the
  next sentence when that shares 2 telling words with the scene's line or description. All scenes take their own shots first.
- A clip: 0-5 s and 5-10 s on the line's shot and a neighbour of the same or next sentence; one piece when the shot is over 5.2 s.
- Always `ai`, chip "Illustration", counted in `aiIllustrations`. SHARED sets (no line) are not indexed or seated.

## Replay with stand-in files (25 Dec, lists in `needed.json`)
Johnstown and Deepwater with the second scene list, final seating code on the plan's state at the seating step:

| Film | scenes placed | new ones placed | AI shots | repeat shots before -> after | real pictures gone: tied / untied |
|---|---|---|---|---|---|
| Johnstown (51658502740) | 66 of 120 | 42 of 50 | 72 of 404 (17.8 %) | 71 -> 23 | 0 / 21 of 214 |
| Deepwater (51662354523) | 62 of 111 | 33 of 41 | 64 of 412 (15.5 %) | 69 -> 31 | 0 / 25 of 222 |

- "Untied" pictures are real ones nothing matched to their words; an ordered picture may replace them. Keeping every real picture on
  screen instead would place only 46 (Johnstown) and 39 (Deepwater).
- Unplaced new scenes: mostly two scenes quoting one shot; also a third AI shot in a row, a tied real picture, a two-word line.
- Teton (51591905593, older script, first list only): 18 of the 19 lines it says.
- St. Francis and Old River: **no run with a prep or plan artifact is left**, so not replayed.
- A replay that ended early (unsettled top-level await): `streamToFile` waited for ever when a write failed (full disk). Reproduced
  with `/dev/full`, fixed, `render/stream-file.test.mjs`. That the disk was full in that very run is likely, not shown.

## Not proven
No real ordered file has been matched, checked or rendered. The floor 0.2 and margin 0.01 are guesses. No film has been drawn with them.
