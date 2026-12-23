# The first five films (23 Dec 2026)

**No view counts are promised.** **measured** = read from data · **judgement** = our choice.

## How it was measured
- Search: `GET /api/ideas?q=<subject> documentary&months=60` through the Worker on 23 Dec, up to 20 videos per subject. Raw rows: `data/first-five-search-2026-12-23.json`. Here **×** = the video's views ÷ that channel's average views (the radar's figure; high for tiny channels).
- Older set: `data/engineering-reference-videos.json` (2,734 videos, 38 channels). There **×med** = views ÷ channel median.
- A search shows winners, not failures. Some rows are film clips, other languages or AI-made. "Crowded" counts below are only what the search returned.
- Public-domain pictures: banked counts from `docs/voices/v2/README.md` (14 Dec). A count is not a rights check of each picture.

## Order

| # | Film | Script | Length | Demand (measured) | Crowding (measured) | Pictures |
|---|---|---|---|---|---|---|
| 1 | Old River Control 1973 | `docs/voices/v4/22-old-river-control-v4.txt` | 38 min | [1.2M, ×20](https://youtu.be/kj3FsWFTLxM) · [426k, ×14](https://youtu.be/q1vOmsnO1NA) · [439k, ×7](https://youtu.be/bUWAqOR2bx4) | 8 of 16 long results over 100k, but on "the Mississippi is changing"; none of those titles names the 1973 wall | not banked yet; US Army Corps material to be checked |
| 2 | Teton Dam | `v4/23-teton-dam-v4.txt` | 24 min | [1.16M, ×3.9](https://youtu.be/aRYq2kuHL2E) · [1.25M, ×0.5](https://youtu.be/J7ieKmP96Hc) (same video: ×med 0.6) | 2 over 1M, 4 over 100k | 400 banked (Bureau of Reclamation) |
| 3 | Johnstown Flood | `v4/24-johnstown-flood-v4.txt` | 23 min | [1.0M, ×2.2](https://youtu.be/Q_B3MaLgXUo) · [471k, ×0.9](https://youtu.be/XB2c7K-Xpc8) | 9 over 100k, 1 over 1M | 385 banked (1889 photographs) |
| 4 | St. Francis Dam | `v4/25-st-francis-dam-v4.txt` | 25 min | [675k, ×0.9](https://youtu.be/um4WQ1r3uIY) · [382k, ×1.3](https://youtu.be/NFV55w_i1zg) | 7 over 100k, none over 1M | 233 banked |
| 5 | Deepwater Horizon | `v4/26-deepwater-horizon-v4.txt` | 22 min | [906k, ×26](https://youtu.be/o3vfLo29qUs) · [251k, ×7.7](https://youtu.be/VfZlaa3VHaw) | many of the top results are clips of the feature film | 400 banked (Coast Guard, CSB) |

**Why this order (judgement).** 1 has the strongest recent demand, a script at full length and a film already being made. It asks "what if the structure had failed?"; 2 shows a structure that did fail, on its first filling. 3 takes the same kind of earth dam back to 1889 and asks who pays. 4 is one engineer who looked and said safe. 5 is a test that was read as safe, and takes the channel from water to the sea. Each end screen offers the next number.

**Real mystery and human stakes (judgement):** 1 mystery strong, deaths none in this story (the weakest point) · 2 why did the best builders' dam fail; 11 dead · 3 who was to blame; 2,209 dead · 4 how did the expert miss it; 431+ dead · 5 why was the test accepted; 11 dead.

**Not chosen (measured):** Surfside: demand is real ([1.8M, ×1.8](https://youtu.be/uod9IJ4-47s)) but 14 long results and much of the footage is news (rights). Hyatt: 3 over 1M, many new uploads, only 46 pictures banked. Oroville: Practical Engineering holds it ([5.4M, ×med 2.7](https://youtu.be/jxNM4DGBRMU)); recent others are lower. Silver Bridge, I-35W: few long results. Molasses: one food channel has the hit; history results sit near ×0.1. Tacoma: nothing over 121k in this search.

## Titles and thumbnails
Titles are ours; check each against the finished film. Thumbnails follow `THUMBNAIL-STYLE.md`: one true photograph of this event, 2-4 huge words that claim something the film says, no accusing words over real people.

| # | Three titles | Thumbnail idea |
|---|---|---|
| 1 | The 1973 Flood That Nearly Moved the Mississippi · Why the Mississippi Wants to Leave New Orleans · The Wall That Fell Into the Mississippi | the Low Sill gates with white water; **150 FEET LEFT** |
| 2 | The Dam That Failed the First Time It Was Filled · Why America's Dam Experts Could Not Save Teton · Teton Dam: The Morning the Ground Gave Way | the breach with the reservoir pouring through; **FAILED FIRST FILLING** |
| 3 | The Rich Men's Lake That Drowned Johnstown · Why Almost No One Paid for the Johnstown Flood · The Dam Behind 2,209 Deaths in Johnstown | the wreckage at the Stone Bridge; **2,209 DEAD** |
| 4 | He Called the Dam Safe. It Failed That Night. · Why William Mulholland's Dam Collapsed · The Leak Los Angeles Did Not Fear | the lone standing block of the dam; **DECLARED SAFE** |
| 5 | Deepwater Horizon: The Test They Explained Away · The Warning Before the Deepwater Horizon Blowout · Why Deepwater Horizon's Last Defence Failed | the burning rig (Coast Guard); **THE TEST WARNED** |

## The scripts, read against the audience profile
New files in `docs/voices/v4/`; originals untouched. Every original paragraph is kept and lines were added; one number was corrected (St. Francis height).
- **Open question:** before, gaps of up to 12 minutes (Old River), 5-8 minutes (Johnstown, St. Francis, Deepwater). After, none over 4.5 minutes (measured by `readLines` question marks).
- **Old River:** the why is now asked in the first minute (before: first raised after 1:30).
- **Length:** only film 1 is 30-40 minutes. Films 2-5 are **22-25 minutes**. Reaching 30 needs about 1,200 more sourced words each; we did not find enough in the sources we could open, and did not pad.
- **First 30 seconds:** all five open on the failure or the stake (judgement). Johnstown's first lines do not name the town until the third paragraph.
- **Script doctor scores (its own measure, not a view forecast):** 6.5 to 7.7.

## Facts added and their sources
| Added | Source opened 23 Dec |
|---|---|
| Teton: over 200 canyon landslides | [usbr.gov](https://www.usbr.gov/pn/snakeriver/dams/uppersnake/teton/) |
| Johnstown: Rev. David Beale and the record of the dead | [nps.gov](https://www.nps.gov/jofl/learn/historyculture/testimonials-long-time-residents.htm) |
| St. Francis: Louise Gipe, officers Edwards and Baker, the Edison camp and Ed Locke | [waterandpower.org](https://waterandpower.org/museum/St.%20Francis%20Dam%20Disaster.html), a museum essay: **one secondary source** |
| St. Francis: height corrected from 185 to 205 feet (185 was the figure before it was raised) | [damfailures.org](https://damfailures.org/case-study/st-francis-dam-california-1928/) |
| Deepwater: the plea and settlement sums | [epa.gov](https://www.epa.gov/enforcement/deepwater-horizon-bp-gulf-mexico-oil-spill) |
| Old River | only questions added; no new fact |

**Still unverified:** the older sentences in these scripts. The earlier machine check matched only part of them (Johnstown 20 of 37, Teton 32 of 61, St. Francis 25 of 38, Deepwater 14 of 28; see `docs/voices/v2-doctor/*.notes.md`). Old River's open points are in `docs/voices/v3/21-old-river-control.notes.md`. Read these before recording.
