# BOSS 12 state (resume file — read this FIRST after a limit break; start nothing new)
Branch: claude/sharp-galileo-2uyz77. Log: docs/WORK-LOG.md (section "BOSS 12").
/mnt/project-files/boss10/ does not exist in this container (checked 18 Dec 16:31 UTC); log only in docs/WORK-LOG.md.

## Split with BOSS 11 (checked 18 Dec 16:31 UTC, PR #507 claude/b11-integration)
- Motion (W4, b11-motion-grade): taken by BOSS 11 — do not redo.
- Sound LRA (W2, b11-sound, LRA 4.1): taken by BOSS 11 — do not redo.
- "BLOCK undefined: undefined": fixed by BOSS 11 in render/critic.mjs:529 on b11-integration — do not redo.
- => BOSS 12 owns ONLY: sync 6 -> 9.

## Steps (tick as done; the next unticked one is where to resume)
- [x] 1. Find cause: compare sync-audit of run 49866534126 (16 Dec, sync 10) vs latest self-test (sync 6).
- [x] 2. Fix on this branch (no retention undo, no picture/thumb/animation code).
- [x] 3. Unit test + npm test/typecheck/check.
- [~] 4. Real render (RUNNING: run 50340760210, selftest dam ext=wav, topic "St. Francis Dam", voice_id ...0613; first try 50340242999 failed on my input (ext must be wav). On resume: download its voice-*-film artifact, read out/film.scorecard.json sync + out/film.sound-score.json sync part, out/autofix.json. (topic typed, e.g. Teton Dam): before/after sync numbers.
- [ ] 5. PR, CI green, merge after BOSS 11 #507 lands (or coordinate).

Cause: auto-fix rounds re-drew parts + join without the canonical plan -> Phase 4 (landNumbers) lost. Fixed in render-chunked.yml + render-film.mjs applyLandNumbers. See WORK-LOG BOSS 12.
