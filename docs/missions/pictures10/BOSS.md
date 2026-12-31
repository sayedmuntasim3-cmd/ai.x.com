# Picture Boss: where it stands (25 Dec 2026, 04:15 UTC). Resume here; only this first section is needed

## State 25 Dec, 07:30 UTC (newest)
- On main today: #707 (broken frames), #710 (banks, Teton report pictures), #712 (quiet pictures, repeats, Deepwater moments).
- #713 (61 report pictures, Johnstown and St. Francis): CI green, preview opened, waiting for its merge; then rebuild those two banks from main.
- Bank runs on main: 51741072508 (Teton, Old River), 51741074934 (Molasses, Johnstown), 51743301733 (Deepwater). Look at sheets by eye when done.
- Field test Teton: film run 51737397457. Judge 40 shots by eye, then the film.
- Old River: 15 more Corps figures on claude/pic-d10-reports (3ecc548d), for the next PR.
- Moving footage: 25 % not reached. Seating clips by similarity alone was wrong in 13 of 25 shots, not used. Next: no second showing of the same clip seconds.
- Ordered pictures: second list, 148 scenes (Johnstown, Deepwater) on claude/pic-commission-seat; the first list is withdrawn. Seating of the new scenes is being replayed. Nothing proven on real files yet.
- After Deepwater's bank is checked: ask for a film slot to make Deepwater again.

## State 25 Dec, 06:12 UTC (newest)
- Merged: #707 (broken frames: false findings and three true faults). Production answers 200.
- Deepwater voice 726, run 51698831831, code of 25 Dec 01:04 (before #702/#703/#707): 8.6 overall, pictures 6, animation 6, motion 6 (longest still 6.23 s, limit 6). Blocks: samePicture 147 pairs, repeatWindow 7, pictureOutOfPlace 4, diagram 7, transition 25 of 53, frame defects (repaired in #707).
- Field test: Teton voice 727, run 51737397457, commit 7bea404e (main up to #706 and #704; NOT #707). When its plan artifact is there: 40 shots by eye; then the finished film.
- Sessions: Down 3 (own pictures Silver Bridge, Old River; waits for bank run 51729810918), Down 10 (stored banks, Teton, Johnstown), Down 11 (archive film share), Down 12 (Deepwater to 7). Helpers inside the boss chat: claude/pic-distinct, claude/pic-gate-pairs, claude/pic-commission-seat.
- Owner's own AI pictures and clips: files in docs/missions/pictures10/commission on claude/pic-commission; waiting for his first test batch (1B scenes 1-2, 1A scenes 1-5) as a Drive link.
- Next: join pairs + distinct + seat after proof, then Deepwater again with everything (ask Boss 2 for the film slot). Animation work is on hold by the owner.

## 25 Dec, 04:20 UTC: one boss again
- By the owner's order the other boss session stopped; this one leads alone. Its waits are taken over (the five bank builds).
- Owner's order (25 Dec, 04:15 UTC): FIRST a field test: one whole film with everything merged, judged on every dimension (Teton, voice 727, run by BOSS 2). Improve what fails,
  then start the next jobs together. Keep two sessions, but each runs as many tasks at once as is safe (background tasks, subagents), failed ones are restarted from where they stopped;
  a session near its limit is replaced by an identical one that goes on from its notes.
- Down 3 is open again on `claude/pic-d3-own-pictures`: own pictures for Silver Bridge, then Old River. No other Down (limit: two sessions).

## Newest (true where older lines differ)
- **#703 (names rule, two judges, subjects, banks of #700) and #702 (BOSS 2) are merged and live** (main 8abc693a). Site checked: health 200, pages load. The last check, "platform", on 8abc693a was still running: look once. PR #700 needs nothing more.
- **Five bank builds run from main since 04:05 UTC** (limit 300, --no-owner-library): Johnstown 51721615123, St. Francis 51721628764, Oroville 51721642056, Molasses 51721656314, Vajont 51721670745. About an hour each; each stores itself live. When done: conclusion, "stored" or "the stored bank stays" in the log, the sheet in the artifact by eye (how many of 48 are real; trials: 44, 39, 40, 40, 48), and that /api/banks/index.json lists all five (they write the index in parallel: one can lose its entry; then build that one again).
- **Films: BOSS 2 owns the film slot.** Next is Teton (voice 727) from claude/modest-johnson-fh6ou8 = main + #703 + #704. Start no film. BOSS 2 sends the run number. When its artifact "film-<voice>-plan" is there: `python3 -I tools/plansheet.py <dir> out.jpg 40 7`, judge the 40 by eye (right / weak / wrong), send the wrong ones to BOSS 2. Earlier by eye: 725 5/18/17, 726 4/12/24.
- **Scores:** Deepwater 711 7.9 (pictures 4.5), 725 8.5 (5.8), 726 with longer shots 8.2 (5.3): so claude/pic-d8-presentation is NOT to be merged. Johnstown 724 8.6 (5.2). Teton best 8.0, 51591905593 7.9 (4.3).
- The machine's "words shown" percentage is far too kind: never report it without the eye count.
- **Drawings, also for how-it-works and decision lines, are BOSS 2's.** Do not build them.
- **Open for the picture team, in this order:** (1) own pictures for Silver Bridge (1 of 48) and Old River (33 own); (2) quiet pictures without people for Deepwater; (3) a line that names another event (Texas City) shows the film's own fire; (4) 140 same-picture pairs in Deepwater; (5) when the judges are proven, let them act.
- All Downs (1-9) are closed, their notes are d1.md to d9.md. At most 2 working sessions: the boss and one Down.
- The Chemical Safety Board's animation: rights not confirmed, not to be used.
- A merge is stopped by the permission check: do other work, repeat the exact call once as the last one, or ask the owner in one plain question; his yes in his own words worked. Main moving makes a new commit id, so ask only when the PR is final.
- The engine CI job has no ffmpeg: a test there may not need it.

## Newest (replaces what differs below)
- **Proof film 726: 8.2, pictures 5.3; film 725: 8.5, pictures 5.8.** Longer shots (d8) are taken back out; they stay on their branch.
- **#703 (`claude/pictures-truth`, 6e2e260f) = #700 + names rule + two judges + subject of a topic.** One click brings in both; #700 closes itself then. After the merge: production check, then build from main, one topic a run: johnstown-flood, st-francis-dam, oroville-dam, vajont, molasses, and look at each sheet.
- Drawings, also the automatic plan for any script, belong to BOSS 2 (their PR #702; then a Teton film from main). Start no film before theirs ends. Teton is then the next measure for pictures too: 40 shots by eye, never the machine's number alone.
- All Downs (1-9) closed. Open for my team: own pictures for Silver Bridge and Old River; quiet pictures without people for Deepwater; another event named in a line (Texas City); 140 same-picture pairs.

## Now (this section replaces older lines below where they differ)
- Rules: `AGENTS.md` on main (at most 2 working sessions, done = merged, `docs/WORK-LOG.md` entry with every join).
- **#692 (fa2183ef) and #693 (a3c6e35c): merged, live.**
- **#698 (third join): MERGED as 64dc7f53, live, health 200.** First nightly bank build with it: 25 Dec 03:17 UTC, check it. It holds d2 (AI labels; library OFF), d4 (nightly bank build), d5 (time guard, own names), the first step of d6 (label after a swap).
- **Films running with #692/#693 (another session started both): Johnstown 51658502740 (voice 724), Deepwater 51662354523 (voice 725).** Deepwater is measured from 725: start no second one. Baseline Deepwater 51534959760: pictures 4.5, film 7.9.
- **#700 (`claude/pictures-banks`, head 78a33342: d3 + d6): CI green, preview opened, waits for the owner's click.** After it: build from main, one run each, johnstown-flood, st-francis-dam, oroville-dam, vajont, molasses (bank-build.yml) and look at each sheet; a run cut at the deadline keeps the bigger OLD bank (`keepStored`), so read "the stored bank stays" in the log. Silver Bridge fails (1 of 48): needs its own pictures. Old River: 33 own pictures, no film before more.
- `claude/pictures-joint-4` (e89ec4b3) = #700 + d8 (shot length, moves) + d1 (two free judges, mark and warn: 0 of 20 right refused, 34 of 67 wrong caught; 2.5 s a picture on a runner, run 51674272737). **Proof film: Deepwater 51675879715 (voice 726), started 22:10 UTC.** Compare with 725 and 51534959760 (same script `script-26-deepwater-horizon-v5`, topic "Deepwater Horizon explosion 2010"); read every refused picture of the last look by eye; then PR.
- Banks live: Deepwater 376 files (342 photos, 34 clips; run 51621741374). d3's new banks are not stored live yet.
- **Plan of Deepwater 725 measured (first two joins), against 51534959760:** T1 61.8 -> 80.7 % by the machine, T2 49.9 -> 59.6, T4 .714 -> .819, T5 69 -> 33 (holds not counted 7 -> 3), pictures no eyes judged 317 -> 2, moving footage 0.6 -> 6.5 %, T7 3.9 -> 3.7 s. **By my eye on 40 random shots (seed 7): 5 right, 18 weak, 17 wrong. The machine's T1 is far too kind; never report it alone.** Serious: SC0146-2.2 and SC0146-3 show other people under the names of the dead; SC0189-2 a tilted strip.
- **Film 725 finished: 8.5 (Deepwater 711: 7.9), pictures 5.8 (4.5), hook 6, animation 6, grade 7; blocked draft** (137 same-picture pairs, 9 returns, 3 tilted, 6 empty cards, 24 of 53 transitions missing, first clip not downloaded).
- **Proof film 726 (joint-4), its plan by my eye, 40 random shots: 4 right, 12 weak, 24 wrong: no better fit than 725.** T7 3.7 -> 4.2 s, returns without holds 9 (3 in its plan) -> 0. The two judges refuse 97 of 285, and those read are truly wrong: they are the list of shots that need a drawing. The bank holds the spill response, the script tells of the well.
- 54 % of 725's pictured shots (168 of 312) stand under a line no photograph can show; 43 have a drawing within reach, 125 have none (Down 9's count).
- #700 was updated with main (#699) to 15cd0709; the merge needs that sha.
- Down 9 (`claude/pic-d9-line-truth`, from joint-4): the names rule, the strip, then drawings for lines no photograph shows.
- Sessions: Down 1-8 all closed and pushed, Down 9 works. Open another one only for the next measured gap (own pictures for Silver Bridge and Old River).
- The merge call is stopped by the permission check each time: do other work, repeat it once as the last call, the owner is then asked.

Session ids are not written here (public repository). Goal, targets: `PLAN.md`. Jobs and files: `TEAM.md`. Each part's state: `dN.md` on its branch.

## PR #692: MERGED as fa2183ef (15:49 UTC), live
The live account's deploy succeeded, `/api/health` 200, key page loads without errors. The red "Workers Builds" on main is the second Cloudflare
account (254c...), red on every merge for days; it is not the live site. The live version itself cannot be read (behind the key).
Next, in this order:
1. DONE 16:43 UTC: PR #693 merged as a3c6e35c, live deploy green, health 200.
2. Bank build of `deepwater-horizon` from main: run 51621741374 (started 16:09 UTC; the other Deepwater film was past its plan).
Film slot, agreed with "বস 2" at 16:45 UTC: first film 51599706635 ends, then its Johnstown film (24-johnstown-flood-v5, with #692 and #693 merged in,
   so it is a first reading of our code; the live Johnstown bank is still the old one). It sends a message when Johnstown ends. Only then ours.
3. ONE proof film, Deepwater, after 2 and after Johnstown. #691 (77 drawings) may be in main by then: say so with the numbers. Tell "বস 2" before the start. Baseline 51534959760: pictures 4.5, film 7.9.
   Read `Clips:`, `Last look:`, `Fresh pictures:` in its log, then look.py + bench.mjs, and watch it by eye.

## The next join after that
d2 (labelAiShots: AI pictures keep "Illustration" 34 of 34, was 12 of 34; the library itself stays OFF, 8 better 4 worse of 14), being merged with
joint-2 by Down 2; d4 c906a179 (nightly bank build) once its CI trial 51619150991 is read; d3 banks; d5 only after its regression is explained; d8.
From d3: bank entries with `elsewhere` go only to lines that name that place; `bankFillList` at `local/voice-film.mjs:983` needs the script text (fresh Down 6).
Standard (owner, 24 Dec): world class. No part counts as proven on plan numbers alone: hidden pairs, then a rendered film watched by eye.

## Baseline: Teton 51591905593 (code before #692), finished 16:43 UTC
Film 7.9, pictures 4.3, blocked (kept as a private draft). Shots showing their words 239/318 (75 %), distinct 197/292 (67 %; frame judge 62 %),
a spoken word on screen 174/294 (59 %), same footage within 600 s 62, same-picture pairs 196, casts 1, 3.7 s a shot, 24 stills over a second that do
not move, out of place 1 (SC0159-2). Best Teton stays 51247132161 (8.0).

## Found today
- #686 is live but does nothing in a film: `guardTimeline` never got `bankLines`. Fixed in #692. So Teton run 51591905593 (started 13:10 UTC, about 4 h)
  shows the state BEFORE; it is only a baseline (best Teton: 51247132161, 8.0).
- Every bank clip was refused as "thumbnail not seen"; real colour photographs were recoloured; "1973 flood" locked Old River to the word "flood".
- The free 2B judge is weak: of 6 "sure" refusals on Old River 2 were right pictures; 3 of 9 changes were better. Hence warn only.
- Supply is the main limit (my opinion): St. Francis has 49 bank pictures for over 500 shots.
- T5 has two counts (holds in / out): Teton 62/6, Old River 53/13, Deepwater 69/7. A changed count is not a gain.

## Decisions
- Teton's 21 clips and all clips with unclear rights are borrowed (QUOTED), at most 4 a film. No burned-in TV logos.
- 2.39 bars off by default (they fill only 74 % of the frame, T17 wants 85 %); the owner was told and may ask for them back.
- `bankAi` stays unwired until Down 2 proves the label and the upload-kit disclosure (T19). d2's branch is not in #692 for that reason.

## Open work
| Down | Doing | Next |
|---|---|---|
| 1 | fresh session opened: a free local judge that agrees with the eye (`tools/eye-verdicts.json`, then 40 Teton pictures) | decide on `ZUPONA_LAST_LOOK_ACTS` |
| 2 | library fails the blind bar, stays off; Engineering 5, 6, 7 added (15,436 files in the index, 7 file names, none private) | merge joint-2, prove "off" changes nothing but labels |
| 3 | fresh session opened: St. Francis supply (49 true pictures, 500+ shots), Johnstown, Molasses. Trial banks are smaller but truer: Oroville 400 -> 87 (40 of 48 real), Vajont 0 -> 102 (48 of 48); none uploaded | I decide on the upload |
| 4 | nightly bank build repaired in code (c906a179), CI trial running | wait for the first film with its clips |
| 5 | own session again (15:50 UTC handover). c6092a87 must NOT be joined: Old River replay got worse (cards 274 -> 297, shown 105 -> 90 of 392, distinct 60 -> 35), suspect `recordRefusal` in capCandidates; explain or switch off first | time guard: prove its effect |
| 6 | fresh session: the `elsewhere` rule on the Old River plan, then the causes of repeats on Teton 51591905593 | fix the biggest cause that is code |
| 7 | all four steps done and joined (#693); session archived at 324k | after the proof film: thin scan edges, casts measured |
| 8 | shot length 4.1-5.7 s, reasons for moves, then-and-now | keep off #691's lines in weak-joins.mjs |

## Traps
- The account runs only a limited number of sessions at once. A new session may stay PENDING: archive the finished one, then send "Please start your job".
  Never open a second session for the same job. Two parts (5 and 8) run as background agents inside the previous boss session because of this.
- Locally 11 render/graphics tests fail (browser version), on main too; CI is green.

## State, 25 Dec 2026, 11:35 UTC (newest)
- Merged today: #707 #710 #712 #713 #715 #716. Open, previews seen, waiting for CI: #717 (a picture under kinetic words gets the
  film's grade), #718 (Deepwater drawings on named lines, Old River and Johnstown pictures, one picture once), #719 (no second of a
  clip twice, longer Deepwater footage). After #718 and #719: rebuild deepwater-horizon, old-river-control and johnstown-flood, one
  topic per run, from main, then look at 48 real photographs of each.
- Bank builds running on main: teton-dam, boston-molasses-flood, johnstown-flood, old-river-control.
- Teton film 727 (code before these fixes): 8.3 in all, pictures 4.7, still a draft. On today's code a replay shows the top picture 4
  times, not 17; about 17 shots still show another dam (Down 13 builds that rule).
- Deepwater by eye on a replay: 7 right, 16 weak, 54 wrong of 77. The bank alone will not bring it to 7; it needs the ordered scenes.
- Next film: St. Francis Dam (Boss 2), on main after #717 and #704. Down 10 matches its script to the bank line by line.
- Ordered pictures and clips: v3, 128 scenes. Seating code on claude/pic-commission-seat is ready, tested with stand-ins only, not
  merged; it waits for the owner's test files (1B first 2 scenes, 1A first 5, 5B first 2).
