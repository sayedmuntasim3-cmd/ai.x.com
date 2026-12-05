# Thumbnail style: "The Seam" (Engineering Disasters & Megaprojects, USA)

Written 3 Dec 2026. No view counts are promised. Everything below marked **[coded]** comes from my own reading of
72 thumbnails; **[opinion]** is judgment. The coding table is `docs/research/data/thumbnail-coding-2026-12.json`.

## 1. Method and limits (read first)

- 72 public thumbnails (`hqdefault.jpg`) from `engineering-reference-videos.json`: for 18 channels, the 2 biggest
  outliers (views / channel median) and the 2 weakest, all at least 60 days old. 36 top, 36 low. Every image was looked
  at (contact sheets) and coded by hand: subject type, subject size, words and their size, style, dark/bright, arrow,
  face, focal points.
- **Small sample, one coder, by eye.** The weak group contains non-film uploads (livestreams, Q&A, compilations, year
  recaps: 9 of 36), which are weak for reasons that are not the thumbnail. So read the table as "which devices go with
  strong uploads", not as proof of cause. Within a channel the template is the same for top and low, so the gaps below
  are mostly about the picture and the words, not the brand.
- Reference channels seen: Plainly Difficult, Disaster Breakdown, Practical Engineering, Real Engineering, Wendover,
  ColdFusion, B1M, Mentour Pilot, Fascinating Horror, blancolirio, Kyle Hill, Stewart Hicks, City Beautiful, Mustard,
  Veritasium, Engineering Explained, Thunderf00t, New Mind. (Fern, LEMMiNO, Brick Immortar and Kurzgesagt are not in the
  data, so they are not claimed.) The earlier 52-image tag sample is `docs/research/data/thumbnail-sample.json`;
  it points the same way (short text 21, real photo 19, no text 12, CGI 11).

## 2. What separates strong from weak [coded]

| Feature | Top 36 | Low 36 | Reading |
|---|---|---|---|
| Subject fills >= 50 % of frame | 86 % (31) | 67 % (24) | Bigger subject goes with strong uploads |
| Subject fills >= 40 % | 100 % (36) | 86 % (31) | No strong thumbnail had a small subject |
| Large words (cap height >= ~15 % of frame) | 44 % (16) | 17 % (6) | Biggest gap |
| No words at all | 6 % (2) | 19 % (7) | Words help, but see the next row |
| 1 to 4 words | 64 % (23) | 58 % (21) | Short is normal; 5+ words 31 % vs 22 % |
| Diagram or map as subject | 17 % (6) | 3 % (1) | The device nobody in disasters uses |
| Disaster moment as subject | 25 % (9) | 17 % (6) | Works, but see overuse |
| Face | 17 % (6) | 25 % (9) | Faces do **not** separate winners here |
| Arrow / pointer | 14 % (5) | 11 % (4) | No signal |
| Two or more focal points | 28 % (10) | 33 % (12) | Slightly worse; one focal point is safe |
| Dark background | 44 % (16) | 39 % (14) | No signal |
| Style photo / 3D render / flat | 53 / 31 / 14 % | 61 / 25 / 14 % | No signal |

Within each channel, the strong uploads had more subject area in 11 of 17 channels and larger or more words in 11 of 17
(one tie). Faces were bigger in the weak uploads in 7 channels and in the strong ones in only 3.

**Three strongest findings:** (1) one big subject (every strong thumbnail >= 40 %, none small); (2) large words
(44 % vs 17 %); (3) a diagram or map as the subject appears 6 times in strong and once in weak uploads, and in none of
the disaster channels.

What the title adds that the picture does not [coded, pattern]: the strong ones put the *claim or question* in the
title ("Did this small mistake kill everyone?", "Why Russia's logistics failed") and the *object* in the picture. The
weak ones repeat the title in the picture or show a generic object with no tension.

## 3. Overused looks in the niche (so ours must not look like them) [coded + opinion]

Across the 72: photo 57 %, dark background 42 %, face 21 %.
1. **Side-on aircraft + fire/explosion + red or yellow all-caps text + curved arrow.** Disaster Breakdown,
   Mentour Pilot, blancolirio, Thunderf00t. By far the commonest disaster look.
2. **Black-and-white grain collage + one red title** (Kyle Hill, Fascinating Horror). Also very common.
3. **Face + shocked expression + big money or number** (ColdFusion template, Engineering Explained).
4. **Channel logo or watermark in a corner** (Practical Engineering, Wendover, ColdFusion).
5. **Red and yellow as the headline colours.** Our palette must not be red or yellow.
6. Small serif title over a muted photo (Fascinating Horror, Plainly Difficult): readable on a laptop, not on a phone.

Nobody in the data does: a photo that turns into a technical drawing of itself; a single measured number from the
film shown as an instrument read-out; cyan on navy as the house colours.

## 4. Our signature: "The Seam"

**One sentence:** a real archive frame on the left turns, along a hard diagonal seam, into the engineering drawing of
the same scene on the right, with one orange ring on the seam at the exact point where it failed, a mono read-out of
one measured number from the film, and at most four huge words.

- **Layout grid (1280 x 720):** seam is a straight line from (~700, 0) to (~520, 720) (top x 640 to 720, bottom x 470
  to 560). Left of the seam: the real frame (US Coast Guard, DVIDS, NOAA, NASA, CSB or Commission images: public
  domain). Right of the seam: our own line drawing of the same frame, cyan on navy, with a faint 64 px grid.
- **Palette:** navy `#0B1220` (ground), paper `#F7F3EA` (words), cyan `#35E0D2` (drawing and read-out), orange
  `#FF6A1A` (failure ring and the plate bar only). Contrast measured: paper on navy **16.9:1**, cyan on navy
  **11.4:1**, orange on navy **6.5:1** (all above the 4.5:1 rule).
- **Type:** Inter Black (words), DejaVu Sans Mono Bold (read-out). Words sit on a solid navy plate with a 16 px orange
  bar on its left edge, bottom-left, 46 px from the left edge.
- **Rules:** words <= 4 (counting numbers as words); words 150 to 170 px tall on 1 or 2 lines; subject >= 40 % of the
  frame (the failed object and its drawing together fill >= 55 %); one focal point (the ring); the title never repeats
  the thumbnail words.
- **Recurring device (nobody in the data uses it):** the photo-to-drawing seam plus the orange failure ring on it.
  After a few films the seam is the channel; no logo is needed.
- **Tied to what only our engine has:** the right half is generated from the film's own diagrams and measured data
  (the same drawings used in the film), the read-out number is taken from the film's sourced fact sheet, and the left
  half is a real public-domain frame from the clip pool the engine already searches. A copier would need the footage
  search, the drawing pipeline and the fact check in one loop.
- **Honest by rule:** the real frame is never edited to add flames, damage or people; the ring marks a place that
  exists in the footage; the read-out number must appear, with its source, in the film; no fake counters, no
  "shocking" claims. The drawing half is labelled by its look (cyan line art), not passed off as footage.
- **Phone test (168 x 94 px):** the words, the seam and the ring survive; the read-out tag does not. So the tag is a
  bonus and must never be needed to understand the picture. See `thumbnails/phone-preview-168x94.png`
  (top row ours A/B/C, bottom row three strong niche thumbnails for comparison: third-party images, downscaled, kept
  only for this internal comparison, never to be reused).
- **Honest note on copying:** any look can be copied in time. The moat is not the colours; it is doing it best and
  fastest every week with real frames and sourced numbers.

## 5. Three Deepwater Horizon concepts

All three PNGs are **layout mocks**: the scene is a synthetic stand-in drawn by `thumbnails/make-concepts.py`, because
no public-domain frame could be fetched here. In production the left half is a real USCG/DVIDS frame and the right
half our line drawing of it. Check every number against the Presidential Commission and CSB reports before use.

| | File | Words | Read-out | What the ring marks |
|---|---|---|---|---|
| A | `thumbnails/dwh-A-test-said-safe.png` | THE TEST / SAID "SAFE" | 11 LOST · 20 APR 2010 | the rig floor where the test was read |
| B | `thumbnails/dwh-B-5000-ft-down.png` | 5,000 FT / DOWN | 9:49 PM · 20 APR 2010 | the derrick, the moment of the blast |
| C | `thumbnails/dwh-C-1400-vs-0.png` | 1,400 vs 0 | NEGATIVE-PRESSURE TEST | the gauge discrepancy (drill pipe 1,400 psi vs kill line 0 psi) |

Titles (the title adds the question; the picture shows the object):
- **A:** (1) The Test That Said "Safe": 11 Men Died Hours Later (Deepwater Horizon) · (2) Deepwater Horizon: The Pressure Test They Misread · (3) How One Misread Test Sank the Deepwater Horizon
- **B:** (1) What Happened 5,000 Feet Below Deepwater Horizon That Night · (2) Deepwater Horizon: The Warning the Rig Could Not See · (3) The Last 3 Hours of the Deepwater Horizon
- **C:** (1) Two Gauges, Two Answers: The Deepwater Horizon Test They Called a Pass · (2) Why Deepwater Horizon's 1,400 psi Did Not Stop the Test · (3) The Number That Should Have Stopped Deepwater Horizon

To verify before publishing (I did not check these here): 11 deaths, 20 April 2010, about 9:49 PM CDT, about 5,000 ft
(rounded) water depth, 1,400 psi on the drill pipe against 0 on the kill line.

## 6. For render/thumbnails.mjs (the Seam; since 5 Dec 2026 only where a clean MECH_PRESETS drawing exists, never edgedetect: see section 7)

1. Canvas 1280 x 720, JPEG under 2 MB (unchanged); 3 variants TH-A/B/C stay for Test & Compare.
2. Left of the seam: one real frame from the clip pool, graded for contrast, never altered to add damage.
3. Right of the seam: the film's own diagram of the same scene, cyan `#35E0D2` lines on navy `#0B1220`, 64 px grid at
   `#142236`. Fall back to ffmpeg `edgedetect` of the same frame if no diagram exists.
4. Seam: straight line, 5 px `#F7F3EA`, from (700, 0) to (520, 720); variants may shift the top x between 640 and 720.
5. Failure ring on the seam: 11 px `#FF6A1A` ring, radius 70 to 90 px, plus a 4 px halo ring 14 px outside, at the
   brief's failure point (one ring only).
6. Words: from the S7 table, at most 4 (numbers count); Inter Black, 150 to 170 px, 1 or 2 lines, `#F7F3EA`, on a solid
   `#0B1220` plate (alpha 0.92), orange `#FF6A1A` bar 16 px wide at the plate's left edge, text 46 px from the left.
7. Read-out tag: DejaVu Sans Mono Bold 40 px, `#35E0D2`, in a navy box with a 3 px cyan border, top-right, 28 px
   margins; text taken from a sourced fact in the film (add an optional `datum` column to the S7 table).
8. Gates: words <= 4; contrast of every text colour against its plate >= 4.5:1; subject >= 40 %; exactly one ring;
   the title must not repeat the words; refuse a frame that carries someone else's logo.
9. Phone check: downscale to 168 x 94 and require the words and the ring still to be visible (a luminance-contrast
   test on the plate region); the tag is excluded from this check.
10. Forbidden: red or yellow headline text, curved arrows, faces with shocked expressions, corner logos, fake
    counters, any added fire or smoke.

## 7. What the 30 biggest outliers share (looked at, 5 Dec 2026) and the hero thumbnail

Method: the 30 highest-outlier videos of `docs/research/data/thumbnail-coding-2026-12.json` plus the craft ledger,
their own thumbnails from i.ytimg.com, looked at in three contact sheets (10 each). Facts below are only what was
seen; one looker, small sample, no view counts promised.

- **Subject.** One subject almost every time (a plane, a tower, a capsule, a jet, a wreck, a person). In 24 of 30
  it is big: about half the frame or more (my count, by eye). It is sharp and saturated; the background is plain (sky, sea, dark, blurred).
- **Placement.** The subject is pushed to one side or to the bottom; the words take the clean space it leaves
  (sky above a tower, the dark left of a person, the sea beside a jet). In about 26 of 30 the words do not cover the
  subject's important part. Typical splits: subject right 55-65 % with words left; words in a top band with the
  subject below (Plainly Difficult "COLLAPSED IN 80 MINUTES", Engineering Explained, blancolirio).
- **Words.** 2-5 words in most (median about 3); the title of the film is not repeated word for word. A number when
  there is one ($16 BILLION, $34 BILLION, $35BN, 80 MINUTES, MH370). A question is the commonest curiosity device
  ("WILL THE LINE FAIL?", "...IS THIS IT?", "Who was Wrong?"). White words are the norm, often on a solid plate or
  band (City Beautiful, Stewart Hicks, Wendover). Cap height mostly 8-13 % of the frame (estimated by eye); the biggest (The B1M "$35BN")
  about 25 %. Our rule of >= 15 % is larger than most of them: it holds (never lowered) and makes the words shorter.
- **Contrast and colour.** High contrast; warm subject on a cool ground is frequent (fire, sunset, orange on blue).
- **One device.** One arrow, one outline or one glow on the subject (the outlined tower, the arrow at the stadium);
  never several. Our ring is that one device, on the failure the picture shows.
- **Disaster channels.** Plainly Difficult and Fascinating Horror use one true archive photo, full frame, with a short
  claim; Disaster Breakdown uses renders with the channel name in large type (a look we do not copy).

The hero thumbnail (`engine/src/thumb-hero.mjs`, `render/thumb-compose.mjs composeHero`), checked by
`checkThumbnailPlan` (which FAILS a rule it was not given a measurement for):

1. One TRUE picture, full frame, its subject box >= 50 % of the frame (measured after the crop; >= 80 % of the subject
   kept). The marked hero pictures of each topic (`engine/data/thumb-heroes.json`, boxes drawn by a person) come
   first, then the archive's pictures and the film's frames, measured by saliency.
2. 2-4 words (a question as the last resort) on the navy plate with the orange bar, in the subject's empty side,
   never over the subject; cap height >= 15 % measured on the drawn ink.
3. One orange ring on the failure the picture shows (marked, or a saliency peak >= 2.5 sd); no ring, no thumbnail.
4. No edge-detect drawing; no map or satellite frame unless the map is the story; >= 1280 source px across the frame.
5. Three variants from three different pictures (two files of one photograph count as one).
