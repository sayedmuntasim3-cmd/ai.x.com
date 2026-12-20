# Winning edges: where we can beat the niche's top channels (20 Dec 2026)

Owner's ask (20 Dec): be different from the channels that already win, but only in ways that make a film *more* likely
to spread than theirs; take what movie-level edits do and use what fits a long documentary.

Labels: **[measured]** = counted by this platform (file named); **[fact]** = a public source, linked; **[estimate]** =
my judgement from the evidence; **[opinion]** = taste. No view number is promised anywhere in this file.

## What was read first (not redone)
- `YOUTUBE_WATCH_MEASURED.md` (Gemini watched 46 winning films + the first 75 s of 48), `YOUTUBE_VISUAL_MIX.md`
  (8 disaster films, share of each kind of picture), `ENGINEERING_MARKET_STUDY.md` (29 channels), `TOP200_WHY.md`
  (200 fastest risers, every thumbnail looked at), `RETENTION_LONGFORM.md`, `CLIPS-STUDY.md`, `VIRAL_STUDY.md`.
- `engine/src/viral-patterns.mjs` (what the winners do, per dimension, plus the kutly.io RIVAL lines). This file adds
  the other half: **what the winners leave undone**, as `EDGES` in the same module.

## The one fact that changes the plan
**[fact]** YouTube refuses to pay channels with "too much" repetitive or template-based content that is "easy to
mass-produce with AI, CGI, or templates, with little variation between uploads"; clarified 16 Jul 2026 for every
Partner Program member. YouTube's trust and safety chief said AI is fine, the problem is videos that are "very generic
and don't really have a narrative arc" ([TechCrunch, 20 Jul 2026](https://techcrunch.com/2026/07/20/youtube-clarifies-policies-around-ai-slop-and-upsetting-videos/)).
**[fact]** Historians and specialists publicly attack AI-made history and disaster videos for wrong facts, wrong
pictures and unlicensed footage ([404 Media](https://www.404media.co/ai-generated-boring-history-videos-are-flooding-youtube-and-drowning-out-real-history/),
[Stormtrack chasers on an El Reno video](https://stormtrack.org/threads/grossly-inaccurate-el-reno-youtube-video-likely-with-stolen-footage.33404/)).
**[estimate]** Our films are made by machines, so the fastest way to lose is to look like the flood; the fastest way to
win is to be visibly the opposite: checked, sourced, varied, built around a cause. Edges 1 and 2 come first for that reason.

## Also true, and it cuts against "movie gloss"
**[measured, ENGINEERING_MARKET_STUDY finding 9]** On disaster channels, production gloss did not separate a channel's
winners from its losers; plain CGI illustration channels range 0.25x to 5.2x of their own median. Topic, stake and
packaging moved views more. **[estimate]** Gloss is worth building only where it *shows the story* (the mechanism, the
place, the moment); gloss for its own sake costs render time and buys little.

## Ranked edges
Rank = how likely it moves views × how strong the evidence is × how much the winners neglect it.

| # | Edge | What winners do now | Evidence | Part | How to build |
|---|---|---|---|---|---|
| 1 | **Proof on screen**: every key claim shows its source (the official report page zoomed, the line highlighted, date and body named); footage makers credited on screen | Rarely shown; most say "investigators found" | [fact] YouTube policy and specialist backlash above; [measured] archive is only 8% of winners' footage | pictures, script, safety | Script marks each hard claim with its source; picture engine fetches the report page (NTSB, inquiry PDFs on archive.org/gov) and renders a document shot with a highlight box; credit lower-third on borrowed footage |
| 2 | **Different every time** (anti-template): no two films share opening shot type, music bed, title formula and thumbnail layout | Channels repeat one look on purpose (fine for humans, a demonetisation risk for us) | [fact] "repetitive or template-based" is not monetised | packaging, quality loop | A sameness check against our last 10 films (opening kind, music id, title formula, thumbnail layout, palette); block a film that repeats 3 of 5 |
| 3 | **Show the mechanism**: an animated cut-away of exactly how it failed, replayed at the cause reveal | Diagrams/3D median 4%, maps 4% of running time in disaster films | [measured] YOUTUBE_VISUAL_MIX (8 films); [measured] winners' last reveal sits at 71% of length | animation (BOSS 10), script | One "failure replay" per film at the cause reveal, slowed, with the failing part lit red; reuse the same model earlier as a teaser |
| 4 | **Then and now, in colour**: archive restored and colour-graded, cut to the same place today (satellite or ground) | Colourised archive 0%, black-and-white archive 1% | [measured] YOUTUBE_VISUAL_MIX; owner's own reaction to a vivid Japan disaster video (anecdote) | pictures | Colourise/restore step on archive stills (labelled "colourised"), match-cut to a present-day picture of the same spot; AI disclosure on upload |
| 5 | **Open on the climax with sound**: the first 5 s are the failure itself, held on real sound, then silence, then the title | Only 31% of winners open on their climax; first sound effect in only 52% | [measured] hook anatomy, 48 films; the 5 best hooks all open on the climax | script/hook, sound | Hook planner always tries a climax cold open first; falls back only when no climax picture exists |
| 6 | **A clock that never stops**: an on-screen countdown to the failure ("47 minutes before the dam broke") that returns every chapter | Mostly told in words; accident-investigation videos use timelines | [measured] accident investigation is the largest rise pattern (45 of 200, ~38 min); [estimate] a visible clock is an open loop for the whole film | animation, retention | A "T-minus" card style; script tags times; the planner places it at each chapter turn |
| 7 | **Name the people early, close on them**: a named person and the human cost by 15 s, and where they are now at the end | First stake at 43.5 s median | [measured] stake median; [measured] market study finding 7: hard numbers and named human cost recur in the top rows | script | scriptBrief: stake by 15 s; ending beat "what happened to them" |
| 8 | **Bring it to today**: "is it still happening?" (the same flaw in a structure the viewer lives with now) | Most stop at the inquiry | [measured] TOP200: hidden-system, contrarian "it is broken" and mystery angles rise 3x their channel median; "billion-dollar project" lowest (1.3x) | script, title | Last act and one title option tie the cause to a present structure, with a source |
| 9 | **Movie-edit accents, not movie-edit pace**: 3 short trailer-style bursts per film (cold open, midpoint turn, the failure itself) with speed ramps, match cuts, J-cuts, sub-bass hit and a held silence before the reveal | Long films cut every 4.5 s; reels cut every 0.5-1 s | [measured] shot median 4.5 s; [measured, our film] sound floor + hits moved retention 7 -> 7.5; [opinion] reel pace for 20 min tires a viewer | motion, sound | Edit director marks 3 "burst" windows; outside them keep the 4-6 s rhythm; sound kit adds a 0.6-1.0 s drop-out before each reveal |
| 10 | **Globe to the exact place** on every new place name | Static maps; maps/globe 4% | [measured] YOUTUBE_VISUAL_MIX; GEOMAP fly-in exists in `render/graphics/geomap-fly` | pictures, animation | Use the existing fly-in on the first mention of each place; no second build |
| 11 | **Thumbnail: before/after of the same place + one number** | 1-4 words, real damage; logos and blame words do worse | [measured] TOP200 (142 of 200 few words); Real Engineering "DAY 1 vs DAY 4,745" 2.18x of its median | thumbnail | Add a split-frame layout (then/now, intact/failed) to the variants |
| 12 | **Right words for experts**: terms pronounced and used correctly | Specialists mock wrong terms | [fact] gCaptain forum on a ship-disaster channel ("stumbles with nautical terminology") | voice, script | Glossary check per niche (marine, aviation, civil) before the voice; pronunciation list for the narrator |

## What was not seen (honest gaps)
- No YouTube comments were read in bulk: the platform's Worker has no comment route (`/api/videos` is metadata only).
  The complaint evidence above is from forums and press, a small sample. Adding a comment reader to the YouTube agent
  would turn edges 1 and 12 from [fact, anecdotal] into [measured].
- Movie-edit reels were not measured frame by frame; edge 9 rests on editing craft and our own one-film test.
- None of these edges has been A/B tested on a published film yet. The craft ledger (`addAudience`) will show it once
  films are out.
