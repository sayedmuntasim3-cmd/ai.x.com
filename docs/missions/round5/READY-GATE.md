# READY-GATE: why no voice film has been released (23 Dec 2026)

Source: finish and join logs, plus the film, report and timeline artifacts, of the 23-minute Teton self-test runs.
`51131939625` (code 819fb1b6), `51156623535` (e57db508), `51181647116` (c555d978, older code than the other two).
`render/release-gate.mjs` itself is not at fault: it says draft because the measures below block.

## Blocks (numbers are in run order: 51131939625 / 51156623535 / 51181647116)

| Block | Shots | True or false | Area | State |
|---|---|---|---|---|
| words under pictures, floor 80 % | 50.9 / 50.6 / 50.5 % | Mostly true (flowers, lettuce, an apple). Partly unfair: the record is a file name, so real Teton flood footage counts as a miss (SC0001-2) | pictures | open |
| critic.samePicture (pairs) | 170 / 323 / 308 | true | pictures | #585/#587/#588 |
| critic.repeatWindow | 45 / 45 / 49 | true | pictures | #585/#587 |
| critic.pictureOutOfPlace | 12 / 12 / 12 | true | pictures | open |
| critic.cast | 37 / 45 / 34 | not checked | white balance | #589 |
| critic.logo (clips) | 20 / 20 / 17 | **False alarm on all 5 checked** (SC0013-2, 26-2, 28-2, 33-1.2, 44-2: no logo in either top corner; a still camera keeps corner edges still). The rest unchecked | ours, detector | for the lead |
| critic.tilted | 1 / 2 / 1 | **False alarm** SC0041-1 (a flower on a dark ground, not tilted) | ours, detector | for the lead |
| critic.unfilled | 6 / 13 / 4 | true: an archive film's dedication title card, three times | archive titles | #595 (pastTitles) |
| critic.empty (black or empty stretches) | 6 / 13 / 6 | not re-checked | render | #595 |
| critic.flicker | 7 / 5 / 3 | #595 says part were false (pans, fade) | render | #595 |
| critic.textOnBlack | 1 / 1 / 0 | true | cards | #595 |
| renderer "problems": download failed (ffmpeg 234, timeout, text slate) | 3 / 4 / 2 | true | render | #595 (corner crop last; neighbour's picture held) |
| critic.hold | 1 / 1 / 2 | true: one off-topic picture runs through 3 shots, 9.67 s | pictures, held footage | #590 |
| critic.diagram | 2 / 9 / 8 | Block = card SC0057-2 ("6 months", tiny text). The rest are warnings on **photographs** flagged `kinetic` and measured as cards (false) | animation / detector | open |
| critic.variety | warn / 12 / warn | true | pictures | open |
| critic.flat (loudness range 1.7 LU) | yes / no / yes | It was a measuring bug (ebur128 restarted at each part) that also re-levelled a good master | sound | **already fixed on main** (3e706764); 51156623535 reads 4.2 LU |
| motion: title at 568 s | yes / no / no | true then | motion | fixed before 51156623535 (title 21.4 s) |
| critic.law.firstPicture (3.1 s) | no / no / yes | only on that branch | hook | not seen on the other two |
| sound gate: a number card 0.91 s late (SC0150-1) | no / yes / no | true: "10 years" drawn twice | sync | **already fixed on main** (df452ddd) |
| sound gate: bed changes in 3 of 4 acts | no / no / yes | old code put the collapse at 1248 s | sound | collapseFromWords is on main; MOTION-SOUND's job |

`agentBlocks` (33) is a count of shots, not of gates: cast 16, pictureOutOfPlace 12, hold 2, tilted 1, diagram 1, one other.

**A block that gets lost:** the planner's `visual-sync` block ("only 52 % of spoken things are on screen, 105 have no
picture") has a `gate` and a `note` but no shot, code or reason, so `render/critic.mjs` (the `crew.filter` before
`byCode`) counts it in `agentBlocks` and then drops it. Pictures' area. Not changed here.

## Warnings that cost score

| Score | Cause | Truth | State |
|---|---|---|---|
| grade 7 | finish.no-breath, 47-54 clips | Two faults. (a) Real: the handheld float multiplied `amount` twice, moved 0.03 px, 360 frames of 360 identical. (b) False: `motionBreath` (engine/src/motion.mjs) lists every clip of 3 s or more, floated or not | (a) **fixed here**; (b) for the lead, so the warning stays |
| grade 7 | finish.exposure-jump, 147 cuts (standard 0) | Measured readings. Correction is capped at 13 levels, pictures range 40 to 200 | open: reaching 0 means flattening night shots, an owner's look decision |
| grade 7 | finish.card-static, 5 of 34 cards | true | animation |
| safety 7-8 | absolute-claim "The **best** toll would have been far higher" | False: speech-to-text misheard "death" (script line 137). The **caption is wrong too** | open, see below |
| safety 7-8 | bare-number "6 of them drowned" | False alarm ("of them" is the unit) | for the lead |
| safety 7-8 | stale-risk "Today, a new reservoir is raised..." | True by the rule; it is the script's sentence | the writer's |
| credits | 3 pictures "no licence or source page" (not a gate block) | True: our own report pages carried no source link | **fixed here** |
| sync (warn) | a number 2.4 s from its word (693 s, 441 s) | not checked | open |
| opening | disaster first seen at 58 s (needed 10 s) | true | pictures, script |
| recipe.deviation, retention.longform | print "a measure", "a check": the real reason is lost | reporting bug | open |

## Fixed on this branch
1. Report pages (`render/proof-pages.mjs`) and quoted comments keep their source page through placement to the licence list.
2. The handheld float moves: 46 different frames in 12 s where there was 1 (`engine/src/motion.mjs`).

Neither has been seen in a finished film.

## Shortest honest road to a released film
1. Merge #595 (black, flicker, text on black, failed downloads, archive title cards), #589 (cast), #590 (hold). Unproven
   until a film made with them is judged.
2. **Pictures decide it.** Words under pictures is 50 % against 80 %, with about 300 repeated pairs. Nothing outside
   picture choice can clear these, so no film is released until #585/#587/#588, or better, passes on a real film.
3. Lead's decision: repair the logo and tilt detectors and `motionBreath`, with the proof above. 17-20 false logo
   flags would still block a film whose pictures are right.
4. Animation: the near-empty card (SC0057-2).
5. Captions: give the film run the script when one exists (Text → Voice has it; `local/voice-film.mjs` already
   aligns with `--script`, but `.github/workflows/voice-film.yml` never passes it).

Next step for this job: after a film made with #595 and these two fixes finishes, run the table again from its logs.
