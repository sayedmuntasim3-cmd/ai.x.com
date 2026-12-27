# Round 5 board (23 Dec 2026, the lead session keeps this file)

Owner's order: finish the half-done work, everything to world class for ONE audience: people in the USA who watch English
engineering-disaster and megaproject documentaries. Pictures and animation belong to other sessions. Any AI can continue from
here: read your job, then `docs/missions/round5/<JOB>.md` on your branch (state, next step), and go on from the last push.

## State (newest first line, then 23 Dec 09:25 UTC on)
- 25 Dec, 01:20 UTC: Johnstown film 724 (run 51658502740) = **8.6 / 8.2**, the best so far (before: 8.0 / 7.1); a draft still: animation 5 and pictures 5.2 are under 7. Grade 8, hook 8.8, motion 8.4. No photograph more than 4 times, no frozen still, title at 22 s.
  Found in it and fixed with tests, not in a film yet: (a) four planned maps stood empty for half their time (the flight's shares were read as seconds); (b) two word cards too quick to read cost the animation score 5 points: a card now takes the time from the picture beside it.
  Left for the picture team: stereograph cards show both halves; 62 of 206 pictures under the relevance floor; 16 pictures out of place. Next: PR of this branch, then Picture Boss 3's Deepwater film, then Teton.
- 24 Dec, 20:10 UTC: #691, #692, #693 are in main. Two films ended, both drafts. Teton 721 (run 51591905593, without the new drawings) = **7.9 / 7.0**: animation 2 (9 %), pictures 4.3, grade 5, motion 6.
  Deepwater 722 (run 51599706635, 77 planned drawings) = **7.9 / 7.0**: animation 2.8 -> 5 (about 32 % of the film drawn), pictures 4.6, but hook 6, grade 3, motion 6. Causes found and fixed on claude/modest-johnson-fh6ou8, with tests, not yet seen in a film:
  (a) every refused clip fell on the same first spare: one photograph 23 times in 721 (replayed: 4 at most now); (b) a photograph that stood in for a clip had no camera move: 24 frozen stills in 721, 1 in 722, a blocking finding each time;
  (c) a Pixabay clip over 400 MB is now taken in its smaller size; (d) a planned drawing covered the film's opening title (722: first title at 191 s, hook 6).
  Same branch: three new kinds of drawing (calendar page, distance, cube), Johnstown plan 82 drawings, Teton plan 66. Running: Johnstown film 724 (run 51658502740) from that branch. No worse -> PR, CI, preview, merge. Then Picture Boss 3's Deepwater proof film, then Teton.
- 24 Dec, 13:15 UTC: #667 merged (252668a4), production checked. Deepwater film 711 (run 51534959760) = **7.9 / 7.0**: animation 2.1 -> 2.8 (13 % drawn), pictures 4.5, retention 10. It ran without #684, so the 8 Coast Guard clips now in the bank are not judged yet.
  #665 stays open: its content is in main through #667. The build check of the second Cloudflare account (254c7ef8) fails on main; the live account's (b0a8f487) passes. Next: more drawing kinds without loosening the law, then Johnstown and the final report. One full film at a time: 51591905593 (branch claude/pic-bank-in-films) is running.
- 24 Dec, 07:10 UTC: Deepwater comparison film 51495794150 (planned drawings kept whole + #665) = **7.6 / 7.0**, against 7.9 / 7.0: #665 and #667 stay out until a film on #667's head is no worse. Causes and fixes: docs/WORK-LOG.md. Merged today: #666, #668-#671, #673.
  #667 also draws spoken times, sizes, people and spans (about 11 % drawn on finished plans, no film yet), installs packages past a hanging mirror, and keeps one silent server from losing a bank. Order: film on #667 -> #665, #667 -> the owner's Teton film from main (Image Boss 2) -> Johnstown -> final report.
- 24 Dec, 02:50 UTC: Deepwater film 51461947355 = 7.9 (7.0 without the four counted scores); best Teton 8.0 / 7.1. #662 merges when green, then #661, then #664. **Next: animation (2.1; 9 % drawn, winners 35-55 %).** Measured on this film:
  (a) `explainWeakShots` drew 0 of about 200 weak or repeated shots: `MECHANISM_SAID` has no oil-well rule (well, cement, drilling-window exist in the kit; the blowout preventer drawing is kept out on purpose);
  (b) 83 of those shots are under 3.5 s, 18 stand beside a card; (c) a planned drawing holds 6 s at most, though a stepped one could follow its whole explanation up to the critic's 9 s; (d) 9 of 19 planned drawings left out by the
  3-per-300-s law. (a) and (c) give about 2-3 points only; the rest needs arrows and labels drawn over real photographs (kit: `render/graphics`), without loosening a law.
- 23 Dec 23:50 UTC: #655 (0eb5663) and #660 (f45739c) merged. ST. FRANCIS FILM, run 51416961984 (30:05, picture and sound the same length): **7.5/10, 6.9 without the four counted scores**, private draft.
  Pictures 1.1, animation 3.1 (14 %), motion 6, thumbnail 7.5, hook 8.6, sound 9.6, sync 10. Best so far: Teton 51247132161, 8.0 / 7.1. Critic left 207 of 441 shots unjudged (self-test, outside models off).
  Why the pictures are low: 871 of 1805 s are runs of over 9 s of ONE picture (longest on film 76 s), because cards hand their beat to the picture beside them and that one may itself be held; only 49 of the bank's 269 files are the dam's own;
  21 of 28 planned drawings were dropped for standing "next to a card" that later became a picture. Two of the four "could not be downloaded" shots: a crop 1 px wider than an odd-width file.
  Fixed on claude/modest-johnson-fh6ou8: spreadHolds (replayed on this film's list: photo runs over 9 s 710 -> 375 s, then the bank runs dry), planned drawings pass plain cards, the crop never exceeds the file. Not seen in a film yet.
- Bank deepwater-horizon live (run 51450612418, main): 406 pictures, all on topic, 9 of 9 picks.
- Wave 2 (#616) at 7a799d30 (12:45 UTC): holds the planned drawings (eb5b98f7), CI green. No film run on it yet.
- Motion-sound eb5b98f7: planned drawings, 26 of 39 placed, 6.3 % (simulated on Old River v5); overlaps 13 -> 0, sheet reviewed and good. Reliability asked (09:55 UTC) to merge it into wave 2 (3 conflicts).
- #608 at 75fdbf63: sheet looked at; Deepwater, Johnstown, St. Francis, Teton good, Old River still weak (one aerial twice).
- claude/r5-old-river-more (on top of #622, no PR): 22 more photos, can fill 15 of 56 empty paragraphs; not yet seen by the lead. 480p films stay out (720p rule). Worker: site 403s from DTIC and USACE, no permission denial; it then took DTIC reports from archive.org. Lead: 12 may be used (5 LoC, 7 OldRiverControl booklet); 10 from DTIC_ADA030971 and ADA072466 held until the owner decides, no more DTIC copies fetched.
- #622 merged to main as c5938651 (23 Dec, owner allowed that one command). Production: page 200 at 1366 and 390 px, no errors, only the lock page visible; /api/health ok. Bank run 51335626144 (old-river-control) started. Reliability asked to merge main into wave 2.
- Own-models session (session_018ZdrYVeseUCmjs8MfZ42xp) now reports to this lead: its four Teton films wait until after the Old River film, on a commit the lead names.
- Thumbnail-design session (session_018ZdrYYKJVqGx8NrcF2kDDp) joined: 6 "empty" stretches, the "A CRACK" thumbnail, 141 unjudged shots of run 51286365009 (Teton on main b13106a6, it reports average 8, blocked).
- 23 Dec 13:00 UTC, owner: standing permission to merge every useful PR, no more asking (CLAUDE.md). #608 merged (06bba98d).
- Stay out: #612 is OLDER than wave 2's scripts and would bring corrected facts back wrong (wall "67 feet long", "April 14"); #4, #6, #95 share no history with main and would replace the Worker entry.
- 13:02 UTC: #616 merged to main (3f4ebd20) with #577-#581, #604, #607, #609, #613-#615, #619, #620; #624, #595, #598 merged too. No real film on this code yet.
- Open: #627 (12 photos, lead merges when green), #623 (own-models session), #626 (thumbnail-design session), #625 and #628 (new Boss session_018ZdrYYvaXpvQSfwcXhmAUA; the next Teton film is theirs, after Old River), #629 not read yet.
- #611 comes back in a safe form from Motion-sound on claude/r5-motion-sound (its earth-dam drawings are false for concrete dams; the lead opens the PR); #610 and #587 from Reliability on claude/r5-picture-evidence.
- Own-models session builds: searches sent as soon as written, then planning and critic split over 2-3 machines.
- 13:30 UTC: #623, #626, #627, #629 merged. #627 went in with only the Quran `film` check unfinished (red on main before it, unrelated files; its fix is #630).
- 13:37 UTC: #628, #631, #632, #633 merged. Waiting: #625 (new Boss; its session may not merge, the lead does), #630 (Quran), #634 (dam drawings; opening fix and package.json conflict with Motion-sound), #635 (planned drawings never reached a film: the workflow did not copy <script>.visuals.json).
- The Old River film must not start before #635 is in main.
- 13:55 UTC: #625, #634, #635 merged; the code for the film is ready (main 7a8741e6). The two bank runs were cancelled by the lead (67 min with the owner Drive library, 90 min limit) and replaced by 51349075703 with `--no-owner-library`, as the 45-minute run this morning.
- 14:40 UTC: bank old-river-control is live (132 pictures, all 12 picks in; 97 are Bonnet Carre, now held to its own lines). #636 merged.
- 14:47 UTC: OLD RIVER FILM STARTED, run 51360071052, voice ...705, main 5f81ee54 (#637, #638 merged). About 4 h.
- 17:50 UTC: #639, #640, #641 merged. Film 51360071052: preparation 2 h 04 min, rendering 13 of 16 parts done. Bank st-francis-dam running: 51398599942.
- Film log, before watching: 535 shots; 143 word cards for want of a picture; 301 repeat choices; clips almost all stock (191 of 195 Pixabay); 57.8 % show their words; 258 shots not judged (own models only, by the self-test rule; critic has no own model); 8 of 14 "moments" were Bonnet Carre (fixed after the film: onRecord reads `others`).
- 18:35 UTC: #645 merged. Bank st-francis-dam live (269 files, only 49 its own, all 28 picks): `mustSay` walls for St. Francis and Johnstown (385 -> 224), applied when the bank is read, no rebuild. Deepwater has no bank yet; build it, look at it, then give it a wall.
- NEXT: (1) film ends: tell the new Boss (session_018ZdrYYvaXpvQSfwcXhmAUA, watches the frames) and thumbnail design (session_018ZdrYYKJVqGx8NrcF2kDDp), rate line by line against Teton 8.0 / 7.1, both averages; (2) merge the moments fix; (3) check the St. Francis bank; (4) St. Francis film. The owner's usage is nearly spent: no new big work.
- Order after his yes: merge #622, check production, bank-build on main (old-river-control), main into wave 2, CI, film (voice ...705), compare with Teton 8.0 / 7.1.

## Now (23 Dec, 08:25 UTC): new lead session "বস টপ 1"; start here, with HANDOFF.md
- **Old River voice ready:** job c4f74aaf, 35:50, 5376 words = the v5 text on `claude/r5-fact-tables` and `r5-script-gate` (not the older
  5319-word text now on wave 2). -16.4 LUFS, peak -1.8 dB, no silence over 1.6 s. Not listened to word by word.
- **Wave 2 (#616, 1fbbaee2, CI green):** Reliability is asked to add #614, fact-tables, #615 at 6b6ce397, #617 (soft colour, read by the lead,
  only if its CI is green), v5 scripts in the `script-<name>` self-test, and `render/design-fill.test.mjs` in `npm test`.
- **Old River bank:** run 51281594826 still going at 08:18.
- **Credits (08:32):** done by the lead on `claude/r5-true-credits`, draft PR #620 (based on wave 2). Teton timeline: wrong credits 80 -> 0, CC BY
  without author 98 -> 7. Goes into wave 2 when its CI is green. The credits worker could not get a container; its job is closed.
- **Motion-sound:** ddfaca42 is approved for wave 2 (not only 6b6ce397); it now works on `claude/r5-explain-data`. #595 and #598 are fully in main.
- **Grade #619 (08:35):** reviewed, goes into wave 2 without its judge change (`render/film-agents.mjs`, flash reading), which waits on
  `claude/r5-flash-reading` until the next film is compared on the same ruler. Stills: cuts of 40+ levels 8 -> 4, crushed shadows 30 -> 0.
- **Bank upload works only from main (401 on a branch):** first a seed-only PR to main, then the bank run from main, then the Old River film.
- **Explanations (08:36):** rules over single lines do not raise the share (Teton 7.7 -> 7.7 %, Old River v5 1.3 -> 1.6 %, simulated). d619254c (25 bare
  number and date cards) is refused; wave 2 takes motion-sound at ddfaca42 only. New job: `claude/r5-visual-plan`, drawings planned with the script.
- #617 and #585 are on main (another session merged them). #620 has main and wave 2 merged in (1f8eb5b8), CI running.
- **Thumbnails #608 (1123308d):** four films clearly better; Old River refused (facts about Old River on photos of Morganza). Truth rule asked for; not in wave 2.
- **Later:** "Quran film check" is red on several branches (Yusuf 1-12, 9:16: S002 cut at 3 s inside the voice); not checked whether main is red too.
- **Wave 2 complete (08:58):** #616 at b15335df, CI green; holds #614, fact tables, motion-sound ddfaca42, #617, #619, #620, v5 self-test. Next, in order:
  merge #622 (seed) when its CI is green -> `bank-build.yml` on main, topic old-river-control -> Reliability merges main (#618, #621, #622) into
  wave 2 -> `voice-film.yml` on claude/r5-wave2, selftest script-22-old-river-control-v5, voice_id ...705.
- **Pictures:** 42 true ones for 153 paragraphs (30 exact, 23 same place, 44 need a drawing, 56 none). Second search asked of the any-topic session.
- **Planned drawings:** 20 placed for Old River (0 -> 5.5 %, simulated); 4 maps weak, more moments asked; comes on claude/r5-motion-sound.
- **09:03:** #622 (6a87df52) is green, mergeable and its preview opened, but the merge to main was not allowed for the lead session: it waits for the
  owner. Until then no bank run from main and no real Old River film. Reliability merges #618 and #621 into wave 2 meanwhile.
- The lead pushes only to `claude/modest-johnson-fh6ou8`; merges into other branches are done by the session that owns them.
- All six active workers were given the new lead's session id. Next: wave 2 + bank ready, then the real Old River film on wave 2.

## Earlier (23 Dec, 04:35 UTC)
**Live:** #594, #597, #601, #602, #605. The owner's new GitHub token works; Text to Voice made a voice from the live site at 04:10.
**Joint branch `claude/r4-joint` = PR #596:** #591 #593 #595 #585 #577-#581 #589 #590 #598 #599 #600 #602 #603 together. Do not merge those one by one.
**#606 (in #596):** a joined film was lost when the repair rounds passed 120 minutes; now it is kept and delivered. Runs started before it can still be lost.

| Film run | What | Then |
|---|---|---|
| 51247132161 | Teton, all the work and #606 (60f4bef3) | Compare with 7.9 / 7.7 / 7.3. No worse: merge #596, check the preview and production, tell the capacity session #593 is on main |
| 51231653336 | Old River, first half of the work (6b18d50d) | Rate it, write the owner's line-by-line report |
| 51244313863 | Old River from the studio itself (id ab3bd715-0ed0-4391-885f-70b8830b27cf, code of main) | It proves the upload path. It runs the old workflow: if it is lost, press Try again after #596 is live |

| Worker | Job | Branch |
|---|---|---|
| Ready gate | true alarms done (#607, merge right after #596); now the grade score: shots matched to their neighbors | `claude/r5-grade` |
| Reliability | film killers done (#606); now a faster join and the plan stage | `claude/r5-fast-join` |
| Long film | Teton and Johnstown scripts: every fact checked, honest 30-40 min | `claude/r5-scripts-a` |
| Audience | v5 scripts checked (62 facts confirmed, 14 corrected, 9 removed); now American spelling, unconfirmed lines, Old River final | `claude/r5-audience` (PR #604, merge after #596) |
| Motion-sound | why the pictures score never moves (3.4 to 3.9 in four films) | `claude/r5-picture-ceiling` |
| Judge | thumbnail and hook against the niche | `claude/r5-thumb-hook` |

**Honest ratings:** title, script, packaging and retention print 10 because they count things. Without those four the best film is 7.0, not 7.9,
and the newest about 6.1, not 7.3. Always show the owner both numbers.
**Batch 5 pictures film 51203522196 (not ours), measured 04:29:** 7.7, or 6.7 without the four counted tens. Thumbnail 8.5, hook 8.6, pictures 3.8,
animation 1.6, motion 6, grade 8, sound 9.6, sync 10, safety 4.
**Old River must be narrated again:** the film being made uses the v3 script, and the check removed some of its facts. When Audience says v5 is final and
#596 is live: the voice of `docs/voices/v5/22-old-river-control-v5-read.txt` (this branch) is studio text-to-voice job c4f74aaf-173e-409a-b06f-f29717859f2d (625c580b and 25b3f550 are earlier wordings, not for the film); make the film from it.
**Old River test film 51231653336 (v3 script, old code), measured 06:50:** 6.9, or 5.5 without the four counted tens. Thumbnail 8.7, hook 8.6, sound 8.3,
grade 7, sync 6, motion 6, animation 2.5, pictures 2.3, safety 0 (26 fact findings, old script). Two causes found by looking at it: (1) Old River has no
picture bank, so loose words matched other rivers, a 1630 drawing, a fair: `claude/r5-old-river-bank` (session R4-W4). (2) the film's own 2.39:1 bars
were read as an unfilled frame on every shot of a cinematic or ember film: fixed in #607 (a30fe261).
**The real Old River film starts only when** #596 and #607 are live AND the bank is built. Its final voice is job c4f74aaf-173e-409a-b06f-f29717859f2d.
**#596 MERGED and live, 23 Dec 08:04 UTC (921ff2ab).** Its Teton film 51247132161: **8.0**, or 7.1 without the four counted tens: the best so far (was 7.9 / 7.0).
Thumbnail 8.7, hook 8.6, motion 8.8, sound 9.6, sync 10, grade 7, safety 6, pictures 3.7, animation 1.9. Still blocks: repeated pictures (87 pairs),
3 empty stretches, relevance 65 %. Found by looking: CC BY photographers are not named and swapped pictures keep the old credit: `claude/r5-true-credits` (R4-W3).
**Why pictures never move (measured on five films, docs/missions/round5/PICTURE-CEILING.md on claude/r5-motion-sound):** 80 % of the weak shots have no
better picture left (78-119 different true pictures for 319-513 shots), 14 % search, 6 % choice. So: fewer and longer shots (weak-joins, in wave 2) and
an explanation (map, comparison, cutaway) in place of a repeated photo (Motion-sound session, next). More searching alone cannot fix it.
**Second wave:** built by the Reliability session on `claude/r5-wave2`: #613 (a repair redraws only re-picked shots: 4 re-picks had redrawn 381,
36 minutes), #607, #604, #609, `claude/r5-script-gate` (check a script before its voice), new commits of #577-#581 and #585; later #608, `claude/r5-grade` and
the Old River bank. Its test film is the real Old River film. #610 and #611: their authors ask to keep them open, ask first.
**Not merged on purpose:** #4 and #6 (each changes the Worker's entry), #95 (tests fail, old Quran work), #587 (its author asks for a film first; conflicts with #585).

## Not ours: do not touch
Picture choice, sources, repeats (#585, #587, #588) · animation and mechanism graphics (#577 to #581) · white balance (#589) ·
held footage (#590) · thumbnails' look (`docs/research/THUMBNAIL-STYLE.md`) · landing page look.

## Where a film stands (real scorecards, 23-minute Teton film)
| | 51131939625 best | 51181647116 newest |
|---|---|---|
| average | 7.9 | 7.3 |
| thumbnail / title / hook | 8.5 / 10 / 6 | 7.5 / 10 / 8.3 |
| retention / script / packaging | 10 / 10 / 10 (they count things, not quality) | same |
| pictures / animation | 3.9 / 1.7 | 3.4 / 1.8 |
| motion / sound | 8.5 / 9.6 | **2.5 / 6** |
| grade / sync / safety | 8 / 10 / 7 | 7 / 10 / 8 |

## Jobs
| Job | Branch | The problem | Done when |
|---|---|---|---|
| JUDGE | `claude/r4-honest-judge` | Title, script, packaging, retention say 10 because they count things | A second reading beside the first separates known winners from weak work |
| MOTION-SOUND | `claude/r5-motion-sound` | Motion fell 8.5 to 2.5 and sound 9.6 to 6 between two films (join log: sound effects 0, story arc 6; 95 % of the film moves yet motion is 2.5) | The exact cause of each drop is proven from the two runs' logs, fixed with a test; a short local render shows it |
| AUDIENCE | `claude/r5-audience` | Nothing in the code says who watches this niche, where (TV, phone), why, what makes them stay or leave | An evidence-backed audience profile as data, used by the live voice path (script notes, hook, structure, packaging) with before and after on real scripts |
| LONG-FILM | `claude/r5-long-film` | Films of 30 to 40 minutes: is the middle held? Also W4's leftovers: disaster films tagged "biography", "NO PEOPLE DIED" twice on Tacoma, a built shot script that always fails its own check | The 35-minute Old River script and five others plan with no slack stretch, right genre, true distinct lines |
| READY-GATE | `claude/r5-ready-gate` | No film has ever been released: the gate always says draft | Every block of the last finished films listed with its cause and owner; every cause that is not pictures or animation is fixed, no rule loosened |
| RELIABILITY | `claude/r5-reliability` | 58 of 95 studio recordings failed; `/api/health` says `github: true` with an expired token; the clip window picker never runs on render machines (no `open_clip`) | Failure causes counted and the live ones fixed; health tests the token; the owner sees the one thing to do, in plain Bangla and English |

## Rules
1. Read `CLAUDE.md` first. Delete nothing, spend nothing, no paid API, no force-push. Never loosen a judge, gate or target.
2. **Start no full film** and cancel nobody's run: the machines are full. Use finished runs' logs and artifacts, unit tests, short local renders.
3. Before building, `git grep` for it: much of it exists and only needs joining to the live voice path (`local/voice-film.mjs`).
4. Small commits, pushed often, to your own branch only. After each, update your `<JOB>.md`: done, proof, next step.
   Not this board, not `docs/WORK-LOG.md`.
5. One PR to `main` with before and after numbers. Do not merge: the lead does.
6. Unproven is written as unproven. No view counts promised. No model names in commits, PRs or files.
7. Save tokens: do not explore the whole repo, no subagents, one short report to the lead at the end.

## Merge order
CI green, preview opened, a real film no worse than the baseline, then merge and check production. The film being made now:
run 51231653336 (branch `claude/r4-joint`, Old River Control 1973, 35.6 min), which holds #591, #593, #595 and #585.
Merged: #594 (23 Dec 03:17 UTC).

## 23 Dec, 19:30 UTC: Old River film (run 51360071052) is broken by the join, not by its pictures
7.0 (6.5 without the four counted scores). From 0:40 the picture runs 96-100 s ahead of the voice: a planned drawing left a shot of 0 frames,
its empty file made ffmpeg's concat collapse the time stamps of the rest of part 1; and two space maps of one place, drawn at once, left a map of
41 frames of 140. Fixed in `render/picture-clock.mjs` (#652: every shot holds its planned frames; a joined picture that does not fit is mended or
refused) and, where they began, in `space-zoom.mjs` and `visual-plan.mjs` (#655). The scores for pictures, flicker, glitch, transitions of that film measure the shift, so do not tune anything by them.
Cloudflare: the red builds of main are those of a second account (254c..., sayedmuntasim4); the live site's account (b0a8...) had none.

## 24 Dec: NEXT-3-STEPS, tasks 2 to 7
- 2 and 3 (AI-picture licence, short-voice note): merged in #687. Not yet seen on a film with AI drawings: self-tests draw none.
- 4: run 51534959760 read, #667 and #685 merged.
- 5 (Deepwater, all 13 at 8): #691 merged; its film 51599706635 gave 7.89 / 6.99 (711: 7.94 / 7.02). Five causes fixed since, the next film shows them. Pictures (4.6) wait for more different pictures of the topic.
- 5, second film 51662354523: 8.47 / 7.82, #699 merged. Under 8: pictures 5.8, hook 6, animation 6, grade 7, thumbnail 7.8.
- 25 Dec: third Deepwater film 51698831831: 8.6 / 7.99 (all 13 / without the four counted), hook 8.6, not Ready: pictures, animation and motion at 6. #701 and #705 merged.
- 25 Dec: fourth Deepwater film 51779704511 (#708): 8.64 / 8.07, animation 8.2, not Ready: pictures 4.5 (far fewer distinct pictures, not from #708), motion 6, grade 7.
- 26 Dec: fifth Deepwater film 51879659143 (#733): 8.68 / 8.13, hook 8.8, motion 7.7, not Ready: pictures 5.6, animation 6 (one sea map read as empty), grade 7.
- 6 (hook within 0.3) and 7 (8 and 60 minutes): scripts ready (`docs/voices/v3/30-*`, `31-*`), films not run.
