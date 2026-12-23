# Why the pictures score does not move (round 5, 23 Dec 2026)

Films: runs 51131939625 (548), 51156623535 (592), 51181647116 (584), 51203522196 (549), 51231653336 (702, Old River).
Numbers below come from their artifacts, replayed with the judge code on `claude/r4-joint`.

## 1. It is not one score
`film-score.mjs` shows the lowest of several readings, and a different one is lowest each time.

| film | picture matches words | distinct pictures and shot length | real archive | shown as |
|---|---|---|---|---|
| 548 | 5.1 | 5.5 | 10 | 3.9 (lines named, 33 %) |
| 592 | 5.6 | 3.7 | 10 | 3.7 |
| 584 | 4.4 | 6.3 | 10 | 3.4 |
| 549 | 4.8 | 6.4 | 10 | 3.8 |
| 702 | 5.5 | 3.5 | 10 | 2.3 (24 % distinct, 3.5 s a shot) |

- "Matches words" reads only shots that carry a relevance number: 27 to 45 of about 375 in the Teton films
  (285 of 535 in 702). In 549 the ranker chose 67 of 319 planned shots; 239 came from the old "film pool" fallback,
  unscored. The newer ranker scores shared pictures, so 702 is measured far more widely.
- Winners hold a shot 4.1-5.7 s; these films 3.2-3.5 s.

## 2. Share of the loss: judged shots under the floor (196 across the five films)
Read from each shot's ranked list (`candidates-C1.json`, the best 8 only, so "search" includes "not kept").

| cause | 548 | 592 | 584 | 549 | 702 | all |
|---|---|---|---|---|---|---|
| SUPPLY: every good one already on screen twice or more | 17 | 10 | 8 | 12 | 110 | 157 (80 %) |
| SEARCH: no candidate over the floor for that line | 4 | 3 | 9 | 7 | 5 | 28 (14 %) |
| CHOICE: a good one was there and lost | 0 | 0 | 4 | 1 | 6 | 11 (6 %) |

FRAMING: 0 % of this number (it is not in either formula).

By eye, the 20 under-floor shots of 549 beside their best candidate: 10 show another place or thing (Jackson Lake
dam, a German dam, a NASA building, a Hudson River painting, a Spokane bridge, a tunnel machine), 5 are
documents, contact sheets or title cards, 5 are true Teton pictures that do not illustrate an abstract line.
The judge is mostly right. CLIP's "best" is not always true: it put a Jackson Lake postcard above a flooded house.

## 3. Ceiling with the pictures already found
- A film has 78-119 distinct ranked candidates for 319-513 planned shots. With each used at most twice, only 16-27 %
  of shots can have a picture over 0.25; with unlimited repeats 59-96 %. **The limit is SUPPLY against shot count.**
- If every judged shot took its best candidate, repeats ignored: the relevance part would be 6.6-8.3 (now 4.2-5.5).
  Variety would fall, so this is not reachable.
- So: fewer, longer, moving shots of the right picture. More than 233 true pictures (one a sentence) do not exist here.

## 4. Changes, by expected gain
1. **Built:** `engine/src/weak-joins.mjs`: a weak or repeated picture gives its seconds to the shot before.
   Measured on the lowest of the two judge parts: 548 5.1→5.3, 592 3.7→5.0, 584 4.4→4.4, 549 4.8→5.0,
   702 3.5→3.6 (mean +0.4). 549's variety part falls 6.4→5.9 while its match part rises.
2. Not built: what still blocks joins. A lower-third `title` on the shot (55 in 549, 71 in 702; many are one stray
   word such as "So", "What", "Around", seen on screen) and the 6 s limit for stills (51 and 178). Without those,
   a rough replay at 7 s gave a mean gain of +1.0.
3. Not built (picture sessions' files): more true pictures per film (archive film parts, the topic bank), and
   search words that name the subject ("America construction" brought a NASA building).

## Unproven
No film was rendered. Gains are the judge code replayed on saved timelines; the vision model's frame check is not
replayed. The "lines named" reading is not changed by this. #585 and #587 are not in `claude/r4-joint`.
