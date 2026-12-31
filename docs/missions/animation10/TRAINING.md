# Training engineering motion

The planner can use a held still for a qualitative explanation of water level, pressure, load, temperature or flow rate. It uses English word timings for the subject and action. Scripted views and specific component drawings take priority. The model has no authority to infer quantities, dates, causes or geometry.

## Extending the training set

1. Review the narration, surrounding cuts and actual output. Record mistakes and missed changes as independent regression sentences in render/visual-plan.test.mjs. Include a denial, a hypothetical and an ambiguous counterexample.
2. In render/graphics/motion-examples.mjs add a distinct, short predicate to up, down or abstain. Mark one action word in brackets for each direction example. The initial 100 examples are hand-written. No film or viewer data is stored. The worker trains once on first eligible use with fixed ordering and no remote calls.
3. Check the subject and grammar rules in motion-learning.mjs before widening coverage. The classification score is a decision aid, not a calibrated probability. Reject unclear subjects and contradictory actions.
4. Run node --test render/visual-plan.test.mjs render/graphics/motion-kit-layout.test.mjs and inspect both directions at the cue, action and final frame. Check the actual soundtrack and adjacent cuts on a completed master before claiming a quality improvement. Synthetic timings measure possible matches only.

Use the planner request evidence, model, score and action to trace a selection. To disable these views for a plan, include trend in its never list.

## From a voice to an engineering action

The voice-actions-v1 router uses a supervised phrase table, typed subjects and an existing word clock. The initial table has 123 annotated phrases including 12 rejection examples. It handles English with sentence punctuation. Unknown wording, ambiguous actions, missing timings and protected shots can leave gaps. The router does not train a general language model. It never learns from its own output or sends narration to a service.

- Inspect animationPlan.voice in a planned timeline, or run `node render/animation-replay.mjs out --voice-review`. Each cue has the shot, time, action class, object, optional fluid or receiver and status at the action. The review list is a heuristic index into the existing narration. A technical sentence can be valid without a graphic. No proof of delivery is implied. Check the actual master and drawing receipts separately.
- Compare the transcript to the sound and surrounding cuts. Separate an incorrectly recognized word from an unsupported action or a correct decision to retain real footage. Keep rejected or hypothetical statements out of positive examples. Use only short de-identified predicate patterns in reviewed data.
- Prepare a local proposal such as `{"enter":["[trickled] into"]}`. Run `node render/animation-replay.mjs out --voice-review --trial-actions reviewed.json` on affected and unaffected timelines. Inspect added and lost matches. Nothing is written by the command.
- After review, add the labelled patterns to render/graphics/voice-actions.mjs, add different component and counterexample sentences to render/visual-plan.test.mjs, and run the layout and planner tests. Resolve collisions before merging. Each worker builds its own read-only index. New event physics still require a separately tested drawing.

On the Surfside 799 evidence, the plan adds a partial pool deck fall into the garage across two cuts at the second mention. The opening and the unique matched picture under the pipe outflow stay protected. The replay judge counts whole graphic shots. The scheduled illustration spans 4.187 seconds, less than the combined shot length. No final master score is inferred.

## Context and paraphrase checks

The English action router expands a reviewed verb within its inflection family while retaining the preposition. Test both directions with trialActions. An explicit label takes priority and conflicting inferred labels abstain. Unknown verbs need a reviewed example and new forms need a family in voice-context.mjs. No service uploads or automatic model updates are involved.

For “it” and “they”, require a single recognized subject in a supported state immediately beforehand, number agreement and a gap of at most two seconds between word starts. Passive flooding retains the receiving place. Load transfer uses an explicit path or a narrowly described prior load. A transfer graphic illustrates redistribution only. Do not draw failure or quantify the load from that sentence.

Inspect each cue against its verb time, source, receiver and nearest cut. Compare planned and unplaced events separately. A match on script text says nothing about final frame quality. Keep an independent set of completed, human-reviewed timelines for evaluation.

## Equipment and joined evidence

The plant-motion catalog defines two explicit endpoints per mechanism. It covers lift gates, sluice gates, bascule bridges, tunnel borers, control rods, flaps, landing gear, preventer rams, gate valves, circuit breakers, hydraulic pistons, crane hooks, canal locks, ballast tanks and railway points. These are conceptual sections. Geometry, scale, speed and component count are illustrative. They must not be treated as surveyed project geometry.

A supported subject can change state up to three times. Match the exact action in each clause, including a recent compatible "it" or "they". Test reverse seeking, the original verb clock and adjacent offsets. Short, protected or busy shots may remain uncovered. Run node --test render/graphics/machines.test.mjs render/graphics/motion-kit-layout.test.mjs. The 120 paired synthetic examples are regression fixtures with shared vocabulary, not an independent film benchmark.

The final renderer writes a sibling .animation-evidence.json with request fates, receipt comparisons, missing and shifted actions, and a review queue. Frame activity is sampled at 8 Hz in a reduced grayscale image. A long hold can be intentional. Movement can be unrelated background footage. A single-frame glitch, a wrong diagram or a late sound may escape this test. Decode failures and absent receipts stay explicit. Never use the count of moving samples as a release score.

For a repeatable miss, locate the cue by id and time in the original captions. Add a synthetic positive and a contrasting negative with a marked predicate to approvedCorrections in action-feedback.mjs. Check the direction and component against a second story, run the planner tests and inspect the resulting frames before merging. Tests reject duplicate labels, negative matches and cases that were already solved. No recordings or private narration are used as shared training data.

## Spoken physical sections

The voiceMechanism renderer now accepts a solid selected by physical-cues.mjs. It constructs three-dimensional faces at each requested time and uses an orthographic depth buffer. The geometry clock is shared by all continuation shots. All illustrations have normalized dimensions. The family describes the action, not a site model or an engineering calculation. For example, an oscillating building does not establish an earthquake. A plume does not establish fire. The illustrations do not predict loads, damage or human consequences.

The supported motions cover deck torsion, crest settlement, seepage, erosion channels, uplift, swinging loads, cantilever bending, supported beam deflection, shaft torsion, cable sag, spring compression, lateral sway, differential settlement, falling jets, gravity draining, tunnel filling, pier scour and rising plumes. Narration needs word timings and punctuation. One recent subject in a known state can resolve “it”. Qualified statements, ambiguous subjects, protected footage and insufficient display time can all leave a gap.

Add a reviewed contrast pair to physicalCorrections with a known kind, a catalog subject, a marked predicate, a positive example and a negative example. Two distinct subjects with identical reviewed wording can generalize within that family. Duplicate rules and conflicting controls throw. Dry-run proposed records in the physics array with --voice-review --trial-actions before merging them. Compare both gains and losses. No narration or model weights are uploaded. New corrections enter production only after review.

Inspect the joined .fate.json for source shots, merged or replaced shots and every drawing request. Retained means present in the timeline. Only receipts support delivery and missing evidence stays unverified. In .animation-evidence.json, confirmedHolds uses the existing master freeze detector. Quiet sampled windows alone are weaker evidence. Geometry compares the reduced central silhouette, light and change over time of a received solid including a comparison to the undeformed mesh at the same camera angle against the expected model at 8 Hz. The review threshold is a heuristic calibrated on synthetic clips, not the probability of a correct reconstruction. Gaps across cuts and incomplete continuations remain visible even if a spoken verb is in an earlier shot. Inspect any flagged intervals in the actual master before release.
