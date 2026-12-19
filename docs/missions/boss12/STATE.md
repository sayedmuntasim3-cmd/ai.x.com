# BOSS 12 state (resume file — read this FIRST after a limit break; start nothing new)
Branch: claude/sharp-galileo-2uyz77. Log: docs/WORK-LOG.md (section "BOSS 12").
/mnt/project-files/boss10/ does not exist in this container (checked 18 Dec 16:31 UTC); log only in docs/WORK-LOG.md.

## Split with BOSS 11 (checked 18 Dec 16:31 UTC, PR #507 claude/b11-integration)
- Motion (W4, b11-motion-grade): taken by BOSS 11 — do not redo.
- Sound LRA (W2, b11-sound, LRA 4.1): taken by BOSS 11 — do not redo.
- "BLOCK undefined: undefined": fixed by BOSS 11 in render/critic.mjs:529 on b11-integration — do not redo.
- => BOSS 12 owned: sync 6 -> 9 (DONE #510).

## Job 2 (19 Dec, owner said "continue"): motion freeze cap
- Newest film 530 (run 50414059205): motion 6 = cap "proof: freezes 1 against 0"; grade 6 = 4 finish warnings. W4 (BOSS 11) idle since 18 Dec 11:41, merged via #507.
- BOSS 11 W1 Teton AFTER run 50419699617 running: do NOT start a duplicate; read its scorecard when done.
- [x] a. freeze = cold-open stat card "...more than 2" (cardLine split "2,000" at its comma)
- [x] b. fixed (CLAUSE_COMMA/CLAUSE_MARK + numberLine fallback), test, merged main
- [~] c. PR #527 MERGED (f9d11198, CI + preview + prod build green). Render proof waits for the brain quota reset (~08:00 UTC 19 Dec): then a self-test "dam" with topic typed, or BOSS 11 W1 film if it ran on main after #527.

## Steps (tick as done; the next unticked one is where to resume)
- [x] 1. Find cause: compare sync-audit of run 49866534126 (16 Dec, sync 10) vs latest self-test (sync 6).
- [x] 2. Fix on this branch (no retention undo, no picture/thumb/animation code).
- [x] 3. Unit test + npm test/typecheck/check.
- [x] 4. Real render: run 50340760210, sync 6 -> 10 (worst 0.073 s) with 2 auto-fix re-draw rounds. See WORK-LOG.
- [x] 5. PR #510 merged (8732f105). Main build on Cloudflare failed once with an identical tree (see WORK-LOG); production still 200. BOSS 12 sync job DONE.

Cause: auto-fix rounds re-drew parts + join without the canonical plan -> Phase 4 (landNumbers) lost. Fixed in render-chunked.yml + render-film.mjs applyLandNumbers. See WORK-LOG BOSS 12.
- Waiting: BOSS 11 W1 Teton run 50419699617 (main c2154c9a, has #510, not #527): read its scorecard sync/motion when done. Then render proof of #527 after the brain quota reset.
