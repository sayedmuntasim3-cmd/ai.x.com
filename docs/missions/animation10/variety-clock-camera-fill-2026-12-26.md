# A crowded five-minute interval must not poison the rest of a film

The existing film variety law allows at most three mechanism-card starts within any 300-second window. The old placement code first checked the nominal quote time, then recorded the earlier actual start after absorbing a lead sliver. That could create a four-card window. Worse, it rejected **every later proposal** if any window anywhere had already become crowded. This was not a missing-animation problem; it was a planner defect.

The fix checks the actual placed start and only the windows containing the new proposal. The cap is unchanged. Existing crowding in another interval is not a reason to reject a distant card. Regression tests cover both the absorbed-sliver boundary and an unrelated previously crowded interval.

Controlled replay with the same original 705 heard-word time and original full pre-render shot boundaries, with media placeholders and the **same 42 authored moments**: old planner placed 20 moments (10 mechanism), max 4 mechanisms in 300s; corrected planner placed 25 (15 mechanism), max 3 in 300s, exact total 64835 frames in both. This is a source-plan comparison, not a complete media render or audience score. Earlier gate and eddy actions remain in place. No quota bypass.

## Camera, fish and cement
The old underwater card showed the cable through a solid floor and could reveal fish early. The old filling card ended at 1416.705s, before the narrator said "solid block" at 1416.92s, yet already rendered a completely filled cavity. The updated authored cards use a schematic floor opening, a camera and cable whose endpoint moves together, fish only on the unique heard discovery phrase, and pump holes plus partial cement expanding into the hollow on the heard completion phrase. These are illustrations based on the provided narration, not exact surveyed geometry. The existing steel-curtain card now uses an explicit heard depth cue and does not show a red catastrophe during the explanation; in this particular full plan it is legitimately omitted by the existing 3-per-300s law. Do not force it in.

Actual full 705 original source-plan replay with final authored plan:
- camera 1371.83–1378.58, 202f at30fps; "were fish" at1377.07, cue5.24s;
- fill 1411.42–1417.905,194f; "solid block" at1416.92, cue5.50s;
- all 64835 source-plan frames retained; max three mechanism starts per 300s, no change to source voice or image team.
Decoded final 640x360 preview showed a 95.5px camera descent with cable attached and through the hole, no early fish (onset5.25s), and no early complete cement (onset5.75s, cue5.50). Layout and actual browser motion gates passed. Actual 720p30 isolated camera route:202 frames, one drawn, zero failed/dropped/fallback, 95px camera descent, zero early fish and onset5.267s. Exact final decoded view inspected. Filling HD route in progress. 108/108 selected actual browser/renderer/cinema/3D/visual-plan tests passed, including the systemic variety regression and all updated author-plan checks. This is not whole-film quality verification.

The second actual 720p30 isolated route also passed: 194 frames, one design, zero failed/dropped/fallback; zero early full-fill pixels, onset 5.667s (cue 5.50), final fill inspected. Together the two actual HD routes preserve 396 frames. Exact MP4 hashes camera ac43f6ce78df2736ccd611b5a9a5dfd759d89f1c12850febb94f4c40e6355c93 and fill 67fd5821643f34b97aa96f2f28d1df522afedfa4e858e1214966b6f5196a1ca2. Actual current prior draft d426b450 CI51849926900 both jobs passed; this new tree needs CI.
