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
