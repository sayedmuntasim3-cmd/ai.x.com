# Resume point: 24 Dec 2026, early morning UTC

For the session that takes over from "Boss top 3". Check each line against GitHub first: a line may have moved on. Finish what is open before starting anything new.

## 1. Who does what
- Lead: session "বস 2" (session_018ZdrYZ8rxeZP2SMRAeYa8L), in place of "বস 1" since 19:20 UTC on 23 Dec. It starts films, merges most PRs, and hands out work. Agree by one short message before touching the same file:
  on 23 Dec two sessions fixed one fault twice (#652, #655).
- This role: watch finished films frame by frame, tell the owner in Bangla what is true, find what keeps a film from world-class, fix it through a PR.
- Thumbnail-design session (session_018ZdrYYKJVqGx8NrcF2kDDp): `engine/src/thumb-claims.mjs` and thumbnails.

## 2. Open now
| What | State when saved | Next step |
|---|---|---|
| #662 lead's fixes (false labels, earth-dam drawings, comment over deaths) | New head 48ec7dc7 (sea maps), CI running | The lead merges it first |
| #661 a held still ends after 9 s (branch claude/no-minutes-on-one-picture) | Open, contains #662's branch, tests pass; this role's | Merge only after #662: CI green, preview opened, then check production |
| #664 whole faces, newspaper pages only on news lines, drawing titles clear of the bars (branch claude/faces-pages-titles) | Open, contains #662 and #661 | Merge after #661, same steps |
| #662 | In main (b6897703) | Done |
| Merging | The owner allowed it again in this chat on 24 Dec, for good | #661 (7f8208c8) and #664 (65674253) are in main, live site checked. A red "Workers Builds" of account 254c is not the live site (b0a8 is) |
| Variety 4.7 on Deepwater | Measured: run of 30 stills; only 2 different moving clips among 3,281 candidates (Teton 38), bank has no video | After the film: if clips come in but sit bunched, a step that puts them into runs over 8; if few come, supply. Do not loosen the look key |
| #669 archive.org opens the film of the event first, dramas refused | Merged 24 Dec, production checked | Nothing |
| #670 eight real Coast Guard clips for Deepwater, Quran card seed | Merged 24 Dec; bank run 51535810715 put all 8 in the live bank | Three spill clips wait for #665 |
| #684 the sharpness step would have swapped those 8 clips for stills (branch claude/event-clips-stay) | Open, all tests pass | CI green, preview opened, merge, production. Then the next Deepwater film shows whether they reach the screen |
| #665 general pictures for a locked topic; pictures of the days after only on their own lines (branch claude/pictures-of-the-day) | Judged on run 51495794150: NOT merged. Days-after shots off their line 176 -> 110 (approximate count), but different pictures 270 -> 240 and pictures 4.7 -> 4.4; only 2 general pictures came in | Judge again once #684's clips are in a film; bar: averages 7.9 / 7.0, pictures 4.7. Conflicts with main in the work log |
| Thumbnail faults (green fire, a fire of a later date, same words twice) | With the thumbnail-design session | Nothing here |
| #652 | Closed unmerged, #655 now contains all of it. Branch claude/picture-clock stays | `keepClock` there re-times frames whose stamps are wrong, if the lead wants it |
| #611 animation, #610, #587, #646 | Not this role's | Ask the lead |
| #612, #95, #6, #4 | Stay as they are | Nothing |

## 3. How to review a film
1. Artifacts of the run: `voice-<id>-film` (reports, thumbnails, kit) and `film-<id>` (film.mp4, timeline).
2. First: `ffprobe` the video stream's duration against the audio's. Then one frame per shot with its spoken line, on contact sheets.
3. Read the scorecard, the "Eyes:" line, the thumbnails and the title. Report score, Ready or not, best and worst, in short Bangla.

## 4. Last film: Deepwater (run 51495794150, main + #665 + #666 + a drawing commit), 7.6, not Ready
- Sync 99 % within 0.3 s. Drawings of 8.4 s took retention from 10 to 6 (limit 8 s; the lead's 53a7852c ends them at 8 s). Pictures 4.4, animation 2.4, motion 6, safety 6, grade 7.
- 1 moving shot in 391 picture shots. Four more were picked and gave way as blurred; two of the picks were footage of other things (a Texas explosion, a home movie).
- Worst: beaches, meetings and protests under lines about the well. Best: the opening fire, sound 9.6, hook 8.5.
- Thumbnails "THE TEST SAID NO", "11 DEAD", "BURNED 2 DAYS": fire orange in all; the first and third look like the same photo.

## 4a. Before it: Deepwater (run 51461947355), 7.9, not Ready
- Picture 1779.686 s, sound 1779.700 s. One still over 9 s left (9.4 s, the lead's count). 270 different pictures in 410 picture shots.
- Lowest: animation 2.1 (9 %, target 35-55 %), pictures 4.7, motion 6, safety 6.
- Worst to watch: beaches, protests, birds and meetings of the days after, under lines about the well and that night (about 1:40-22:20); 8 or more flat blue map plates (sea maps, fixed in #662, not seen in a render); real names on strangers (#662 takes 27 of 31 labels off, run on this film's plan); drawing titles cut by the bar (#664).
- Thumbnails: A good; B's fire is green (`grade` in render/thumb-pop.py) and is a photo of 16 May; A and C carry the same words.

## 4b. Before it: St. Francis (run 51416961984), 7.5, not Ready
- Picture 1805.48 s, sound 1805.50 s, cards on their words to the end: #655 (merged) holds in a whole film.
- Worst: one still for minutes (#661); 58 different pictures in 369 picture shots; 7:43-10:05 almost only text cards; animation 14 % of the film (target 35-55 %); 124 pictures refused as off-topic, so 162 shots fell to cards.
- Best: the 1928 newsreel, 17:40-21:00; hook 8.6, sound 9.6.
- Thumbnails: "DECLARED SAFE", "661 FEET LONG", "400 DEAD", all on the same ruin block. Title: "Why 400 People Died at the St. Francis Dam Failure 1928".
- "Hoover Dam" written over a St. Francis photo: fixed in #662.
- Before it: Old River (run 51360071052), 7.0; its picture ran 96-100 s ahead, so tune nothing by its flicker, glitch or empty-stretch marks.

## 5. Merged on 23 Dec, not yet proven in a good film
#625, #628, #637 (thumbnail words and titles from 2,570 films, THUMBNAIL-STYLE.md section 10), #638, #649 (second try for installs, parts and the join), #650.

Boss's own opinion of the platform on 23 Dec: about 6 of 10. Best film so far: Teton, about 8. Largest gaps: animation and pictures.
