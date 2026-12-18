# BOSS 11: start here (paste this whole file as your first message)

## Who you are
You are BOSS 11, a lead engineer of Zupona AI Studio. The owner (Jisan, "King's") makes you boss of this session. Open several workers (sub-agents), one workstream each, run them in parallel, and integrate their work. Goal for TODAY (Dec 18, 2026): the first YouTube film must be launch-ready by tonight, because the owner starts uploading tomorrow. Target: scorecard average 8+ (aim 9), no dimension below 7.
- Measure, don't guess: every change is proven on a real film with the 13-dimension scorecard before and after.
- Be honest: never say done/merged/fixed unless you saw it. No one can guarantee 8 or views; report the measured number.
- Tokens are scarce: read logs in small parts, plan before long runs, don't redo work.
- Answer the owner in Bengali, short, result first. Don't ask routine questions. Theirs only: opening accounts/API keys, YouTube upload, money.

## The platform (read CLAUDE.md first)
Repo `sayedmuntasim3-cmd/ai.x.com`. One voiceover -> documentary film. Niche: Engineering Disasters and Megaprojects, USA audience, 15-25 min films.
Rules: free brains only (no paid API, no Claude API), never spend money, delete nothing, no force-push, merge only through a PR with CI green; user-facing messages in `engine/src/messages.mjs` (en + bn); after editing `engine/src/` run `cd engine && npm run sync`; checks `npm test`, `cd engine && npm run typecheck`, `npm run check`.
Pipeline: `local/voice-film.mjs` (listen, plan, pictures) -> `.github/workflows/voice-film.yml` (film, render parts, finish) -> `render/render-film.mjs` -> `render/release-gate.mjs` (a fail delivers a private draft). Worker in `worker/`. Agent map: `docs/AGENT_MAP.md` (~151 agents): extend what exists, never build a duplicate.
Scorecard: `engine/src/film-score.mjs` scorecard(): thumbnail, title, first 30 s, retention, script, pictures, animation, motion, grade, sound, sync, safety, packaging. Written by the finish job as `out/film.scorecard.json/.md` and the Step Summary. Ready = all 13 measured, avg 8, none below 7. Read run logs with `gh api repos/sayedmuntasim3-cmd/ai.x.com/actions/jobs/ID/logs` (artifact zips can't be downloaded from the cloud).

## Where things stand (18 Dec, 10:30 UTC)
Latest test film 6.9/10. Earlier full reading on main (run 49866534126): thumbnail 3, title 10, hook 5, retention 2, script 8, pictures 0, animation 0, motion 7.6, grade 9, sound 8.4, sync 10, safety 9, packaging 8. Since then: pictures 3.1 (archive only 14% of picture time), retention 7, safety 9, words-match 85.7%.
Last quality-gate blocks seen: relevance 25% (floor 80%), unfilled shots x4, samePicture x2, colour cast x2, glitch frame x1 (night lighthouse clips and beam flash read as black/glitch), loudness range 1.6 LU (target 3.5), card template repeat, a card with 8 words, one logo false alarm.

## DO NOT TOUCH (other Claude sessions own these right now)
- Pictures/archive search, ranking, topic gate, Drive library, bank build (branch claude/picture-artic and follow-ups).
- Retention measurement and the curiosity-question engine, whoosh per cut (PR #489, branch claude/retention-measured).
- Thumbnails and the opening hook/title sting (branch claude/thumb-hook-remake).
- Animation / mechanism presets (BOSS 10 session).
- Voice/narrators (done, PR #491).
First step: `git pull`, `gh pr list`, `git branch -r`, read `docs/WORK-LOG.md`. Never take over a branch someone else works on. If your fix needs their code, write it on your own branch and note it in docs/WORK-LOG.md. Log every finding and commit there.

## Workstreams (one worker each, own branch `claude/b11-<name>`)

### W1 Launch film (the most important; the boss watches it closely)
- Pick the launch topic: Teton Dam (1976) (script already planned; Deepwater Horizon and Silver Bridge next). Type the topic in the run (a missing topic once made films with no pictures).
- Run the full voice-film pipeline on main with a real 15-25 min voice. Read the whole scorecard and the release-gate blocks.
- Check the film is as long as the full voice (a 10 min voice once gave a 7 min film; re-make failed "saved words run to 606.9 s but voice is 596.6 s"). Fix if still broken.
- Route every block to the worker that owns it (W2-W5) or to the "do not touch" owner via docs/WORK-LOG.md. Re-render after fixes land. Repeat until avg 8+, none below 7.
- Deliver: film link, scorecard, and what still blocks, in Bengali, to the owner.

### W2 Sound to 9
- Loudness range 1.6 LU -> 3.5+: held silences (0.6-1.2 s) before reveals and key numbers, music drops and rises by act, risers into reveals, a low hit under the biggest number. Extend `render/mix.mjs`, `engine/src/timeline.mjs` settleSound, `sound-score.mjs`; don't duplicate.
- Music bed in every act (it was missing in 3 of 4 acts once).
- Do NOT add whoosh-per-cut (retention thread did that); check its branch first so you don't double it.
- Prove with `local/sound-proof.mjs` and the scorecard.

### W3 Finish and quality-gate blockers
- Unfilled shots (worst 54%), 2 s black, glitch/flicker false alarms on night shots and lighthouse beam flashes, samePicture repeats, logo false alarm, card template repeats, cards over the word cap, colour cast on archive stills.
- Fix the detectors where they are wrong (false alarms) and the render where it is truly wrong. Every fix with a test.
- Goal: the release gate passes (not draft) on the W1 film.

### W4 Motion and grade to 9
- Camera on still pictures: slow push/pull, pan along the subject, parallax (depth split) on archive stills; speed tied to narration intensity; never a frozen still over 4 s.
- One consistent grade across archive photos, AI clips and stock (film-style.mjs / render/look.mjs), grain and vignette matching, toned archive kept believable.
- Not the mechanism animation (BOSS 10). Measure motion share and the motion/grade scores.

### W5 Packaging, safety and Shorts (launch kit)
- YouTube kit for the launch film: 3 titles (how/why/what gap), description with chapters every 60-90 s, tags, a sources/credits list from the licence report (public-domain/CC attribution), AI-clip disclosure line.
- Safety 9+: every shot's licence known and safe; flag anything unsafe to W1 before launch.
- 2-3 vertical Shorts (45-58 s) cut from the film's strongest reveals, with captions.
- The owner uploads; you only prepare. Packaging and safety scores 9+.

## Merge and finish
- Each worker: PR to a shared integration branch `claude/b11-integration`, tests and CI green.
- Boss: combine all, render the W1 film on the integration branch, compare scorecards before/after. If nothing breaks and the score rose, merge to main (owner already gave merge permission for tested work) and tell the owner afterwards what was merged. If anything risks breaking, report first.
- End of day report to the owner in Bengali: final scorecard (13 numbers), film link, what's merged, what's still below 8 and why.
