# Pictures to 10/10: state (read this first, keep it current)

Written 23 Dec 2026, 19:20 UTC; last change 21:10 UTC. The task, its targets T1-T21 and its phases 0-7 are in `PLAN.md`; this file says where it stands.
**Resume here. Do not start again, do not re-audit.**

## Done
| What | PR | State |
|---|---|---|
| A 0-frame shot made the picture run 97 s ahead of the voice from 0:40 (Old River 51360071052). Slivers go to the shot beside them, empty files are never joined, a join of the wrong length stops with `PICTURE CLOCK` (`engine/src/picture-clock.mjs`) | #654, `claude/busy-archimedes-e21vj3` | merged (0b7ddc75), live site checked |
| Colour photographs were drawn black and white: `isToned` took any faint colour for a sepia print. Now a print must carry one tint only (`colourBesidesTint`, `oneTint`) | #657, `claude/pic-true-colour` | merged (7a2037f5) |
| The eyes stopped after a flat 12 minutes; their time now follows the number of shots (`lookBudgetMs`), pictures are fetched ahead | #658, `claude/pic-own-eyes-time` | merged (acb4fc9f) |

None has been seen in a new full film yet.

## Measured (facts)
- **Old River 51360071052 is no baseline.** Its pictures stood under the wrong lines, so 3.9/10, 64 empty stretches, 27 casts and 14 out of place are not picture readings.
- **Teton 51286365009 keeps its time and is the baseline** (main b13106a6): pictures 4.9; namesSubject 193/318; 53% distinct; repeatWindow 62; samePicture 131; cast 13;
  logos 14 (this run's join log); mean relevance 0.249, 87 of 212 pictures under 0.25; median 3.3 s a shot; footage 29% of the time, 114 of 120 clips Pixabay; 141 of 318 shots unjudged.
- 14 other saved timelines of 22-23 Dec hold no 0-frame shot.
- Of 62 colour stills in Old River parts 1, 2, 3 and 13, 16 were drawn black and white. On 203 stills of both films the old rule called 76 of 106 colour pictures prints; the new one none of 107, and all 96 prints.
- **The owner's Drive library: 0 pictures shown in both films.** Each film's bank held 38 of his AI pictures (`topic-bank-ai.json`), all from the Hyatt pool; 0 AI drawings made.
- Looking at 40 random Teton shots (not scored): the event's own photos are strong; the weak ones are other mountains and dams (Jackson Lake, Hoover's sign text), stock excavators and creeks, and the same breach photo again.
- The St. Francis and Johnstown banks hold plant specimens and animal ledgers (matched on place words); `mustSay` hides them when a bank is read.

## Corrections to the master prompt
- **Artifact zips CAN be downloaded** from a cloud session: `gh api repos/<repo>/actions/artifacts/<id>/zip > x.zip`. `film-<voice>` holds the finished mp4 and timeline, `prep-<voice>` holds
  `run/candidates-C1.json`, `rank-C1.json`, `media-C1.json`, `words.json`, `voice-<voice>-film` the judge's files. So the replay bench (Phase 1.2) can run on real films without a render.
- The pictures job ran 1,374 s of searching for Old River; `loc.gov` gave 0 again (7 of 7 failed).

## Tools (`docs/missions/pictures10/tools/`, run from a folder holding `<dir>/film.mp4`, `<dir>/film.timeline.json`, `<dir>/prep/run/words.json`)
- `sheet.py <dir> <out.jpg> random 40 7`: 40 random shots with the words spoken under each (T21).
- `baseline.py <dir>`: distinct pictures, seconds a shot, relevance, footage share, hosts.
- First compare the length of picture and sound with `ffprobe`; if they differ, every reading by time is wrong.

## 24 Dec 2026: the bank's real pictures by their line (`claude/pic-bank-lines`)
- **Cause:** `repairEmptyShots` fills every empty shot of a locked film before `applyStrategy` runs (Deepwater 51461947355: 75 -> 0, then 0 re-chosen), by shared words, else the least used picture whatever the line says.
- **Now:** `local/bank-lines.mjs` (after the eyes) compares every bank picture with every empty line (OpenCLIP: what it shows + its archive title and caption), `engine/src/bank-lines.mjs`
  seats the best pairs before the repair. Same laws as the repair: 600 s window, two uses, a small document once, lock, no press pages.
- **Measured** on the two saved films, sides hidden, one judge (Claude), 54 lines: new better 33, old better 4, neither 17. Not yet seen in a finished film: read the `Bank by line:` log lines of the next one.
- The owner's AI library by line lost its test: 17 better, 10 worse, 14 neither of 41, and some of its pictures say false things (a fallen bridge under "600,000 people were driven from their homes"). It stays on
  `claude/pic-library-index`, no PR. Its placing had the same fault as above; fixed there.
- #658 proven on Deepwater 51461947355: 278 looks, no shot "not reached".

## Next, in order
1. #654, #657 and #658 are merged (acb4fc9f). Each merge needs the owner's click in the app.
2. St. Francis run 51410255729 was cancelled (not by the picture session): no numbers will come from it.
3. Every shot judged by our own eyes (T9): the earlier note here ("the critic has no own-model path") was wrong. `rerank.mjs` already uses our own eyes; on Old River they
   stopped at 12 minutes with 266 shots not reached and about 38 minutes of the step left. Fixed in #658. Proof still needed: on the next full film the
   `Critic: ... look(s) at the filled pictures` line must say nothing about shots "not reached".
4. Owner library index (Phase 2.1), branch `claude/pic-library-index`. Measured 23 Dec, 19:50 UTC, nothing built yet:
   - All 12 Drive folders are public and list in full without a key in about 4 s: 12,369 files, 703 of them clips. `maxPerFolder` 400 hides most of them.
   - `drive.google.com/thumbnail?id=<id>&sz=w448` gave 60 of 60 pictures and clips, 42 kB each, 60 in 2.3 s with 8 at a time. So the index needs no full download:
     about 0.5 GB of thumbnails, embedded once.
   - Why films show none of them: `local/voice-film.mjs` (about line 990) takes the 347 files of ONE bank (Hyatt), the eyes look at 48 of them, and the 38 kept go only to the renderer's
     photo-poor strategy (`bankAi`), never to the picker (`rerank.mjs`).
   - Step 1 written: `engine/src/owner-index.mjs` (pack, unpack, search by line) and `scripts/owner-library-index.mjs` (lists, embeds only new files, saves every 1,000).
     Needs `ZUPONA_PYTHON` with torch + open_clip; it ran on a cloud session. The data is `engine/data/owner-library-index.json` + `.bin`. Step 2: films search it.
   - The index is built and committed: 12,352 files (694 clips, 7 not made by AI), 17 lost.
   - **Cause found:** `photo-poor.mjs` puts the least used bank photo on a word card without reading the line (143 shots of Old River, 14 of Teton); AI came last, so 0 %.
   - Step 2 written, **no PR yet**: `local/library-lines.mjs` (called after the eyes in `voice-film.mjs`) searches the library for each shot with no picture, our eyes check it,
     and the accepted picture goes first on that card. Replayed on Old River's 143 empty lines here, with our own eyes, and looked at by one person (Claude), not blind:
     shot's words at 0.25: 102 pictures, about 22 of 50 fit; whole sentence at 0.28 + film world + yes/no: 52 pictures, about 25 of 40 fit.
     Then added, not replayed in full: one picture a sentence, and no newspapers, documents, plaques or captioned pictures (285 files out; it took exactly the 3 bad ones of the 52:
     a made-up St. Francis front page had stood under a 1927 line).
   - Next here: replay again, then the same lines with the blind bank photo beside them (is it really better?), then a second topic (Teton). PR only if it wins on both.
     The library has many bridge piers and spills and little about rivers and floodgates: new reels for the next film's topic help more than tuning.
     Real files among them (names without `Meta_AI`, like "Deepwater Horizon 2010.mp4") have no known licence: do not call them AI or free before checking.
5. Picture replay bench (Phase 1.2) on the saved candidates, then supply and search changes on it.
6. One full Teton film on main with both fixes, only when no other film runs: the first honest number.

## Mistakes made here, so they are not made again
- A new file was written over an existing one of the same name (`engine/src/film-clock.mjs`, the film's time budget, which `local/voice-film.mjs` imports). It was caught before the commit and restored.
  Run `git ls-files | grep <name>` before creating a file; a "new" file that git shows as `M` is not new.
- The first colour rule (spread of U and V alone) passed on 203 stills and would have failed on strong sepia prints. Test a rule on the kind of picture the sample does not hold.
- Seven browser drawing tests (`render/graphics/graphics.test.mjs`, `motion-kit.test.mjs`) fail on this cloud machine on plain main too. CI decides those.
