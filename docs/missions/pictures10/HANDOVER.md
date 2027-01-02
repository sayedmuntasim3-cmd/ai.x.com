# Pictures, choosing: handover (Picture Boss 7, 1 Jan 2027)

## State
- Branch `claude/picture-boss7-line-judge` (pushed, no PR), built on `claude/round-jan1`. It goes to main after #846; the lead merges it.
  Keep only what #846 lacks: `timeline.lineKinds` (`engine/src/drawn-lines.mjs`, shape in the animation job file) certainly; the line question
  (`showsLine` in `render/frame-judge-two.mjs`, `lineFirst` in `render/last-look.mjs`) and the two rates in the scorecard only if #846 has nothing like them.
- CI has not run on the branch. Local `npm test`: 21 failures, all browser drawing tests in the container.

## Measured
- Line question: area under the curve 0.85 on 44 hand-marked Hyatt and Surfside frames, 0.79 for the first question.
- Replay of runs 53097949687, 53096633338, 53096631216: 30 of 97 passed pictures show their line, 67 only the story; bank swaps 3 (by eye 2 better, 1 worse).
- Those three were ranked while `rerank.mjs` crashed (fixed since in round-jan1): their pictures are the plan's raw picks. Do not tune on them.
- By-eye labels of 53097949687: branch `claude/eye-labels-53097949687`.

## Next work (the master session's order)
1. Supply, by replay, no new full film: of the 67 lines without a right picture, how many get one that truly shows the line (looked at by eye)
   with the wider sources of #858 plus #864 and #861 together?
2. Fix the biggest loss the replay shows (search words, a source not asked, a wrong refusal). Real pictures, free sources only.
3. Lines no source can show: list them per film as in `docs/missions/pictures10/must-draw-deepwater.md`. Drawing is ChatGPT's (#857, JOB-3): no drawing code.

## Also open
- Picture Boss 6: Deepwater v5b has 7 lines where a fitting bank picture is lost in the choosing (L1, L8, L11, L13, L15, L18, L20; replay with #864):
  clips dwh-clip-night-close/far, dwh-night-flares, dwh-fire-boats, dwh-fire-close, 3a2e08b9d35f82a9, 1bc54dbb0ac7bb1f, dwh-cg-1095697.

## How to replay
`bash scripts/own-models.sh start brain see`, set `ZUPONA_OWN_BRAIN_URL` (port 8093) and `ZUPONA_JUDGE_SEE_URL` (port 8095), then
`node render/last-look.mjs --timeline <copy of film.timeline.json> --run <prep artifact's run folder> --minutes 45` (about 45 minutes; stop the servers after).
