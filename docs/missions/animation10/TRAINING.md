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
