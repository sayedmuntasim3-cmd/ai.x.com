# Training engineering motion

The planner can use a held still for a qualitative explanation of water level, pressure, load, temperature or flow rate. It uses English word timings for the subject and action. Scripted views and specific component drawings take priority. The model has no authority to infer quantities, dates, causes or geometry.

## Extending the training set

1. Review the narration, surrounding cuts and actual output. Record mistakes and missed changes as independent regression sentences in render/visual-plan.test.mjs. Include a denial, a hypothetical and an ambiguous counterexample.
2. In render/graphics/motion-examples.mjs add a distinct, short predicate to up, down or abstain. Mark one action word in brackets for each direction example. The initial 100 examples are hand-written. No film or viewer data is stored. The worker trains once on first eligible use with fixed ordering and no remote calls.
3. Check the subject and grammar rules in motion-learning.mjs before widening coverage. The classification score is a decision aid, not a calibrated probability. Reject unclear subjects and contradictory actions.
4. Run node --test render/visual-plan.test.mjs render/graphics/motion-kit-layout.test.mjs and inspect both directions at the cue, action and final frame. Check the actual soundtrack and adjacent cuts on a completed master before claiming a quality improvement. Synthetic timings measure possible matches only.

Use the planner request evidence, model, score and action to trace a selection. To disable these views for a plan, include trend in its never list.
