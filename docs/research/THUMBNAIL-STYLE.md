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

## 8. Market study, 15 Dec 2026 ("the market decides, not taste")

Why: on 14 Dec the owner said our thumbnails are not good and that the market decides. This section asks what makes
viewers click in Engineering Disasters thumbnails, from the owner's reference channel and the niche's high-view films,
and turns it into rules. Study only: no design, words or picture of anyone else is copied or committed.

### 8.1 Method and limits (read first)

- **The images could not be looked at on 15 Dec.** From this session `i.ytimg.com` and `www.youtube.com` were refused
  by the network policy, the fetch service could not read the image files, and the reference video's page hit the fetch
  service's rate limit twice. So **no thumbnail was viewed for this section.**
- What was used instead: (a) the reference channel's public numbers from vidIQ's stats page (titles, views, dates,
  lengths); (b) the **eye-coded** records of earlier sessions for the same niche, re-counted here for the patterns the
  owner asked about: `docs/research/data/thumbnail-coding-2026-12.json` (72 thumbnails, 3 Dec, picture type, subject
  share, word count and size, face, arrow, focal points, dark/light) and `docs/research/data/top200-thumbnail-tags.json`
  (tags read by eye from contact sheets, 27 Nov - 5 Dec). Views are as recorded on 3-5 Dec.
- Not recorded anywhere, so not claimed: the exact words on each thumbnail, their colours, and the reference channel's
  thumbnails. "n.r." below means not recorded.
- 15 films, one coder per record, by eye: read the counts as which devices go with high-view disaster films, not as
  proof of cause.

### 8.2 The owner's reference channel: Lifeder (@lifederhello)

758,000 subscribers, 58 videos, 237.5 M total views (vidIQ, 15 Dec 2026). Its biggest uploads:

| Title (packaging) | Views | Uploaded | Length |
|---|---|---|---|
| UNREAL PLANET \| Places That Don't Seem Real | 30.5 M | Dec 2023 | n.r. |
| CHINESE MEGASTRUCTURES \| Wonders of Engineering (the reference video, 7wLhJ7q7By4) | 23.6 M | 25 Oct 2026 | 2:16:55 |
| LOST CITIES \| Discovered places of lost civilizations | 19.5 M | Aug 2024 | n.r. |
| BEAUTIFUL PLANET \| The most beautiful places on Earth | 17.4 M | Mar 2024 | n.r. |
| THE NEW CHINA: A World Ahead of Its Time | 11.3 M | Oct 2025 | n.r. |
| CHINA'S INCREDIBLE INVENTIONS \| Futuristic places in China (newest, once titled "CHINESE TECHNOLOGIES \| Wonders of the Future") | 2.8 M | Nov 2026 | 2:00:43 |

What it shows (from the packaging, not the pictures): a **two-word ALL-CAPS promise** before the bar
("CHINESE MEGASTRUCTURES", "LOST CITIES", "UNREAL PLANET"), a wonder or scale promise rather than a question, very long
compilations (2-3.7 h), and views far above the subscriber count (the films travel beyond the channel). It is a
megastructures / wonders channel, not a disaster channel, so its lesson for us is the size of the promise in two words,
not its look. Its thumbnails are **still to be looked at** (see 8.6).

### 8.3 The 15 high-view engineering-disaster films studied

Disaster films from niche channels below the Veritasium tier (subscriber counts not checked), picked from the
niche's top-200 tag set, each with at least 1.2 M views. Picture, focal points, words and ground are from the 3 Dec coding where a film has one (7 films),
otherwise from the tags.

| # | Title | Channel | Views | Picture | Focal pts | Words (size) | Ground | Face / scale | Curiosity device (tags) |
|---|---|---|---|---|---|---|---|---|---|
| 1 | The Wild Story of the Taum Sauk Dam Failure | Practical Engineering | 11.5M | aerial or render of the failure | n.r. | 0 | n.r. | no face | n.r. |
| 2 | DEADLY Attitude! The Truly Shocking story of Pakistan Airlines 8303 | Mentour Pilot | 5.2M | 3D render, disaster 70% | 1 | 3 (M) | dark | no face | emotion/accusing word |
| 3 | Dead on Arrival: The Soyuz 11 Disaster | Fascinating Horror | 3.4M | photo, disaster 50% | 1 | 4 (S) | dark | no face | n.r. |
| 4 | The V-22 Osprey and why it keeps crashing | Real Engineering | 3.2M | aerial or render of the event | n.r. | short | n.r. | no face | question |
| 5 | Joints Stuffed With Newspaper: The Ronan Point Disaster | Fascinating Horror | 2.8M | photo, building 40% | 1 | 6 (M) | dark | no face | n.r. |
| 6 | The Kramatorsk Radiation Accident - Nuclear Apartment | Kyle Hill | 2.1M | photo, disaster 70% | 2 | 3 (L) | dark | no face | n.r. |
| 7 | The Mind-Blowing Flaw That Flooded New Orleans | Practical Engineering | 2.1M | annotated diagram | n.r. | 0 | n.r. | no face | annotated failure |
| 8 | This Accident Changed Aviation Forever (Delta 191) | Mentour Pilot | 1.9M | event image | n.r. | short | n.r. | no face | emotion/accusing word |
| 9 | The Worst Crash in US History: American Airlines 191 | Fascinating Horror | 1.9M | B&W archive photo | n.r. | n.r. | dark, B&W | no face | n.r. |
| 10 | Inside the Station Nightclub Tragedy | Stewart Hicks | 1.7M | annotated diagram of the event | n.r. | n.r. | n.r. | no face | annotated failure |
| 11 | Abandoned Concrete and Steel Tower Full of Squatters Collapses In City Centre | Plainly Difficult | 1.6M | photo, disaster 55% | 1 | 4 (M) | light | no face | n.r. |
| 12 | Blaming The Victims: The USS Iowa Turret Disaster 1989 | Plainly Difficult | 1.5M | photo, disaster 55% | 1 | 5 (L) | dark | no face | n.r. |
| 13 | Did This Small Mistake Kill Everyone? (Air Canada 621) | Disaster Breakdown | 1.5M | 3D render, disaster 50% | 1 | 5 (M) | light | no face | n.r. |
| 14 | $99 Million in Damages: The "Big Blue" Crane Collapse | Fascinating Horror | 1.5M | B&W archive photo | n.r. | short | dark, B&W | no face | n.r. |
| 15 | Inside the Hyatt Regency Skywalk Collapse | Stewart Hicks | 1.2M | annotated diagram of the event | n.r. | short | n.r. | no face; a figure for scale | arrow/circle, annotated failure |

### 8.4 The patterns, with their counts

1. **The failure itself is the picture: 14 of 15.** The wreck, the collapse, the burning or broken thing; the one
   exception (7) is a diagram of the flaw. Nobody shows a generic building or a portrait. (Also the 3 Dec finding:
   every strong thumbnail had a big subject.)
2. **One big subject, one focal point: 6 of 7 coded** have one focal point and 6 of 7 fill >= 50 % of the frame
   (Kramatorsk has two focal points; Ronan Point's building is 40 %).
3. **A few big words: 11 of 15 carry words; 2 of 15 have none** (both Practical Engineering, whose channel look is its
   own brand; the biggest film here, 11.5 M, has no words). In the 3 Dec data for the disaster channels, strong uploads
   had 1-4 words in 8 of 14 against 4 of 14 weak, none of the strong had no words (2 of 14 weak did), and large words
   were on 8 of 14 strong against 3 of 14 weak. Of the 7 coded here, 4 have 3-4 words and 3 have 5-6.
4. **No face: 0 of 15.** In the disaster channels faces went with weak uploads (1 of 14 strong, 3 of 14 weak). Where
   people appear they are part of the true scene or a small figure for scale (15). A scale cue shows up rarely (1 of
   15 tagged; Practical Engineering's 7.2 M "Why Are Beach Holes So Deadly?" was tagged for scale contrast on 27 Nov).
5. **The failed part is marked: 3 of 15** (an annotated diagram, one with an arrow: Practical Engineering, Stewart
   Hicks). This is the "mechanism" idea; ours is the one orange ring on the visible failure.
6. **Dark ground: 5 of 7 coded; 5 of 15 use the black-and-white archive look** (Fascinating Horror, Kyle Hill). Not a
   separator (3 Dec: dark 44 % strong vs 39 % weak), but the words always sit on high contrast.
7. **A curiosity device: recorded on 3 of 15 by the tags** (a question, two emotion or accusing words). The titles of
   all 15 carry a gap ("Did This Small Mistake Kill Everyone?", "Joints Stuffed With Newspaper", "why it keeps
   crashing"), and the 3 Dec / 5 Dec readings found the question and the number to be the commonest devices on the
   picture ("WILL THE LINE FAIL?", "$35BN", "80 MINUTES"). The weak uploads "repeat the title or show a generic object
   with no tension". The exact words were not recorded, so this count is a floor.
8. **Real photo vs render: no market signal.** Of 7 coded, 5 are photos and 2 are 3D renders (the aviation channels,
   which win with renders). We use only true photographs and real footage because it is true and because our engine
   can find them (the moat), not because the market proved photos win.

### 8.5 What changed on 15 Dec (engine/data/thumbnail-style.json version 2)

- New rule **`words-min` (2)**: 2-4 huge words; one bare word ("WHY?") says too little. The hero's last-resort words
  are now **"BUT WHY?", "WHAT FAILED?", "THE CAUSE"** (two words or more; "BUT WHY?" is as narrow on its two lines as
  "WHY?" was, so a tight crop still fits).
- New rule **`curiosity-gap`**: the words must carry a number (not only a year), a question, a turn (NOT, NEVER, ONLY,
  ONE, SMALL, MISSED, ...) or a short claim. A bare label that only repeats the subject's name, place or year
  ("HYATT 1981", "KANSAS CITY 1981", "WALKWAY COLLAPSE") breaks it. Measured by `curiosityDevice` in
  `engine/src/thumbnail-style.mjs` against the film's topic.
- New ban **`ai-or-render-picture`** (truth rule): an AI scene, a render or an illustration is never the thumbnail's
  picture. Measured for every hero (`pictureKind` in `engine/src/thumb-variants.mjs`); a hero plan that does not say
  its picture kind fails as not measured. The film-frame fallback now skips AI scenes.
- Sharper reasons on `one-focal-point`, `subject-box` and `shock-face` with the 15 Dec counts. A person who is in the
  true photograph may stay (a scale cue); never a staged, reaction, stock or AI face.
- New `prefer` list (guidance, not gates): `event-picture`, `scale-cue` (a true picture whose record names people or
  road vehicles beside the failure ranks a little higher among equal pictures), `mechanism-mark`, `dark-ground`.
- Unchanged: the hero layout of section 7 (subject box >= 50 %, words off the subject, cap height >= 15 %, one orange
  ring on the visible failure, sharp source, three different pictures), the palette, and every ban. Nothing was loosened.

### 8.6 Still to do

- Look at the reference video's thumbnail and Lifeder's top five, and the 15 films above, once `i.ytimg.com` is
  reachable (`tools/research/thumb-drift.mjs` already fetches and measures them), and record the actual words, their
  colours and the scale cues in `docs/research/data/`. Recount 8.4 then.
- The style is permanent unless the owner says yes (CLAUDE.md, 5 Dec): this section and version 2 of the JSON wait for
  the owner's review before merge.

## 9. 680 real thumbnails, looked at and measured (22 Dec 2026): "hot failure on a cold world"

**Why.** The 21 Dec Teton Dam film (run 50845485678) shipped a Hoover Dam photograph with a ring and "11 DEAD", in brown
and white, and our own scorecard gave it 9.5. The owner asked for what the niche's market really clicks.

**Method [fact].** From the 2,734 videos of 38 channels in `docs/research/data/engineering-reference-videos.json`: the
top 340 and the weak 340 by views, taken inside each channel, their public thumbnails measured (colour, light, contrast)
and looked at on contact sheets by one viewer. No picture of another channel is stored in this repo. **Limits:** views are not
clicks; a channel's best film also has its best topic; one viewer. No view count is promised by any of this.

| Films over 500,000 views, median [measured] | all | disaster films (top half) |
|---|---|---|
| mean saturation | 32.5 | 34.7 |
| contrast (luma spread) | 64.6 | 66.7 |
| mean luma | 114 | 106.6 |
| colourfulness | 56.7 | not split out |

Black and white: 1-3 % of all of them. Top beats weak inside its own channel for colourfulness in 23 of 36 channels and
saturation in 22 of 36 (a weak signal); for contrast in only 13 of 36 (none).

**Seen by eye [opinion].** The strong ones show the event itself, in colour, as one thing that should be impossible,
separated from its background by light or colour; their words are a claim about people or the thing. The weak ones wear a
label, a generic object or type alone.

**The layout ("pop", `render/thumb-pop.py`).**
1. The picture is a real photograph or film second of THIS failure, named by its own record (`engine/src/moments.mjs`
   `onRecord`; our search words never count) and chosen by the free eyes (`render/moments.mjs`). Colour before black and white.
2. It fills the frame. The failure keeps warm, full colour; the rest of the world is a little darker and colder. That is our mark:
   colour, light, crop and sharpness only, nothing added or removed (`added-fx` still holds).
3. 2-4 huge words, white with the last line orange, no plate and no ring, on the side where the failure is not (at most
   30 % of its heat covered), letters 15 % of the height or more, clear of YouTube's time stamp.
4. The words are a claim the film makes, kept with the sentence that proves it (`engine/src/thumb-claims.mjs`): THEY
   KNEW, THEY WERE WARNED, FAILED FIRST TIME, A SMALL CHANGE, GONE IN 13 SECONDS, 11 DEAD. No sentence, no claim.
5. Three thumbnails: three pictures, three claims. The hero layout of section 7 fills any that cannot be made.

**Side by side with 10 of the niche's biggest thumbnails [opinion, one viewer, 22 Dec].** Set beside Veritasium, LEMMiNO,
SmarterEveryDay, Mustard (2), Practical Engineering, Wendover, Kurzgesagt, RealLifeLore and ColdFusion (8.8-26.5 million
views each), our six test pictures (Teton Dam; the I-35W bridge, whose three lines came from sample narration, not a film):
- **As good:** the words. They are bigger than most of the ten, read at 168x94 and claim something. The picture is the real event.
- **Behind:** isolation. The best ones hold ONE cut-out object on a plain ground (a red tower on black, a torn-out dam);
  ours are whole photographs, so at phone size the eye finds the words before the failure. Teton's TH-C comes from a 350 px
  photograph and shows it.
- **Done 23 Dec:** a free local outline (IS-Net, `render/moments/cutout.py`) keeps the one clear thing lit and sharp while the
  world behind it goes a little darker, colder and softer; crop and words are now chosen together, so the failure stands
  beside the words. On the I-35W pictures the red car under the fallen bridge became the first choice. A wide scene (Teton's
  breach) has no single outline and is lit by heat, so it still stands apart less than the best of the ten.
- **Fairness rule, 23 Dec:** a claim that blames someone (THEY KNEW, NOBODY CHECKED ...) never goes on a picture with real
  people in it (`fairWords`): beside a rescuer it would accuse the rescuer.

## 10. What beat its own channel (23 Dec 2026): 2,570 films, thumbnails and titles

**What was measured.** The 2,734 videos of the reference ledger with their thumbnails downloaded; kept: 2,570 films of 32 channels
(60 days or older, 6-180 minutes, 20 or more films in the channel). A film's views are set against its own channel, so a big
channel does not win by being big; for titles, against the 24 films published around it, with brand endings ("| Fascinating
Horror") cut off. Ranges are 95 % (channels drawn again at random). Numbers: `docs/research/data/market-look-2026-12-23.json`.

**Limits.** Views, not clicks: nobody outside YouTube can see another channel's click rate. A link, not a proof. About 50 traits were
tried, so one or two may be luck. No view count is promised.

**Titles [measured].** Above the channel's usual: a small or single thing x1.20, says "disaster" x1.19, a sentence with is/are/was/were
x1.17. Below: a word in capitals x0.82, cut in two by a colon or dash x0.87, over 60 characters x0.89. No clear difference: a
number, "How", "Why" (x1.12, range 0.96-1.31), a question mark, "secret/hidden/truth" (x0.88, 0.75-1.01).

**Pictures [measured, weak].** On disaster films: a centre brighter than its surroundings x1.15, more colour x1.19, more blue x1.14.
Contrast, brightness, red and clutter showed nothing.

**Thumbnail words [by eye, one viewer who knew which were which].** The 48 disaster films furthest above their channel against the
48 furthest below: words that say one specific fact or ask one question on about 35 of 48 against about 20 of 48. The low
group wears labels ("HYDROLOGY", "Wildfires"). The high group shows one large broken thing, apart from a quiet background, and
a line only this event could wear.

**What changed.**
1. `engine/src/thumb-claims.mjs`: two new claims, each with its sentence. The strange fact (BULLDOZERS SWALLOWED) and the amount
   that got loose (80 BILLION GALLONS) go before THEY KNEW and THEY WERE WARNED, which any disaster could wear. People are never
   the strange fact; "up to", plans and rates are refused.
2. `render/thumb-pop.py`: an old print that is brown from edge to edge no longer gets more warmth on its failure, and its world
   is tinted cold, so the failure stands apart from the ground.
3. `titleMarket` in `engine/src/packaging.mjs` orders titles that the house rules rate equal (they used to be ordered by the
   alphabet). It never lifts a title over one that breaks fewer rules.
4. Tried and dropped: a white line around the failed thing. The outline model finds it on some pictures only, and on Teton's breach
   the line looked ragged or like a fish.

## 11. The lasting recipe for Engineering Disasters & Megaprojects (23 Dec 2026)

The owner asked for the right thumbnail for this niche to be decided, not only studied. **Decision:** the pop style of section 9
stays. Every thumbnail is one real photograph where **one large broken structure** is recognised at once at phone size, in colour,
apart from a quiet ground, with 2-4 words of **a fact only this event has**. Never a label, a generic object, a crowd or clutter.

**How it was decided [measured].** 3,008 thumbnails were read by the free picture model already on the film runner (OpenCLIP). Each
film's views were compared with 24 neighbours on its own channel (2,720 films, 33 channels; 970 with a disaster-like title, 466 on
structures and works). "Pairs right": of a strong and a weak film of the same channel, how often the number picks the strong one (50 is chance).

| Reading of the thumbnail alone | Films | Pairs right (95 % range) |
|---|---|---|
| a model that never saw the channel it is tested on | disaster titles | 59 (53-64) |
| the same | all films | 53 (range holds 50) |
| "a broken or collapsed structure" against "mud, rubble, a blur" | structures | 63 (55-72), 11 of 14 channels |
| the same | disaster titles | 59 (52-67) |
| the same, only films that are both | 135 | no link seen |

Single looks on disaster titles, strong third against weak third: cracked concrete x1.16, collapsed bridge x1.15, collapsing building
x1.15, shocked face x1.18. No clear difference: big words, black and white, fire. Red arrows and circles x0.93 (not clear).

**Does one style for every film hurt? [measured] No.** Each thumbnail was compared with the 16 around it on its own channel (2,720 films,
33 channels). The film that looks MORE like its channel was the stronger one in 56 of 100 pairs (53-60), 25 of 33 channels. Across
channels, sameness and usual views show no link (rho -0.10). So the style stays the same and the picture and the fact change every film.

**Limits.** Small signals. About 40 looks were tried, and the structure-against-mud reading was written after seeing the best and worst
thumbnails, so some of it may be luck. The topic itself moves views too. Views, not clicks. No view count is promised.

**What changed.** `pictureTurns` in `render/thumb-pop.mjs`: a picture much weaker than the film's best (1 point of `thumbRank`) waits
until the best one has been shown again, closer. Teton's "80 BILLION GALLONS" now stands on the water breaking through the dam, not on
a grey rock. A small photograph or an old film's frame is never shown closer.

**Tried and dropped.** Letting that reading choose among our own pictures. They already read above 67-98 % of the niche's thumbnails, so
it could not tell them apart, and it once put a smeared film frame before a sharp photograph.

## 12. The same quality for any subject (23 Dec 2026)

The whole automatic chain (narration and topic in, three thumbnails out) was run on sixteen subjects: ten of our own scripts and six short test
texts written for this (Hoover, Panama, Vajont, Morandi, Titanic, Channel Tunnel). Pictures came from Wikimedia Commons only, so a real film,
which also searches other archives and event films, has more to choose from. The thumbnails were looked at while fixing.

**What was wrong.** Ten of sixteen had fewer than three lines to wear, and Tacoma got one thumbnail of three. The Deepwater Horizon was judged as a
collapsed *bridge* (its crew talks on the ship's bridge). A toy lock, a medal, a queen's speech and a clean-up flare stood for the event.

**What changed.**
1. `engine/src/thumb-claims.mjs`: new lines, each with its sentence: 40 MPH WIND, 4 MONTHS OLD, STOOD 40 YEARS, WARNED 3 YEARS BEFORE, ONLY 20 LIFEBOATS,
   14 INCHES APART, 726 FEET HIGH, GONE IN 12 SECONDS. Averages, "if", "maybe", people and dates after the event are refused. "150 FEET" alone is not worn.
2. `engine/src/moments.mjs`: famous names say what the thing is and whether it failed (`NAMED`). A long film about a dam that stands is no
   longer a disaster because it names three old floods (at least 3 failure words in a thousand; our disaster scripts have 4 to 17).
3. `render/thumb-pictures.mjs`: for a failure the archive is also asked for the failure itself ("deepwater horizon fire").
   **Not yet seen working:** Commons' search was too busy that evening.
4. `render/thumb-pop.mjs`: toys, medals, speeches and the days after are never the picture; a picture that hardly shows the failure goes later;
   with few lines or pictures, the strongest line goes on another picture or the best picture is shown closer.
5. A picture whose title says it shows the failure goes first (Oroville's split spillway, not the same dam on a calm day). A namesake in
   another state is refused ("Hoover Dam Ohio").

**Still weak.** Subjects with few free photographs: Silver Bridge found no usable Commons picture and got no thumbnail here. A black and white picture stays less strong than a coloured one.

**The Old River film (run 51360071052, 23 Dec) still got the older style.** Thirteen of its fourteen event pictures were
another spillway and the last was the auxiliary structure, so no true line could stand on any of them, and the log did not
say so. Pictures of another structure are dropped since #645. Its topic, "Old River Control Structure 1973 flood", also
never asked for the structure by its bare name; it does now (`commonsAsks`). Pictures titled with the name are downloaded first
(`titledFirst`): thirty 1973 pictures of other spillways had pushed them out. `popThumbnails` logs why it drew nothing.
Deepwater then led with smoke from oil burned on purpose weeks later; such pictures are refused, and a calm sea with oil comes after the burning rig.

**The St. Francis film (run 51416961984, 23 Dec) wore one 2006 rock three times.** Colour had lifted a modern photograph of a
lump of concrete over the grey pictures of March 1928. In a film about a failure, a picture whose title (or, in colour, its
date) is ten years later now comes after those of its own time, and so does another work of the same story, such as the aqueduct
(`offTheHour`). A megaproject keeps its fresh colour pictures. A size ("661 FEET LONG") is left out when two stronger lines exist.
Redrawn from that film's own fourteen pictures: the standing piece of the dam and the wreck, three different photographs.

**The Deepwater film (run 51461947355, 24 Dec) wore a green fire.** The source photograph is orange. The colour step measured a
cast by the middle of the picture; where fire fills most of it, that middle is the fire, and its orange was taken out. A strong
colour is no longer read as a cast, and a pixel that comes out too bright is brought down whole, so an orange flame stays orange.
That picture was also not the explosion but gas flared off weeks later: such titles are refused, like the controlled burns. The
same film had two lines for three pictures while it said that the rig "burned for two days": BURNED 2 DAYS is now a line, used when stronger ones run out.

## 13. Words on the dark, the failure in the light (25 Dec 2026, the owner's yes)

**Why.** The owner looked at our nine latest thumbnails with YouTube's adviser: the words stood on bright water with nothing behind them, the eye did
not know where to land, small orange rings circled nothing, death counts were everywhere, and Teton's three were one photograph. He asked for
the system to be made again, taking the best of every adviser (`YOUTUBE-RULES.md` holds every rule with its verdict).

**The look** (`render/thumb-panel.py`, first choice since 25 Dec):
1. The left side is dark blue-black and empty. The words stand there, each line as wide as the column, the shortest word the largest. Anton, white,
   the last line orange, small print wear. No line under 15 % of the height.
2. The failure is a true picture on the right, about half to two thirds of the frame, warm and bright, its world cold. Where the picture ends, it fades into the dark.
3. **The drawn part (owner, 25 Dec, "this system"):** one of the three shows the true photograph plus the broken part drawn close in a round window,
   two lines running to the place. `render/cause-details.mjs` picks the part, only when a sentence of the film says that part broke; the drawings
   come from `render/three-d/cause_details.py` (column joint, eyebar, gusset plate, bent pipe, rod and nut, water under a dam). No matching part, no
   window. A new cause is one new function there. Why one of three: in our own study 3 of 15 strong thumbnails marked the failed part, so it is
   promising, not proven; YouTube's own test decides.
   Without a drawing, a circle with a closer look only when the line is about a small part and the picture's own title names one. Otherwise none. No rings.
4. A stereo card gives one of its two views without the yellow mount; the mat of a print is cut; a brown print becomes black and white.
5. What does not fit takes the look of section 9 (`thumb-pop.py`), and then the older ones. Nothing was removed.

**The words** (`thumb-claims.mjs`, `popWords`): new lines, each with its sentence in the film: MISSED FOR 40 YEARS, WIRED WRONG, A DESIGN
MISTAKE, TOO THIN, RICE-SIZED CRACK, HIDDEN FLAW, IGNORED 8 YEARS, NO WARNING. A death count now comes after all of them. A line that shares a word
with the title goes behind the others. I-35W had one line before ("13 DEAD") and has five now.

**The owner's two reference thumbnails** (25 Dec, "DECLARED SAFE" and "1 FATAL FLAW") are the bar to stand beside: open them next to ours. What
makes them strong: two short words, the last one huge; a storm-dark cold world; one warm light on the break; every edge crisp; nothing else. So:
`storm()` in `thumb-panel.py` gives a true photograph that light (never new content). The first version burnt the colours (purple nights,
orange earth) and the owner saw it at once; now the photograph stays natural, only fire keeps its full colour, and the world goes dark and cool, and a line with a word over 8 letters loses to a short
one. What we still lack: their pictures are drawn by AI, so they are sharper than any 1976 slide, and the second has a drawn close-up of the
break. A close-up from the film's **own** labelled drawing is the next step; a dam that never existed is not.

**The pictures:** a stock library's clip is never the event unless its own record says the event's name (`assetOnTopic`). Ten of the fourteen best moments
of the Johnstown film were a dry lake on another continent and a camp site on another river.

**26 Dec, after the owner said ours were not yet good enough.** He likes "1 FATAL FLAW" and "DECLARED SAFE" most: the failure large, one focal
point, one window. What was wrong with ours, and what holds now:
- **Pale skies were cut off as if they were a scan's paper edge** (`trim()`, `inset()` in `thumb-pop.py`): 16 of 34 real pictures lost up to a sixth of
  their height, and with it the head of the standing block. Now only a straight, sharp edge is a mat.
- **The one thing stands whole** in the frame (`place()`), and the window never hides more than a tenth of it (`detail()`).
- **The wreck before the postcard:** a yellowed print is no colour photograph; a picture whose title says "before the failure" steps back; one clear, large thing counts more.
- **Old black-and-white scans:** paper grain is calmed and the light greys keep their steps (`storm()`).
- **The drawn part** now exists for Teton, St. Francis, Old River (`leak`) and Johnstown (`outlet`, the five removed pipes). On a picture that does not show the
  dam the window has no pointing lines: it claims no place.
- **The dead come last of all**, also behind a line that shares a word with the title. One photograph is not on all three when another good one is there.

**31 Dec, both looks joined.** Old prints keep the whole wreck (`keep`), a few points of saliency are given up for it. #821 made the failure larger (saliency bar) and that stays. It had also sharpened old scans back into salt and cut the
thing at the frame's edge; now an old scan is sharpened far less and wholeness weighs more in `place()`. "FAILED FIRST TIME" stood on St. Francis, a dam
that had stood for two years: a sentence with "for the first time" or "stood for" no longer makes that line. A saliency number is not enough: look at the picture.

**Checked by eye** on the real pictures of three finished films (Teton, Deepwater, Johnstown), nine thumbnails, also at 168x94.
**Not proven:** a click. Only YouTube's own test on a published film can show it.

### 13.x Known at a glance (31 Dec 2026)
Real films of 29-31 Dec showed a woodpile and an empty valley for Johnstown, golden stereo cards, and Challenger's sky turned black. Three rules, in code:
1. **One broken thing a stranger can name comes first** (`clear` in render/moments/look.py; `SHAPELESS`, `AT_A_GLANCE` in render/thumb-pop.mjs). When the best picture is
   clear, a shapeless one waits: a second, closer look at the clear picture beats a first look at a field of rubble.
2. **Yellow paper is no colour** (`hues`): a picture of one ink on tinted paper counts and is graded as grey. A blue sky is colour and stays blue.
3. **A bare sky is never driven to black** around a bright failure.

### 13.y A dozen drawn, three different ones kept (31 Dec 2026, lane T)
**What the niche's hits show.** 24 US engineering-disaster hits (1.24 to 26.5 million views) beside 20 weak films of the same channels (`engine/data/thumb-references.json`: ids
and numbers, no pictures). By eye, five reasons to click: the whole broken thing (9), the wrong verdict (4), the moment itself (4), what it left behind (4), the spot that failed (3).
They are natural, full photographs. A mark stands on 6 of 24 hits and on 4 of 20 weak films: it is no proof of anything.
**What no measure can tell.** On 202 disaster thumbnails of 20 channels, a hit measures above a weak film of its own channel in 54 % of pairs (699 pairs) by our scorer's picture and phone
parts: nearly a coin. One Surfside photograph is a hit at 1.8 million and a weak film at 0.32 million. The score says "nothing is wrong with it", never "it will be clicked".
1. **The photograph stays a photograph** (`natural()` in `render/thumb-panel.py`): no halos, no burnt gold. `storm()` stays in the code (`look: "storm"`).
2. **The words fill the side**, clean edges; behind them the picture goes on, darkened only as much as each place needs.
3. **The scorer** (`engine/src/thumb-score.mjs`): phone, one subject, one question, clean picture, truth, two points each, measured on the delivered picture (`render/thumb-measure.py`); the weakest
   answer holds the whole back. Our fifteen thumbnails of 29-31 Dec, which had 7.8 to 8.7, get 3.7 to 8.3, median 3.9. The older reading stays in the scorecard's detail.
4. **The choice** (`thumbJobs`, `pickSet` in `render/thumb-pop.mjs`): up to 28 are drawn; three different lines, pictures and reasons to click win over three better readings of one. A third under 5 of 10 is not
   shipped and the log says why.
5. **A ring or a zoom window** (`render/moments/point.py`) only where three window sizes agree, the older look of the eyes (`focus`) agrees too, and the picture's own record says something broke. The drawn part's
   two lines follow the same rule: they had run to a fire boat beside the Deepwater Horizon.
6. **Old prints in quiet colour**: the hues of `render/colorize/` held back to about 60 %, over the print's own light. The upload list says "colourised"; say so in the description.
7. **The winner teaches**: `node tools/thumb-winner.mjs VIDEO_ID whole,spot,verdict B` after YouTube's Test & Compare. One test moves a category by less than 0.3 of a point, never more than 0.8 in all.

**The saliency bar of #821 (35 %) still holds**, except on a picture where the eyes see the broken thing whole (`whole` of 0.5 or more): there it stays whole. For the lead to decide: that bar runs the wrong way in the niche.
Hits measure 15 / 40 / 59 % (p10, median, p90), weak films 38 / 56 / 68 %; within a channel the hit has the larger box in 43 % of pairs.
**Still weak:** Johnstown's third, Hyatt's laboratory photographs, Deepwater's third (another rig's ships). No ring was among the 21 chosen: the drawn part won that place.


### 13.z Three kinds, as the million-view films' own (1 Jan 2027, lane T)
A film's three are now three kinds where its pictures allow: one photograph with its line, one **labelled drawing** of the part that broke
(`diagram` in thumb-pop.py; where no part is known, a second photograph with its line), one full frame with **no word** (the whole thing or the
moment of failure, cut so that it fills about half the frame; `bareFits`). The labelled drawing says DRAWING and is the one made picture allowed
whole (`labelledDrawing`). The full frame's ground behind the words is short and faint (the wide veil greyed the rig).
- The owner's drawn part stays: where a film has one, one of the three carries it (`DRAWN_ONE`).
- New window **two gauges** (`render/three-d/gauges.py`, marked DRAWING): the film says one reading was high and the other zero. It points at no place.
- A test the film says was "declared a success" after it warned gives "THEY SAID SAFE" (`thumb-claims.mjs`). Lines any disaster could wear
  ("A MAJOR ERROR", "HIDDEN FAULT", "WIRED WRONG") are said last.
- A no-word picture has no ten-point score: the five questions ask about words. It is chosen by its picture. No score rule changed.
- Deepwater's three for the first upload: `thumbnails/launch-1jan/` (true U.S. Coast Guard photographs in A and C; the gauges and B are drawings).
  Titles: DEEPWATER-LAUNCH.md 1-3; titles 4 and 5 were not checked against them.

### 13.aa A true photograph of the part before a drawing of it (2 Jan 2027, lane T)
- Where a free real photograph of the failed part exists (`real` in `render/cause-details.mjs`, only for its own event), it takes the
  labelled drawing's place.
- Nothing in the round window is cut: a dial or letters stay inside the circle (tested for the gauge). One dial, not two.
- A labelled drawing fills the frame. A fire that reads small on the frame with no words is brought closer (at most 1.5 times).
- A death count, and a line any disaster could wear, are said only where the film has too few other lines and pictures.
