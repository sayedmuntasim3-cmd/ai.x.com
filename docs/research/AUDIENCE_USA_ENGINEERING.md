# Who watches English engineering-disaster documentaries in the USA (checked 23 Dec 2026)

The data is `engine/data/audience-profile.json` (claim, evidence, rule). This page is the short reading.
**measured** = counted by us · **published** = a public source · **opinion** = our judgement.
No view counts are promised. Extends `VIRAL_STUDY`, `TOP200_WHY`, `CRAFT_LEDGER`, `RETENTION_LONGFORM`, `ENGINEERING_MARKET_STUDY`; nothing there is redone.

## Where they watch
- **published**: TV has passed the phone as the main US screen for YouTube by watch time ([YouTube CEO, Feb 2025](https://blog.google/intl/en-mena/company-news/inside-google/from-the-youtube-ceo-our-big-bets-for-2025/)). YouTube was 15.8% of US TV viewing in Aug 2026 ([Nielsen via PPC Land](https://ppc.land/youtube-gains-record-15-8-of-us-tv-time-in-nielsens-august-gauge/)). All of YouTube, not this niche.

## Who
- **published** ([Nielsen, Feb 2025](https://www.nielsen.com/news-center/2025/youtube-achieves-best-monthly-performance-to-date-and-pulls-ahead-in-nielsens-february-media-distributor-gauge/)), YouTube on US TVs by age: 2-11 16.9%, 12-17 6.9%, 18-34 21.0%, 35-49 19.4%, 50-64 20.4%, 65+ 15.4%. 65+ grew 96% in two years. All of YouTube.
- **unknown**: age, gender, income or region of this niche's own viewers. No channel publishes them. A modelled third-party "85% male" figure was not used.

## Why they stay, why they leave
- **measured** (our watches of winners): long films (median 23 min of 30 fast risers), stake at 45 s, title paid at 9 s, first re-hook at 24.5 s; topic and packaging moved views more than gloss.
- **measured, weak** (596 Hacker News comments since 2021 found by channel and genre searches through the [public API](https://hn.algolia.com/api); 328 mention watching; a technical crowd; keyword match, samples read by hand): about six praise learning how and why it failed; a few praise calm, reasoned telling and diagrams; a few dislike clickbait thumbnails, one "sensational" delivery over a crash. Keyword hits for TV and phone: none, so the comments say nothing about the screen.
- **published**: attacks on mass-made AI documentaries with wrong facts ([404 Media](https://www.404media.co/ai-generated-boring-history-videos-are-flooding-youtube-and-drowning-out-real-history/)); YouTube does not monetise repetitive mass-produced uploads ([TechCrunch](https://techcrunch.com/2026/07/20/youtube-clarifies-policies-around-ai-slop-and-upsetting-videos/)).
- Not read: YouTube comments and Reddit (their rules refuse automated reading).

## Unproven
The TV/phone split for this niche; where other channels' viewers leave; how many listen in the background or to fall asleep; whether any rule below lifts our retention (no film of ours is published).

## What a film does with it (voiceover path)
| Where | Before | After |
|---|---|---|
| Viewer panel (`voice-crew.mjs`) | shared "US and UK" panel, incl. a teen and a business-story viewer | five US adults who watch this niche, mostly on a TV (ages from Nielsen; the five people are invented readers) |
| Script notes (`script-doctor.mjs` `audienceNotes`, agent `audience-audience-fit`) | none | why raised after 90 s, fewer than 3 cause sentences, clickbait words; advice only, the recording is never changed, nothing blocks |
| Upload kit (`upload-kit.md`) | no audience section | three TV / packaging rules |

Ten scripts in `docs/voices`, before: 0 audience notes (none existed). After:
Hyatt 0, Tacoma 2 (why first raised at 4:18; 2 cause sentences), St. Francis 1, Teton 0, Silver Bridge 0, I-35W 0, Surfside 0, Molasses 1 (why at 2:02), Oroville 0, Johnstown 1.
The cause reading is by wording, so it can miss a cause told in other words. The thresholds (90 s, 3 sentences) are **opinion**.
