# Handover: stored 3D shots, then "which of our rules are too strict" (2 Jan 2027, about 10:50 UTC)

Branch `claude/three-d-library`, PR #968 (slower stored shot + this file): merge when CI is green and the preview opens.

## Done and in main
Stored 3D shots (render/failure-clips.mjs, render/cinema/failure_clips.py, .github/workflows/failure-3d.yml). Dam shots
whole, cutaway, erosion, cavity, break are stored (bank cinema-failure-earth-dam); outflow is NOT used. Teton, Hyatt,
Skyway and the Key Bridge test script name their shots. Old River's freeze (dated timeline) is fixed on main (#967).

## Open, in this order
1. Teton segment: voice-film run 53283047503 (`script-23-teton-dam-v5@13-17`). Send the lead: scores (finish job log,
   "Scorecard": animation, pictures, sync) and stills of the 3D shots as they sit in the film (erosion, break).
2. Walkway render: run 53274660995 was force-cancelled for the Deepwater night; 13 parts are kept. After Cinema 3D run
   53283022530 has ended: `gh api -X POST repos/{owner}/{repo}/actions/runs/53274660995/rerun-failed-jobs` (look first:
   the old session has the same re-run armed). Then look at the clips (flicker, noise); they store themselves on main.
3. Ship shots after that, Skyway first, then Key Bridge: `gh workflow run failure-3d.yml -f sequence=ship-skyway -f shots=1,2,3,4,5,6`
   (`ship-key-bridge` next), never more than 6 parts at once; look at every clip, refuse what looks cheap.

## New task from the lead (the owner asked): which of OUR OWN rules are stricter than a top channel's
Proof to start from: docs/missions/pictures10/WHY-RIGHT-PICTURES-LOSE.md (60 lines lost: repeat rule 23, size rule 20,
a later pass 17); Old River lost two gRoute and one gChannel to spacing rules; general clips fell 95 -> 47 lines after #962.
1. Table (one page, docs/missions/pictures10/TOO-STRICT.md): every rule that refuses or replaces a picture, clip, drawing or
   3D shot (render/last-look.mjs, render/asset-rank/, engine/src/story-time.mjs, general-clips.mjs, explain/card spacing,
   failure-clips.mjs): what it stops, how often it acted in the saved Deepwater and Old River runs (logs, last-look.json),
   and for 15 refusals of each of the five busiest rules, by eye: right or too strict. Report it, then go on.
2. Looser form for rules wrong more than a third of the time. Lead's expectation, prove or disprove: a true picture of the
   event may return once after 90 s with another crop or move; a small true picture of the event beats a sharp general one
   (framed, not blown up); a drawing may stand beside a card.
3. Never loosen: another event or place shown as this one, a stranger under a real person's name, AI shown as real,
   licence rules, later-than-its-line, the landing page.
4. Picture Boss 12 owns last-look and asset-rank: agree who edits which file before touching it. Each loosened rule with a
   test and a replay, sheet before/after.
