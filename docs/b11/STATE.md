# BOSS 11 state (the one file to read after any stop)

Owner's order (18 Dec 2026): work must survive a usage-limit stop. When the owner says "continue" to the Boss,
the Boss reads THIS file, then each worker's checkpoint file, and restarts every unfinished worker from its
last checkpoint. Nothing is redone, nothing is forgotten. Target: 10/10 on every scorecard dimension
(launch floor: avg 8+, none below 7). Brief: the BOSS 11 start file (copied in `docs/b11/BRIEF.md`).

## Resume protocol (Boss)
1. `git fetch origin -q`; read `origin/claude/b11-integration:docs/b11/STATE.md` (this file).
2. For each worker row below that is not DONE: read `origin/<branch>:docs/b11/W<n>.md` (its checkpoint).
3. Re-spawn the worker (background, own worktree) with: the brief section, its branch, and
   "read your checkpoint, continue from NEXT; do not redo DONE steps".
4. A GitHub Actions run keeps running even while we are stopped: check it by run ID from the checkpoint, never start a duplicate.

## Rules every worker follows (the checkpoint rule)
- Own branch `claude/b11-<name>`, from `origin/claude/b11-integration`. Never touch another owner's branch.
- Checkpoint file `docs/b11/W<n>.md` on its own branch, sections: DONE (with proof), DOING, NEXT, RUN IDs, NOTES.
- After EVERY finished step (and before any long run): update the checkpoint, commit, `git push -u origin <branch>`.
  Unpushed work is lost work.
- Any started Actions run: write its run ID in the checkpoint BEFORE waiting on it.
- Findings for other owners: one line in `docs/WORK-LOG.md` on your branch.

## Workers
| W | Name | Branch | Status | Last checkpoint |
|---|------|--------|--------|-----------------|
| W1 | Launch film (Teton Dam) | claude/b11-launch-film | BASELINE run 50332059096 on main (film e4e0e0d4); next: AFTER run on integration | docs/b11/W1.md |
| W2 | Sound to 9 | claude/b11-sound | DONE: PR #500 merged into integration (CI green) | docs/b11/W2.md |
| W3 | Finish / quality-gate blockers | claude/b11-gate | PR #498 open; unfilled/2s black/logo OPEN until W1 film | docs/b11/W3.md |
| W4 | Motion and grade to 9 | claude/b11-motion-grade | PR #501 open; real-film measure pending | docs/b11/W4.md |
| W6 | Quota-proof film (brains out -> finish on code) | claude/b11-quota | STARTED | docs/b11/W6.md |
| W5 | Packaging, safety, Shorts | claude/b11-launch-kit | PR #497 open, CI running; real-film check pending | docs/b11/W5.md |

## Boss log (newest first)
- 19 Dec 05:50 UTC: AFTER run 50419699617 finished: 7.6/10 over 13/13 (BEFORE 5.5 over 12). Still QUALITY_GATE_BLOCKED draft. 3 Shorts made (50/49/53 s, -14 LUFS). Licences 345/345 safe.
  Below 7 and owners: pictures 3 + animation 2.2 (DO-NOT-TOUCH owners); motion 6 = 2 frozen stretches >=2 s (W4); sound 6 = soundScore 6.4, real-film LRA 2.2 LU (proof said 4.1), bed in 3 of 4 acts (W2: fillActBeds did not work on the real film); sync 6 = 1 graphic number off 2.27 s (W4 takes it, engine/src/sync-snap.mjs).
  Gate blocks left: empty 2 (174 s, 886 s), flicker 5, cast 11, diagram 6 empty/cut cards, templateRepeat kinetic x3 at 1107 s (W3); word match 51%, samePicture 171, repeatWindow 124, variety 17-in-a-row, pictureOutOfPlace 50 (pictures owner); stakeLate 43.6 s (hook owner).
  Round 3 started: W2 sound on the real film, W3 remaining blocks, W4 freezes + sync. Finish log saved by run ID (gh api .../actions/jobs/155599360095/logs).
- 19 Dec ~00:45 UTC: AFTER run 50417298041 died at 'words' again (Groq 429 not reset at 00:20; it started before #524). Merged #525 (W3 round 2, CI green, prod 200). Retried a1b322af once more -> run 50419699617 on main c2154c9a (has #507 #523 #524 #525). With #524 it should finish on code fallbacks even if Groq is out (lower brain quality, noted). W1 watching.
- 19 Dec ~01:00 UTC: MERGED to main (CI green, prod 200): #524 W6 (B142 'particles' false finding killed films; films with brains out now finish on code; brain-cache.json kept between retries) and #523 W5 safety (clock times/attributed figures/past tense/rhetorical questions no longer unsafe; replay 0 -> 9). W3 round 2 = PR #525 (card detector overPicture, contentBox dark-edge false unfilled, designed flashes not glitch, plain cards get pictures, black negative frames swapped) - merge when CI green. AFTER run 50417298041 started before these merges, so it lacks them.
- 19 Dec 00:20 UTC: scheduled step fired. AFTER film a1b322af retried ONCE -> run 50417298041 (main). Note: the film doctor had auto-retried it 3x on 18 Dec, all 429 at 'words'. W3/W5/W6 stopped at the 20:00 limit with no pushes on claude/b11-gate-2, -safety, -quota (W3 only wrote its NEXT). Resume them next.
- 18 Dec 18:20 UTC: scheduled self-reminder at 00:20 UTC (trig_016LvHq8W2txkNbUFSpbqHxi) to retry AFTER film a1b322af once. Round 2 started: W5 -> safety 0/10 (branch claude/b11-safety), W3 -> real-film gate blocks of run 50332059096 (branch claude/b11-gate-2). Pictures 0.6 / animation 0 / retention 2 / sync 6 / thumbnail n/m belong to DO-NOT-TOUCH owners: logged, not taken.
- 18 Dec ~17:15 UTC: BEFORE film e4e0e0d4 (run 50332059096, pre-#507): 5.5/10 over 12/13, QUALITY_GATE_BLOCKED draft, length 1346.9 s vs voice 1338.3 s (ok). AFTER film a1b322af-605c-4787-8828-d32fa4876051 run 50339296373 FAILED at 'words': Groq free day used up (429); step4.ok=false -> exit 1 although the log says 'finished with code fallbacks' (local/voice-film.mjs:1459) = BUG -> W6. NEXT: after Groq reset (00:00 UTC) POST /api/voice/a1b322af-605c-4787-8828-d32fa4876051/retry (once only), then side-by-side.
- 18 Dec: PR #507 (integration -> main) MERGED: CI green (platform, engine, master, stt), preview / and /studio/ load with no page errors, prod 200. Baseline 50332059096 still in film job, so NO retry of e4e0e0d4 (would clash). AFTER run = a NEW film record from the same TTS audio 4a9b128f, topic "Teton Dam (1976)", on main (now has the fixes). W1 resumed for that.
- 18 Dec: W1: Teton voice TTS 4a9b128f done, 1338.3 s (22.3 min), film record e4e0e0d4. Worker dispatches only on main (worker/voice-api.mjs:483), so the AFTER run needs integration merged to main. Merged main into integration (incl. #489 retention: fillSoundGaps + W2 revealRisers coexist), tests: engine all pass, same 15 local/worker SDK-missing fails. NEXT: PR integration->main, CI green, merge, then POST /api/voice/e4e0e0d4-6ea4-4842-ab36-4dc7059d8b33/retry = AFTER run.
- 18 Dec: #500 merged into integration (CI green). All 4 fix PRs now in integration. W1 told: start AFTER run on claude/b11-integration now, same voice, parallel to baseline.
- 18 Dec: W2 round 2: clarity 6.0 -> 15.7 LU (gate 12), LRA 4.1, -14.1 LUFS, -1.5 dBTP (325 s proof). Clarity now read against the ridden voice (accepted: the ride is voice). W1 baseline film run 50332059096 on main = the BEFORE reading; AFTER = re-render on integration once #500 is in.
- 18 Dec (after 15:00 UTC limit reset): merged into integration: #497 (W5), W3 gate (#498) and W4 motion (#501) by local merge (only WORK-LOG conflicts, both kept). #500 (W2) CI platform failure -> W2 to fix in round 2. W1 and W2 resumed from checkpoints (W1: TTS 4a9b128f..., W2: round 2 clarity).
- 18 Dec: W4 reported: PR #501. Stills >4.2 s split into beats with new moves (longest 6.0 -> 3.8 s, synthetic list), narration energy drives move speed, one vignette+grain finish on all graded pictures (colour untouched). OPEN: parallax share (CI cost), subjectBox not fed, gate maxStillSeconds still 6 s.
- 18 Dec: W2 reported: PR #500. LRA 2.2 -> 3.5 LU (325 s proof voice), -14 LUFS kept, music bed every act (fillActBeds), held silences 0.6-1.2 s, risers into number reveals. OPEN: voice-clarity margin 6.0 LU vs gate 12 (fails before too). Sent W2 back for round 2 on it. Reconcile with #489 fillSoundGaps at merge.
- 18 Dec: W3 reported: PR #498. Fixed: beam-flash glitch, night flicker, archive colour cast (detector), card word cap, card template repeat/run. OPEN: unfilled shots, 2 s black, logo (need W1 film's gate log). samePicture + relevance -> pictures owner. NEXT: re-check those 3 on W1's render.
- 18 Dec: W5 reported: PR #497 (licence flags, 60-90 s chapters, how/why/gap titles, 45-58 s Shorts). Not measured on a film yet; local/ tests fail locally (missing SDK), CI must confirm. NEXT: when W1's film is done, read its upload-kit.md LICENCE FLAGS.
- 18 Dec: integration branch made from main 53c65df8; state file written; 5 workers started.

## Scorecard history (launch film)
| Run | thumb | title | hook | retention | script | pictures | anim | motion | grade | sound | sync | safety | pack | avg |
|-----|-------|-------|------|-----------|--------|----------|------|--------|-------|-------|------|--------|------|-----|
| AFTER a1b322af run 50419699617 (main c2154c9a) | 10 | 10 | 8.2 | 10 | 10 | 3 | 2.2 | 6 | 9 | 6 | 6 | 9 | 10 | 7.6 |
| BEFORE e4e0e0d4 run 50332059096 | n/m | 10 | 8.2 | 2 | 10 | 0.6 | 0 | 6 | 7 | 6 | 6 | 0 | 10 | 5.5 |
| main 49866534126 (earlier) | 3 | 10 | 5 | 2 | 8 | 0 | 0 | 7.6 | 9 | 8.4 | 10 | 9 | 8 | - |
