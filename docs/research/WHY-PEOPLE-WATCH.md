# Why people watch engineering disaster films, and what separates hits from misses (1 Jan 2027)

Tags: **[M]** measured by us (count given), **[S]** sourced (link), **[O]** opinion. No view count is promised or predicted.
Rules to follow live in `YOUTUBE-RULES.md`; this file is the evidence and the reasoning. First use: `DEEPWATER-LAUNCH.md`.

## 0. The short truth

1. **Nothing a creator writes down before publishing picks hits well.** Our best rules ordered a hit above a miss about 6 times in 10; a coin does 5 [M].
2. **Longer films did better**, inside the same channel, in new data too. This is the one clear signal we found [M].
3. **Title wording barely matters in our count**, and day and hour of upload did not matter at all [M].
4. **The platform's own title score did no better than a coin** [M]. It is a house-style check, not a forecast.
5. What decides the rest (the subject itself, the picture, the first minutes, who is shown it) is partly invisible to us:
   click rate and retention of other channels are not public.

## 1. Method (niche is data; the code knows no niche)

- Data: every long upload (8 min or more) of 12 channels, 1,672 videos, YouTube Data API through our Worker, 1 Jan 2027.
  `data/hits-misses-niche.json` (channels, features), `data/hits-misses-videos.json`, `data/hits-misses-result.json`.
- Code: `node tools/research/hits-misses.mjs`. Each video is compared with the median of the 10 uploads before and after it on its own channel:
  **hit** = 2x or more (295), **miss** = half or less (277). Only videos 30 days old or more.
- Facts tested: title words and shape, length, weekday, hour, chapters, subject. A "rule" needs the same direction in 70 % of at
  least 5 channels and 10 % or more, and must appear more in hits than in misses.

| Channel | Kind | Videos | Median views | Hits | Misses |
|---|---|---|---|---|---|
| Practical Engineering | established | 195 | 2.15 M | 34 | 36 |
| Real Engineering | established | 179 | 2.06 M | 31 | 45 |
| The B1M | established | 314 | 1.30 M | 51 | 37 |
| Brick Immortar | established | 38 | 780 k | 9 | 11 |
| Fascinating Horror | established | 335 | 725 k | 44 | 18 |
| Plainly Difficult | established | 329 | 407 k | 39 | 31 |
| Disasters Uncovered | new (Apr 2025) | 106 | 51 k | 21 | 30 |
| CIVILDETECTIVE | new (Apr 2025) | 32 | 28 k | 14 | 13 |
| Documentary Overload (disaster titles) | new (Oct 2025) | 19 | 25 k | 9 | 10 |
| Mach Two Aviation | new (2024) | 15 | 10 k | 7 | 7 |
| Hard Hat Industries | new (Apr 2025) | 67 | 6 k | 21 | 24 |
| Sky Ruins | new (Jan 2026) | 43 | 1 k | 15 | 15 |

**Limits.** Channels were found because something on them did well (survivorship). Subscriber counts were not read. Views are today's.
Topic, title and thumbnail move together with channel size and effort: everything here is a link, not a cause. Thumbnails were not coded
(the thumbnail owner's market study covers looks; it was not yet published when this was written). The title study did not watch openings;
sections 9 and 10 add a small look at openings and new channels.

## 2. What differs, and what does not [M]

Times = views with the trait against without it, inside a channel. x/y = channels where the trait did better.

| Trait | x/y better | Times | In hits | In misses | Verdict |
|---|---|---|---|---|---|
| 20 minutes or more | 5/6 | 1.47 | 31 % | 23 % | **holds** |
| under 15 minutes | 2/9 | 0.80 | 50 % | 59 % | **holds** (same fact) |
| superlative (worst, biggest, deadliest, most, impossible) | 8/8 | 1.31 | 14 % | 7 % | **holds, weak** |
| disaster / tragedy / catastrophe | 5/6 | 1.18 | 19 % | 16 % | too close: dropped |
| subject: buildings and cranes | 6/9 | 1.16 | 19 % | 11 % | not in 70 % of channels |
| published Friday or Saturday | 8/11 | 1.62 | 34 % | 33 % | **dropped: misses follow it just as often** |
| published 10:00-14:00 US Eastern | 5/10 | 1.29 | 27 % | 30 % | nothing |
| title over 60 characters | 3/9 | 0.89 | 29 % | 33 % | small, as before |
| mistake / flaw / error | 2/4 | 1.08 | 3 % | 2 % | not confirmed (earlier 1.24) |
| death count or death word | 3/6 | 1.10 | 7 % | 8 % | not confirmed (earlier 0.82) |
| cut in two (colon, bar, dash) | 5/9 | 1.12 | 47 % | 43 % | nothing (earlier 0.87) |
| a word in capitals | 3/8 | 1.46 | 10 % | 12 % | nothing |
| a number · a question mark · "How" · "Why" · "This/Then" · chapters | mixed | 0.86-1.20 | | | nothing |

Length, per channel: the hit was the longer film in 50-83 % of pairs, in all 12 channels at 50 % or more. By length, the share of films that
became hits on the **established** channels: 8-12 min 10 %, 12-16 15 %, 16-20 17 %, 20-30 26 %, 30-45 43 % (37 films), over 45 23 %.
On **new** channels there is no steady line (30-45 min: 1 hit, 8 misses of 10). So: long when the story fills it, never padded [O].

### Same topic, one hit, one miss [M: 32 events appear on 2 or more channels; 8 have both]

- USS Thresher: 29 minutes of detail 3.1x; two 11-15 minute versions 0.6-0.8x.
- MV Sewol: two long parts (27 and 54 min) 2.1-2.3x; two short single films 0.5-0.7x.
- Halifax explosion: 20 min 2.1x; 58 min under a title without the name 0.13x.
- Surfside: "Destined to Fail..." 2.9x; "What We Know So Far" 0.5x; a 57-minute "tragic death of 98 residents" 0.45x.
- Fukushima: 2.4x on two channels, 0.5x on a third.
The topic is not the verdict. Depth on a story the channel's viewers came for helps; a news update ages [O].

## 3. Did we test our own conclusions? [M]

| Who guessed, on films it had not used | Ordered the hit above the miss | Coin |
|---|---|---|
| Rules learnt on 11 channels, tried on the 12th (8,286 pairs) | 61 % (new channels: 43-67 %) | 50 % |
| Rules learnt before April 2026, tried on later uploads (610 pairs) | 60 % | 50 % |
| "Longer wins" alone (572 videos; 95 % range 58-68 %) | 63 % | 50 % |
| Superlative alone (range 51-57 %) | 54 % | 50 % |
| House `scoreTitle` (range 43-52 %) | 48 % | 50 % |
| The channel's own earlier results on the same subject | 47 % | 50 % |
| An AI reading two titles of one channel and choosing (42 unseen pairs) | 45 % | 50 % |

**Read this plainly:** rules help a little. Nobody, human or machine, should say a title or topic "will hit". The way to learn more is to
publish, read our own click rate and retention, and let YouTube's A/B test choose.

## 4. Why people watch [S for the theory, O for the link to us]

- **Morbid curiosity** is a real, measurable wish to learn about danger; people higher in it choose threat-centred stories. Imagining a
  threat is a cheap way to learn about it [S: Scrivner, https://knowledge.uchicago.edu/record/3996/files/Scrivner_uchicago_0330D_16335.pdf].
- **Information gap:** curiosity grips when a person sees a specific gap between what they know and what they want to know
  [S: Golman and Loewenstein, https://www.cmu.edu/dietrich/sds/docs/golman/Information%20Gaps--Golman%20and%20Loewenstein.pdf].
- For us [O]: the viewer knows **that** it broke and wants **how it could**. So: a known result, one named gap, people who could have
  stopped it, and the gap closed late. Nothing here tests this on disaster viewers; no study of them was found.

### What viewers write [M: 100 most relevant comments under 10 Deepwater films and 10 other hits, 1,792 in all, 1 Jan 2027]
- Deepwater: blame (preventable, greed, nobody punished) is the largest subject: 14 % of comments, 26 % of likes. Rough keyword counts.
- Both groups: about 1 in 8 speak of their own tie (worked there, lived there, family). Experts and relatives read these films.
- The most liked lines under other hits are people (a man who gave his life, families, closure) and jokes on the film's own subject.
- Complaints that drew likes: AI narrator voice, recycled photos, flicker or scratch effects, no maps, wrong facts. Few in number (1-2 %).
- Top comments only, sorted by YouTube; silent viewers and deleted comments are not seen.

## 5. How YouTube spreads a film (its own words) [S]

1. It does not push a film to subscribers; it "finds videos for your audience when they visit YouTube"
   (https://support.google.com/youtube/answer/141805).
2. It looks at how the film does when offered: clicked or ignored, average view duration and percentage viewed, likes and after-watch
   surveys (https://support.google.com/youtube/answer/11914225). "Only videos that you rate highly with four or five stars are counted
   as valued watchtime" (https://blog.youtube/inside-youtube/on-youtubes-recommendation-system/). For long films total watch time weighs
   more than the percentage (answer/141805).
3. If viewers answer well, it is offered to more people like them. What limits it: other videos doing better, a topic with narrow or
   passing interest, content not suitable for a broad audience (answers 16559651, 7628154).
4. One weak video does not penalise a channel; viewers who keep ignoring a channel's films are shown fewer of them (answer/16559651).
5. Publish time "is not known to impact a video's long-term performance"; growth is "not correlated with time between uploads"
   (answer/141805). New channels need a library before viewers go deeper (answer/16559651).

No YouTube page we opened describes a first "test group" of a set size. Vendor blogs that give one are not used.

## 6. The learning curve [M: 6 channels, first films in date order]

| Channel | First 10, median | First film far above the start | What changed there |
|---|---|---|---|
| Fascinating Horror | 1.3 M | upload 2 (5.8 M) | nothing: one format from the start |
| Sky Ruins | 1.1 k | upload 3 (199 k) | a human-danger story; the channel's median did **not** rise |
| CIVILDETECTIVE | 10 k | upload 4 (178 k), after 14 months and 3 unseen films | turned to an event in the news that week, and stayed with news |
| Plainly Difficult | 200 k | upload 5 (821 k), 15 months in; biggest at 18 | same series name and format; a stronger story |
| Disasters Uncovered | 18 k | upload 7 (193 k) | same format; median rose 2.6x over the next hundred |
| Brick Immortar | 682 k | upload 14 (3.0 M) | length: first ten 17 min, the next twenty 39 min |

Hard Hat Industries: machine showcases at first; its biggest films (60-300 k) tell one named failure with its cost [M].
**Lesson [O]:** a channel does not climb step by step. A first big film came within 2-14 uploads here, often without any change; most
films after it are ordinary again. Give a format 10 films before judging it, and change one thing at a time.

## 7. Publishing and the first week

- Day and hour: no difference found (section 2) and YouTube says the same. Choose the hour we can check the upload in.
- Length: 20-35 minutes when the story fills it.
- A new channel with one weak old video: leave it; publish the next (section 5, point 4).
- Read numbers only from 500-1,000 impressions and 100 views. Half of all videos sit between 2 % and 10 % click rate; new and small ones
  swing wider (answer/7628154). "Avoid checking your click-through-rate immediately after uploading."

| Pattern (after 24 h and again at 7 days) | Meaning | Do [O] |
|---|---|---|
| few impressions, click rate and watching fine | not yet offered widely | nothing; next film; check the exact event name is in title and description |
| impressions, few clicks | the promise is not wanted | one new thumbnail and title, once |
| clicks, early leaving | the opening or the promise is wrong | keep the upload; fix the next film's first minute |

## 8. What our films must therefore do

1. Pick stories with a deep, documented record, and make them 20-35 minutes without padding [M for length].
2. Put the exact name of the structure or event in the title; use a superlative only when true [M weak; S for search].
3. Do not spend effort on title formulas, upload day or hour [M]. Use YouTube's A/B test for titles and thumbnails.
4. Keep the house rules for truth and the first minute; this study did not test openings.
5. After five films, replace these borrowed numbers with our own click rate and retention [O].
6. Run this again each quarter, and for a new niche by writing a new `data/*-niche.json` (channels, features, subjects).

## 9. Openings: 6 hits against 6 misses, same channels [M: 12 films, first 75 s, 1 Jan 2027]

Gemini listened to each opening once (`data/openings-hits-misses.json`; four channels; hit and miss as in section 1).
Counts of "what is said" are our reading of the words.

| In the first 60 seconds | Hits (6) | Misses (6) |
|---|---|---|
| the bad event told or announced | 5 | 5 |
| a person in the first two sentences | 2 | 2 |
| opens on a date | 5 | 3 |
| a question put in words | 0 | 3 |
| picture cuts in the first 30 s, median | 3 | 3 |
| words spoken, median | 155 | 142 |
| music heard by 5 s | 5 | 2 |
| "cold open on the climax" (the model's flag) | 5 | 2 |

**No difference that holds.** The two wide gaps (question 0 against 3, music 5 against 2) would come by chance about 1 time in 4 or 5
with films this few, and the model's cold-open flag is unreliable (it marked an opening about track layout). So no opening rule is
added or dropped. What hit openings share, misses of the same channel share too. Gemini's timings are estimates; 12 films is small.

## 10. New channels that grew fast with few videos [M: public YouTube data, 1 Jan 2027]

Ten searches (last 12 months) gave 140 channels; kept: first upload after June 2025, 40 long films or fewer, one of 100 k views or
more, English, engineering disaster or close: **8** (Beyond Sky, Behind the Story, The Hydraulic Record, Mr. Creakwell, QuakeScope,
Margin of Safety, Statikos, Mentour's Black Box; the last is a spin-off of a large channel, so its start is not a cold start).

| The first film of 100 k or more | Count |
|---|---|
| it was the channel's 1st or 2nd long upload | 7 of 8 (the other: 8th) |
| a named place, structure or machine many already know, or in that month's news [our judgement] | 8 of 8 |
| length | 9, 11, 12, 13, 17, 23, 40, 45 min: no common length |
| title built on "How" | 3 of 8: no common form |
| opening (7 measured): starts on a dated moment or a strange fact, no greeting | 7 of 7 (established misses often do too: not a difference) |

- **Thumbnails [M: 48, by eye]:** all 8 channels put large words on every thumbnail looked at, and **the strongest and the weakest films of a
  channel wear the same template** (8 of 8). The look of the template did not separate them; the subject and the words on it changed.
  Nothing here is a reason to change `THUMBNAIL-STYLE.md`.
- **One big film often does not lift the channel:** the median film of Behind the Story and Mr. Creakwell is under 500 views, Margin of
  Safety's about 15 k against a 186 k best.
- Limits: channels were picked because something worked (survivorship); search shows what YouTube chooses; nothing says why a film was offered.
