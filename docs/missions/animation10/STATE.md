# Animation acceptance • 24 Dec 2026

Base 65674253. Work on codex/animation-joint-clearance in render/graphics/compose-mechanism.mjs and its tests. Keep the planned drawings, timing and count changes in #667 separate. Do not integrate #611.

1. Reproduce the missing joint clearance explanation and check for wrong direction. Draw only explicit changes of gap, with no assumed force, scale or failure. Reuse motion-kit and the existing word clock.
2. Test both directions, ambiguous narration, geometry, seeking, opening and editorial holds. Keep all film laws and judges intact.
3. After CI and preview, coordinate one idle runner at a time for Teton, Deepwater and a new unscripted-by-visuals megaproject, twice each in saver mode. Record A1–A13 and review 40 random spoken shots, five film styles and three reference films. No score inferred from unit tests.

Corpus check: Tacoma Narrows had only "bridge broke apart" in voiceScenes. Extend the existing reconstruction mesh and voice-scenes event list for explicitly narrated opposing deck edges, separately from the wind/failure preset. Verify the spoken cue, bounds and reversibility. No change to stage or hydraulic handling.

24 Dec 2026 · codex/animation-joint-clearance · Tacoma script replay found 1 → 2 events (twist and collapse). Joint gap and torsional mesh tests included in 40 local passes. Existing layout gate 42/42. Browser CI and A1–A13 films pending, no run ID yet.

Only the 11 checked-in shot script files were used for corpus tests. Six-second synthetic beats are for parser regression only. The browser executable was absent locally. Review Cloudflare preview and GitHub checks before merging. Keep A2 at 35–55% pending held-out genre calibration. Do not count the 42 existing label layouts as review of the new mesh.

PR #668, run 51497347163: all four new cases ran, but every-test-runs requires the path directly in package.json. Register it alongside reconstruction; preserve both test lists if #667 updates the same npm script. Cloudflare preview reached the private beta gate. Full film acceptance pending.

24 Dec • cb500e87 • codex/animation-audit-24. Parallel work on independent graphics paths. 01 audit unseen narration and improve grounded relations. 02 audit motion and layout QC. 03 audit reconstruction geometry. Lead checks full-film eligibility, integration and pending #674. No edits to pictures, maps, timing, machines or voice-scenes. Preserve all acceptance criteria above. Test changed modules together before release.

Checkpoint • 24 Dec • 01 tank and lock level direction from explicit narration. 02 check visible captions at sampled seeks, worst crop time. 03 exact illustrative slab collisions. Lead: rejected cuts no longer reserve evidence or cooldown, preserve owner licence and cold opens in section pass. Reproduced both scheduling and protection defects before fixing. 51 local passes, three Chromium launches blocked. Static layouts 42/42. No new film run.
Resume from the live PR head and fetch current main. Check CI, preview and #674 (separate, conflicting); preserve concurrent notes. No changes to #611. Before dispatch verify runner idle and latest voice. Queue Teton, Deepwater and an unfamiliar megaproject without a visuals plan, twice each in saver mode, one at a time. Log run, finish and join IDs. A1–A13 all unproven for these changes. Baseline only: Teton 51286365009 1.9, Old River 51360071052 2.5. Keep 35–55% until held-out evidence. Audit foreground freezes independently of grain, blank cards and text duration; compare 40 random line/drawing pairs, five film designs, three references, other dimensions and total render time before claiming acceptance.

27 Dec 2026 · codex/animation-section-evidence · Bridge pier and tunnel shield sections now check structure and spoken action. Fixed conveyor bunching during advance. Local design-fill + explain-shots 19/19, isolated SVG inspection only. Still need final film A/B, blind truth review, remaining dimensions and the 40+ minute acceptance run.
Scope: render/graphics/sections.mjs, render/graphics/animation-plan.mjs, render/design-fill.mjs, render/design-fill.test.mjs, render/explain-shots.mjs, render/explain-shots.test.mjs. Keep #723 cinematic changes separate.

27 Dec 2026 · codex/animation-seepage-evidence · #754 merged at 6d919ec1. Require erosion evidence for automatic piping-tunnel matches. 20 local tests pass. Sentence replay with synthetic timings, weak stills and unknown material on scripts 22–26 (1,907 lines) removed four unsupported matches (Teton 1, St. Francis 3). No film score inferred.
Scope: render/graphics/motion-kit.mjs and render/design-fill.test.mjs. Review real footage and timing on next owner render.

27 Dec 2026 · codex/animation-short-erosion-cue · Short earth-dam internal erosion cues, two stages or a same-scene neutral lead. Local design-fill and explain-shots 22 passed. Teton 752 reconstructed planner replay: 79 frames skipped → 158 planned including lead, 49,136 total unchanged. Not a rendered film score.
Scope: render/graphics/animation-plan.mjs, render/graphics/sections.mjs and render/design-fill.test.mjs. Historical source artifact 17881240409 + captions and structure from 17887401764. Projected input using media picks, rounded shot bounds and source shot types. SC0155-1 and SC0155-2 cover 1202.733–1208.000 together. No claim of exact production timeline parity. Check the following repair passes, final pixels, label timing, scorecard and independent full film before acceptance.

27 Dec 2026 · codex/animation-segment-recovery · Guard rendered graphics against sustained empty intervals, truncation and frozen mechanisms. Recheck after retry. Local ffmpeg regression passed for the previously missed 1 s interior blackout. Full film score pending.
Scope: render/blank-check.mjs, render/blank-check.test.mjs, render/render-film.mjs (J1 and shot cache), render/graphics/graphics.test.mjs (existing chunk test). Independent of #723 source probe. Check the final assembly separately, including transitions, on real runs.

27 Dec 2026 · codex/animation-headless-voice-plan · Plan compact spoken labels without Playwright on the canonical planner. Local Teton 752 historical timeline replay fitted two grounded labels. Ten tests including synthetic 40-minute timing. No new full film or new grade.
Scope: render/said-drawings.mjs, render/said-drawings.test.mjs, render/render-film.mjs (CLI plan-only and after picture repair). Verify the final parts and the assembled film on the next production run.

27 Dec 2026 · codex/animation-structure-motion · Keep rhetorical twists out of the bridge failure drawing and separate tower wind cues from windows and winding roads. Replaying 946 archived shot word windows removed only the wrong Jeddah SC0008-1 bridge. Local routing and explainer tests passed. No new film or score.
Scope: render/graphics/motion-kit.mjs and render/design-fill.test.mjs. Verify at final assembly on the next real tower film.

27 Dec 2026 · codex/animation-master-picture-copy · Verify the joined animation survives the initial audio mux and each gain pass before replacing the long-form master. Real archived MP4 probe accepted six Teton and Deepwater files and refused three audio-only Jeddah files. Three local clock tests passed. Shorts wiring remains separate in #683. No new film or grade.
Scope: render/picture-clock.mjs and tests, render/render-film.mjs before promoting each copy. Verify the final master on the next real film.

27 Dec 2026 · codex/animation-ground-failure-scenes · Require narrated structural action for buckling, spillway headcut and foundation uplift. Reproduced Jeddah column false positive. Six unsupported preset choices removed across 946 archived word windows, none added. 24 local routing and explainer tests passed. No new film or score.
Scope: motion-kit preset matcher and tests, design-fill regressions. No changes to authored diagrams or #674 pipe animation.
## Pressure and flow • 24 Dec 2026

Base 737bae1. Deepwater 51461947355 scored 2.1 for animation, 9% mechanism, eight critic.diagram findings. Extend machines.mjs, machines.test.mjs and the caption matching and protection logic in voice-scenes.mjs. Test the existing V5 script, known wrong readings, actual canvas motion and preserving real footage. No changes to #667, score thresholds or map work. Keep 51495794150 alone while running.

24 Dec 2026 · codex/animation-pressure-and-flow · Deepwater 51461947355 baseline animation 2.1, 9% and 8 diagram findings. V5 text replay: 7 explicit clauses across 6 processes. 43 local tests and 6 canvas seek checks pass. Film scores pending.

No claim of fixing the eight blank or clipped cards. Verify their shot IDs against the joined timeline before attributing a cause. Keep A1–A13 pending two real runs on each topic.


## 28 Dec 2026 · Hyatt SC0069-1

Run 52099427396 fell back to text at 503.47 s. Reproduced the undefined easing lookup on frame zero. Replayed all 138 seeks plus rewind with the timeline line. The schematic shows only the stacked spans. Timing is illustrative. Compare upper connection demand against NBS BSS 143 (abstract). The earlier draft and its rating remain unchanged.

## 28 Dec 2026 · codex/anim-drawing-delivery · Deepwater only · pending film proof

Base ed5360c. Baseline 52171761254 (475619b7), animation 3.7. Canon job 161378829038 placed 64/77 written requests and 15/32 spoken candidates. The later picture pass reported 31 slides and 30 excess numbers set on pictures. Those populations overlap. The original log cannot attribute all losses to individual requests. SC0066-2 and SC0067-1 appear in the aftermath repair and later among kinetic fillers. Coordinate the separate picture fix in #777.

Keep the five full-screen number limit. Recover counted time, people, shares and clocks with the existing alpha movie path. Three new process views use the original machine clock and only explicit clauses. Render stats now carry drawingReceipts from parts and drawingFates at join. Use source + index to count written, spoken, cinema and automatic separately. A refused candidate is not a completed drawing. A receipt reports renderer output, not visual truth.

Offline estimate only. On the Deepwater v5 text with uniform words over 1636 seconds, 409 synthetic four-second stills, applyVisualPlan, saidMoments and putOnPictures, fitSpokenDrawings recovered 16 overlays (85.76 s), or 13 (66.31 s) without the written plan. The first 30 seconds are reserved. These are not additions measured on a real film. Chromium seeks and rewinds passed on the process views. The 42 mechanism layout checks passed.

Remaining proof, all unverified on a new real run
1. Measure actual moving explanation share and the lowest animation reading. No 8/10 or 10/10 claim.
2. Obtain an independent blind review of 20 drawn shots on each qualifying film.
3. Check empty frames, border cuts, words on black, repeats, text share and moving cards.
4. Check actual delivery by source, including missing part reports and edits. No 90% claim.
5. Compare every other score, motion, retention and delivery against the same voice on main.

First request for the practice runner is Deepwater v5 on this change against matching main with outside AI off. Save the canonical timeline, all part reports, joined scorecard and final film. Only after that proof continue with the other two voices. No scoring or release threshold changed.
