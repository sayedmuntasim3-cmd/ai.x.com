# Work log (both teams: BOSS 9 and BOSS 10)

One line per piece of work: date, team, branch/PR, what, proof. Newest first.

2 Jan 2027 · Job 02 second pass · claude/job02-pictures-second-pass · banks grown, picture lines 318 -> 458, drawings for the ten v7 scripts, second look on new pairs; covered sentences 40 -> 52 % (replay estimate; 3 films at 60 %+); gSize deep/high fix · details docs/missions/next/STATE-02.md

2 Jan 2027 · Job 01 story and opening · claude/job01-story-v5 (#986) and claude/job01-story-v6 · v7 of ten scripts (all but Deepwater), 20 to 24 min, stake and question inside 20 s, drawings carried over (check-visuals: 0 refused), fact tables for the five v6 stories, criticism in docs/missions/next/story/. Proof: script-check safety 10/10 on all ten. Not spoken or rendered.

2 Jan 2027 · Job 4 · claude/job4-exam-result · Picture exam result table (open 4 variants + blind base/lines, each pair counted once from CI shard logs): docs/missions/pictures10/EXAM-RESULT.md. Blind base lets 64/181 wrong through, lines throws 8/19 right away; cartoons worst.

2 Jan 2027 · Picture Boss 12 · claude/pictures-boss12 (#962, #966) · General pictures stand by a scene word and say so on screen; Buffalo Creek (456) and Old River (1041) banks restored after an old-code rebuild; DVIDS refuses the stored key (new key needed); bank builds now print SOURCES BROKEN.

2 Jan 2027 · Picture Boss 12 · claude/pictures-boss12 · 56 clips of people at work in general-footage (Pixabay; never under a name, a quote or the dead). The -6 line rule is closed: on saved Deepwater 7 better, 9 same, 4 worse, with new wrong ones.

2 Jan 2027 · Picture Boss 12 · claude/pictures-boss12 · "First question yes AND lines sum >= -6" tried and refused: blind kept 17/17 right but removed 17/59 same-story-wrong-line (29 %, under the third fixed beforehand), so the film is unchanged. A merge to main no longer starts the ten-machine exam.

2 Jan 2027 · Dam shots worker · claude/three-d-library · ChatGPT's 3D dam shots 1-4 rendered once (run 53254355358, 30 fps, 1920x1080) and playable in any story where the cause is internal erosion, from the visuals file; Teton names four by replay. Not yet seen in a finished film.

2 Jan 2027 · Picture Boss 10 · claude/pictures-boss10 (#913, #923, #928, #930) · No picture from a later time than its line, also in the plan and render jobs; last look judges every picture and time grows with the film; general footage offered to the new cards. Proof: replay counts and segment 53194788324 in docs/missions/pictures10/story-time.md; the fixes after that run are not yet seen in a rendered film.

1 Jan 2027 · Drawings worker · claude/any-story-drawings · General drawings chosen by what a sentence says happens (29 kinds); by replay the drawn share goes 9.1 to 18.4 % on developed and 7.7 to 14.0 % on held-out stories; stills looked at, no film run yet


1 Jan 2027 · Boss (lead) · claude/round-jan1 · My own bug: since b0f93204 a name used before it existed stopped the whole picture ranking, silently ("the plan's picks stay"). Test films 53096631216, 53096633338, 53096661503, 53097949687 and 53124781061 were made without it, so their pictures, variety (Skyway 83 % -> 33 % distinct) and retention say nothing about the ranking. Fixed; `scripts/name-check.mjs` (in `npm run typecheck`) now fails on such a name anywhere in the film's code; it also found the "pier" drawing, which could never be drawn.
1 Jan 2027 · Picture Boss 6 · claude/picture-supply · A film's own 9-minute harvest asked 2 to 4 of about 23 sources and left the rest "not asked" (Skyway 53096661503, Buffalo Creek 53099089402). A short harvest now asks them all at once (loc.gov's two stay in turn); a branch film builds a thin story's bank in full, like main's; the owner's AI illustrations no longer count as the story's pictures (Hyatt: 400 in the index, 53 real). Same harvest run locally, before → after: Skyway 242 → 249, Buffalo Creek 22 → 40; the gain is small because free archives hold little of either (much of Buffalo's is coal towns elsewhere). After #846.
1 Jan 2027 · Drive library thread (P3v8) · claude/library-truth · Wrong library pictures. Facts: #845's bigger eyes (1,714 files re-described) did not fix it; 15 films of 1 Jan showed 13 library shots, among them the Golden Gate Bridge under a Sunshine Skyway "cantilever" line (twice) and a football stadium under an Apollo 11 guidance-computer line; one storm clip was held over 9 shots / 45 s (run 53134460150, a render hold, not this code). Blind judge (a subagent that did not build it), 54 different picture+line pairs from 24 replayed films: 17 wrong, 12 weak, 25 right; of the 14 pairs films really showed, 6 wrong. Built: every library pick must also pass the picture judge (Gemma 4 E4B, the last look's): "shows what is said" >= 0.8, "misleads" <= 0.2, and the kind of structure named (gravity dam, cantilever bridge, from the line or the sentence before) >= 0.9; no judge, no library picture. Descriptions naming another story's real place (224 files) and a spillway or weir under a line that is not about letting water out are refused. Same 54 pairs after the check: 7 kept, 6 right, 1 wrong, then KIND_SURE 0.9 drops that one (in-sample). Films' own path on 8 films: judge up in ~30 s, 6 pictures kept. NOT proven: the bar (<=1 wrong in 20 over >=20 held-out pairs); after the check the library gives about 1 picture per 2 films, so 20 held-out pairs need ~40 new stories. Tools: docs/missions/pictures10/tools/library-truth.mjs, .github/workflows/library-truth.yml (results on claude/library-proof-out truth/).

1 Jan 2027 · lane T · claude/lane-t-kinds · Thumbnails in three kinds (a photograph with a line, a labelled drawing, a photograph with no word) for any story; drawn two-gauge window; Deepwater's three for 4 Jan in docs/research/thumbnails/launch-1jan/. Six saved films redrawn (docs/missions/lane-t-sheet-kinds.jpg). My own pairs at 168x94 against niche hits: 8 of 18 (before 6-7 of 17): about the same, not equal to the hits. No film job run yet.
1 Jan 2027 · Picture worker · claude/pictures-supply-count · By replay of films 53097949687, 53096633338, 53096631216 and by eye: 95 sentences, 37 right on screen, 58 not; 22 of the 58 already have a right picture in the film's bank, the wider sources (#858, #861, #864) add none, 36 must be drawn (docs/missions/pictures10/supply-replay-jan1.md). The loss is in the choosing; two tries (other weights, our own brain picking by captions) did not help and neither is in the code.

1 Jan 2027 · Picture Boss 6 · claude/no-cartoons (on #864) · Deepwater v5b lines 1-60 read by eye against the saved bank: 5 have a fitting picture on screen, 9 have one that is not on screen, 46 need a drawing or card. With #864 in, no single gate loses the 9: they pass and lose in the choosing, except line 43 (under the relevance floor). One general cause fixed: a political cartoon (said so only in its categories) is no longer offered; it was on screen in the owner's film. Per-line list sent to Picture Boss 5. Tests: 3364 pass, the 3 that fail also fail on the base.

1 Jan 2027 · Picture Boss 6 · claude/bank-floor · Buffalo Creek (run 53099089402): lines with an own picture that fits stayed empty. Largest cause: all pictures of one report share an address and differ only after "#page=", which the identity check cut off, so 19 report pictures counted as ONE picture (repeat rules, frame judge, critic). Second: a still under 1600 px was refused, bank pages are 1597-1599 (11 of 26). Third: report photos of the dam refused as "Arabian desert". Bank-only replay: 5 of 57 shots with a picture -> 19, all different. The soft-picture measure was checked against really soft pictures and NOT changed (docs/missions/pictures10/soft-measure.md on claude/borrowed-place). Tests: 3362 pass, the 3 that fail also fail on the base.

1 Jan 2027 · Boss (lead) · claude/round-jan1 · My own bug: since b0f93204 a name used before it existed stopped the whole picture ranking, silently ("the plan's picks stay"). Test films 53096631216, 53096633338, 53096661503, 53097949687 and 53124781061 were made without it, so their pictures, variety (Skyway 83 % -> 33 % distinct) and retention say nothing about the ranking. Fixed; `scripts/name-check.mjs` (in `npm run typecheck`) now fails on such a name anywhere in the film's code; it also found the "pier" drawing, which could never be drawn.
1 Jan 2027 · Picture Boss 6 · claude/picture-supply · A film's own 9-minute harvest asked 2 to 4 of about 23 sources and left the rest "not asked" (Skyway 53096661503, Buffalo Creek 53099089402). A short harvest now asks them all at once (loc.gov's two stay in turn); a branch film builds a thin story's bank in full, like main's; the owner's AI illustrations no longer count as the story's pictures (Hyatt: 400 in the index, 53 real). Same harvest run locally, before → after: Skyway 242 → 249, Buffalo Creek 22 → 40; the gain is small because free archives hold little of either (much of Buffalo's is coal towns elsewhere). After #846.
1 Jan 2027 · Picture Boss 6 · claude/borrowed-place · A picture of the same kind of thing from another place (a museum coal town in Buffalo Creek's bank) now stands only under words about such things in general, never as the story's own (`offeredTo`, with a test). Buffalo Creek line by line (run 53099089402, 64 sentences, by eye): fitting picture on screen 14, exists and not chosen 22, must be drawn 28 (docs/missions/pictures10/must-draw-buffalo.md). Soft-picture rule, old and proposed, in soft-measure.md; code unchanged. After #846.
1 Jan 2027 · lane T · claude/lane-t-world-class · Thumbnails: only the event's own pictures (namesakes and linen postcards out), the failed part's own photograph from the bank, a full-frame look beside the dark-left one, report labels off full frames, three different pictures where the bank has them, three new drawn cause windows. Six films redrawn from saved banks; blind-ish pairs against the niche's hits: 6 of 17 won in the final draw, so not yet equal. Sheet and what is weak: docs/missions/lane-t-state.md. No film job run yet.

1 Jan 2027 · Boss (lead) · claude/round-jan1 · My own bug: since b0f93204 a name used before it existed stopped the whole picture ranking, silently ("the plan's picks stay"). Test films 53096631216, 53096633338, 53096661503, 53097949687 and 53124781061 were made without it, so their pictures, variety (Skyway 83 % -> 33 % distinct) and retention say nothing about the ranking and are NOT VALID as pictures readings (their animation readings stand). Fixed; a stop now writes `rank-failed.json`, prints an error, scores pictures 0 as "NOT RANKED" and holds the film, and `rerank-run.test.mjs` runs the whole pass on a small saved case; `scripts/name-check.mjs` (in `npm run typecheck`) now fails on such a name anywhere in the film's code; it also found the "pier" drawing, which could never be drawn.

1 Jan 2027 · Boss (lead) · Old unmerged work read against main (changed code lines and exports, by text, so reworked lines read as absent; nothing deleted, nothing closed) · Code already in main: claude/cinema-deepwater, claude/hyatt-fix, claude/zoey-voice, codex/hyatt-783-verification, and #768. claude/voice-niche-bakeoff: research results and test workflows only; the voices were chosen from it. #723 and #782 still hold animation code main does not have, for ChatGPT to judge and not for anyone else to build: #723 `render/three-d/{anchor,rigid-lift,elastic-sway,three-wing}-audit.py` and `render/graphics/gauge-reading.mjs`; #782 `local/drawing-evidence.mjs` (blind review pairs), `continueBeatMoments` (overlay motion across still cuts), `operationCues` and `verifyDiagramMotion`. #836 is ChatGPT's to test.

1 Jan 2027 · Boss (lead) · claude/round-jan1 · Joined #847 to #853. The pass against returns within 60 s (#851) took any free bank picture when none was for the line: what it puts on is now judged, and where it does not belong the picture that stood there comes back. Tests only; a film reads it next.

1 Jan 2027 · Boss (lead) · claude/round-jan1 · First films of the joined round, still on the old finish judge: Surfside @4-8 (53094017268) 8.1, animation 5.6 (was 3.5), pictures 4.8; Hyatt @0-4 (53094018907) 8.4, animation 6.4, retention 9.7, pictures "0.9", which was a fault of the count: 14 pictures changed after the look had no verdict, so the planner's guess stood in. They are now judged in their final place (`judgeTheRest`). Old Deepwater film (53017194281) scored again with the new judges: 21 of 60 frames belong, 3.3 (4.7 on the old scale), its true "before". A bar's name is no longer cut inside a word. Open: some segments of a film are flagged full range and others not (Hyatt from 127 s), to be made one.

1 Jan 2027 · Boss (lead) · #836 own-brain drawings, read and left out · Its two film pairs say it draws nothing more: Surfside @4-8 2 % drawing time against main 2 % (7.4 against 7.5), @12-16 6 % against 6 % (8.0 both). Kept as a branch; #840's studies are the way (18 to 38 % in its replay).

1 Jan 2027 · Boss (lead) · claude/round-jan1 · The picture judges. (1) The last look asked its judges without the story's name (beats.json has no topic), a title alone could pass a picture, and the finished film's score came from eyes that told right from wrong 0.52 of the time on 56 pictures labelled by eye (0.5 is a coin) plus two leftover numbers. Now both judges see every picture with the whole name, line and record: 0.87 on the same 56 (two films, one labeller; not yet on others). (2) What was built again is not the thing that fell (`engine/src/replaced-thing.mjs`): Skyway run 53086509661 scored 8.1 while 27 of its 54 pictures were the bridge of 1987 or later, in a story of 1980. Replay and tests only; films running. Also joined: lane A scenes, #840, lane U, lane B.
1 Jan 2027, retention (branch `claude/loop-reader-own`). Questions no brain could read now read "not measured" instead of 0, and the film is not Ready on them. Our own small brain as reader agreed with the outside one on about 60 % of 82 cases (bar 90 %): not wired in. Tests only, no film. Handover: docs/missions/retention/HANDOVER.md.
1 Jan 2027, retention and hook (`claude/moment-films`). Old hook work read: #697 (`codex/longform-hook-evidence-continuation-24dec`). Taken: talk, orbit views and clean-up no longer take a film slot from the event's own footage (Deepwater bank: the press briefing is out, the burning rig is in; not run on a film). Already in main: teaser fixes, rejected pictures not counted. Not taken: its rights filter (leaves Teton with no film), rescue-first ranking (puts a food queue above the dam's ruins).

1 Jan 2027 · Master Boss · claude/chatgpt-jobs · `docs/missions/chatgpt/JOB-1` to `JOB-7`: seven large jobs for ChatGPT, pictures and animation, in order. Notes only.

1 Jan 2027, retention and hook (branch `claude/retention-hook`). Measured on saved runs, no new film. (1) Film 087 (run 53097949687) opened on the burning rig, then the last look took it off a line about a soda bottle, so no event stood in the opening (hook 6). An opening moment is now `planned`, which the last look leaves. Replay: cold-open check fails to passes. (2) Retention's open-question signal was 0 on films made with our own brain only: the answer reader runs only with the outside free brain. Replayed with it: Skyway 5.4 to 7.6, Buffalo Creek 8 to 10, Surfside 7 to 7.3. Nothing changed for (2).
1 Jan 2027 · Master Boss · claude/owner-orders-jan1 · `docs/missions/OWNER-ORDERS.md`: every order of the owner with who does it and its state, and a check of all branches since 24 Dec for work that never reached main. Notes only.

1 Jan 2027 · Picture Boss 4 · claude/films-fast · My films' first visit: the list read all 130 records from R2 on every ask (5 s). Films at rest come from one kept file now (`worker/voice-index.mjs`); every save and delete leaves a mark, so a change shows at once. The page smoke check passes whole again. Proof of #843: the owner's 53-minute Apollo film stopped on the old code at 05:14 UTC and passed the pictures step on the new one (run 53093896468).

1 Jan 2027 · Master Boss · claude/animation-job-chatgpt · Animation belongs to ChatGPT alone, stages 1 to 5 (the owner's decision). Order of work, measured start and bars: `docs/missions/animation10/JOB-2027-01-01.md`; it includes the test that decides #836. Notes only, no code.

1 Jan 2027 · Picture Boss 6 · claude/bank-pool-tighten · Measured what #848 does on screen (real rerank and CLIP on the saved Deepwater shots, bank only, no stock): distinct 323 -> 370 of 424 but protest pictures 21 -> 37, mostly as near choices. A bank still no search asked for is now never offered under a line a days-after picture is off (`offItsLine`): protests back to 21, distinct 356, second uses 95 -> 64. Blind, by the author, 36 changed still shots: 7 better, 5 worse, 24 same.
1 Jan 2027 · Picture Boss 6 · claude/shot-length · A still over 4 s was cut into two framings of the same picture, which counts as the same picture twice (55 of 78 pacing splits on the saved Deepwater timeline). The limit is now 5.5 s (upper quartile of the 53 winners; longest still stays within 6 s). Replay of the saved timeline through paceVideo: 544 -> 502 shots. Hook, tension and normal ceilings unchanged. Not yet measured on a new film.
1 Jan 2027 · Picture Boss 6 · claude/bank-whole-pool · Deepwater run 53017194281 showed 281 pictures over 396 picture shots (143 repeats) while 424 real photos of its bank were never on screen: a search names only 24 of a bank and the cap keeps 40 a shot. Every still of the film's bank is now offered to every line, through the same gates (rerank.mjs, `BANK_ALL`). Proof: on the saved timeline CLIP finds an unused real bank photo (>= 0.2) for 139 of the 143 repeats: an upper bound before the gates; not yet measured on a new film. Soft pictures: the proof's 90 are mostly sharp 1920 px sea-and-smoke photos that the 256 px edge measure scores low; not changed (it is a judge: the owner's call).
31 Dec 2026 · lane T · claude/lane-t-thumbnails · Thumbnails: natural photograph, letters that fill the side, up to 28 candidates read by a ten-point scorer and three different ones kept, ring only where the place is sure, old prints in quiet colour, Test & Compare record (`tools/thumb-winner.mjs`). 21 drawn for 7 films from real pictures: median 8.5 (6.2 to 9.7), 9 of 21 at 9 or more; our 15 old ones 3.9 on the same scale. The scorer tells hits from weak films of the same channel in 54 % of pairs: nearly a coin. No film job run yet. State: docs/missions/lane-t-state.md.
1 Jan 2027 · Picture Boss 4 · claude/search-save-hang · The owner's 47-minute Apollo 11 film was thrown away with its pictures chosen (run 53041218002): saving the search cache rewrote 30 MB for every search it dropped and ran the step out of time. Written once now; the save has a 3-minute limit and the pictures step 35 minutes of room after the choosing.

1 Jan 2027 · pictures of a thin story · claude/lane-b-thin-stories · New last pass (render/thin-story.mjs, run by render/last-look.mjs): stock that does not name its line, a refused picture still on screen and the third showing in 5 minutes give way to a true picture not shown yet, then another part of one, then a drawing; the record judge must be sure. 24 public-domain NIST photographs of the Champlain Towers investigation (slab, column, rebar, cores) in the seed, used before the bank is rebuilt (`livePicks`). Replay on saved kits, not a film score: Surfside 22 of 22 stock strangers replaced, Hyatt 14 of 24 refused or repeated pictures.
31 Dec 2026 · Boss (lead) · claude/lane-a-stage3 · Stage 3 read against 32 full scripts: 14 of 26 long ones had no explanation at all because the word rules were too narrow. Rules widened, three new cut-aways (render/explain-scenes-flow.mjs: spillway chute, weir and hillside, deep well), soil dam gets pipes, lost height and whirlpool. From the words alone, no film: Oroville 0 to 14.6 %, Deepwater 0 to 5-7 %, Silver Bridge 0 to 4.8 %, I-35W 0 to 5.9 %, Johnstown v5 0 to 2.7 %, Tacoma 0 to 2.2 %, Boston 0 to 1.9 %. Then a ship on a pier (Key Bridge) and the ring joint of a rocket (Challenger) were added, and Johnstown v2 and v4 are read too.
31 Dec 2026 · Boss (lead) · claude/lane-a-stage3 · Stage 3: 12-60 s explanations and the failure replay, planned from the spoken words alone (render/explain-sequences.mjs, render/explain-scenes.mjs: gravityDam, damAcrossValley, concreteSlab; render/explain-scenes-more.mjs: earthDam, chainBridge, hungWalkway, tankWall, riverScour, trussJoint, windDeck). Plan replay, not a film: drawing time Surfside @4-8 2.2 % -> 15.5 %, St Francis 10.8 % -> 19.3 %; on the 6-minute scripts, from words alone: Silver Bridge 21 %, Hyatt 15 %, I-35W 14 %, Tacoma 13 %, Boston 10 %, Teton 10 %, Oroville and Johnstown 0. Where nothing new happens the film's own pictures come back. Next: one test film, then a spillway and an arch, ship and pier.
31 Dec 2026 · lane C · claude/lane-c-retention-safety · Stake, re-hooks, questions, answers and a takeaway as the voice's lines over the picture (`screen-beats.mjs`); SOURCE / AS OF lines from fact-pack.json (`source-lines.mjs`); three checker errors; safety rule by severity and rate (own commit). Replay, not a film score: Surfside first-3-minute gap with no words or graphic 90.8 → 29.9 s; St Francis toll on screen at 27 s (voice 46 s), safety new rule 5.1 → 6.9 with two sourced lines, old rule 2 → 2. Attention proxy unchanged (48, 52 of 100). No film run.

31 Dec 2026 · thumbnail/title/hook session · claude/adoring-hopper-fn9f79 · St. Francis film 754 (run 51897393460, main a3c78e5d): 8.4 average, refused by the gate; thumbnail 8.5, title 10, hook 9, script 10, but pictures 4.1, animation 3.5, motion 6. It made its three thumbnails by itself, checked by eye. It still opened on "A piece the size of an orange, they wrote" (the start of the fix, `own-opening.mjs`, came after it). Same day: thumbnails keep #821's larger failure, without its hard grain on old scans and cut edges; "FAILED FIRST TIME" no longer stands on a dam that stood two years. Fixed too: a sharp picture was refused as too small, because its size was read from the last placement tried and not the chosen one. Seen on nine thumbnails of films 750, 752 and 724; no full film with it yet.
31 Dec 2026 · safety-numbers · One spoken number written as two ("2,200 and nine") is joined to 2,209 in the transcript, inDigits, the research crew and the bare-number check (Johnstown thumbnail said "2,200 DEAD"); "twenty twenty-five" is 2025, not 45. Freshness: spoken years date a claim, a conditional rule and a chapter preview are not claims; peer review: "proved catastrophic" cites no one; defamation: "required proof of negligence" is the legal standard. Engine tests 1916 + new pass; no film run.

31 Dec 2026 · title-topic-slug · A file-name topic is the event's name, once, at the source: `engine/src/topic-name.mjs` (`topicName`, `cleanTopic`, `fileLikeTopic`) strips extensions, copy marks "(2)", file tags (zupona, f1, v5, full, final, test, voice, take...), a track number, keeps the year apart ("St. Francis Dam, 1928") and takes a bank's spelling. upload-kit's `cleanTopic` (Worker upload, voice-film, kit), story titles' `eventName`, the opening plate's `plateSubject`, the picture subject and the thumbnails' `plainTopic` all use it; tags split a topic on its commas. Proof: the St. Francis slug's kit on main offered "What Caused the Zupona-F1-St-Francis-Dam--Full (2) of 1928?" (finish runs 52900391215, 52928834042); now its titles, tags, pinned comment and thumbnail words equal the typed "St. Francis Dam" kit (engine/test/topic-name.test.mjs). engine 1916/1916.

31 Dec 2026 · hook-title-opening · Title card by 40 s with a sound hit, and over-limit clips fetched in part. Johnstown 52797326835 and Challenger 52811123447 lost the shot plan's title card to later card passes (the hook picture floor took Johnstown's) and showed the first title at 175 s / 497 s; now the floor never takes the title, and engine/src/opening-title.mjs puts one after the cold open when none stands by 40 s, on a plain words card first, else on a bank picture (never the owner's own, a drawing or a number), with a sound hit (subject from the plan's own title brief, then the topic). Key Bridge 52627899324: a 683 MB clip opened the film as a text card (four cold-open shots, in-points 86-183 s); render-film.mjs partialClip now keeps the clip's first part (ffmpeg, stream copy, under the 400 MB cap, offsets kept), and a shot past that part fetches only its own seconds (clipWindow: ffmpeg -ss over HTTP Range, frame-true); only when that fails does the next picture take it. Unit-tested only; not yet measured on a real film.

31 Dec 2026 · claude/cinema-deepwater-test · Deepwater negative pressure test in Cinema 3D: two gauges (drill pipe climbs, kill line 0) and gas/oil through the cement. Three 6 s 1080p clips, run 52971539124. No pressure figure drawn (none in the facts file). Not yet seen in a film.

31 Dec 2026 · Freebuff · M1 · PR #820 · Platform state in one command (`scripts/platform-state.mjs`, `.github/workflows/platform-state.yml`, `docs/STATE.md`): main commit, open PRs with CI, last 5 films' 13-dimension scorecards from finish logs against their §3.3 bars, switches, key presence, 21 topic banks, fate (A1), claim ledger, open work per lane. Actions runs 52933493553 and 52934455168: 150 lines, 27 PRs, 5 scorecards, 10 tests pass. Film artifact now keeps `out/claim-ledger.json` so the next film's unverified claims are read.

31 Dec 2026 · BOSS 10 · codex/audience-sequences · Word-timed joint failure, crack detail and load transfer across cuts. Recipe, finish and frame judge share one visible clock. Surfside 799 plan replay on that clock 111.935 → 119.782 s, 2.0 → 2.2, not joined media or an audience verdict. Next: unseen-story coverage, blind review and whole-film proof.

31 Dec 2026 · BOSS 10 · codex/physical-sections · Voice-timed solid sections, contrast learning, shot fates and decoded geometry checks. 313 subject and predicate cases across 18 model families. Tested synthetic sections and mismatched labels including seepage versus uplift. Surfside 799 replay accounts for all 20 drawing requests with 3 unverified. Projection still 11%. Full master review remains outstanding.

31 Dec 2026 · Narrated 3D recovery · 42 focused tests passed. Seven shipped clips scanned, four explicit failure cues recovered in wide and vertical renders. Fresh and cached checks passed. Full-film review pending.

30 Dec 2026 · BOSS 10 · codex/equipment-evidence · Fifteen reversible equipment sections and reported support status, multi-action sequences and verb timing, 120 synthetic stories plus 120 negatives, reviewed corrections, delivery ledger and joined frame survey. Surfside 799 plan projection unchanged at 11%. Existing report has no proof for 16 of 28 graphic windows. No new master or audience score.

30 Dec 2026 · BOSS 10 · codex/voice-action-context · Resolve immediate English subjects, inflections, passive flooding and load transfers. Tested on 120 subject/state/timing combinations and replayed Surfside 799 across two cuts. Script-only cue matches rose from 6 to 16 on 17 development scripts. Full-film quality remains unverified.

30 Dec 2026 · codex/voice-action-routing · Add reviewed component and action matching across voice cuts, directional flow and a local voice review and trial mode. Catch pressure drops mistaken for a building collapse. Surfside 799 replay adds one partial fall across two cuts and leaves the first mention and pipe picture untouched. New render and independent review outstanding.

30 Dec 2026 · codex/animation-section-clock · Surfside 799 had a medal at SC0037-2 after a planned mechanism disappeared. Report lost existing mechanisms, time seven concrete sections and cross-cut trend views from whole statements. Replay over 37,400 existing frames adds 28.674 s in 12 shots. Mechanism 1.5 to 2.2 projected only. A same-image silent tail raised placements on ten known sentences with 100 seeded timing variations each from 629 to 1000. No master rerender or threshold changes.

29 Dec 2026 · claude/hook-cold-open-dec29 · Hook fixes from Deepwater film 797 (critic hook 6/10; first number 124.6 s; map under "exploded"). (1) Numbers the voice says in words ("Eleven men died") become the cold-open stat card in digits (spoken-digits inDigits); a loss before 0:20 goes before a crowd or a size; ages are not the number; card-word check accepts the digit form. (2) Timeline kept no shotType "stat" (missing from SHOT_TYPE_NAMES), so every planned stat card was treated as an unearned plain card. (3) A map in the first 12 s under the line that tells the event moves to the first plain picture after it (before 30 s) and an unused event moment takes its seconds. (4) Opening plate on the first picture: title and the voice's date ("DEEPWATER HORIZON · APRIL 20, 2010"); the critic counts a plate as a topic anchor. Engine 1905 tests and 142 render tests pass. Not yet measured on a film: the audit thread's combined test film is the proof. Left: first sentence 17 words and the question at 21 s are the script's (voice), not the platform's.

29 Dec 2026 · codex/animation-motion-training · Train a local three-way direction classifier from 100 labelled predicates. Add five schematic views on timed speech over held stills. Tested on six scripts with simulated cuts. Hyatt replay unchanged. No scoring changes.

29 Dec 2026 · codex/animation-spoken-supports · Added seven word-timed support views. Hyatt 52329050440 replay selects five new explanations over held stills, retaining 49,482 frames. Projection 5.1 before #791, 5.0 after its final beat split. Recover the comparison only on the same held image when the verb starts its second part. Pending measurement on a new full master. No score or threshold changes.

29 Dec 2026 · codex/animation-verified-cues · Integrated drawing delivery from #782 and the cinema chronology guard from #723 on current main. Hyatt 52329050440 replay: SC0126-2 shows drawing 30, SC0154-1 traces independent suspension, 10 spoken overlays restored, all 49482 frames retained. Projection only, not a new master or a release score. Full film review remains pending.

28 Dec 2026 · codex/hyatt-continuous-drop · Full render 52224064637 (draft 7.4, animation 4.1): corrected duplicate walkway drop and unsupported inferred rod cards in replay. All 49,482 frames retained. Applied the same check during late design fill. The opener replay keeps SC0001-1 and SC0001-3, rejecting the unrelated Dutch sketch at SC0002-2. No score changes or publication.

28 Dec 2026 · codex/offshore-card-backdrops · Deepwater 794 flagged 12 text-on-black shots, 11 lacked any backdrop after the late picture passes. Reserve unshown water footage from credited Pixabay clips in the same offshore film, outside all existing uses. In a controlled SC0077-1 render using the saved SC0071-1 sample, the whole phrase now sits on moving water. Replay with only known source windows found 4 usable leads. No full rerender. Existing clip darkness and unrelated wrong pictures remain open.

28 Dec 2026 · codex/sound-graphics-pauses · Recheck graphic cues in the final effects pass. Short clicks in speech gaps only, preserve existing cues and the pre-collapse pause. Replayed the actual 793 and 722 Deepwater timelines with the unchanged critic. 53/79 → 58/79 and 93/104 → 95/104 marked, zero effect violations, identical on a second pass. 63 local tests passed. This clears only critic.cues in replay. No new film render or release.

28 Dec 2026 · codex/animation-walkway-load-path · Replayed Hyatt SC0069-1 at 138 frames, fixed the missing easing curve, drew the two suspended spans and corrected original vs as-built hanger geometry. NBS BSS 143. Full film unchanged.

28 Dec 2026 · codex/restore-daily-queue · Daily run 51993189391 stopped at 15 uploaded topics. Reproduced HTTP 502 with mocked storage and dispatch. Four more training topics match existing bank seeds. The same request now returns 202 for Oroville, then 409 on an immediate retry. Log remaining slots and warn at two or fewer. 49 tests pass. Deepwater 722 (1779.7 s, draft) stays outside the queue. No render or publication triggered. Refill again before the fourth new upload is used.

27 Dec 2026 · codex/thumbnail-source-variety · Shortlist eligible thumbnail sources before repeated downloads. Controlled replay using six real 722 photos with equal test ranking inputs (not the original moment scores): one source across three variants before, three afterwards. Same claims, layout, all three style checks 100, no audience CTR measurement. Handles identical source pages and labelled Commons crops, not arbitrary visual near-duplicates.

27 Dec 2026 · codex/final-delivery-verdict · Deepwater 722 replay: the technical master passed but status was draft. Delivery wrongly showed a gate pass. Use the combined verdict and record failed checks (critic, motion, words on this film). No change to release thresholds, media or private access. Test a complete extras folder, invalid gate, sound-only block and legacy records.

27 Dec 2026 · Subtitle delivery · codex/voice-subtitle-delivery · Reflow downloadable SRT and VTT using timed words and SUB rules. Protect legitimate separate words beside compounds. Deepwater 722 replay, all 4,420 timed words preserved, weak endings 195 → 0, cues over 20 characters/s 7 → 0, no overlaps. 70 focused tests passed. No new full render or picture changes.

27 Dec 2026 · Delivery QA · codex/verify-delivery-tracks · Check both MP4 streams and packet counts before release. Deepwater 722 (1779.7 s) unchanged, still draft for other checks. A copy with 30.099 s picture under full audio passed the old master check and is now blocked, as is a 15 MB partial transfer. Draft delivery now includes bilingual master findings before critic reasons. Three local test files passed. Packet counts do not certify visual content or audibility.

27 Dec 2026 · Film 27 · Integrate #751 Hyatt pack with the current film workflow. 4,225 words, opening question at 11 s, 37 sourced cues. Compare the changed fourth-floor load with the original design arrangement, not with breaking strength. Picture notes travel with the script. Repositioned labels in five mechanisms, shortened two gauge labels, corrected the nut pull-through arrow, and kept three visible milestones per timeline after the layout test flagged ten drawings. Full film and viewer grade still pending.

27 Dec 2026 · codex/animation-ground-failure-scenes · Require narrated structural action for buckling, spillway headcut and foundation uplift. Reproduced Jeddah column false positive. Six unsupported preset choices removed across 946 archived word windows, none added. 24 local routing and explainer tests passed. No new film or score.

27 Dec 2026 · codex/animation-master-picture-copy · Verify the joined animation survives the initial audio mux and each gain pass before replacing the long-form master. Real archived MP4 probe accepted six Teton and Deepwater files and refused three audio-only Jeddah files. Three local clock tests passed. Shorts wiring remains separate in #683. No new film or grade.

27 Dec 2026 · codex/animation-structure-motion · Keep rhetorical twists out of the bridge failure drawing and separate tower wind cues from windows and winding roads. Replaying 946 archived shot word windows removed only the wrong Jeddah SC0008-1 bridge. Local routing and explainer tests passed. No new film or score.

27 Dec 2026 · codex/animation-headless-voice-plan · Plan compact spoken labels without Playwright on the canonical planner. Local Teton 752 historical timeline replay fitted two grounded labels. Ten tests including synthetic 40-minute timing. No new full film or new grade.

27 Dec 2026 · codex/animation-segment-recovery · Guard rendered graphics against sustained empty intervals, truncation and frozen mechanisms. Recheck after retry. Local ffmpeg regression passed for the previously missed 1 s interior blackout. Full film score pending.

27 Dec 2026 · codex/animation-short-erosion-cue · Short earth-dam internal erosion cues, two stages or a same-scene neutral lead. Local design-fill and explain-shots 22 passed. Teton 752 reconstructed planner replay: 79 frames skipped → 158 planned including lead, 49,136 total unchanged. Not a rendered film score.

27 Dec 2026 · codex/animation-seepage-evidence · #754 merged at 6d919ec1. Require erosion evidence for automatic piping-tunnel matches. 20 local tests pass. Sentence replay with synthetic timings, weak stills and unknown material on scripts 22–26 (1,907 lines) removed four unsupported matches (Teton 1, St. Francis 3). No film score inferred.

27 Dec 2026 · codex/animation-section-evidence · Bridge pier and tunnel shield sections now check structure and spoken action. Fixed conveyor bunching during advance. Local design-fill + explain-shots 19/19, isolated SVG inspection only. Still need final film A/B, blind truth review, remaining dimensions and the 40+ minute acceptance run.
## 2 Jan 2027: Job 02, hand-picked pictures, first pass
Ten v7 films got `pictures` lines; share of sentences with something to show 20-38 % -> 27-51 % (goal 60 % not reached). No film rendered. State: docs/missions/next/STATE-02.md.

## 1 Jan 2027, pictures: choosing measured on Deepwater run 53017194281 (branch `claude/picture-boss7-words`)
- `wordsUnderPictures` counted the plan's `brief` as the picture's own record: 127 of 202 "matches" came from the brief alone. It now counts only
  for a picture with no title of its own. Same film: 46.8 % shown before, 20 % (85 of 424) by the pictures' own titles. Nothing on screen changed.
- 80 % is out of reach by choosing: with each of the 961-picture bank's files used once, titles can match at most 71 % of shots (64.6 % by concrete words).
- Relevance, replayed with rank.py on the bank's 668 real pictures (83 s, prompts approximated, search results not included): best picture per line,
  reuse free, mean 0.286 and 87.4 % at or over 0.25. So mean 0.3 and 90 % need more fitting pictures. Each picture once: 43 % by story order.
- Tried and NOT merged, each judged blind on changed shots (better / worse / same): whole-film assignment 6 / 12 / 14 (43 % to 75 % over the floor,
  but lines lost their own best picture); moving pictures only to fill a line under the floor 3 / 7 / 14; SigLIP B-16 in place of the line score
  4 / 9 / 19; SigLIP added to it 6 / 5 / 13. None clearly better: the chooser is unchanged.
- Seen on screen, for the wrong-pictures lane: a Rush Limbaugh cartoon (5:36), USGS surge "weather scenario" charts (10:58, 20:53, 22:03; 14 in the
  bank) and BP protest signs under other lines (13 chart, cartoon and protest shots of 424).
- St. Francis line match on two saved 4-minute parts (runs 52978029925, 52978027037): 38 of 48 and 36 of 49 judged shots fit (79 %, 73 %). Refused ones
  include ruins on lines before the break. Not fixed here.

## 1 Jan 2027, hook, colour, retention and safety measured on two films (branch `claude/focused-franklin-7pe7tu`, holds #842)
- Surfside @4-8 (run 53025767884, against #842's 53014901014): overall 7.5 -> 7.9, hook 6 -> 7.7, colour 6 -> 9, safety 6 -> 7, pictures 4.6 -> 5.1; retention (6.8) and animation (3.4) did not move.
- Hyatt @0-4 (run 53025764994, against 53015388370): overall 8.3 -> 8.5, hook 9, retention 9.2 -> 9.4, colour 8, safety 10. Its pictures 0.9 -> 4.2 comes from another weakest reading, not from proven better pictures.
- Opening: fewer, longer shots (4 to 8 cuts in 30 s, as the winners). Colour: drawn cards are matched too, at most 3 transitions a minute. A voice question is closed by the line that answers it (not yet seen in a film: outside brains are off in short tests).
- Safety: viewer comments are off (`ZUPONA_VIEWER_COMMENTS=on` brings them back); a borrowed clip gives way to a licensed picture (`ZUPONA_BORROWED=on` brings it back).
- Seen in the frames and fixed after those films: a box glyph at the end of two-line titles, and the last borrowed clip (SC0014-2), which now takes the event's own photograph.
- Drive library: 1,714 files that films pick or nearly pick have better words (Qwen3-VL-8B, old words kept). The blind proof failed all the same: 15 pairs over six films, ours better 2, worse 8, both bad 5 (the bar is 1 bad in 20).
  So ours no longer takes the place of a film's own picture (`ZUPONA_LIBRARY_UPGRADE=on` brings it back); it still fills a shot that has none. Line match is under 85 %: St Francis 75.6, Surfside 68.1, Hyatt 75 (4 shots only).
- `render/moments.test.mjs` (Teton thumbnail 34.7 under 35) also fails on untouched main in this container.

## 31 Dec 2026, pictures: a shared name is not the event (lead)
- 165 of the 202 Surfside bank pictures were other places called Surfside (Nantucket, Aruba, a 1961 TV series, Marines), and they stood in the film. The bank, the topic lock and the last look refuse them; Apollo, Challenger and Key Bridge had the same fault.
- 46 of 53 Hyatt pictures were titled only "Figure 5.6", so the judges could not read them. The title now says what the caption says.
- A refused stranger with no other picture gives way to the event's own photograph. The pictures score reads the film as it plays, not the first picks.
- Safety score by severity and rate: a wrong figure or an accusation holds it at 3 or lower. Older safety scores are not comparable.
## 31 Dec 2026, Voice page: a line of niche under every voice, Rim off, Emon back; a good reading is no longer thrown away for its spelling (branch `claude/voice-page-niche`)
- The owner's two-word test ("Assalamu alaikum", Clara) failed twice: she read it, the checker heard "As-salamu alaykum" and stopped on the spelling. The check now also compares the letters (alike 0.8 or more is the same words).
  Oroville's long voice was lost the same way on one line ("face the trap" for "faced a trap"). A take that would still stop a voice gets two more seeds first.
- Each voice card is two short lines now, about 80 px high instead of 137 on his phone width: name; rank, one word of tone, and the niche small in the right corner.
- My films opened in 7.2 s every time (two slow lists asked one after the other, nothing remembered). Measured in a browser with the live answer times: first visit 4.7 s, every later one 0.13 s; one film
  opened from the list 0.1 s. The last list is kept on the device (only while a key is saved) and stays on the screen when the studio does not answer. The Worker also read only the first 100 film folders by
  id, so films past 100 were missing at random: it reads all and sends the newest 100.
- The main voice is now called Victor on the page (the owner's name for New Documentary; same id and sound).
- Rank measured again on 14 readings (`local/research/voice-hero/round13-page.jsonl`): the order stands.
- List: `TEXT_VOICE_LIBRARY`. Only New Documentary's niche is measured (28 Dec bake-off); the other lines describe how the voice reads.

## 31 Dec 2026: the open green work joined and tested together (claude/join-31dec)

- **In, by the owner's word ("merge what is not merged, with judgement"):** #815, #816, #819 (through #824), #823, #825, #826, #827, #828, #829, #830, #831.
- **Decided where two touched one place:** thumbnail claims keep both rules (the wider word list of #826, the St. Francis "for the first time" guard of #828); in the plan, #827's shot caps run first, then #831's title card; one of two functions called `yearsIn` is now `claimYearsIn`.
- **Shorts (#677, #678, #680, #681, #683, with the notes of #675, #676, #679):** the words of the first second are one whole spoken sentence, on screen from the first frame; every Short has its own upload kit; the measured judge says "no score" instead of inventing one. New here: a plain picture stands as a large square (1080 px high) instead of a thin strip (607 px), cards and words keep the whole frame. Seen on St. Francis and Deepwater, 6 Shorts before and after. Open: the judge has no calibration, and an opening can still be a card.
- **Closed, branches kept (owner, 31 Dec: keep the list short):** #4, #6, #95, #587, #610, #611, #612, #646, #665, #697, #723, #768, #782: their work is on main in a newer form, or redoing it costs more than it brings.
- **Not proven:** no film rendered with all of it together. The next film shows it.

## 31 Dec 2026, picture team: the last unmerged branches of Picture Boss 3 joined (claude/pic-last-join)

- **In:** the seating of pictures the owner orders himself (`engine/src/ordered-pictures.mjs`, `render/ordered-pictures.mjs`, `local/commissioned-index.mjs`), the scene lists and prompts for five films, six v6 scripts, the notes and tools of Boss 3, the notes of Down 11.
- **Changes nothing today:** without the ordered files a plan stays as it was (`render/ordered-off.test.mjs`). It works when his clips or pictures arrive.
- **Not proven:** no film has been rendered with ordered pictures; the v6 scripts have no fact tables yet, so check them before a film.

## 26 Dec 2026: Deepwater film 761 (run 51879659143, code of #733): 8.68 / 8.13 (film 728: 8.64 / 8.07), not Ready

- Both faults #733 is for are gone: longest still 6.77 s -> under 6 s, frozen stretches 1 -> 0. Motion 6 -> 7.7 (88% of the film moves, 90% wanted), hook 8.8, pictures 4.5 -> 5.6 (203 distinct of 270), grade 7.
- Animation fell 8.2 -> 6 on one card: the map SC0015-2 was read as "nothing drawn" (0.39% of it differs). Looked at: the map is there, with its square and its name; open sea has little detail. The measure is not changed here.
- The opening's "empty", "tilted" and "28% filled" findings (SC0001-2) are real night footage of the burning rig, not an empty picture.

## 26 Dec 2026: graphics without slides (branch claude/graphics-no-slides, not merged)
Dials only for real readings; box/step cards replaced by pictures with at most two timed labels (8 sets a film); no figure twice in a row; at most 5 number cards. Dam and well drawings got ground, water and a moving consequence.
Samples from films 750-752 looked at; no full film rendered yet. Details: docs/missions/graphics-no-slides.md.

## 26 Dec 2026, picture team: a stronger free judge for the opening (no Claude, no owner's computer)

- The owner has no computer to run a model on. `render/third-judge.mjs` shows Groq's free qwen3.8-27b one picture and one line at a time: every picture of the first 3 minutes, then those the small judges refused, at most 50 a film. A wrong one (in the opening a weak one too) is changed for a real picture of the bank that the same judge calls right; otherwise it stays.
- Measured on Deepwater film 751, 38 pictures, checked by eye after it: it called 9 wrong and all 9 were (an oil vial, boots being washed, a harbor seal under "the cement and seals"); the small judges had passed 5 of the 9. It is weaker on time: pictures of the recovery under lines from before the explosion it called right, so `responseEarly` still decides that.
- The free key gives 200,000 tokens a day, about 90 pictures (measured: it ended before its 100 questions did): one full film. A self-test does not use it. When the day is used up the plan stays as it was.
- Tried on the real plan with four pictures: two changed. No film has been made with it.

## 26 Dec 2026, picture team: pictures matched to the script by hand (Deepwater), and the Chemical Safety Board's pictures on hold

- Deepwater film 751: in the first two minutes washing boots, a sealing cap, a boom and a tanker stood where the rig was still working.
- New: `<script>.visuals.json` may carry `pictures`: a quoted line and the titles of the bank's pictures for it (`engine/src/planned-pictures.mjs`). It runs last. Deepwater v5 has 25 such lines.
- `own-structure.mjs`: the clean-up does not stand under the part of the story before the failure, and a tanker is not "the sea".
- On hold: the U.S. Chemical Safety Board's blowout animation (20 moments cut and checked) and its 14 report drawings of #718. csb.gov says "All Rights Reserved", the animation's credits name a private studio, and neither report says anything on reuse. They stay in the lists; `rightsOpen` keeps them out of every bank and film until the agency says yes in writing.
- No film has been made with this.

## 26 Dec 2026, better thumbnails for every film (branch `claude/adoring-hopper-fn9f79`)
- **Found:** the archive held far better pictures than the films wore. Pale skies were cut off as a scan's edge, so the standing block of St. Francis lost its head; a brown print of the whole dam outranked the wreck.
- **Done:** both fixed; the failed thing stays whole; old scans are cleaner; a drawn part in a window for Teton, St. Francis, Old River and Johnstown; death counts last. Details: `docs/research/THUMBNAIL-STYLE.md` section 13.
- **Seen:** nine thumbnails redrawn from the real pictures of films 750, 752 and 724, side by side with the old ones.
- **Not proven:** no new film has made them by itself yet, Old River's window was not drawn on a real picture, and clicks are known only after YouTube's own test.

## 26 Dec 2026, picture team: no ants, no bear, no crane of today in an old story (PR #726)

- St. Francis film 750 (pictures 4.6) showed 81 stock clips in 373 picture shots: a brown bear under "the water was muddy", ants under "concrete cracks", tower cranes under 1926.
- `own-structure.mjs`: an animal the line does not name, and machines or streets of today in a story of before 1960, give way to the film's own pictures; the event's own moving film first (`topic-clips.json`); a picture of the wreckage only under a line about the failure.
- Teton film 752 had 123 stock clips, among them rowers, a racing motorcycle, an aquarium and toilet paper: a stock clip whose main subject the line does not name now leaves too, as does one the free eyes refused for its line.
- At most four borrowed shots a film, counted once more at the end: 752 had eight, because the auto-fix took the same film straight from archive.org, where nothing marks it as borrowed.
- On the finished plans (no film rendered with it yet): 750 stock 81 -> 30, moving pictures 23.9 -> 13.1 %; 752 stock 123 -> 65, borrowed 8 -> 4, moving 26.6 -> 14.1 %. The banks need more true moving film before this is merged.
- A picture of the wreckage no longer stands under a line about the years before the failure, and a satellite view no longer stands in a story of before 1960 unless the line speaks of today.
- Two finished films planned again (St. Francis 750 / Teton 752, old code to new): wreckage too early 41 to 18 / 40 to 12, stock 88 to 38 / 119 to 79. The price: moving footage 28.7 to 16.1 % / 25.1 to 15.9 %, distinct pictures 0.518 to 0.446 / 0.774 to 0.696, returns within 10 minutes 27 to 46 / 17 to 25. A later simulation with the last word fixes and the new St. Francis clips: too early 41 to 9 / 40 to 2, returns 25 to 28 / 13 to 14. More true film of the event is the cure, not stock.
- Why wrong pictures still pass: in film 752 our own 2B eyes looked at 161 pictures, doubted 74 and only lowered them, and 241 bank pictures were trusted by their record without a look against the line. Tried on 6 known shots, the free Groq 27B model agreed with a person on all 6, one picture a question; six pictures on one sheet: only 1 of 3 wrong ones caught. Its free share is 100 questions a day.

## 25 Dec 2026, picture team: four finished branches joined (claude/pic-boss4-join)

- Joined: one photograph once in a bank, cards cut to the picture (`scripts/same-picture.mjs`); no stock or other structure under the film's own (`own-structure.mjs`); true titles for the Teton photographs (`bank-captions.mjs`); Deepwater well drawings and Coast Guard pictures, clean-up pictures off lines about the well (`after-pictures.mjs`). One list of stock libraries, in `topic-banks.mjs`.
- `true-credits.test.mjs` used a Teton photograph that is now left out on purpose (men reading documents); it uses a kept one.
- No film has been made with this yet. After the merge: rebuild the banks St. Francis, Johnstown, Teton, Deepwater and Old River.

## 26 Dec 2026, picture team: a turbine called Francis, and the bank sheet shows the real pictures

- The runner of a Francis turbine at Grand Coulee stood in the St. Francis film (750, 14:01); the name alone brought it in. `otherEventOf` refuses it.
- `bank-sheet.mjs`: 243 of the 400 files of the St. Francis bank are the owner's AI illustrations (none was used in film 750), so 32 of the 48 pictures on the sheet were those. The sheet shows real pictures only and counts the others.
- Measured on the St. Francis plan: 376 picture shots, 124 real files in the bank, 109 of them already used; most of the rest are plans, maps and newspaper pages. Repeats come from too few true pictures, not from the choosing.
## 26 Dec 2026, the opening rules now measured on the finished film (branch `freebuff/169bb44342d6d0b078bf4f8d`)

- **Done:** `render/critic.mjs` (`openingReport`, `spokenSentences`) measures the first two minutes of a finished film's own words, from its caption word times: seconds to the first question (rule: by 20 s), seconds to the first named person (by 60 s), and the longest lecture with no person, a danger or a clock in the first two minutes (rule: 15 s or less). Notes only (advisory), never a block: a voice film's narration is the owner's recording.
- **One rule set, not two:** the rules moved from `local/script-check.mjs` to `engine/src/opening-hook.mjs` (`openingRules`, `OPENING`, `openingRulesOfSentences`); the sentence flags come from `classifySentence` in `script-doctor.mjs`. The script check gives the same numbers as before on the five v5 scripts.
- **Checked:** 50 tests of the touched parts (opening-hook, critic, script-check), engine typecheck, studio copy synced. Not proven yet: no finished film has this report line or these three notes.
## 26 Dec 2026: Deepwater Horizon gets its own 3D scenes (branch `claude/cinema-deepwater`)
- Eight 6 s shots at sea in the Cinema 3D engine (`render/cinema/sea.py`), with our own fire, smoke, mud and oil: docs/missions/cinema-deepwater.md.
- **Not proven:** not merged, not in the bank, not yet seen in a whole film.

## 26 Dec 2026, picture team: coloured photographs that came out pink

- Teton film 752: the colour model painted bare rock pink and purple in 12 of its 90 coloured pictures, two of them in the first minute.
- `colourise.py` now measures its own result: pink or purple over more than 10 % of the frame becomes the faint warm grey of stone. All 90 were looked at: exactly the 12 are caught, the other 78 are not touched.

## 26 Dec 2026, the last opening rules kept by all five v5 scripts (branch `claude/adoring-hopper-fn9f79`)
- **Done:** Old River names Perry Gustin at 0:26 (was 5:12). The longest lecture in the first two minutes is 15 s or less in every script (was 24, 16, 25, 22 and 15 s). The test in `local/script-check.test.mjs` now holds both.
- **Not proven:** no film has these openings yet; viewers' numbers exist only after an upload.

## 26 Dec 2026, picture team: true film of the years before the St. Francis failure (PR #730)

- Every clip of the bank was from after the failure, so lines about the city and the building got stock or the same photograph again.
- 14 moments added, each looked at (start, middle, end): Los Angeles 1916 and concrete work there 1920 (Ford films), a Sierra power house and power lines 1922 (Department of Agriculture). None shows the dam, and no record says so (`place` in `topic-clips.mjs`).
- Left out as too dark: the 1916 skyline and street from above. Not yet seen in a film.

## 26 Dec 2026, a film keeps its own opening when it already tells the event (branch `claude/opening-stands-alone`)

- **Wrong:** films 728, 731, 751 opened on "The rig never let go.", film 750 on "A piece the size of an orange, they wrote": the cold-open teaser lifts a line from the middle that a new viewer cannot follow.
- **Now:** when the recording itself names the event within its first 22 s (`engine/src/own-opening.mjs`), nothing is lifted in front of it. All five v5 scripts qualify. Slow recordings keep the teaser. Which line a teaser takes is PR #697's work, not touched.
- **Unproven:** no film rendered with it yet; tested on the words of the scripts.

## 25 Dec 2026, picture team: more true footage for St. Francis Dam (claude/pic-francis-clips)

- 1928 newsreel: 19 moments of about 5 s became 28, most of them longer. Two rows showed the wrong thing under their words ("car" showed houses, "store" showed the car): fixed. The film's first four minutes are a staged version of the collapse and are not used.
- 6 moments of the Bureau of Reclamation's Hoover Dam film (public domain), marked as another dam: only for a line that names it. Start, middle and end of all 34 looked at.
- Not proven: no bank build and no film with them yet; rebuild the St. Francis bank after the merge.

## 26 Dec 2026, film 751 looked at: a clean-up ship wore "1 BENT PIPE" (branch `claude/adoring-hopper-fn9f79`)
- **Seen:** the new full Deepwater film (run 51835145964) put its drawn-part thumbnail on a ship skimming oil a month later. The agency's caption tells the explosion in its second sentence, and `thumbRank` read that as the picture.
- **Done:** `inThePicture()` in `render/thumb-pop.mjs` reads only the first sentence, and nothing after "following / after / near the site of". Test in `render/moments.test.mjs`.
- **Measured on the film's own 14 moments:** old code gives the ship, new code gives the burning rig in all three; only the ship's rank changed.
- **The film itself:** scorecard 8.5, refused by the release gate. Pictures 5.8: 42 of 200 under the relevance floor, 67 refused by the eyes and still on screen, moving footage 17.5 % (want 25). That belongs to the picture owner.

## 25 Dec 2026: St. Francis field test (750), and why its cuts went soft (branch `claude/modest-johnson-fh6ou8`)

- **Film 750, run 51828715207:** 8.4, and 7.8 without the four counted lines (Teton 727: 8.3 / 8.0). Low: pictures 4.6 (35% distinct), animation 3.9 (17% against 35-55%), motion 6. Not Ready.
- **Found:** 34 of 57 transitions were lost. The film was taken for a travel film (its script says river, canyon, map), and that style never flashes and turns every whip into a slide. Teton v5 and Old River v5 would have had the same.
- **Fixed:** a motion style for the studio's own niche (`engine/src/motion.mjs`, "engineering"); rivers and maps no longer decide a film about what was built there. Replayed on the two films' own edit plans: 36 of 57 lost becomes 0, and 0 of 60 on Teton. All 13 v3-v5 scripts now get it. Not yet seen in a film.
- **Fair to compare:** outside eyes are off in every self-test by design, so 727 and 750 chose pictures by the same models.
- **Seen by eye, for the picture team:** a bear at 11:40, and a modern crane site standing for the 1920s at 5:40 and 27:45.

## 25 Dec 2026, the morning the dam broke, filmed shot by shot (branch `claude/pensive-hawking-gogriu`)

- **Measured on the owner's Teton film (run 51775456023):** 49% stills, 20% moving footage, 28% cards that hardly move (change per quarter second 0.3, footage 5.8). Three stretches of 76 to 99 s had no moving picture at all: 10:39 (the leak itself, the tensest minute), 23:32, 25:17.
- **Water that is no flood** (`render/cinema/seep.py`): a leak finds its own way down by steepest descent, soaks the earth, eats a gully, clouds the still water below. `dry` shows a dam as it stood afterwards.
- **Five new Teton shots:** `night` (no one kept watch), `muddy`, `spot`, `hole`, `gap` (never rebuilt). A close-up of the muddy spring looked painted and was thrown out.
- **St. Francis Dam, from its name alone: done** (run 51835901258): three clips, no jump between frames, looked at.
- **Renders** of other shots or places, and storing clips, no longer cancel each other.
- **Still open:** 23:32 and 25:17 (hearings, money, laws) have no place to film; they need moving pictures of another kind.

## 25 Dec 2026, the film opens on the event itself; no company name on a picture (branch `claude/pensive-hawking-gogriu`)

- **Owner, after watching the Teton film (run 51775456023):** the hook and the retention are bad, and "Internet Archive" stands on the pictures. He is right: the first minute was 6 s of blurred tape, 18.6 s of cards and a tourist film titled "Utah!"; over the whole film only 8 to 27% of each 3 minutes was moving footage. **Our retention score gave that 9.4: do not trust it** (hook team, #697).
- **Opening:** a place's spec marks one shot `opens`; it is the film's first picture and comes back on its own line. Two 3D shots told in one breath no longer push each other out.
- **Four new Teton shots** for the first minute (`tall`, `filling`, `morning`, `rock`). On that film's own timeline 36.6 s of the first minute are 3D shots, before 7.
- **Names:** #714 brought in (it had a conflict, and `process` broke its engine check). Credits stay in the description and the credits files.
- **Checked:** 87 tests of the touched parts, typecheck, `npm run check`, stills of the four shots. Not proven yet: a new film with them.

## 25 Dec 2026, Cinema 3D for any place, from its name alone (branch `claude/pensive-hawking-gogriu`)

- **What:** `cinema-3d.yml` with `name: St. Francis Dam` finds the coordinate (our fact packs, then Wikipedia), builds the ground, and three camera moves find their own path over it (`auto_camera.py`). A film with that topic finds the clips in the bank by itself; no code change for a new place. The corner says "The place today · 3D view", and the shots take quiet lines about the land, never the event.
- **Left out by itself:** places outside the United States (no free USGS ground) and ground with under 100 m of relief, where bridges and buildings come out bent (South Fork 85 m, Silver Bridge 31 m).
- **A shot whose words are said in a film's first 3 s** now waits for the next time they are said.
- **Checked:** stills of St. Francis, and its three shots on the right lines of the v5 script. Not proven yet: the finished clips, and a film with them. Not built yet: a new topic asking for its place by itself.

## 25 Dec 2026, BOSS 2: Teton field test (voice 727, run 51737397457) = 8.3, 8.0 without the four counted scores

- Before (721): 7.9 / 7.0. Animation 2 -> 7.4, motion 8.1, sync 10, sound 9.6; still low: pictures 4.7, hook 6, retention 6, thumbnail 6.9. Not Ready. By eye (picture team, 40 shots): 10 right, 15 weak, 15 wrong; the film ran before #707-#713.
- **Fixed after watching it, not yet in a film:** quotes, counters and title cards covered the picture chosen for them with black (`overItsPicture`); a weak first picture took its scene's transition with it (16 of 60 lost, `keepSceneCuts`); two number cards in a row no longer share one look (`varyNumberPairs`).
- Next film: St. Francis Dam, once #717 (colours) is merged and the slot is free.

## 25 Dec 2026, BOSS 2: #702 merged and live; more of what the voice says is drawn

- **#702 merged (6327aa0f), live account's build passed, pages 200 at 1366 and 390 px.** Johnstown (run 51658502740) = 8.6, 8.2 without the four counted scores, best so far (before: 8.0 / 7.1). Blank small-region maps, cards too quick to read and one spare photograph used many times are fixed after that film, so no film has shown those three yet.
- **New, `render/said-drawings.mjs`:** money, weights, speeds, percentages and large counts said in words are drawn, for any topic. Six scripts without a hand plan: 61 -> about 76 drawings. Not yet seen in a film.
- Tried and dropped: our own small model as an automatic drawing planner (Tacoma, 22 passages: 1 answer passed the checks, and it was wrong).
- Next: Teton film (voice 727) with this code, after the running Deepwater film 51698831831.
- **Boxes and arrows planned by the large free brain (`local/draw-plan.mjs`):** where a script has no hand-made visual plan, steps, parts and barriers the voice names become drawings. Three scripts measured: 9 kept, 7 good by eye. Not proven in a film yet (Teton has a hand-made plan).
- **Fixed after Johnstown:** the editor's transition into a scene is kept when a drawing covers that scene's first shot (19 of 54 were lost); two number cards back to back lose one only when it is too quick to read.

## 25 Dec 2026, YouTube's own rules kept for good, and the thumbnails made again (branch `claude/adoring-hopper-fn9f79`)

- **The broken part drawn in a round window** (same day, the owner's pick): `render/cause-details.mjs`, six drawings. Tried on Surfside and I-35W photographs.
  Night scenes no longer turn purple. Handoff for every later session: `docs/missions/YOUTUBE-HANDOFF.md`.
- **The owner's two reference thumbnails and his first upload (same day):** `storm()` gives our true photographs the references' light. The upload was
  watched frame by frame: 35 s of lecture before any question (`YOUTUBE-RULES.md` section 4). Orders for every area: section 13.
- **Fixed:** a title typed as the topic gave "What Really Happened at the Why 2?" (film 726's redo).
- **Rules:** `docs/research/YOUTUBE-RULES.md`: every answer of YouTube Studio's adviser with a verdict (taken, changed, rejected, to test) against our 2,570 films. It was right on death counts (0.82) and mistakes (1.24), wrong on leaving out the structure's name (1.10).
- **Thumbnails:** new first look, `render/thumb-panel.py`: words on a dark left side, the true failure on the right. Nine drawn from the real pictures of Teton, Deepwater and Johnstown and looked at, also at phone size.
- **Words and titles:** eight new claims with their sentence; death counts last; the title is about the fault ("The Mistake Nobody Caught for 40 Years"). No shared word between title and thumbnail while another line exists.
- **Wrong pictures:** 10 of 14 best moments of the Johnstown film were stock clips of other places; a stock clip is no longer the event unless its record names it. The same list feeds the opening.
- **Not proven:** the look in a new finished film; any click.

## 25 Dec 2026, Picture Down 10: one photograph once, and cards cut to the picture (branch `claude/pic-d10-reports`)

- **What:** bank builds compare photographs by what they show and keep the larger scan (`scripts/same-picture.mjs`); small stereo cards are read from the Library of Congress master and cut to one view; prints on a mount are cut to the print.
- **Proof:** on local copies of four live banks, 40 second copies left out (Johnstown 30 looked at, all true); 20 Johnstown mounts cut. Engine 1796/1796; render 1301/1312 (the 11 known browser tests); typecheck 0 errors; check passes.
- **Not proven:** no full bank build or film with it yet.

## 25 Dec 2026, picture team: second scene list replayed, and a plan that ended early on a full disk

- Stand-ins: Johnstown 66 of 120 scenes, repeat shots 71 -> 23; Deepwater 62 of 111, 69 -> 31; no tied real picture leaves either film (`commission/SEATING.md`).
- An untied real picture that loses its shot is first offered a repeat shot: full replan places all 128 scenes (J 66, D 62); 8 moved, 37 left; by eye 1 right, 6 weak, 1 wrong.
- Rehoming switched off (1 right of 8). Without ordered files the Johnstown plan is byte for byte main's. Waits for the owner's first test files.
- `streamToFile` hung on any write error and the plan exited 13; fixed with a test. No real ordered file and no render yet.

## 25 Dec 2026, picture team: ordered pictures can be seated (`claude/pic-commission-seat`, not merged)

- Index step (`local/commissioned-index.mjs`) and seating (`engine/src/ordered-pictures.mjs`); how to use: `missions/pictures10/commission/SEATING.md`.
- **Replay** of Johnstown run 51658502740's plan with stand-in files (403 shots): no list file = same plan as main (0 shots differ). With files: 21 of the 70 scenes on 22 shots (one clip on two); kept out 22 by a drawing, 21 by a real picture tied to the words, 5 by a name, 1 by a taken shot. 22 of 22 labelled; none under a name or a death.
- **Later the same day:** held scenes take a free shot beside them and second showings give way: Johnstown 28 of 70, Deepwater 29, Teton 18 of the 19 its script says. Repeat shots still open for new scenes: 58, 42, 73 (`commission/needed.json`). St. Francis and Old River have no replayable run.
- **Not proven:** no real ordered file matched, checked or drawn; floor and margin are guesses.

## 25 Dec 2026, Cinema 3D: the real place, rebuilt and filmed (branch `claude/pensive-hawking-gogriu`)

- **What:** `render/cinema/` builds the real ground of an event (USGS heights and aerial photographs, public domain), puts the structure on it, computes the flood (shallow-water equations) and films it in Blender on free runners: `cinema-3d.yml`, one spec for each place in `engine/data/cinema/`. No model call, no key, no money. First place: Teton Dam, 7 shots, 47 s.
- **In a film:** a film whose topic is that place shows each shot once, on the line that says it (`render/cinema/cinema-shots.mjs`, through the planned drawings' own door), with "3D RECONSTRUCTION" in the corner, the flood heard under it, and the kit telling the owner to answer Yes to "Altered or synthetic content". The clips live in the bank `cinema-teton-dam`; without them a film is made as before.
- **Checked:** computed peak about 79,600 m3/s (the script's sources: one to more than two million cubic feet a second, 28,000 to 57,000 m3/s; ours opens in 30 s for the screen, so it is higher; the kit says the timing is shortened). A 30 s test film put the shot on "the crest of the dam sagged" with its label and sound.
- **In a whole film** (run 51775456023, Teton v5, 27 min, on our own models only): 6 of 7 shots on their lines, sound 9.6. The film: 7.5, a draft (pictures 4.5, hook 6, motion 6, safety 0). The breaking of the dam itself was missing: its words are also said in the first second. Fixed in the entry above; not yet seen in a new film.

## 25 Dec 2026, one picture six times after #703 (claude/pic-distinct, not merged)

- Cause: the names rule had four quiet pictures for 17 shots (Deepwater 725). Most showings 6 -> 4 on a replay; distinct stays 220 (main) of 279. Details and what is not proven: `docs/missions/pictures10/distinct.md`.

## 25 Dec 2026, voices: Miles and Clara join the Text → Voice list, Emon and Maya leave it (branch `claude/clever-allen-jr5bwu`)

- The owner gave the choice away (CLAUDE.md, owner's decisions). Two new designed voices, no real person: Miles (medium man, 107-116 Hz) and Clara (light, soft woman, 214-225 Hz). Chosen from the designed voices by melody,
  phrase change, pauses and words over three full readings each; measured, not heard. Nothing deleted: Emon's and Maya's recipes, ids and previews still work for old jobs.
- All studio voices, New Documentary too, are now read by Qwen's own package at full precision (the C engine at int8 flattened them). GitHub's EPYC 7763 machines have no built-in bfloat16
  and took 90 minutes for four paragraphs, so the maker uses float32 there. Details: `docs/missions/voice-hero/STATE.md`.

## 25 Dec 2026: Maya voice, owner's explicit choice

- Existing Ember `zupona-narrator-f2` now visible as Maya, female #1; Rim #2. No recipe, original audio file, synthesis backend, or male choice changed. Owner auditioned the actual Ember 722 hook review. Verify picker, preview bytes and API dispatch; no new synthesis needed.

## 25 Dec 2026, the proof number "cards drawn" counts one list, not two (owner's yes)

- It compared 151 shots with any design flag against 37 shots of seven card types, so it failed on almost every film whatever was drawn. It now takes the renderer's own planned and drawn cards (3D included), and a drawn card that the critic found empty does not count as drawn.
- Not easier: Deepwater 51662354523 still fails it, now for a real reason (92 of 95, three sea maps found empty). The old count stays in the reason text, so older films can be compared.

## 25 Dec 2026, picture team: no strangers under a name, two judges, and longer shots taken back out

- **Deepwater 51662354523 (first two joins, and the drawings of #691): 8.5**, before 7.9; pictures 5.8, before 4.5.
- **Proof film 51675879715 (all of the team's work, longer shots too): 8.2**, pictures 5.3, 51 % of spoken things on screen. The longer shots (`claude/pic-d8-presentation`) are therefore not in main; the code stays on its branch. 9 stills stood still and pulled motion and grade down: that is #699's fault, fixed in main, not in this film.
- **By eye the fit is still poor:** 40 random shots each, 5 right in the first film and 4 in the second. The machine's "words shown" (81 % and 76 %) is far too kind.
- **Names:** while a person is named, no other people on screen; for the dead a quiet picture without people. Deepwater replay: 18 of 37 shots with strangers -> 0. A known office-holder's face does not stand under a line that is not about them.
- **Two free judges** (record title, then the picture) mark a wrong picture; they change nothing. 127 pictures judged by eye: 0 of 20 right ones refused, 34 of 67 wrong ones caught; 2.5 s a picture on a runner.
- **Subject of a topic** chosen right: Deepwater was "collapse", Silver Bridge "tower".
- 54 % of the pictured lines are things no photograph can show; the drawing plan for any script is BOSS 2's work.
- **Not proven:** the names rule in a finished film; open: the Texas City line shows the Deepwater fire.

## 25 Dec 2026, third Deepwater film (run 51698831831, code aadad1c5), #701 and #705 merged

- 8.6 (7.99 without the four counted scores); before it 8.47 / 7.82. Hook 6 -> 8.6 (title at 23.9 s), thumbnail 7.8 -> 8.7, pictures 5.8 -> 6, animation 6, grade 7. Motion fell 8.2 -> 6. Not Ready.
- Motion: one photograph without the `still` mark was joined up to 6.23 s against the limit of 6. The join now knows a photograph by its file.
- Short number cards ("2 miles", 1 s) could be read for about 0.4 s. The build now shortens with the card, the way out is shorter and short words are larger. Seen on stills.
- Three maps called "nothing drawn" were drawn: the check read them in mid-flight over open sea. A map is now read four fifths through. On this film's master the three are gone and the faint "2 miles" card is still caught, so cards drawn stays honest.
- The last three are not yet seen on a film.

## 25 Dec 2026, fourth Deepwater film (run 51779704511, voice 728, code c76b6a61 = #708 on main 9b2daa89)

- 8.64 (8.07 without the four counted scores); before it 8.59 / 7.99. Animation 6 -> 8.2 (103 of 103 cards drawn, 39 % drawings). Pictures fell 6 -> 4.5, motion 6, grade 7, the rest the same. Not Ready.
- Hook 8.6 on this film and on the one before it (not the same code).
- Pictures: 165 distinct of 260 (before: 225 of 280). Not from #708: a replay of the plan gives 171 of 285 pictures with it and without it. On main 9be8f10b with #708 it is 171 of 283, so the newer picture work does not bring them back yet.
- Motion: the plan keeps every still to 6 s. One 5 s clip had been joined up to 6.8 s, its file was too short, and a photograph took the whole 6.77 s. Next: a clip is never joined past its own length. One frozen stretch: maps and counted cards stand still once settled.
- #708 merged (52180410), production opened after it. Next change, not yet seen on a film: a clip is never joined past its own file (replay of film 728's plan: six clips over 4.9 s -> none; shots 392 -> 398, distinct 171 either way), and the zoom from space keeps closing in to its last frame (the frozen stretch was the sea map at 12:19).

## 25 Dec 2026, second Deepwater film (run 51662354523, code 0c03095b), #699 merged

- 8.47 (7.82 without the four counted scores); before it 7.89 / 6.99 and 7.94 / 7.02. Motion 6 -> 8.2, grade 3 -> 7, animation 5 -> 6, pictures 4.6 -> 5.8, thumbnail 8.7 -> 7.8. Hook still 6. Not Ready. The picture team's third join (#698) was not in it.
- Hook: the title card "Deepwater Horizon well" was widened to a whole sentence, judged too long and replaced by a picture, so the first title came at 1463 s. A title its brief wrote is now left alone (`writtenTitle`). Replayed on this film's own files: title at 23.9 s. Not yet seen on a film.
- Maps of a place at sea ended on empty dark water ("Gulf of Mexico" at 12 s) or on a coast too dark to see; the last stage now opens to the nearest coast and lights it. Seen on stills of this film's three maps.
- Left: animation is capped by the proof number "151 designed cards drawn of 37 planned"; the render also reports a 7.8 s shot against its limit of 6 s, 37 brightness jumps and 233 different pictures for 287 shots.

## 24 Dec 2026, picture team, banks of real pictures (after #698)

- **#698 merged and live** (64dc7f53).
- **Banks:** a bank takes only pictures of its own subject; a new subject can be built by name. Trial builds, 48 random files looked at, real pictures before -> after: Johnstown 14 of 36 -> 44 of 48, St. Francis 7 of 36 -> 39 of 48, Oroville 9 of 36 -> 40 of 48, Vajont (new) 48 of 48, Molasses 40 of 48 of the period and place (8 the disaster itself). Silver Bridge failed (about 1 of 48 shows the bridge): not to be stored.
- **Another structure's picture only on a line that names it.** Old River replay: 340 -> 2 shots, but distinct pictures 131 -> 38 and returns 44 -> 237, because only 33 of its 132 bank pictures are its own. No Old River film before it has more.
- **AI count for the upload** is taken again from the shots as drawn.
- Teton replay on main: returns within 600 s (holds not counted) 33 -> 2; the 196 same-picture pairs were one file.
- **Not proven:** no finished film with this code or with the new banks. Next: store the five good banks from main, then a film from `claude/pictures-joint-4` (shot length and camera moves) against Deepwater 51662354523.

## 24 Dec 2026, Deepwater with 77 drawings, the real film (run 51599706635), and what it broke

- 7.89 (6.99 without the four counted scores), a hair under film 711 (7.94 / 7.02). Up: animation 2.8 -> 5 (drawings 36% of the screen), safety 6 -> 10, sync 10. Down: hook 8.6 -> 6, grade 7 -> 3. Still low: pictures 4.6 (225 different pictures for 286 shots; 72.5% show their words).
- Causes fixed: a drawing covered the title card (the title came at 191 s); a photograph that replaced a refused clip while drawing stood still (motion 6, grade -3); impact sounds on drawings, which are never shaken, are now the whoosh; photographs on a former card's shot were read as text pages; an archive title that ends in the whole date now dates the picture. Not yet seen on a film.
- The first film with task 1's thumbnails step: 4 h 20 min in all, 355 is the limit of one job and the longest took 128 min.

## 24 Dec 2026, picture team (#692, #693 and the third join)

- **#692, #693 merged and live.** Bank clips can be opened by the eyes (Deepwater 0 -> 11 of 11), the bank's line pairs reach the plan (#686 did nothing without it), no lock on a one-word topic ("Flood"), real colour photographs are not recoloured, stills lightly sharpened, no 2.39 bars by default, archive cards cut to the photograph, tilted satellite strips refused. The last look only marks and warns.
- **Third join:** every AI picture says "Illustration", also after a swap while drawing (St. Francis plan 12 -> 34 of 34 shots). The nightly bank build ends in time and stores each topic when it is built (it had failed since 13 Dec; trial of two topics passed on a branch). The owner's library index holds 15,436 Drive files, but the library stays OFF in films: 14 hidden pairs, 8 better, 4 worse, 2 neither.
- Choice (`pic-d5-subject-lock`): no picture of the event on a line about the time before it; a title with the film's own names is never refused as a stranger. 20 hidden pairs: 9 better, 1 worse, 10 same; shots with a picture Old River 105 -> 108 of 392, Deepwater 241 -> 235 of 359.
- A bank build cut at its deadline never replaces a bigger stored bank.
- Baseline before all this, Teton 51591905593: film 7.9, pictures 4.3; words shown 75 %, distinct 67 %, returns within 600 s 62.
- New Deepwater bank stored (run 51621741374): 342 photographs, 34 clips.
- **Not proven:** no finished film has run with this code. Left: a proof film (Deepwater), truer banks per topic (`claude/pic-d3-banks`), shot length and camera moves (`claude/pic-d8-presentation`). State: `docs/missions/pictures10/BOSS.md` on `claude/pic-boss-notes`.

## 24 Dec 2026, Shorts handoff — stopped at the owner's request (draft PR #683)

- **Status: HOLD / NOT READY.** [PR #683](https://github.com/sayedmuntasim3-cmd/ai.x.com/pull/683) is open, draft, unmerged and conflicts with `main`. The owner rejected the actual Shorts reviews and directed the session to stop and leave the PR as a draft. Do not merge, deploy or treat it as completed without a new owner decision and a passing end-to-end quality review.
- Proof: the separate local follow-up patch passed 120 targeted software tests, but is not the remote PR head or an integrated main-branch CI result. The 32.91-second narration recut and 9.2-second 1080×1920 opening review were rendered; the owner rejected the visual/animation quality. The complete Short, voice quality and audience response remain unproven. No viral score or production-readiness claim.
- The draft and review artifacts are retained; no runtime code, other teams' work or production was changed by this handoff note.

## 24 Dec 2026, an engineering film explains with its own kinds of drawing (NEXT-3-STEPS task 5)

- Deepwater's plan has 77 drawings (was 19). Five new kinds in `render/graphics/engineer-kit.mjs` for every film: `gauges`, `trace`, `barriers`, `depth` (painted section through sea and rock), `links`. A row of 2 or 3 steps now stands whole in the frame (`timeline`).
- A number card or a place map the film drew by itself gives its place to the script's drawing (never the title map). No film law was changed. Replayed on film 711's own files: 10 drawings placed before, 77 now.
- A joined still stops at 6 s (motion 6/10 came from 7 s ones). A company's own guilty plea counts as the finding behind the word (safety 6/10). A film of a recent event is no longer told it lost its old pictures (grade 7/10).
- `docs/voices/v3/30-length-8-minutes` and `31-length-60-minutes` test the length range (task 7): parts of the checked Johnstown and St. Francis scripts, no new fact.
- Where a film may draw AI pictures, up to 12% of its shots may change a real picture of something else for a labelled drawing of the line, worst first, never for a stated fact. A self-test draws none, so this is unproven.

## 24 Dec 2026, AI drawings carry their licence, no topic borrows another's, short voices are warned about

- The studio's own FLUX drawings had no known licence and no source, so the upload kit failed `pictures-licensed` and `licences-safe`; worse, `ai-disclosure` said "no AI illustration on screen" (it knew only the owner's library). `drawnRecord` (`engine/src/illustration.mjs`) now names the model and its Apache 2.0 licence; `kit-credits.mjs` adds the model's page and counts them for YouTube's "Altered or synthetic content". Replayed on the owner's Teton film (run 51515395274): 3 unlicensed -> 0, 6 AI shots disclosed.
- A film takes only its own topic's AI pictures (`aiCandidates(topic, ...)`): that Teton film had been offered 38 made for the Hyatt walkway. Teton's bank has none of its own, so it now gets none.
- The voice form warns below 8 minutes (English and Bangla) and never blocks; self-tests do not pass through it. Seen in a browser at 2.5 min (shown) and 8.3 min (not shown). None of the three was seen on a new film yet.

## 24 Dec 2026, thumbnails reach the film (NEXT-3-STEPS task 1)
They were drawn 12 minutes after the film was sent, when the page had stopped looking (run 51515395274). Now drawn and sent before the film (drawing took 19 s there); the film page
shows them, wears the chosen one on the player and keeps looking until the delivery checklist is there; the film list shows it too. Seen in a browser with a made-up film; not yet in a real one.

24 Dec, later: live (#688). The live site's own list gives a thumbnail for 29 of 97 films (the rest have no thumbnail file); the page was opened over the real Teton film and shows its three.
Not yet seen: a new film whose thumbnails arrive before it. The judge now counts the thumbnails' photographs, not their files: Deepwater 51495794150 has 2, not 3, so its thumbnail score of 8.7 was too high.
25 Dec: full self-test films draw their thumbnails before the film is sent (run 51599706635; a self-test sends nothing, so arrival at the studio is unproven). Deepwater 51698831831 wore "11 DEAD"
on a photo titled "BSEE 10 Years After Deepwater Horizon"; a title that says "years after" now goes last, like a later date. Redrawn from that film's own pictures: three of the real fire.
Next film (51779704511, with that rule): the third thumbnail was a labelled diagram titled only "Deepwater-july-contain". The picture eyes now measure "drawn" (diagram, map, chart, newspaper, cartoon) and
from 0.4 on it is no thumbnail. Over 174 real candidates of 24 runs: drawings and printed pages 0.49-0.99, photographs 0.33 at most (a captioned Tacoma print), nearly all under 0.05.
A count of the dead on a calm picture of today ("22,000 DEAD" on a modern freighter, "10 DEAD" on a cooling plant) is no longer made: in a film about a work that stands it needs a black and white picture or a title that
shows harm (`deadBelong`). A picture no line may stand on takes no place, so Panama still gets three, all of the canal being built. Redrawn and looked at: Panama, Channel Tunnel, Hoover; Deepwater, Morandi and Surfside keep theirs.
Full film 51879659143 (with the drawn rule, no diagram this time): 8.68, or 8.13 without the four counted tens, not Ready. Its third thumbnail, "HIDDEN FAULT" on two calm ships, passed because our bank's plain title hid the
archive's name "Gulf of Mexico Oil Spill (82)". The thumbnail rules now read both (`realName`): of 225 real candidates only that one and a hidden "Flaring Operation" change. Redrawn: three of the real fire.

## 24 Dec 2026, the hand-picked clips of the event stay on screen

- `sharpSwap` sends every clip under 960 px of detail away. Measured on the live bank: all eight Deepwater clips read 384 to 576 px, so each one with a sharp spare would have become a still. A bank clip under 720 lines (only hand-picked ones can be) now stays and is counted in the log; every other blurred clip still goes.
- Checked with the real `guardTimeline` on the live bank files: 8 of 8 still move when they sit among stills. Put back to back, the "two of a kind in a row" rule still turns some into stills, as it should. They are soft (640x480 and 960x540). Not seen in a finished film yet.

## 24 Dec 2026, real moving footage of the Deepwater Horizon for its bank

- The Deepwater film had 2 moving shots; its bank held no video. A seed may now carry `clips`: hand-picked moments of real footage, cut by the bank's own `fetchExcerpt`. Eight moments of 5 seconds from four U.S. Coast Guard films (DVIDS, each page says PUBLIC DOMAIN): the rig burning at night and by day, fireboats, a survivor hoisted.
- Only the clips named in the seed (`isHandClip`, by id, never by a flag) may be 480 lines high, kept at their size; every other bank clip still needs 720. The picker gives one only a shot it can fill (`shortHandClip`), and the renderer adds no push, punch-in, drift or guard crop to it (`smallEventClip`): its guards read the night around the fire as burned-in bars and the hoist as a logo. A 4:3 clip still loses its top and bottom to fill 16:9, as every 4:3 film does.
- `picture-identity.mjs`: a page link that names its second (`#t=69`) is that moment, so two moments of one film are not refused as one picture.
- `quran-render.mjs`: a card's moving ground had no seed, so ffmpeg drew another one on every render; one stood still for 3.03 s and failed CI on this branch. The seed is fixed per shot (longest still stretch 0.4 s over 12 seeds, before 0.33 to 1.57 s from render to render). Colours and speed are unchanged.
- Run on the real files: all cut, looked at; a far night view was left out because the frame is almost all black. Not in the live bank until bank-build runs from main; not seen in a film. The three clips of the spill weeks wait for the rule that keeps them to spill lines (#665).

## 24 Dec 2026, the archive's film of the event is opened, not the hearing about it

- archive.org hits are opened 4 at a time (one request each) in the archive's own order, from 12 rows. For "Deepwater Horizon" that was hearings; the Coast Guard's film of the burning rig stood at number 30 of 38. `orderArchiveFilms` (film-media.mjs) now sorts 60 rows first: title names the event, public bodies before uploaders, a modern uploader's claim, second copies, talk and dramas last. Same licence filter, still 4 opened, nothing refused.
- `rerank.mjs` and `clip-probe.mjs` passed their own limit of 12 rows; they use the default now.
- Measured on live answers of 24 Dec (titles): Deepwater 0 -> the fire film first; Tacoma Narrows 2 -> 4 of 4 of the bridge; Hindenburg 1 -> 4 of 4 of the airship; Teton (1 hit) and St. Francis (2 copies of one film) unchanged; Johnstown the same facts, a 1926 drama now fourth instead of fifth.
- Limit: the archive's mp4 of the fire is 320x240 (its 640x480 original is a wmv the search does not read). The 7 clips from DVIDS (docs/research/FOOTAGE-DEEPWATER.md on claude/boss-resume) are the better copies. Not seen in a film yet.
Johnstown's plan got 13 more drawings (5 timelines, 5 charts, 3 maps: 25 -> 38), and its climax ("the center of the South Fork Dam gave way") now comes first in the list, because the three-in-five-minutes law had left it out. Counted on a made-up picture list at 150 words a minute: 26 planned + 15 said drawings, 244 of 1,728 s (14 %); the target is 35-55 %.
Teton's plan got 10 more the same way (18 -> 28): 26 planned + 14 said, 185 -> 235 of 1742 s (13.5%).
With the five kinds of PR #691 (gauges, trace, barriers, depth, links; merged into this branch) Johnstown's plan has 82 drawings; on the same made-up list 57 + 11 are placed, 24 % of the time. Teton's plan the same way: 66 drawings, 56 + 11 placed, 23 %. Every drawing was looked at; no film yet.
- An acted film is refused at the source (`archiveDrama`), not only sorted last: the 1926 Johnstown drama and the 1946 cartoon are out, the three factual Johnstown films and the Coast Guard fire film stay, and the next hit takes the place. The 1926 record says no word of drama, so "Name (year)" by a private person without a factual word is refused too.
- 24 Dec 2026 · codex/animation-pressure-and-flow · Deepwater 51461947355 baseline animation 2.1, 9% and 8 diagram findings. V5 text replay: 7 explicit clauses across 6 processes. 43 local tests and 6 canvas seek checks pass. Film scores pending.

- 24 Dec 2026 · codex/animation-joint-clearance · Tacoma script replay found 1 → 2 events (twist and collapse). Joint gap and torsional mesh tests included in 40 local passes. Existing layout gate 42/42. Browser CI and A1–A13 films pending, no run ID yet.

## 24 Dec 2026, dates, miles and volumes are drawn too
Three kit templates (`render/graphics/motion-kit.mjs`): `calpage` (a tear-off calendar turns to the day), `distance` (miles along a line, with a car's time at 60 mph) and `cube` (gallons, barrels, acre-feet or cubic yards in one cube beside the Statue of Liberty or the Empire State Building; the sizes are computed, 1 cubic foot = 7.48 gallons).
`render/said-drawings.mjs` reads them from the spoken words; a rate, square miles, a range, a depth in miles and "miles of canals" draw nothing. What is said in the film's first 12 seconds is no longer lost for later. Laws unchanged.
On finished plans: St. Francis 247 -> 296 of 1,806 s (with the clocks and sizes of #667), Deepwater film 711 224 -> 240 of 1,780 s. Not seen in a film yet.
## 24 Dec 2026, Deepwater comparison film 51495794150: 7.6 (7.0 without the four counted scores), before 7.9 / 7.0
Pictures 4.7 -> 4.4, animation 2.1 -> 2.4, retention 10 -> 6, the rest the same. Retention fell because two planned drawings stood 8.4 s against the 8 s limit: a planned drawing now ends at 8 s (`render/visual-plan.mjs`).
Pictures: 270 -> 240 different ones, held shots 29 -> 83: a picture of the days after that has no better one free now holds its neighbour. The bank has run dry (406 pictures, 186 unused, about 35 of them neither clean-up nor a view from space), so only more drawings or real rig pictures help.
`render/sharpen/swap.mjs`: shots measured side by side could all take one spare; it is counted when it is taken. Neither change is seen in a film yet.
## 24 Dec 2026, one silent server no longer loses a whole bank
Bank build 51509051409 (Deepwater) hit the job's 90 minutes and left nothing, not even a log; the run before took 62. The second run (51523157952) shows where: the owner's Drive library, 67 minutes on this step, because both were started without `--no-owner-library`. That step now gets 15 minutes. `scripts/build-bank.mjs`: each download is given up after 5 minutes, the last ones end
8 minutes after the deadline, an upload is given up after 2 minutes and tried again, files go up six at a time, a film with several cuts is fetched once; the step ends at 80 minutes so its log is kept. Picks alone, locally: 17 of 17, 8 clips, 7 s.
## 24 Dec 2026, a hanging package mirror no longer stops a film
Deepwater (51495794150): render part 6 failed after three tries of six minutes to install ffmpeg, all at the same silent mirror. `.github/scripts/install.sh` goes to another mirror from the second try, drops a silent connection after 20 s,
skips what the machine has, and says what a stopped try waited for. Used by the film, its render parts and the engine checks; tests with a machine whose first mirror hangs.
## 24 Dec 2026, where films stopped
The last 60 failed film runs: 52 delivered a private draft (only the quality verdict is red), 4 were test runs started with wrong inputs, 2 died on one shot ffmpeg refused (23 Dec 01:43 and 02:25), 2 on a re-make's join
(19 Dec). A shot that cannot be drawn now gets a stand-in card (`render-film.mjs` standInShot), and no film started after 23 Dec 02:25 stopped before delivery.
## 24 Dec 2026, times and sizes said in words are drawn
Scripts write numbers as words ("nine forty-one", "five thousand feet of water"), so passes that look for digits missed them. `render/said-drawings.mjs` reads them: a clock turns to the time, a size in feet is drawn to scale beside
a person, a bus, a football field, the Statue of Liberty or the Empire State Building (kit templates clockface, toscale). People and stretches of time said in words ("eleven men", "eighty-seven days") are counted out too. Found 18 in Deepwater and 12 in St. Francis; on their finished plans 12 and 7 found room under the film laws. Read by eye on
all 50 scripts for false hits (a street number, "above sea level", "did not begin at" draw nothing). Seen as stills; not seen in a film.
## 24 Dec 2026, a number drawn as what it counts
"11 men", "87 days", "37 percent" were words on a card. They are now one figure for each person, one bar for each day or minute, a hundred squares for a percentage (`render/number-drawings.mjs`, kit templates people, span, share):
only whole numbers the card says, at most 3 of a kind in 300 s, the same card at most twice; a flash of a card takes its time from the next picture. Seen as rendered stills; on Deepwater's finished list 9 cards change. The
scorecard counted those cards as drawn already, so its share of animation hardly moves (148 -> 155 of 1780 s). Not seen in a film.
## 24 Dec 2026, planned drawings keep their whole time
Deepwater (51461947355): the long-shot split cut 3 of its 9 planned mechanism drawings in two (first half a photograph, three steps in 3 s). A drawing planned with the script is no longer split, and a three-step
one stays to the end of its sentence (6 to 8.5 s, `render/visual-plan.mjs` planSeconds); on that film's words planned time 114 -> 124 s. Oil-well lines may now draw the kit's cement, well and mud-window drawings
(`render/explain-shots.mjs`); on Deepwater itself still 0, its planned drawings already fill the 3-per-300-s law. Unit tests; not seen in a film.
## 24 Dec 2026, the thing itself before the days after (Deepwater, run 51461947355)

- 208 of 410 picture shots showed the days after (clean-up, birds, protests, meetings), most under lines on the well and the men. Cause: with a topic lock on, a picture had to name Deepwater or Macondo, so 0 of about 3,300 ranked candidates were general footage (Teton had no lock and 112 such shots); the bank's clean-up photographs filled the rest.
- The lock now also passes a general picture that names two engineering things the narration itself names (one definite: a derrick, not "oil"), claims no disaster and names no other place (`topic-lock.mjs`, rule d). The later gates (another place, another event, a stranger, never said) are unchanged.
- `engine/src/after-event.mjs`: a picture of the days after is the last choice for a line that speaks of something else; `render/after-pictures.mjs` checks the finished plan once more. Never an empty shot.
- Measured on finished plans, not on a new render: Deepwater 191 shots wrong for their line, about a third changed by the last check alone (repeats and satellite views are not used as replacements), the rest had nothing better in the bank; Teton 0 changed. The render log lists every general picture and its shot (`General pictures:`). How much general footage now comes in is NOT measured: it needs a new film.

## 23 Dec 2026, faces, newspaper pages and drawing titles (St. Francis, run 51416961984)

- A tall picture of a person was cropped to the frame's width and panned down: three times the eyes were out of frame. Its upper two thirds now stand whole between the bars over a blurred copy (`showsPerson`, `prepareStill`). Looked at on that film's four portraits.
- Whole newspaper pages (theatre notices, shoe adverts) stood under lines on the leak and the inquest. A page now stays only where the voice speaks of the news (`render/press-pages.mjs`); the repair fills the other shots.
- The step titles of the drawings lay under the film's lower black bar. Drawings are told how high the bars are and keep drawing and words between them; the drawing is somewhat smaller. Looked at on that film's four drawings. None of this seen in a new render yet.

## 23 Dec 2026, one picture no longer stays on for minutes

- St. Francis (run 51416961984, 7.5, not Ready): picture 1805.48 s, sound 1805.50 s, cards on their words to the end, so #655 holds in a whole film. But one house stayed from 3:23 to 5:10 and one canyon photo from 14:39 to 17:15: a card of plain words took the picture beside it, and that shot was the next card's "picture beside", with no limit (208 held shots, 827 s of 1805).
- `render/hold-limit.mjs`: a held still ends after 9 s (the critic's own limit); the next held shot takes another still of the film or its topic bank, by its words, then the least used. A viewer's comment is never lent to other lines.
- Measured on that film's own final plan, not on a new render: longest time on one still 106.5 -> 11.5 s, most used still 33 -> 10 shots. The number of different pictures stays about 57: more pictures of the event are the next need.
## 2026-12-24: a flame stays orange on the thumbnail

- Deepwater (run 51461947355) got a green flame on TH-B: our colour step took the fire's own orange for a cast. Fixed in `render/thumb-pop.py`.
  Gas flared off weeks later is no picture of the explosion any more, and "burned for two days" is a third line. Redrawn from that film's own pictures; not yet seen in a new film.

## 24 Dec 2026, maps of a place at sea
Deepwater film (run 51461947355, 7.9; 7.0 without the four counted scores; best is Teton 8.0 / 7.1): the zoom from space ended at a street's scale, so its maps of places at sea were a flat blue plate. The zoom now stops while a coast is
in view (`render/space-zoom.mjs` seaLevel). Seen on real tiles for the rig and the gulf; not in a film. Same film: runs of one picture over 9 s are down to one (9.4 s).
## 24 Dec 2026, three false pictures of the St. Francis film
Found by the frames session: earth-dam cutaways in a concrete-dam film (now taken off from the visual plan's `structure`, or from what the narration says the dam is made of), a viewer's joke held 30 s over the
families asleep below the dam (a comment card is no longer a donor for held beats), a report page reading "closely, J" and "bomb" (now the sentence that cites the report). Unit tests only; not seen in a render.
## 24 Dec 2026, a name only on its own picture
The St. Francis film wrote "Hoover Dam" over the St. Francis Dam, "Pacific Ocean" over a street, and "St" and "J" alone (found by the frames session). A name label now needs the picture's own title to say it,
checked again after the renderer's picture swaps; "St." and initials belong to the name (`engine/src/word-lower-thirds.mjs`). Unit tests only; not seen in a new render (the running Deepwater film started before it).
## 23 Dec 2026, one picture held for a minute
St. Francis film (run 51416961984): 871 of 1805 s were runs over 9 s of one picture. A held beat past 9 s now takes another picture (`render/card-laws.mjs` spreadHolds: under 3 showings, 60 s apart);
a planned drawing is no longer dropped for a plain word card beside it; a crop is never wider than an odd-width file (that lost two sound pictures and blocked the film).
Proof: unit tests; replay on the film's own list, photo runs over 9 s 710 -> 375 s. Not seen in a new render.
## 2026-12-23: a failure is shown in pictures of its own time

- St. Francis (run 51416961984) got three thumbnails of one 2006 rock. Later pictures and other works of the story now come last (`offTheHour`),
  and a mere size is no line for a failure. Redrawn from that film's own pictures: three different photographs of the broken dam. Not yet seen in a new film.

## 23 Dec 2026, motion: no cut sentences on cards
Film 705's timeline held cards like "Not know how deep the hole was" and "Thing that was protecting everybody else."
(the 7-word cap cut inside clauses). A card is now cut only at a clause edge; with no such phrase the picture behind it
plays instead (the captions carry the words). Checked: unit tests, the phrases from that timeline. Not seen in a new render.
## 23 Dec 2026, the picture left the voice by 100 seconds

- Old River film (run 51360071052, 36 minutes, 7.0, draft): from 0:40 the picture ran 96 s ahead of the voice, 100 s at the end, and the last 1:40 had no picture. No gate saw it.
- Two causes, both made again from the run's own files: a shot planned at 0 frames (a 7 ms remainder behind a drawing) was joined as an empty file, and that broke the clock of all
  that followed; and a map card came out 41 of its 140 frames long.
- `render/picture-clock.mjs`: every shot is counted before the join (a short one holds its last picture, one of no frames is left out), and every part and the whole
  picture are measured against the plan. A wrong clock is timed again by its frames; a picture that still does not fit is refused. Why that card stopped early is still open.

## 2026-12-23: the thing is asked for by its bare name

- The Old River film fell back to the older thumbnails: no event picture showed the structure itself. "Old River Control Structure 1973 flood"
  is now also asked for as "Old River Control Structure", and the log says why when no new thumbnail can be drawn.

## 23 Dec 2026, the picture ran 97 s ahead of the voice (Old River, run 51360071052)

- Measured on the finished file: picture 2061.4 s, sound 2161.2 s. A planned drawing ended 7 ms before its scene, so shot SC0002-3 had 0 frames; its file held
  no picture, and `concat -c copy` then gave 2,892 frames of part 1 one and the same time. From 0:40 to the end every picture stood under a line 97-100 s earlier.
- So that film's picture readings (3.9, 64 empty stretches, 27 casts, "14 out of place") compare pictures with other lines: do not use them as a baseline.
  Fourteen other saved timelines read (22-23 Dec runs): none has a 0-frame shot. Teton 51286365009 keeps its time (picture and sound 1307.4 s).
- Now a shot under 0.2 s gives its time to the one before it, a 0-frame file is never joined, and a join whose length is not the plan's stops with
  "PICTURE CLOCK" instead of delivering (`engine/src/picture-clock.mjs`). The same segments joined without the empty one: 136.8 s, was 40.4 s. Not yet seen in a new film.

## 2026-12-23: thumbnails for any subject, by themselves

- Sixteen subjects through the automatic chain, thumbnails looked at while fixing. Silver Bridge found no usable Commons picture and got none. Ten had fewer than three lines to wear; Tacoma got 1 of 3.
- New true lines (wind, age, warning years before, how few, how big), famous names known, the failure itself asked for, no toys, medals or clean-up.
- Details, limits and what is not yet seen working: `docs/research/THUMBNAIL-STYLE.md` section 12.

## 23 Dec 2026, one stumble no longer costs a film

- Checked the last ten film runs: two died in the parts (an ffmpeg refusal, fixed at 04:12 by "one refused shot never stops a film"); since then all six ended as delivered drafts.
  Still open was the machine side: an install, a hung program or a lost part had one try, and one lost part cancelled the other fifteen.
- Now installs try three times, a part and the join twice with a time limit each, a half-written shot is thrown away before the second try, and a lost part no
  longer cancels the others. Proven with a stand-in `node` (`render/second-try.test.mjs`), not yet by a real stumble.

## 2026-12-23: the lasting thumbnail recipe, and no weak third thumbnail

- 3,008 thumbnails read by the free picture model against each channel's own usual views. One large, recognisable broken structure does better
  than mud and rubble (63 of 100 pairs, 50 is chance). Recipe, numbers and limits: `docs/research/THUMBNAIL-STYLE.md` section 11.
- `pictureTurns` (`render/thumb-pop.mjs`): a much weaker picture waits until the best one has been shown again, closer. Redrawn on two real
  films: Teton's third thumbnail moved from a grey rock to the breach itself; I-35W's three did not change.
- Tried and dropped: the same model choosing among our own pictures. It put a smeared frame before a sharp photograph.

## 2026-12-23: two false thumbnail claims (a warning after the event, work hours as deaths)

- Deepwater v5 offered THEY WERE WARNED from a warning written 6 years after the explosion. "Warned", "knew" and "ignored" now refuse what the sentence
  itself dates after the event, or what investigators, a board or a report say with no date before it. Johnstown's written warning 8 years before stays.
- Oroville (voices 09 and 13) offered 2,000,000 DEAD from "the repairs took more than two million work hours". "Took" now needs people or lives after it.
- Every narration in `docs/voices` run before and after: only these two claims went. A report whose date the sentence does not settle is refused too:
  a missed line costs less than a false one.

## 23 Dec 2026, thumbnails and titles after 2,570 films of the niche

- Measured which titles and thumbnails beat their own channel (THUMBNAIL-STYLE.md section 10; views, not clicks). Thumbnails now wear the fact only this event has
  first: on the last Teton narration BULLDOZERS SWALLOWED and 80 BILLION GALLONS go before THEY KNEW. Old brown prints get a cold world. Equal titles follow the measured order, not the alphabet.
- Found on the way: "80 billion" in a narration was read as "80 1,000,000,000". Fixed in `inDigits`.
- Drawn again from the saved Teton pictures only; not yet seen in a new film.

## 23 Dec 2026, stock thumbnails that never arrived

- Teton run 51285631230 chose its pictures without seeing 960 thumbnails, 943 of them Pixabay's: 240 refused with HTTP 429, 703 never asked before the 600 s ran out.
- 24 downloads at once met the refusals and each worker slept by itself. Now a 429 rests the whole host once, crowded hosts have their own small pool
  (Pixabay 8), and every shot's best candidates are downloaded before any shot's last ones.
- Proven with a fake host only (60 of 60 pictures after a refusal, the other host not held up). The next film's "Eyes:" line shows the real number.

## 23 Dec 2026, a picture of another named place stays under its own line

- First whole film with #585 and #596 on main (Teton run 51285631230): 8.1, was 7.8; still a draft (animation 2.1, pictures 5.6, safety 6). Shots that show their
  line 38.9% -> 71.5%, different pictures 144 -> 209, nine moving cutaways, no dedication page, no "9.3 and", a clean date card at 8 s, no unread picture.
  The free critic left 178 of 319 shots unjudged. The gate's own blocks: repeats, 13 logo clips, 1 empty stretch, 3 small pictures, relevance 60%.
- Watching it: about 60 shots showed Hoover, Owyhee or Parker Dam, Niagara Falls, Trail Ridge Road or a Philadelphia square under lines about Teton. One line names
  Hoover Dam, and that cleared it for the whole film; falls, roads and parks were never read. Now a record that names another landmark stands only under the
  line that names it, or one about such things in general ("its other dams"), and never enters the shared pool the repair steps draw from.
- "united states" in a search counted as two matching words, so a USS carrier, a bank and a hospital passed as on-topic. It counts for nothing now.
- On that film's saved picks the rule refuses 42 of 271 and keeps the 7 that belong to their line. Not yet seen in a new film.

## 2026-12-23: picture records through the join (claude/r5-picture-evidence, from #610 and #587)

- A film drawn in parts lost what the parts changed: on run 51247132161 both spare swaps (SC0006-2, SC0084-3) were still recorded as the dropped file in the joined timeline. Parts now report the final picture, the join takes it and settles credits again; a reused segment carries it in its note.
- A spare carries its line's measured score (0 of 859 before, 859 after on that run's candidates) and must reach 0.25 when the film measured any (that run had none under it, so no spare was dropped). A spare or a held picture no longer keeps the old picture's score; a shot that fell back to a card is recorded as a card.
- Already on main, not ported: cross-line candidate sharing, single-option reservation, look-alike and borrowed limits in repeats (#587); playable start of a spare (spareIn). Unproven on a full film.
## 2026-12-23: why 141 of 318 shots of Teton run 51286365009 were "not judged"

- The eyes look at the cut (84 pictures: 79 fit, 2 miss, 3 without a readable answer), and only then does the fill put in 138 more
  (69 nearest unused, 69 a second use). Nobody looked at those: 138 + 3 = 141. The eyes had used 253 s of their 12 minutes.
- Also in the log, 99 times: "our own brain does not do this stage (V4)". Choosing by titles is refused on purpose in `local/own-brain.mjs`, so
  with the outside brains off, judging by words does not happen. Left as it is.
- Now `lookAtFills` (`render/asset-rank/rerank.mjs`) looks at the filled pictures in the time left. A refused one changes only for another of the
  shot's own that the eyes accept; with none it stays and is recorded as a miss. Expect more honest misses, so the relevance number may fall.
- Not proven: no film has run with it. At that run's 2.8 s a look, 138 looks are about 6.5 minutes.

## 2026-12-23: Teton film 684 (run 51286365009, main b13106a6: has #617, not #621)

- Average 8 again, not Ready. Against run 51247132161: hook 8.6 = 8.6, thumbnail 8.7 = 8.7, pictures 3.7 -> 4.9, grade 7 -> 6 (one more warning:
  an impact without a shake), animation 1.9 = 1.9, safety 6 = 6. 141 of 318 shots were left unjudged, so the picture score is not a fair measure.
- The 6 "empty" stretches, each looked at: 326, 613 and 1069 s are the old zoom and 294 and 699 s a dark aerial (both fixed in #621, after this film);
  387 s is real, small words on black for 4.8 s because the graphic hid its clip (fixed on #595, not merged).
- Third thumbnail still "A CRACK", now on a blurred 480-line film frame: its outline earned the "one clear thing" bonus. Small old film no longer gets it.

## 23 Dec 2026, #585 merged (122f98cb)

- Batch 6 is on main: pictures chosen for their own line, the hook, animation 1-5, eight dam cutaways, white balance, held footage, clean on-screen names.
- 2,732 tests, CI green, preview opened (lock page), the studio opened locally with 0 page errors.
- Not Ready yet: the last whole film scored 7.8. Teton run 51285631230 on main is the first whole film with all of it; compare it with 51244825434.
- "Workers Builds: ai-x-com" is two Cloudflare accounts under one check name, and the check shows whichever wrote last. On main today every red one
  (122f98cb, b13106a6, 7c272146, dcf79ae4) is account 254c7e, whose previews are on sayedmuntasim4; the live site is account b0a8f4 (sayedmuntasim3).
  So a red check is not proof that the live site missed a deploy, and a green one is not proof that it got it: read the account in the check's link.
  Why the second account's build of main fails is only in its dashboard. The live site answers 200 on `/` and `/api/health`; its version is behind the lock.

## 2026-12-23: small words on black, the rest of them (film run 51286365009, 387 s)

- The rule that lays words over a picture (SC0074-1) covered only cards of words. SC0051-1 was a date stamp ("1973 · the rock showed its hand"),
  so it stood five seconds on black. Date stamps, and numbers set as type ("12 miles", "3,000 feet"), now sit over the picture beside them too:
  2 date stamps and 12 number cards of that film were bare. Drawings, documents, maps and callouts keep their own ground.
- Proof: test in `engine/test/card-text-short.test.mjs`; four of the film's own cards drawn over its own pictures and looked at. No whole film has run with it.

## 2026-12-23: the three "black or empty" stretches of the Teton film (run 51247132161), each looked at

- 418.5 s was real: the `zoom` transition (18 in that film) ran into a few dark pixels of the middle, black blocks for about 5 frames.
  It now pushes in and clears over the next shot, which is already playing (`zoomThrough`, `render/render-film.mjs`).
- 44 s was a drawn viewer's comment, read as a blank picture; it had also been sent to the colouriser and came out purple. Both fixed.
- 294 s was a dark aerial photograph: a frame whose lights and shadows are 80 or more apart is no longer "empty". Cards and black frames still are.
- Not proven: no whole film has run with it.

## 2026-12-23: what the first whole Teton film with the new opening, white balance and held footage showed (run 51247132161)

- Against run 51131939625: average 7.9 -> 8, hook 6 -> 8.6, colour casts 37 -> 0, small pictures 6 -> 0, flicker 7 -> 0, frozen clips 14 -> 0,
  black or empty stretches 6 -> 3. Grade 8 -> 7: a new warning, 69 named transitions (3.17 a minute, at most 3). Other sessions' work is in it too.
- Fixed here: a colourised print is softened before the film look (loud colour 2.2 % -> 0.4 % of the picture on 22 of the film's own files);
  a photograph under 640 px is no longer a thumbnail while a large one is there; the creator's own media keeps its colour.
- Not fixed: pictures 3.7 and animation 1.9 (other sessions); aerial scans shown with their film borders (0:42, 4:54).

## 23 Dec 2026, no screen-saver stock (on top of codex/picture-line-fit)

- Teton run 51131939625: 251 of 320 picture shots were filled without any check of the line. About six minutes were neon tunnels, wormholes, tulips, vineyards.
- The metadata guard now also refuses screen-saver art and garden close-ups, unless the film's own searches ask for them. On that film's picks: 68 shots, 219 s refused, no archive picture among them.
- The line floor alone (#587) would have made 205 of 320 picture shots cards of words. A shot nothing fits now takes the nearest unused
  on-topic picture of the whole film (every gate passed, similarity 0.17 or more, stock 0.20), then a fitting one again outside the repeat window.
- No topic typed: the film's own subject "Teton dam" was not read as a name, so "dam" was glued to every search and no line could use its own words. Fixed.
- Stock from another country, the seaside or a pet stays out unless the narration speaks of it.
- Replay of run 51145296277's saved searches (no render, 315 shots): different pictures looked at 373 -> about 1,850; shots that show their line 29.5% -> 59.7%;
  different pictures chosen 149; 93 shots still find nothing, most of them mechanism lines that want a diagram. A whole film is still to prove it.
- First whole film (run 51227907365) stopped while drawing its second shot: the logo's corner was cut before the archive film's matte, whose
  box was measured on the uncut frame. The matte is cut first now; the same part draws past it on the same plan.
- In that film the stock library was asked "Teton dam cracked rock" before "cracked rock water flow", so 823 searches were never made and 133 shots
  found nothing. Named shots now ask stock only the line's own words. Next: 12 of the empty shots explain a mechanism the kit can already draw.
- Watching the redrawn minute showed "So", "And", "By" and a lone "11" as on-screen names. A lower-third is now a name, a date, a clock time or a
  number with what it counts, once per film: 76 on that plan became about 45 readable ones. "June 5th" is no longer drawn as a count of 5.
- Eight cutaway drawings for dam films (core, key trench, grout curtain, water around the barrier, arching soil, filter, first filling, uplift) in the
  same style as the piping one. With no topic typed the film's subject was only "collapse", so dam drawings were refused; the subject now includes the
  structure the narration names most. On the Teton plan explained seconds go from 47 to about 90 of 1,307: better, still far from the 35% target.
- First whole film (run 51244825434, before the cutaways): it drew to the end and scored 7.8, not Ready, against 7.9 for run 51131939625. Hook 6 -> 8.6,
  match 33% -> 38.9%, pictures 3.9 -> 3.5, animation 1.7 -> 2, safety 7 -> 4 (one absolute claim in the script, two quoted YouTube comments), and 101 of
  319 shots went unjudged because the free critic ran out. It was held as a private draft: two pictures could not be read.
- Found by watching it, fixed at the root, not yet proven in a film: two neighbouring shots of one picture enlarged the same file at once and one read it half
  written (both failed shots); a spare from the 1976 film started at second 0 and showed its dedication page; "Between 9.30 and 10" became a card "9.3 and";
  a date card at 8 s ended its first line in an empty box (now designed type, and plain cards draw line by line);
  1,022 of 3,554 thumbnails were never looked at because the 300 s download time ran out (now 600 s, hosts in turn).
- White balance (#589) leaves a picture the owner supplied in its own colours: his red photo came out brownish and a test caught it.

## 23 Dec 2026, Quran word highlight (the useful part of PR #95, ported onto today's main)

- Before: the renderer could light each word as it is recited, but the word times of the alignment never reached it, so it never did.
- Now they reach it, only where they belong: one time per word, inside the ayah's own bounds, never on a repeated ayah. Else the
  ayah is shown whole, as before. The word count matches the shown text in 5,870 of 6,236 ayat; the other 366 stay whole.
- A word turns gold whole. The old sweep ran left to right, so an Arabic word lit from its last letter (seen in a drawn frame).
- Not measured on a real recitation yet: the frames were drawn with made-up word times.
- Not taken from #95: its older renderer (main's is newer, and #95 has broken escapes) and script/voice-reverb.mjs (the reciter's voice is not processed).
- #4 (all its 30 archives are already in engine/src) and #6 (two notes, already in CLAUDE.md or out of date) need no merge. Nothing is deleted.
## 23 Dec 2026, codex/picture-line-fit

Run 51203522196 chose 67 of 319 shots before fallback. Score the shared pool on each receiving line, enforce the existing 0.25 floor before selection, protect scarce matches and keep refusal, identity and news limits through fallback. The ranker suite covers these cases. Replay of the metadata guard on run 51131939625 flagged 44 entries (129.7 s), including SC0089-3, and left five cave or metro entries for the line checks. Full film, card count, contact sheet and preview still pending.

## 2026-12-23: held footage plays on (milestone 4, finish defects)

- Root cause of the archive film's dedication page coming back, and of 2 of the 3 "text slate" failures on real clips: a card that holds
  the film clip beside it was drawn as a still, from the file's FIRST frame. 14 shots (61 s) of Teton run 51131939625.
- `engine/src/held-footage.mjs`: held footage plays on from where the shot before it stopped, and stays inside the file.

## 2026-12-23: one white balance for the whole film (milestone 2, grade)

- Root cause: `render/look.mjs` could match casts, but the renderer only ever passed light to it, so no cast was corrected.
- `render/white-balance.mjs`: each picture's cast is measured and only what stands out is taken back (natural warmth and green stay).
- Measured on frames of the real Teton film (run 51131939625): shots far from the film's colour 33 of 123 -> 2. Not yet seen in a whole render.
- Seen on the way, for the picture sessions: that film shows abstract neon tunnels and kaleidoscopes from stock (SC0051-1, SC0078-2, SC0085-2, SC0088-2, SC0158-2).
- A picture the owner or creator gives keeps its own colour (CI caught a red photo turned nearly grey, `own-pictures.test.mjs`).

## 23 Dec 2026, Story brain M5: measured on the real 23-minute Teton film

Before: run 51111500013 (main 29a21df0, no story brain). After: run 51131939625 (Batch 4 at 819fb1b6, with story brain M1-M4).
Same script, same robot voice. Batch 4 also carried other sessions' work, and other films ran at the same time, so the
average is not ours alone. No separate film was run: it would have repeated this one.

| Dimension | Before | After |
|---|---|---|
| thumbnail | 8.5 | 8.5 |
| title | 10 | 10 |
| hook | 8.3 | 6 |
| retention | 10 | 10 |
| script | 10 | 10 |
| pictures | 3.9 | 3.9 |
| animation | 1.9 | 1.7 |
| motion | 5.5 | 8.5 |
| grade | 7 | 8 |
| sound | 8 | 9.6 |
| sync | 10 | 10 |
| safety | 0 | 7 |
| packaging | 10 | 10 |
| **average** | **7.2** | **7.9** |

- Facts (ours): claims backed by a source 0 of 88 before, 49 of 87 after. Fact desk: 53 claims, 34 confirmed, 0 contradicted, 19 with no clear source.
- Title, chapters and Shorts (ours): "Why the Teton Dam Collapsed in 1976" became "The Dam That Failed the First Time It Was Filled"; 15 chapters
  ("Few Feet", "June 3") became 9 story turns; the first Short opens on the collapse, not on a contract.
- The scorecard cannot see that gain: title, script and packaging were already 10 by house rules that count, not judge.
- Reading the list by hand found two mistakes of the fact desk, fixed here: "more than 3,000 feet" was confirmed by a 4,000-ft
  channel (now the dam's own 0.6 miles), and "six of the victims died by drowning" was not read as six.
- Still open: hook 6 (the cold open's proof reads 0), pictures and animation, all with their own sessions; a robot voice's "loess" is heard as "Lois".

## 23 Dec 2026, codex/picture-repick-proof

Post-render replacement now requires a measured score for the selected ID. It checks file windows, archive copies and the four-picture news limit, and clears verdicts belonging to discarded footage. Three regression cases failed before the fix. All 14 autofix tests pass. Pending full film verification.

## 2026-12-23: thumbnails, the subject stands out (follow-up of PR #568)

- Outline of the one clear thing per moment (`render/moments/cutout.py`, IS-Net, free, CPU); crop and words chosen together.
- Pictures with one clear thing rank higher; pictures full of people rank lower; blaming claims never sit on people.
- Looked at on Teton Dam and I-35W run data. Not yet seen in a whole film run.
- **The cold open of #568 never ran in a real film** (run 51131939625: "cold open: not used"; hook 8.3 -> 6): `renderFilm` did not hand
  `moments` to `guardTimeline`. Our local check had called the cold open directly. Fixed, with a test through `renderFilm` that fails without it.
  That film opened on the archive film's dedication page. Its missing title card by 40 s was already fixed in `hook-pace.mjs` on main.
- The thumbnails of that film were the real breach; its third one showed a grey box behind the words, now a smooth shade.

## 2026-12-22 · BOSS 12 · claude/motion-no-freeze (job: retention and motion)
- Measured on four real 23-minute Teton films (runs 50648004699, 50845485678, 50848271300, 50856029460): motion 6, 5.5, 6, 6, capped by frozen cards.
- **The opening line.** Three of the four films opened on "In December of 1971, a construction contract worth about $39 million was awarded." and only one on
  "At 11:55 the crest of the dam sagged, and collapsed into the hole." The cold-open picker counted a number and the word "million" higher than the collapse.
  Fix (engine/src/teaser-voice.mjs `pickTeaser`): the failure told as it happens wins; paperwork, money, supposing and other people's disasters lose. On the
  20 voice scripts in docs/voices, 16 now open on the failure or its first seconds (before: 1 or 2; with main's
  648b77ce, which fixed Teton the same day: 2. Its words are merged into the one rule here). The two Orovilles (nothing collapsed), Johnstown v2 and one
  St. Francis do not.
  Note: `hook` in film-score gave the contract opening 8.8 and the collapse opening 8.4, so that number does not see this. Judge the opening by reading it.
- **Frozen cards.** The "1973" date plate stood still 3.6 s in every film, and paper stand-in cards did in film 545. Cards that are one still drawing now push in
  slowly (`CARD_DRIFT` in render/render-film.mjs; motion-kit graphics are not touched). The real card of film 572 drawn before and after: 3.6 s frozen -> none.
- **The plate's words.** It read "THOUGHT. THEN IN THE ROCK SHOWED / 1973"; now "THE ROCK SHOWED ITS HAND / 1973" (render/graphics/date-label.mjs).
- **The end.** The last picture fades out over about a second (`closeSoftly`); three of the four films stopped dead on a bright picture.
- **The opening's pace.** 9 to 11 cuts in the first 30 s against the winners' 3-8. `calmHook` (engine/src/hook-pace.mjs) gives a surplus plain shot to the
  picture before it, never a number, a graphic or a chapter, never past 6 s: 11 / 9 / 10 / 9 -> 10 / 8 / 9 / 9 on the four real plans. Where it stays at 9, only
  a picture held past 6 s or a lost fact would bring it down.
- **First whole render, run 51117744681 (voice id ...591, all three branches together):** motion 8.5 (was 5.5-6), 0 frozen stretches, retention 10 (our own
  model, not YouTube data), opens on "At 11.55 in the morning, the crest of the dam sagged...". Hook fell to 6: `calmHook` had folded away the title card at
  21 s. My mistake; a title is never taken now, with a test. Ceilings of the ruler itself: motion gives 8.9 when 100 % of the film moves, the hook about 9.3.
- **Second whole render, run 51156623535 (voice id ...592, title and loudness fixed):** hook 8.8, retention 10, motion 8.6 (0 freezes), sound 9.3, sync 6; average 7.7.
  The file itself, measured on its own: -14.1 LUFS, -1.5 dBTP, range 4.2 LU (films before: 2.2-2.7). Title at 21.4 s with its hit. Sync was one doubled "10 years"
  card; fixed after this render, replayed to 0 off, which should also bring sound to about 9.6. That last step has not been seen in a new render.
  Still blocked by the gate: four pictures could not be fetched or were text slates (pictures' owner). Weakest: animation 1.7, pictures 3.7.
- Seen in that film, not this job's: the map card prints its own brief, "DIAGRAM CARD IDAHO" (17 s), and word labels read "Within" and "Two" (graphics' owner).
- Found, not changed: 8 of the 22 `critic.flicker` hits are the light-leak transition and 8 are document cards arriving, both designed; `finish.no-breath` lists
  clips the renderer already moves. Both belong to the critic's own rules, so they are left for a decision, not quietly loosened here.

## 2026-12-22 · BOSS 12 · claude/sync-ripple (job: sync)
- Measured on four real 23-minute Teton films (runs 50648004699, 50845485678, 50848271300, 50856029460): sync 6, 6, 10, 10. Off their word: "240" 1.63 s
  late (films 572 and 545) and a doubled "4 million" 1.65 s early (572). Cause: `landNumbers` gave up when the ONE shot beside the number was too short.
- Fix (engine/src/sync-snap.mjs): up to 4 neighbours pass the time along; none falls under 1 s, none may take another number off its word, frames stay exact;
  when the next shot already says the same number on its word, the early double is folded away. The hits on the cuts move with them (render-film.mjs applyLandNumbers).
- Proof (replay on the four real timelines, not yet a new render): off by more than 0.3 s 1 / 0 / 2 / 0 -> 0 / 0 / 0 / 0; frame totals unchanged. 4 new tests.
  One older test changed: its first shot was 3 s long and can now give time, so it is 1 s in the test to keep checking the "nobody can give" case.
- Two whole renders with all three branches: run 51117744681 sync 0 of 15 off; run 51156623535 1 of 14 off ("10 years" on its word, then a second "10 years"
  card 0.9 s late). The late double is now folded into the first as well: the six real timelines replay to 0 off, frames unchanged. Not yet seen in a new render.

## 2026-12-22 · BOSS 12 · claude/sound-arc-master (job: sound)
- Measured on four real 23-minute Teton films (runs 50648004699, 50845485678, 50848271300, 50856029460): sound 6.1, 6.8, 7.2, 8.3; loudness range 1.9-2.8 LU;
  effects 0 of 10 in all four. Two of them (545, 578) were mixed again whole, with their own voice, music and timeline, before and after:

  | film | loudness range | loudness | true peak | voice over the bed | effects | sound score |
  |---|---|---|---|---|---|---|
  | 545 before | 2.2 LU | -14.3 | -0.9 | 18.7 LU | 0 | 6.7 |
  | 545 after | **4.2 LU** | -14.1 | -1.4 | 16.7 LU | 10 | **8.8** (sync 2.6 is the sync branch's) |
  | 578 before | 2.7 LU | -14.3 | -1.5 | 17.1 LU | 0 | 8.3 |
  | 578 after | **4.2 LU** | -14.1 | -1.5 | 16.9 LU | 10 | **10** |
- **THE EFFECTS RULE CHANGED, so read that column with care.** `sfxViolations` now counts a riser and the hit it lands in as one effect (GESTURE in
  engine/src/sound-score.mjs). Broken rules on the four films: new rule 22 / 33 / 29 / 27 -> 0; by the OLD rule 30 / 38 / 36 / 32 -> 8 / 5 / 7 / 5. Scored by the old
  rule, effects would still be 0 and the totals 7.1 (545) and 8.3 (578). Loudness range, peaks and clarity are plain measurements and changed no rule.
- Why it was flat: `loudnorm linear=true` leaves linear mode without a word when its gain would pass the true-peak limit, and re-levels the film second by second
  (a 5 LU mix came out at 2.3). Now: the voice's own peaks are held first and its loudness given back (`voicePeakFilter`), then one gain and a true-peak limiter
  (`staticMaster`, render/mix.mjs). The join's sound step also takes about half the time (one encode, not three).
- The collapse was taken from a chapter flash (134-185 s) or the largest number (528 s). It is said at 688-691 s, and `collapseFromWords` finds it there, so the
  tension act, the 1.5 s of held breath and the boom sit on the real moment.
- `settleEffects` (engine/src/timeline.mjs) is the last word on effects: gestures 8 s apart, none on a spoken number, the collapse keeps its boom.
- **First whole render, run 51117744681 (voice id ...591, 21.8 min, all three branches together):** the scorecard gave sound 9.6, but the file itself measured
  -12.4 LUFS with a clipping peak of +0.4 dBTP, while the report said -14.1 / -2.9 / range 1.7. The mix was right (-14.11, range 4.3) and the last step spoiled it:
  `measureMaster` read sound and picture in one filter graph, ffmpeg 8 rebuilds that graph where a joined part's colour tags change, and the meter's last
  summary was only the film's last stretch, so +1.8 dB was added. Reproduced exactly with ffmpeg 8.0.1. `wholeFilmLoudness` now reads the sound alone; a test
  joins two parts of different format and fails on the old code. Every joined film since the runners got ffmpeg 8 may carry a wrong loudness number.
- The opening's title card keeps a hit of its own (an impact; a whoosh or click when a number is being said). On films 572 and 578 the 8 s rule had silenced it.
- Not checked: local/sound-proof.mjs and narration-master.mjs still use `linearLoudnorm` and may have the same silent fallback.

## 2026-12-22 · BOSS 12 · claude/sync-ripple (job: sync)
- Measured on four real 23-minute Teton films (runs 50648004699, 50845485678, 50848271300, 50856029460): sync 6, 6, 10, 10. Off their word: "240" 1.63 s
  late (films 572 and 545) and a doubled "4 million" 1.65 s early (572). Cause: `landNumbers` gave up when the ONE shot beside the number was too short.
- Fix (engine/src/sync-snap.mjs): up to 4 neighbours pass the time along; none falls under 1 s, none may take another number off its word, frames stay exact;
  when the next shot already says the same number on its word, the early double is folded away. The hits on the cuts move with them (render-film.mjs applyLandNumbers).
- Proof (replay on the four real timelines, not yet a new render): off by more than 0.3 s 1 / 0 / 2 / 0 -> 0 / 0 / 0 / 0; frame totals unchanged. 4 new tests.
  One older test changed: its first shot was 3 s long and can now give time, so it is 1 s in the test to keep checking the "nobody can give" case.

## 2026-12-22 · BOSS 12 · claude/motion-no-freeze (job: retention and motion)
- Measured on four real 23-minute Teton films (runs 50648004699, 50845485678, 50848271300, 50856029460): motion 6, 5.5, 6, 6, capped by frozen cards.
- **The opening line.** Three of the four films opened on "In December of 1971, a construction contract worth about $39 million was awarded." and only one on
  "At 11:55 the crest of the dam sagged, and collapsed into the hole." The cold-open picker counted a number and the word "million" higher than the collapse.
  Fix (engine/src/teaser-voice.mjs `pickTeaser`): the failure told as it happens wins; paperwork, money, supposing and other people's disasters lose. On the
  20 voice scripts in docs/voices, 16 now open on the failure or its first seconds (before: 1 or 2; with main's
  648b77ce, which fixed Teton the same day: 2. Its words are merged into the one rule here). The two Orovilles (nothing collapsed), Johnstown v2 and one
  St. Francis do not.
  Note: `hook` in film-score gave the contract opening 8.8 and the collapse opening 8.4, so that number does not see this. Judge the opening by reading it.
- **Frozen cards.** The "1973" date plate stood still 3.6 s in every film, and paper stand-in cards did in film 545. Cards that are one still drawing now push in
  slowly (`CARD_DRIFT` in render/render-film.mjs; motion-kit graphics are not touched). The real card of film 572 drawn before and after: 3.6 s frozen -> none.
- **The plate's words.** It read "THOUGHT. THEN IN THE ROCK SHOWED / 1973"; now "THE ROCK SHOWED ITS HAND / 1973" (render/graphics/date-label.mjs).
- **The end.** The last picture fades out over about a second (`closeSoftly`); three of the four films stopped dead on a bright picture.
- **The opening's pace.** 9 to 11 cuts in the first 30 s against the winners' 3-8. `calmHook` (engine/src/hook-pace.mjs) gives a surplus plain shot to the
  picture before it, never a number, a graphic or a chapter, never past 6 s: 11 / 9 / 10 / 9 -> 9 / 8 / 9 / 9 on the four real plans. Where it stays at 9, only
  a picture held past 6 s or a lost fact would bring it down.
- Found, not changed: 8 of the 22 `critic.flicker` hits are the light-leak transition and 8 are document cards arriving, both designed; `finish.no-breath` lists
  clips the renderer already moves. Both belong to the critic's own rules, so they are left for a decision, not quietly loosened here.

## 2026-12-22 · hook, grade, thumbnail, finish · claude/serene-goldberg-szniyh
- **Before (real Teton film, run 50845485678):** average 7.3; hook 8.4, thumbnail 9.5 but false (a Hoover Dam photograph).
- **Root cause:** `shotOnTopic` counted `brief`, our own narration text, as the picture's record. 196 of 346 shots passed; 38 without it.
- **Moments (new step):** `render/moments.mjs` looks at the event's own pictures and films once (OpenCLIP, free) and keeps the seconds
  where the thing fails. The cold open and the thumbnails both use them. Local check on Teton: 654 pictures looked at, 14 kept, real breach first.
- **Thumbnails:** new layout from a study of 680 niche thumbnails (THUMBNAIL-STYLE.md section 9); claims carry their proof sentence.
- **Fixed:** a swapped shot kept the old picture's title and credit (40 of 302 shots); a clock time shown as the first hard number;
  "DIAGRAM CARD" printed on map labels; the scorecard gave full marks to an off-event or black and white thumbnail.
- **Not proven yet:** a full film with these changes has not run; scores after are unknown.

## 22 Dec 2026, Story brain M1 + M2 (branch claude/kind-euler-2o8r0j): checked facts before a film renders
- Found: all 50 topic packs said `verified: true`, but 0 of 62 `keyNumbers` carried a page address, every map point was 0,0, and
  the hand-made packs' `timeline` was our own shot script, so the claim ledger let a script prove itself.
- M1 `local/fact-pack.mjs` + `engine/src/fact-pack.mjs`: opens official reports (`engine/data/fact-sources.json`, a data line per topic),
  Wikipedia and the pages it cites, Internet Archive full texts. Free, no key, no model. Writes numbers, dated events, places with real
  coordinates, people, the cause chain in the source's own words, and where sources disagree. 14 packs saved in `engine/data/fact-packs/`
  (Vajont and Sampoong had no seed line: they came from the topic name alone). `withFacts()` hands them to the planners in the topic
  pack's own shape: hand-written fields win, only empty places are filled. The run writes `run/fact-pack.json`.
- M2 `engine/src/fact-check.mjs`: each date, toll, size, sum and cause in the narration is held against the opened sentences before the
  pictures are planned; `run/fact-check.md` lists them with quote and link, the film page says how many to look at. No word is changed.
  The claim ledger now takes its verdict from this check, and names only from opened pages.
- Measured on the 10 v2 scripts + Hyatt (417 claims): 250 confirmed (60 %), 2 flagged (Deepwater 4.9 vs 4.1 million barrels;
  Hyatt 114 vs NIST's 113 dead), the rest "no clear source", never called wrong. With every number changed by 30 % on purpose, about 13 %
  still found a coincidental match (Teton worst, 1 in 4: its reports hold thousands of numbers). That is the known limit.
- Not proven yet: a full film run. Weak: the cause chain is thin where only news pages open (Boston, Tacoma).

## 2026-12-18 · BOSS 11 · claude/b11-integration
- BOSS 11 started: 5 workstreams (launch film, sound, gate, motion/grade, launch kit). Resume state: docs/b11/STATE.md.

## 2026-12-18 · BOSS 10 · claude/keen-cori-yq7syc
- **Owner's order (via BOSS 9, confirmed by the owner):** one area at a time, finished and measured on a real film,
  merged, then the next. Order: 1 mechanism/animation, 2 motion, 3 thumbnails, 4 a full 23-min film, then sound, banks, speed.
- **Step 1 animation, PR #485 merged.** Before: Jeddah Tower film 25646314 animation 0/10 (87% plain cards; run
  49984214689). 7 megaproject drawings + 3D specs; maps for every named place (GeoNames, exact name, big places only).
  Offline on the same words: drawn shots 21 -> 50 of 187, mechanisms 2 -> 33. Real proof: Jeddah re-run 50200009549 (running).
- Merged #482 (eyes budget, Groq 3 pictures) and #481 (BOSS 9: film covers the whole voice) after CI + preview + prod health.
- **10-min voice → 7-min film (2dfa4afb), root cause:** the edit pack saved on Dec 16 cut the script at exactly 40,000
  characters (it ends at 0:07:00, 420.7 s). The cut was fixed on Dec 14 (00468d0) but reached main only later, so this
  pack stays cut, and every re-make renders only that script: 91 shots / 420.7 s instead of 130 / 598.4 s (frames of the
  8 parts add up to 12,622 = 420.7 s). The first film was full (598.4 s).
- The fix is BOSS 9's **PR #481** (`coverVoice`); not duplicated. Checked on the real saved pack: the script goes from
  420.7 s to 598.44 s (22 scenes from the film's own picks). Its tests pass, CI green, mergeable. No other 40,000 cut
  is left on main's film path.
- Film c9260a04 (Golden Gate, 740 shots, run 49996811846) died in the pictures step (eyes killed at 25 min, step
  limit 60). BOSS 9's #476 already saves partial verdicts and fits the eyes before the step's end; not duplicated.
  Added on top: **one eyes budget for all 3 rounds** (each round got the full budget again, so it could still outrun
  the step), and **Groq vision's 3-picture limit** (batches of 4+ skip Groq without a wasted 400 call).
- Proof: tests pass (eyes, vision-pool, full `npm test`); real long-film proof pending.
- Not taken (other team): #477 re-make teaser bug (606.9 s vs 596.6 s), #478 motion/sound.
- 2026-12-18 W2 (b11-sound): music bed filled into every act (fillActBeds), act levels widened + compensated, held breaths 0.6-1.2 s, risers into numbered reveals; proof LRA 2.2->3.5 LU. No whoosh-per-cut (PR #489 owns it). Open: voice clarity margin 6 LU (gate 12).

- 18 Dec, B11 W5 (launch kit): finish job now flags unsafe/unknown picture licences (upload-kit.md top, credits.txt, kit.safety), long films get chapters every 60-90 s from the timeline, three title styles (how/why/what-gap), voice Shorts 45-58 s. Tests pass; real-film proof waits for the Teton film.
- 2026-12-18 W3 (claude/b11-gate): night beam flash is not glitch/flicker, archive stills judged against archive grade, cards capped at 7 words, card runs/template repeats broken by held picture; picture relevance 25% + samePicture bank repeats belong to the pictures owner; open: unfilled/2 s black/logo need W1 report.
- W4 (b11-motion-grade): stills re-framed in beats (no framing over 4 s), narration energy drives move speed, one shared vignette+grain across all eras/sources (render/look.mjs unifiedFinish). Colour untouched: W3 keeps the cast detector.
- 2026-12-18 W2 r2 (b11-sound): clarity margin 6.0->15.7 LU (shared SIDECHAIN, voice ride by act), LRA 4.1; merged integration; fixed render.test (silent-black cue kept).

## 18 Dec 2026 — Archive A (branch claude/archive-reach): archive reach
- Cause (run 49996811846, Golden Gate): each slow archive was asked ~450 searches, one per shot query, through its own rate limit
  (Internet Archive 30/min, LoC gate 5 s per call and 1+3 calls per search, open archives 30/min) → 394 of 447 skipped, 29 of 60 min.
- Fix 1 `engine/src/archive-harvest.mjs`: each slow archive (Internet Archive, LoC, open archives, NASA, engineering archives) is asked
  ≤80 questions about the film's subject ONCE (≤100 s, in parallel), then every shot's search is answered from the pool (no limiter,
  never "skipped"); capped live fallback for names the pool lacks. `ZUPONA_HARVEST=off` restores the old way. Wired in rerank.mjs via `startHarvest`.
- Fix 2 LoC provider: the search answer already holds the rights text, so the 3 per-record requests are gone (4 requests → 1).
- New provider `engineering-archives` (open-archives.mjs, recipes in open-archives-recipes.mjs): LoC HABS/HAER/HALS, and on Commons
  HAER, HABS, Bureau of Reclamation, Army Corps, TVA, USGS, NOAA Photo Library, FEMA, NTSB (public domain; small ones only when the query points there).
- Benchmark `scripts/archive-benchmark.mjs` (60 representative Golden Gate + Jeddah archive-style lines, real archives, 12 workers):
  before: 912 candidates, 545 on-topic, 49/60 queries with one, 53 LoC skips, open-archives 1322 s of search time.
  after: 2135 candidates, 2053 on-topic, 55/60 queries, 0 skipped anywhere (engineering archives alone: 587).
  Not shown by 60 queries: at film scale (450) the old way is rate-limited; real-run numbers follow after merge.
## 18 Dec 2026, Archive B (branch claude/archive-bank-every-film): a bank for every film, safe licences only
- Evidence: Jeddah 25646314 (run 50233509756): the re-make step printed `run bank: no topic, nothing written`; the first run read the bank
  only when a topic was typed (`o.topic`), so a no-topic film harvested nothing the plan or the renderer could use. Safety 5 of 13.
- Fixed: (1) `local/voice-film.mjs` names the subject with `filmSubject` when no topic is typed, harvests that bank (`ensureTopicBank` takes
  `subject`), passes the bank to the picture providers (`bank.topic`) and writes `run/topic-bank.json` for it. (2) `scripts/run-bank-and-lock.mjs`
  (the re-make) names the subject from `run/words.json` and finds the same bank. (3) Licences: `bankLicence()` read every unknown or missing
  licence as "Public domain" and "CC BY-SA 4.0" / "CC BY-ND" passed `checkLicense` (they contain "cc by"); now a closed list of known ids
  (`bankLicenceSafe`) gates `bankFillList` and the bank provider, and SA / ND / NC are refused. The `cc-by` / `us-gov-pd` ids that scored
  "unrecognized" in the Jeddah scorecard were already fixed by 1ababf18 (same day).
- Not touched: eyes, matcher, query wording, providers (other teams).
- Real run after PR #502 (Golden Gate, run 50336211212, job 155276579450): archive searches **0 skipped** on every archive (before: IA 394, LoC 396,
  open-archives 363 skipped); search phase **751 s** (before 1735 s); Candidates **110,551 found / 29,440 kept for the eyes** (before 96,374 / 19,191).
  Harvest was thin on the CI runner: IA 26 asked (8 failed, breaker closed), LoC 12 asked (10 failed: LoC throttles), open-archives only 15 asked in 146 s
  (~10 s a call), engineering-archives 40 asked / 8 found. Left: wikimedia (2009 s lane time, 60/min) and pixabay (1059 skipped, stock) now set the pace;
  IA/LoC failures from the runner need a gentler pace or a retry; open-archives fans out ~35 sources per question (slow) — trim to the fast ones.

## 18 Dec 2026, BOSS 12 (branch claude/sharp-galileo-2uyz77): sync 6 -> back to 10
- Split: motion (W4), sound LRA (W2) and the "BLOCK undefined" gate bug are BOSS 11's (#507); BOSS 12 owns sync only. Resume file: docs/missions/boss12/STATE.md.
- Cause (measured, not guessed): sync-audit was 100 % in both films; the 6 is the proof cap `syncOffsets` (1 graphic number off).
  Run 50322966865 (film 487): card SC0002-1 "12 billion gallons" at 8.833 s, "12" said at 10.44 s (-1.607 s). The plan job HAD moved
  it ("Numbers on the word: SC0002-1 8.833->10.367 s", plan.log), but the auto-fix round (render-chunked.yml) re-drew its parts and the
  join WITHOUT `--timeline plan/timeline.json`; the join then rebuilt the timeline with no repair pass, so Phase 4 (landNumbers) never ran.
  16 Dec (run 49866534126, sync 10): its auto-fix round changed nothing (`changed: []`), so nothing was re-drawn. Not retention, not the hook shot plan.
- Fix 1 render-chunked.yml: each auto-fix round makes the one plan again from the fixed picks (`--write-timeline`), and the re-drawn
  parts and the join read it (fallback to the old way only if the plan cannot be made).
- Fix 2 render/render-film.mjs: Phase 4 is `applyLandNumbers()`, run by guardTimeline AND by the no-plan join path, so a join can never drop it again.
- Proof: render/land-numbers-join.test.mjs replays the real card and words (card moves onto 10.37 s, hit moves with it). npm test, typecheck, check pass.
  Real-render proof: next (a typed-topic film on this branch).
- 18 Dec 16:5x UTC BOSS 12: sync cause found (auto-fix re-draw without plan); fix 04a26099 on claude/sharp-galileo-2uyz77; proof run 50340242999
- BOSS 12 real-render proof, run 50340760210 (self-test "dam", topic "St. Francis Dam", same sample as the baseline):
  sync **6 -> 10** (sound-score sync: 1 number card, 0 off, worst 0.073 s; before: -1.607 s). Two auto-fix rounds DID re-draw part 1
  (round 1 changed 2 shots, round 2 1), the exact case that lost the timing before. Other dims on this run (not BOSS 12's): title 10,
  hook 8.6, retention 7.5, script 8, pictures 3.9, animation 2.1, motion 8.9, grade 8, sound 9.3, safety 9, packaging 8, thumbnail not
  measured; average 7.8. Gate: draft; its blocks are pictures (relevance 31 %, samePicture, unfilled), card laws, and LRA 1.5 (BOSS 11 W2 fix not on main yet).
- BOSS 12: PR #510 merged (8732f105) after #507; the conflict with BOSS 11's card laws was resolved by keeping both (applyLandNumbers, then card laws).
  CI on the PR: platform, engine, Workers Builds green; the preview landing page opened in a browser (200, switch present, 0 page errors).
  On main, "Workers Builds" failed for 8732f105, although its tree is identical to ed5b6c4e, whose preview build passed, and no worker/public
  file changed: a Cloudflare-side build failure (the log is only on the dashboard). Production still answers 200 (/ and /api/health).
  It will rebuild on the next push to main. Owner: if it stays red, open the Cloudflare build d27d13b6 in the dashboard.

## 18 Dec 2026 — Archive A, round 2 (PR to follow)
- Harvest: one retry after 3 s, 40 s per call, 150 s budget, Internet Archive 2 at a time 1.5 s apart; open archives no longer fan out to the 15
  Commons categories (Wikimedia and the engineering archives cover Commons) — recipes only LoC + Internet Archive; Pixabay 100 → 80 a minute so a 429 stops closing it.
- 2026-12-19 W3 round 2 (claude/b11-gate-2): run 50332059096 gate blocks re-checked on its timeline and real frames: caption-over-photo no longer a dark card, shadows at a photo edge no longer 'unfilled', drawn flashes/shakes/beat cuts no longer glitch/flicker, sentence-alone-on-black held over picture, black film-negative stills swapped, empty crew finding dropped, final beat split. Open: SC0163-1 download, relevance/word match (pictures), loudness (W2).

## 19 Dec 2026, BOSS 12 job 2: motion freeze cap (a number cut in half)
- Sync still 10 on the newest film (530, run 50414059205, worst 0.0067 s): #510 holds.
- Evidence: film 530 motion 6 = proof cap "freezes 1 against 0"; the freeze 0.73-3.1 s is SC0001-1, the cold-open stat card
  "Guarded dangerous coasts for more than 2" (counter) on black. Narration: "...for more than 2,000 years." `cardLine` split
  clauses at EVERY comma (engine/src/shot-plan.mjs), so "2,000" became "...more than 2" + "000 years"; the card counted to 2 and held still.
  W3 r2 `holdPlainCards` leaves it (a card with a digit stays), so it was not fixed on main.
- Fix (engine/src/shot-plan.mjs): CLAUSE_COMMA / CLAUSE_MARK: a comma or point between two digits is part of the number (card lines and the
  timeline labels, which had the same [,.;] split: "80,000" -> "80", "3.5" -> "3"). `numberLine` falls back to the voice's own
  qualifier+number+unit ("more than 2,000 years", "80,000 acre-feet"). Dates still give no hard number. Test in engine/test/shot-plan.test.mjs.
- Not BOSS 12's: grade 6 on film 530 (4 finish warnings, W3/W4), pictures, animation.
- Brains: 4 of the last 7 film runs died on the free brains' daily 429 (e.g. 50417298041); no extra film started by BOSS 12 while the quota is out.
- Jeddah bank (asked by Boss 10, from Archive B): `engine/src/bank-seed-auto.mjs` KINDS — a script that says "tower/skyscraper" (or bridge, dam, tunnel, rail,
  offshore, nuclear, ship) twice or more also searches its KIND (supertall skyscraper construction, tower crane, pile foundation, concrete core ...); the kind's
  own words join `mustSay` so these pictures pass the topic wall. Tested (bank-seed-auto.test.mjs); not yet measured on a real bank build.

## 22 Dec 2026, story brain M3 + M4: story doctor and packaging from the story
- M3 `engine/src/script-doctor.mjs`: ten measures (cold open, stakes, open questions, answers, slow stretches, people, mechanism, turns, ending, ear), notes
  line by line, an improved version by rule (his words only), and by the free brain part by part behind a guard (no new number, name, quote or scene detail;
  whole part back; kept only when the whole script scores higher). In the studio's Script coach tab, with the fact check (kept pack, else Wikipedia live),
  and `local/script-doctor.mjs`. The brain's key stays in the Worker (`/api/coach` with `doctor`).
- Measured on the ten v2 scripts, rules only: 7.0>7.7 Johnstown, 6.3>7.7 Teton, 7.2>7.5 Oroville, 7.0>7.4 Deepwater, 7.5>8.0 Silver, 6.6>6.9 I-35W, 6.3>6.6 St. Francis,
  8.2>8.4 Champlain, 6.4>7.6 Boston, 7.3>7.8 Tacoma; no new flagged fact. The score is our own ruler, not a view forecast. Slow stretches stay the weak dimension (1-5).
- Three topics no film was made about (Quebec Bridge, Vajont, Sampoong), short drafts with one wrong figure planted in each: 3 of 3 caught with the true
  figure, no false flag. Fixed on the way: "killing 75 people" was not read as a toll; "Of the 86 workers, 75 died" counted 86 as dead; a wrong dam height
  in a short sentence was missed; two right Teton dates were flagged by a looser date.
- M4 `engine/src/story-packaging.mjs`: before, the kit offered "Why the Oroville Dam Collapsed in 1968" (it did not collapse; it was 2017) and chapters like "April of
  Nineteen". Now a title carries only the year and verb the narration proves, with the line that pays it; shapes weighed on 1,423 core videos (reference data of 28 Nov, YouTube API);
  chapters about every 2.5 min (the niche's median, was 60-90 s) at the story's turns, named by its own questions; Shorts are the three strongest moments, not one per third.
- Fact packs: sentences with e-mail addresses or phone numbers are no longer kept (removed from the saved packs too).
- Not proven: that better scores bring more views. The free brain's rewrite on Teton scored 8.0 against 7.7 by rule, still clumsy in places: read before voicing.

## 23 Dec 2026: titles when the topic is typed with its year
- Why: Old River ("Old River Control Structure 1973 flood") got one title in all. The year stayed inside the name, so the event word was not seen: "What Really Happened at the
  Teton Dam Collapse 1976 in 1976", and the film's own facts were not used.
- What: `dropYear` (`engine/src/story-packaging.mjs`), used for story and fact titles. Titles for the five v5 scripts typed with the year, before > after: Old River 0 > 5, Teton 3 > 8,
  Johnstown 3 > 6, St. Francis 2 > 8, Deepwater 1 > 5 (the kit run on the scripts, no outside candidates).
- Two false titles stopped: "Why 15 People Died in the Deepwater Horizon Explosion" (15 died in Texas City, 2005; the rig lost 11) and "The Dam That Lasted Only Two Weeks" (the inquest
  did). A sentence dated in another year gives no toll. "More than 400" keeps its "more than".
- New shapes for a structure that held: "A Hole the Size of a Football Field Under the Dam", "Why the Old River Control Structure Almost Failed".
- Not proven: that these bring more views; no full film has been made with them yet.

## 23 Dec 2026: the Deepwater picture bank (run 51406435463) had no picture of the burning rig
- 400 files: cooking oil, spacecraft, old poems, 64 deep sea animals, beach clean-up; not one of the rig on fire. The limit was filled in the category's own order.
- Seed: a `mustSay` wall (246 of the 400 pass), `refuse`, and nine hand-picked U.S. government pictures (rig on fire, rescue, top kill, relief rig, hearing, capping gear).
  One file on Commons titled "rig on fire" (15010938489) shows oil burnt on open water: refused.
- For every topic: inside a source, clips come first, then picks, then files whose own title names the event and what happened (`showsEvent`), then the rest.
- Not proven: the bank must be built again after this is on main; no film has used it.

## 23 Dec 2026: 43 test files were never run by CI
- They were in no list of `package.json`. All run now (about 20 s more on four cores); `scripts/every-test-runs.test.mjs` fails when a new one is left out.
- One had been failing unseen since the credits changed (`render/kit-finish.test.mjs`): its two expected texts now hold the author, which the product already wrote.

## 23 Dec 2026: hand-picked bank pictures were lost without a word
- Second Deepwater bank (run 51426428498, 386 files): the wall worked (530 refused), but none of the nine picks was in it and the log did not say so. Here the same
  originals came down (8 of 9; the diagram was refused as small), so the runner's crowd of downloads is the likely cause; the status was not logged, so it is not proven.
- Now a Commons pick asks for the 1920 px copy first and the original last, is asked for again alone when missing, and its loss is printed with the reason (`picks kept: n of n`).

## 24 Dec 2026: rules file every worker reads first
- Added `AGENTS.md` at the repo root (English and Bangla): the owner's working rules for every person and AI (max 2 sessions, one owner per area,
  check before building, prove one film first, work counts only when merged, merge when tested together, fix or revert breakage, always report,
  measure on a real film, keep this log). Linked from the top of `CLAUDE.md` and `README.md`. No runtime code or landing page change.
- 24 Dec 2026 · codex/animation-audit-24 · Spoken tank/lock levels, slab impacts, sampled text margins and section scheduling. 51 local passes, three browser launches blocked, static layouts 42/42. No new film score.

## 24 Dec 2026: stuck PRs and branches sorted (rules in `AGENTS.md`)
- Merged after testing together with main (engine 1761 tests, render/worker tests, layout, build): #694 (AGENTS.md), #687, #691, #690 (work-log conflict
  resolved, both entries kept), #695 (stranded branches: `claude/r5-flash-reading` critic fix and notes from 9 branches). Live build on main failed twice
  (also once at 15:48 on #692) with the same tree building as a preview; it passed again on #695, so production now runs all of these.
- Not merged, with the reason: #693 and the `claude/pic-d*` branches (picture team, working now); `claude/modest-johnson-fh6ou8` (drawings, working now);
  #611 and #674 (animation; conflict with the newer animation code, need their author); #683 and #675-#682 (Shorts test: drafts marked partial, #683
  conflicts); #665 (author: needs a film first; conflicts); #646 (new voice: owner's yes needed); #612 (duplicate: already in main, merging would undo
  newer edits); #610, #587 (old picture drafts, picture team's area); #95 (CI fails); #4, #6 (unmerged on the owner's order).
- Branches without a PR: 120. 7 are already in main, 61 conflict with main (old rounds, replaced by later merges), the rest are listed above or are live
  voice experiments (`claude/clever-allen-jr5bwu`, `dot/jisan-qwen-premium-experiment`) and old picture or Quran fixes (`fix/quran-word-timings-to-renderer`
  fails its own test on main). Nothing was closed or deleted.

## 25 Dec 2026: Picture Down 10 (stored banks)
Cut bank builds are now weighed by usable pictures; newspaper search capped at 6 min; kinds refused after looking at 48 pictures of each live bank; 53 Teton report pictures added. No upload, no film has used them. Notes: docs/missions/pictures10/d10.md.

## 2026-12-25: broken-frame blockers of films 724 and 725 (branch claude/pic-gate-frames)
Detail: docs/missions/pictures10/gate-frames.md. True and fixed: opening clip refused with no reason, black night
still, caption-strip framing. False and fixed: flash/fade "black", transition "flicker", night "unfilled/tilted".
Left: prove on the next full film.

## 25 Dec 2026: Picture Down 10 (report pictures)

Johnstown +35 (ASCE 1891 report, McLaurin 1890) and St. Francis +26 (1928 commission report) public-domain report pictures; Teton refuses 1872 views and old paintings. Local picks builds clean; no live bank build yet. Details: docs/missions/pictures10/d10.md.

## 25 Dec 2026: release gate, same-picture pairs and out-of-place (claude/pic-gate-pairs)
Deepwater pairs 137 -> 76 (hash false alarms from the vignette, a numbered series); out of place 4 -> 1 and 16 -> 6; the rest is lack of pictures. Notes: docs/missions/pictures10/gate-pairs.md. Not rendered.

## 25 Dec 2026: Picture Down 10 (print pages, AI library order, Old River)

Banks refuse pages of print; the owner's AI library comes after real pictures; Old River +15 public-domain Corps figures (picks build 70/70). No live build with these yet. docs/missions/pictures10/d10.md.

Same day: Johnstown +17 pictures without people (LOC, HABS/HAER, Sanborn 1886), for lines that name a person. Picks build 52/52; no film yet.

## 25 Dec 2026: thumbnails on a finished film, and the heart of a flame
Film 728's thumbnails drawn again with main's code (thumbs-redo run 51835178889): one real fault, the white-hot middle of the fire went grey-green
inside a yellow edge. Fixed in `storm()` (`render/thumb-panel.py`). New full film with the new look started on main: run 51835145964 (id 751,
Deepwater v5, self-test). Its own thumbnails are drawn without this fix; redo them with thumbs-redo when it ends.

## 25 Dec 2026: the five v5 scripts open by the YouTube rules (claude/adoring-hopper-fn9f79)
First question at 0:18-0:20 (was 0:25-1:17), one question and not three, stakes first, a named person inside a minute in four of five. Same facts in a new
order. `local/script-check.mjs` now reports the opening rules with times; a test holds the five scripts to them. No film has been made from the
new openings yet, and no viewer number proves them.

## 25 Dec 2026: Cinema 3D rooms, for lines nobody has a picture of
Film 741 stood still for 99 s at 23:32 and 76 s at 25:17: a Senate panel, claims, a new law, with a waterfall and mountains on screen. No archive
has those pictures, so the platform films five rooms of its own (`render/cinema/rooms.py`, `engine/data/cinema/rooms.json`; Poly Haven CC0 props):
hearing, report, claims, law, drawings. Filmed once by `cinema-3d.yml` (place `rooms`), kept in bank `cinema-rooms`, used by every film. Each keeps to
its own time (the middle of the years the voice says; Johnstown 1889 gets none) and stays 9 s away from the place's own shots; the corner reads
"3D illustration". On the v5 scripts: Teton 5, Deepwater 2, Old River 1, St. Francis 1, Johnstown 0. The law's page is a made-up example, not a real act.
Also: a report page now shows the whole sentence (741 read "Lawyers concluded the federal"). Seen as stills only; not yet in a film.
All 16 Teton shots are in the bank; film 752 (run 51852643566) is the first with them and the new opening.

## 26 Dec 2026: a reconstruction makes room for itself beside a title or a drawing
Film 752's plan (run 51852643566) placed 14 of 17 3D shots; three gave way whole to a title or a diagram that overlapped them by a second, two of
them in the first minute, and stock water stood there. `besideDesigned` (`render/visual-plan.mjs`) now starts them after the card, or a little early,
and ends them before the next one. Replayed on 752's own plan with the five stored rooms: 3D in the first minute 19 s -> 34 s, in the whole film
97 s -> 134 s. Not yet in a finished film.

## 26 Dec 2026: five more rooms, for the stretches of talk with nothing moving
Film 752's plan has nine stretches of 27-67 s with no moving picture; they are the court case, the phone call, the busy lines and the radio station, the
hearings and the geologists. New scenes in `render/cinema/rooms.py` for exactly those lines: `court` (gavel and case file), `phone` (rings on a table at
night, 1930-1995), `radio` (transceiver and microphone), `witness` (the microphone, the empty bench behind), `cores` (drilled rock, whole to broken).
A room whose first line is taken now stands on a later line that says the same. On the v5 scripts: Teton 10 rooms (was 5), Deepwater 3, St. Francis 3,
Old River 1, Johnstown 0. Stills looked at; the clips are being filmed and are stored only after they are watched in motion.

## 26 Dec 2026: Teton film 752 watched; a reconstruction stands 6 s at most
Film 752 (run 51852643566, draft, 7.6/10, blocked; film 741 had the old opening): 3D 97 s (5.9 %), video 27 %, cards 27 %, stills 41 %. The opening on the
breaking dam and the minute of the failure hold; no company name stands on the photographs (only the satellite map's licence line).
Wrong and not from the 3D: 16:14 rowers and 16:17-16:23 a racing motorcycle beside a jet under the logs that hit the fuel tanks (relevance 0.20-0.21, while
photographs of the flood at 0.26-0.28 stood among the spares); photographs turned pink and green by the colouriser (0:27, 0:42); 8 borrowed shots where 4 are
allowed; "111,000 acres" twice in a row (1:18, 1:21). The picture work belongs to the picture session, which has been told.
From the 3D: seven shots stood 7-8 s, over the film's own 6 s motion law. Now 6 s at most, and the picture after one gets at least 1.2 s. Replay on 752's plan
with the first five rooms: 21 shots, 116 s, 32 s of the first minute.

## 27 Dec, #665 film proof (Deepwater, run 52120228681 on main 502525ce + #674 + Zoey + #665)
Scorecard 7.9 against 8.2 on main 29844cc0 (run 52038492097). Pictures rose 3.9 to 4.2 (distinct 37% to 44%, soft pictures kept 92 to 77,
shots showing a spoken word 50% to 53%). Retention fell 9.7 to 6 (one 9 s shot against 8 s). New blocks not on the main film: 9 black or
empty stretches (23.5 s, 79 s, 642 s), 10 text-on-black cards (SC0058-2, SC0074-2, SC0075-1, SC0075-2, SC0076-1), 12 long holds against 3,
3 logo clips against 1, 107 same-picture pairs against 75. #665 is not merged. The two films differ by more than #665 (#763, #765, #766,
#674 landed between them), so a plain-main film is run next to show which of these blocks main already has.
Plain-main film (run 52171761254, main 475619b7): 8.0. Pictures 4.4, retention 6.6, and the same new blocks: 3 black stretches (23.5 s, 671 s,
1022 s), 12 text-on-black cards (SC0066-2, SC0067-1, SC0068-2, SC0075-1, SC0075-2), 5 logo clips, 9 long holds. So these blocks came in on main
between 29844cc0 and 475619b7 (#674, #751, #763, #765, #766, #770), not from #665. #665 scored lower than main on this film (pictures 4.2 vs 4.4),
so it stays unmerged.

## 29 Dec 2026: picture banks grow instead of starting again; event video from 480 lines
Film 797 (Deepwater, run 52313561972): pictures 5.2, 58 % distinct, 43 same-picture pairs, 63 returns within 600 s; 152 of 372 picks move and 113 of
those are Pixabay stock (topic bank 38). Cause in the bank: the Deepwater build (run 52258107907) had 2113 candidates, the deadline stopped the downloads
after 418 (366 kept), the limit is 400, and every build started from nothing, so the same first 418 were tried each time.
Now (scripts/build-bank.mjs): a build reads the stored manifest, skips what it holds (id, hash, a photograph's page), downloads only new candidates, leaves
out new scans of stored photographs (same-picture.mjs on the stored thumbs) and stores the stored bank plus what it added; only new files are uploaded.
The film topics (GROW_TOPICS: Deepwater, Teton, Johnstown, St. Francis, Old River, Oroville) grow to 1000 assets (about 0.9 GB each, estimate from
Deepwater's 317 MB for 365); the rest keep the limit (400). `--fresh` rebuilds from nothing, `--most` sets the cap.
A Commons video whose own record names the event is kept from 480 lines (`eventVideo`), as hand-picked moments already were; the film's qualityOk agrees.
Left: measure on the next combined test film (distinct pictures, returns, moving share, Pixabay share).

## 31 Dec 2026: titles that are true on any typed name, the film's own opening kept, one clear broken thing on the thumbnail
Titles were checked on 16 topic/script pairs (four real films of 29-31 Dec, twelve scripts), typed as the owner types them ("hyatt", "challenger").
Before: "Why 80 People Died at Johnstown" (the fire's dead; the toll is 2,200), "The Dam Collapse That Killed 1,950 People" (the 1950s; the toll is 431),
"Boston Molasses in 2016" (a study's year), "What Really Happened at Hyatt?". Now:
- `fullTopic` (engine/src/topic-name.mjs) completes a short topic from the topic bank or the narration, only when the film names the event.
- A title counts the dead only with the number of the thumbnail's own `toll` claim; the year is the event's, also when spoken in words.
- The story's strongest proved fact leads (small change, missed flaw, ignored warnings, gone in N seconds); a count of the dead comes last. 14 of 16 no longer lead with "What Really Happened".
- `smallCause` no longer takes a cause the film denies ("not caused by a single mistake").
Opening: "the St. Francis Dam collapsed" was cut at "St.", and "the vehicle began to disintegrate" was no event, so a line from the middle was put in front
of both films. Both keep their own opening now (teaser-voice.mjs, own-opening.mjs).
Thumbnails: `clear` (is the broken thing known at a glance) and `hues` (one ink on tinted paper) measured per picture (render/moments/look.py); a field of rubble
waits behind the clear picture; stereo cards are grey, not gold; Challenger's sky stays blue.
Not proven: no new full film rendered with this; retention (re-hooks, open questions) is with the platform-lead session.

1 Jan 2027, lane A (explanation scenes): 11 new drawn explanations (`render/explain-scenes-built.mjs`, `render/explain-scenes-ground.mjs`) and wider words for the old ones; a story cut at 60 s now keeps its climax. The presets `base-uplift` and `overtopping` were drawn on their own and are not blank. Not proven: no film rendered with it.

## 1 Jan 2027: pictures, late passes keep days-after pictures off other lines
Film 53017194281 showed protest signs under lines about the rig although after-pictures had taken 50 off: the last look, third judge and
name check put pictures on after it without that rule. Now every candidate there obeys it, a shot that breaks it is refused without eyes
time, a last sweep runs after all of them, new title rules (signs, rallies, slogans, cartoons, later-year program charts), and the eyes'
45 minutes go to the opening, then stock, museum prints, unchecked and low-relevance pictures (181 were never reached).
Not measured yet: needs a real film (line-match, not-reached count).

## 1 Jan 2027: pictures, no return within 60 s (step 2)
Film 53017194281: 58 returns, most of them one clip or still on the next shot, not marked as going on. The last look now ends with a pass:
a clip that plays straight on is marked so (same seconds continuing), any other return takes a checked bank still at least 60 s from its
other showings. Replayed on that film's plan with a stand-in bank: 58 to 9 (17 playing on, 35 changed, 9 drawings or hand-chosen).
Not measured with the real bank or on a film yet.

## 1 Jan 2027: pictures, ruins before the break and storm-model charts
Seen in film 53017194281 (surge "weather scenario" charts) and in St. Francis (ruins under lines from before the break). The last sweep and
the return pass now also keep ruins and clean-up off shots from before the failure (tooEarly, responseEarly). Tests only; not on a film yet.

## 1 Jan 2027, colour: the grade score's four warnings (branch `claude/grade-finish`, on top of #846)
Deepwater 53017194281 (grade 6): 74 brightness jumps, 33 clips without drift, 2 booms without a shake, 6 static cards. Drift, shake and
card counting were already fixed after that film (#833-#846 line; films 53094018907 and 53097949687 show 0, 0, 100 %). Open: brightness.
Fixed: a white page (drawing, plan) between photographs has its white toned down; the finish card reads the drawn shot's measured light;
10-bit bank clips are no longer read as four times brighter (and darkened); full-range shots are converted before the join; the transition
limit is held after the pattern breaks. Measured by running the new match on the finished films' own shots (360p): cuts over 18 levels
Hyatt 53094018907 22 -> 2, Deepwater 93 -> 22. Not proven: no new full film; the range flag was not reproduced on ffmpeg 6.1.1 locally.

## 1 Jan 2027: pictures, one photograph under two addresses; a weak unseen stranger (run 53097949687)
By eye, 37 pictures on screen: 12 show their line, 14 only the topic, 11 wrong. A NASA rocket crew stood under the cement (unreadable frame,
relevance 0.19, not of the bank) and one photograph showed four times under two addresses. The return pass now counts one record as one
picture; the last sweep replaces an unjudged under-floor picture that is not of the checked bank. Tests only. On branch, waits for #846.
The "17 % name their line" reading is the pre-pick plan's word match, used because eyes judged 26 of 37 (under 80 %): not the screen.
## 1 Jan 2027: Research (why people watch; hits against misses)
- Done: `docs/research/DEEPWATER-LAUNCH.md` (GO after 4 fixes), `WHY-PEOPLE-WATCH.md`, rulebook rows corrected, data and `tools/research/hits-misses.mjs`.
- Measured (12 channels, 1,672 videos): best rules order a hit over a miss 61 % on unseen channels; longer film 63 %; day and hour nothing; house `scoreTitle` 48 %.
- Built: superlative in the title tie-break, "under 20 minutes" note in `local/script-check.mjs`, "After upload" in the upload kit.
- Watcher: the daily run lost new films when its GitHub token expired; fixed in the same PR.
- Open: script fixes for Deepwater (script owner); openings of hits against misses and viewer comments not studied; thumbnail looks belong to the thumbnail owner.

## 1 Jan 2027: Research, which scorecard numbers are form only (for the lead)
- **Title: form only, tested.** The house title score ordered 295 hits against 277 misses no better than a coin (pair accuracy 0.48, 95% 0.43-0.52; `docs/research/WHY-PEOPLE-WATCH.md`). Keep its honest checks (true, exact name, length); a 10/10 title says nothing about clicks. It is now labelled so on the scorecard and in the upload kit, and no longer counts in the "without house rules" average.
- **Form or prediction, not tested against viewer behaviour:** thumbnail, packaging (counts of description, chapters, tags), script (house rules), predicted hold for hook and retention.
- **Checks of the file itself, not of popularity:** pictures, animation, motion, grade, sound, sync, safety.
- The daily watch now takes hook medians only from watched (winning) films, so openings of flops can be measured without moving the targets.

## 1 Jan 2027, pictures: a line or only the story (Picture Boss 7, branch claude/picture-boss7-line-judge)
- A second question for the two free judges ("does it show what the line says"): area under the curve 0.85 on 44 hand-marked Hyatt and Surfside frames
  (the first question 0.79), threshold set on 37 Deepwater frames; at it 7 of 12 line pictures are found and 2 of 32 others taken for one.
- Replayed on the saved timelines of runs 53097949687, 53096633338, 53096631216: of 97 passed pictures 30 show their line (31 %), 67 only the story.
  The bank had a better one for 3: by eye 2 better, 1 worse (an airship for "engines"). The swap now also needs the first judges to like the new one no
  less, which refuses that one; the rule was written after seeing the three, so it is not proved on new ones.
- No drawing was made for any of them: the drawing rules had nothing for those lines. `timeline.lineKinds` marks them (29 of 48, 34 of 55, 26 of 60 sentences).
- So choosing cannot raise the share much: the pictures of what is said are not in the bank (supply), or no camera could take them (drawings).
- Film path (last-look.mjs on Hyatt 53096633338, both judges): 42 passed pictures asked, 11 show their line, 31 only the story, 0 changed.
- Waiting for #846 (draft, held for its test films). Then: put this branch on main and keep only what #846 lacks (timeline.lineKinds certainly; the
  line question and the two rates only if #846 has nothing like them). No PR before that. Finding for the lead: choosing cannot lift "shows its line"
  much; it needs pictures in the bank or drawings.

## 1 Jan 2027: topic naming

- A film with no title is named by its event: no sentence-first verbs, companies, states or name lists (`focusSubject`, `engine/src/picture-ladder.mjs`). Checked on the 62 saved scripts in docs/voices; not yet run on a film.
## 1 Jan 2027: Job 2, true report pictures (Claude; state in docs/missions/chatgpt/STATE-2.md)
- Deepwater: 13 more report figures (USCG ROI Vol I via BSEE, Chief Counsel's Report, CSB Vol 3, USCG ISPR): 18 in all; fit file for v5b covers all 18.
- Job 2, Buffalo Creek: 17 figures from USGS Circular 667 and Hydrologic Atlas 547 (new topic id buffalo-creek-flood, the bank's auto-seed id); fit file for v3.
- Job 2, Surfside: 18 NIST figures from its public investigation decks (no final report yet); fit file for v6.
- Job 2: 10 stories left (Challenger, Hyatt, I-35W, Big Dig, SL-1, Sunshine Skyway, Willow Island, Oroville, TMI, Katrina); the report sites are not reachable from Claude's environment, list in STATE-2.md.
- Job 2, Challenger: 7 NASA and USAF figures from the 1986 House Science Committee hearings (govinfo); Rogers report photos need nasa.gov.
- Job 2, Hyatt Regency: 38 NBS figures from BSS 143 (drawings, debris, tests; all collapse photos are press or police, left out); fit file for v5.
- Job 2, Big Dig: 10 NTSB figures from HAR-07/02 (State Police and MTA pictures left out).
- Job 2, Sunshine Skyway: 6 NTSB figures from MAR-81/03 (new topic id sunshine-skyway-bridge-collapse).
- Job 2, I-35W: 15 NTSB figures from HAR-08/03 (Mn/DOT, URS, university and passenger photos left out); fit file for v6.
- Job 2, Willow Island: 28 NBS figures from NBSIR 78-1578 (new topic id willow-island-disaster).
- Job 2, Katrina: 4 Coast Guard and Army photos from the Senate report (new topic id hurricane-katrina-levee-failures); levee reports need usace.army.mil.
- Job 2 state: 12 of 14 stories have report figures; SL-1, Three Mile Island and Oroville have none on a reachable host (STATE-2.md lists hosts).

## 1 Jan 2027: no label on a picture that does not prove it (Deepwater lane)
- `engine/src/label-proof.mjs`, run last in the renderer, for every film: a name, place, date or number stays only when the picture's own record proves it; the names of the dead are read over the event's own picture, else on plain ground.
- Replayed on the saved plan of run 53135727203: 32 labels off (all the listed wrong ones), 11 kept, 3 roll-call shots repictured. Second story (Buffalo Creek, run 53172123115): 5 off, 7 kept.
- Cost, said plainly: fewer numbers on screen (a figure over an unproven picture is now not shown). Not yet seen in a rendered film.
- 2 Jan 2027 (Bangladesh), JOB 5 initial source audit: 14 stories searched, 18 proposed exact moving windows in #914/#916; no film proof or general-library acceptance yet. Source and refusal record: docs/research/FOOTAGE-JOB5-SOURCES.md.
- 2 Jan 2027 (Bangladesh), JOB 5 Part 3 marine research batch 1: 11 verified 720p cut candidates, no bank integration, 139 research windows remain.
- 2 Jan 2027 (Bangladesh), JOB 5 Part 3 batch 2: 5 more verified 720p general research windows; total 16/150, none bank-integrated. Full-frame brand exclusions documented.
- 2 Jan 2027, JOB 5: 69 general moving pictures (bank general-footage) that the renderer puts only on bare word cards, never for the event; replay Deepwater 10/48 lines, Oroville 8/65. Rendered proof not yet.
