# Which of our own picture rules are too strict (2 Jan 2027)

Measured on Old River run 53270791351 and Deepwater run 53217443717 (one 5-minute segment each) and their banks
(732 still photographs). "By eye" is one reader looking at a sample.

| rule | what it stops | how often it acted | by eye | verdict |
|---|---|---|---|---|
| frame "fills under 85 %" (`frameFault`) | a picture that sits small inside a border | about 2,000 candidates in the Deepwater segment; 101 of 732 bank photographs | of 20: at least 18 were whole photographs with a white sky or a dark side | **too strict, loosened** |
| bank still under 1440 px | small pictures of the event | 39 of 732 bank stills (29 of Old River's 124) | of 9: 9 true archive pictures of the event | **too strict, loosened to 960** |
| repeat window, 600 s (`chooseSequence`) | the same picture again | Line fit shows repeats; Hyatt run lost 23 lines to report pages | Hyatt table (WHY-RIGHT-PICTURES-LOSE.md) | **loosened only where a report page would stand** |
| "aftermath / event before it happens" | pictures of later days, other floods | 9,476 + 1,737 candidates | 15 + 15: right but one (Fisk's air view of the old bends) | right, unchanged |
| "protest" and after-kinds (officials, clean-up, wildlife) | pictures of the days after under the night's lines | 182 candidates in Deepwater | 15 + 15: all right | right, unchanged |
| two judges' "does not show its line" (`last-look.mjs`) | a picture unrelated to the sentence | 22 (Old River) and 35 (Deepwater) shots | about 13 of 15 and 15 of 15 right | right, unchanged |
| drawing spacing ("another designed shot there") | a drawing beside another drawn shot | 2 (Old River) and 4 (Deepwater) drawings | not judged | small, unchanged |
| drawing "not said" | a drawing whose sentence is not in this segment | 33 and 106 | a segment holds only its own sentences | not a strictness rule |

Not judged, because a run records only counts and no titles for them: low relevance, off-world, off-subject,
another subject, watermark. To judge them a run has to keep a sample of each refusal.

## What changed
1. `contentBox` (render/picture-taste.mjs): a border counts only with a partner of the same tone on the opposite side,
   or when it is ruled straight across. Bank photographs refused: 101 → 31 (too-strict-frame.jpg: refused before).
2. The film's own bank picture is never refused for its borders (black or empty still is).
3. `MIN_BANK_STILL_WIDTH` 1440 → 960.
4. One of the event's own pictures may return once after 90 s where only a report page would stand. Replay of the two
   segments' saved rankings: no change (no page was picked there); the case is covered by a test only.

Not loosened: other event or place, stranger under a real name, AI shown as real, licences, later-than-its-line.
Not verified: no new film was rendered with these rules.

## Added the same day
- Drawing spacing: of Old River's drawings lost here, those in "the film's opening" fell because the test rendered a
  segment, whose start counts as the film's; a full film keeps them. A script's drawing whose line runs into a
  designed shot now waits for it (at most 4 s) instead of being dropped.
- "low relevance", "off-world", "off-subject", "watermark": a run now keeps up to 40 refused pictures of each in
  `run/refused-sample.json` (title, picture address, line). To be judged on the next film.
- `too-strict-deepwater-back.jpg`: 20 Deepwater bank photographs the frame rule refused and no longer does.
