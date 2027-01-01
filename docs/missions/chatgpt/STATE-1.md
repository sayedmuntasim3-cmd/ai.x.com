# Job 1 · 1 January 2027 · finishing session (Claude)
PR #887, branch claude/job1-deepwater-drawings (joins #857, #874-#877). Draft.
Done: drawings checked as stills and remade (sea, rig, rock, reservoir, camera per word, eruption,
preventer on the sea floor), commit 9e7c9357. Local pressure tests 4/4.
Runs: 53166108987 = @0-4 on 9e7c9357. 53158779352 = @4-8, older drawings.
Merge rule: animation 8+ in both windows, no other dimension down > 0.3 against 53134580227 (8.1;
animation 7.8, pictures 6, sync 4.8, retention 7.6), 0 false, main joined, CI green, preview clean.
Then: ready_for_review, merge_method=merge, check production, comment READY FOR THE DEEPWATER FILM.
Other story: fires on the v2 Deepwater scripts only; does NOT fire on a different well's own words.
Also asked of this session: PR #836, on branch claude/own-brain-drawings-finish, its own PR.
## PR #836: replayed 1 January, NOT merged
Branch claude/own-brain-drawings-finish (main joined, brain tests 8/8). Own model, full scripts, main's rules -> with the brain:
Willow Island 0 -> 0 (the story it was for). Hyatt 3 -> 9 (6 new: 3 true, 3 weak arrows). Surfside 20 -> 21
(2 brain drawings, both true). Deepwater v5 0 -> 2, both false ("Well went > Into rock > Holding oil and gas";
"Oil and gas > Rock below feet > Sealed bottle"). Of the 36 must-draw lines about 3 get a true drawing, 1 a false one.
0 false is the rule: do not merge as it is. Needed first: a check that refuses an arrow chain with no cause in the sentence.
## 1-2 January: the "cards drawn" proof, fixed and replayed (merged with PR #887)
Measured: @4-8 (run 53158779352, older drawings) 8.3, animation 8.3 (was 7.8), retention 8.5 (7.6), sync 6 (4.8).
@0-4 (run 53166108987) 8.7: retention 9.2, hook 8.6, motion 8.6, sync 8.3, pictures 6, grade 8, animation 6 (the proof).
Two causes, neither a card the plan should have dropped:
1. @0-4, 22 of 23: the critic read SC0010-1-V6 (a mile of riser, filmed reconstruction) at its middle instant, a
   pipe in blue water, and called it empty. A reconstruction is now read at its fullest of five instants.
2. Buffalo Creek (53172123115, on main), 18 of 19: the join dropped the parts' cinema count. Fixed on this branch.
Replay on both saved films: planned = drawn (23/23 and 19/19). The proof and its threshold are unchanged.
Stills of the @0-4 drawn scenes: true to the narration, labels whole, nothing cut by a caption strip.
Seen, not changed: the middle of the mile-of-water shot is nearly empty for about two seconds (a better drawing later).
No new film run after the merge with main.
