# Voice boss: handoff, 23 Dec 2026 ~19:35Z (continue here; do not redo what is marked done)

Branch `claude/vigilant-noether-pndse5` (this folder plus one bug fix). No PR yet, nothing merged, the live site is unchanged.
The task itself is in section 6. Everything below is machine-measured unless marked opinion. **Nobody has listened yet.**

## 1. Done
- Same 167-word passage read by all 10 voices through the production path (Jisan/Rim: conversation, explain, story; news and
  promotion NOT done), by Qwen3-TTS 1.7B (4 designed voices), VoxCPM2 (2) and Phonon-31M (2). Scores: `scores-*.jsonl`. Samples: `samples/`.
- Human reference: 10 one-minute windows of USCSB (US Chemical Safety Board) videos, public domain, from the archive.org item
  `uscsb-video-archive-september-2025`. YouTube itself was not downloaded: the owner's rule, `docs/research/REFERENCE_STANDARD.md:47`.
  Views known (repo data, 28 Nov): Wacker 735,283, LyondellBasell 715,944, Watson 623,682; the other seven are not checked.
  Second control: 5 LibriVox volunteer readings (`lv_*`; the pitch figure of `lv_911b` is a tracking failure, ignore it).
- Bug found and fixed, with a test: `kokoroPool` (`render/narrate.mjs`) lost its idle worker, so `--workers 1` hung on paragraph 2.
  Production runs 3 workers with all jobs queued at once, so it was not seen to hang there.

## 2. Scores (UTMOSv2: mean of 5 windows, +-0.1 to 0.2; differences under about 0.2 mean nothing)
| Voice | WER % | wpm | pitch st | emphasis dB | UTMOSv2 | 140-160 wpm gate |
|---|---|---|---|---|---|---|
| Jisan conversation | 3.6 | 176 | 9.6 | 8.5 | 3.93 | fails, fast |
| Jisan story | 4.1 | 165 | 9.7 | 8.7 | 3.92 | fails, fast |
| Cedar (1) | 4.1 | 152 | 9.5 | 8.4 | 3.73 | ok |
| Jisan explain | 4.1 | 139 | 9.5 | 9.0 | 3.72 | fails by 1 |
| Finn (2) | 4.1 | 147 | 9.6 | 8.5 | 3.70 | ok |
| Jasper (4) | 5.3 | 155 | 10.5 | 7.2 | 3.62 | ok |
| Atlas (3) | 4.1 | 155 | 9.8 | 9.1 | 3.49 | ok |
| Rim story | 4.1 | 164 | 9.0 | 8.8 | 3.72 | fails, fast |
| Wren (f3) | 5.3 | 148 | 7.8 | 10.4 | 3.71 | ok |
| Rim conversation | 4.1 | 172 | 9.1 | 8.6 | 3.64 | fails, fast |
| Rim explain | 4.1 | 133 | 8.8 | 9.1 | 3.54 | fails, slow |
| Sage (f4) | 4.1 | 151 | 7.7 | 7.1 | 3.53 | ok |
| Ember (f2) | 4.1 | 148 | 8.8 | 8.9 | 3.51 | ok |
| Ivy (f1) | 4.1 | 157 | 7.5 | 9.2 | 3.35 | ok (the owner has said he likes this one) |
| Qwen3 m1 / m2 | 4.1 / 4.1 | 177 / 181 | 7.0 / 7.1 | 9.3 / 9.4 | 3.93 / 3.92 | too fast |
| Qwen3 f1 / f2 | 3.6 / 3.6 | 196 / 185 | 8.2 / 7.7 | 9.0 / 9.5 | 3.67 / 3.78 | too fast |
| VoxCPM2 vm1 / vf1 (6 steps) | 3.6 / 3.6 | 200 / 196 | 9.5 / 10.1 | 9.6 / 10.7 | 3.28 / 3.03 | too fast |
| Phonon Easton / Zoey | 4.1 / 3.6 | 187 / 174 | 8.3 / 7.4 | 8.3 / 9.0 | 3.68 / 3.43 | too fast |
| USCSB human, 10 windows | - | 121-149 | 8.9-18.8 | 7.4-11.9 | 2.62-3.39 | - |
| LibriVox human, 5 | - | 121-178 | 4.9-8.9 | 8.9-14.3 | 2.89-3.98 | - |

## 3. What it means
- UTMOSv2 scores real narrators at or below Kokoro. The USCSB clips also carry music, effects and video compression, so this is not a
  clean comparison. Either way, "within X of the human MOS" cannot serve as the cut-off, and no score here proves or disproves "YouTube-grade".
- Emphasis: the first 7 USCSB clips suggested a gap (10.1-11.9 dB), but two of the three later ones came in at 7.4 and 7.9. The
  ranges overlap; the owner was told of a gap mid-session and that must be corrected. Pitch: the human low end (8.9) is above Ivy, Sage, Wren, Ember.
- Pitch in music-heavy windows (Wacker 18.8, Filling Blind 16.1) is probably inflated.
- Jisan has Finn's timbre and scores about 0.2 higher. Hypothesis, untested: reading a whole sentence in one piece sounds more natural
  than cutting it at every comma.
- No new engine has a clear measured win. CPU time per second of speech, on a 4-core machine that was often shared with other jobs:
  Qwen3 1.7B 2.8-6.1, VoxCPM2 4.0-6.0. GitHub runner speed is not measured.
- PR #646 (another session, draft) adds Phonon. On these scores it does not beat Kokoro. That branch was not touched.

## 4. Where it stopped / ideas not yet tried
- `tools/phrase.mjs` was written and never run: the whole-sentence read for any narrator at any speed, with or without the voice master.
  It tests the hypothesis above at about 150 wpm, and whether the 2.5:1 compressor flattens emphasis.
- Qwen3 at a documentary pace; Qwen3 0.6B; the C engine github.com/gabriele-mastrapasqua/qwen3-tts (MIT) with int8, on x86 and on the free ARM runner.
- A blind listening page for the owner with 2-3 finalists (samples are here).
- Still open from the task: written cut-off, picker cut and order (both library copies, tests), `public/app.js` rebuild, `NARRATION-BAR.md`,
  `VOICE-RANKING.md`, PR and merge, live check, one film through `voice-film.yml`, Bengali report.

## 5. Facts about the environment
- `/mnt/project-files` and `handoff/PLATFORM-A-TO-Z.md` do not exist in this container, so WORK-LOG lines were not written; results live here instead.
- `bash docs/voices/bench-2026-12-23/tools/setup.sh` rebuilds the bench in `/tmp/vb` (packed from working pieces; the script itself has not been run).
  Then `kokoro_all.sh 2 1 jisan,story`, `getref.sh`, `measure.py out.jsonl passage.txt files...` (`-` instead of the passage for human clips).
- Hugging Face limits anonymous downloads: small page fetches were refused with a rate-limit message late in the session.
- A command that loaded a UTMOS model through torch.hub with `trust_repo=True` was denied by the permission check. UTMOSv2 from pip was used instead.
- Checks run: `node --test render/narrate.test.mjs` (7 pass; the new test fails without the fix). The full `npm test`, typecheck and `npm run check` were not run.

## 6. The task as given (copied from the owner's task file, 23 Dec)

Rules: own the result; zero cost, free/open models only; research before building, no duplicate system; public repo, so no personal details or
keys; test with current `main` before merge, then merge (standing permission) and confirm production; mark measured / estimate / opinion.
Whenever `src/` or the voice library changes: `cd tools && npm ci && npm run build`, commit `public/app.js`.

### The task (owner's words, 23 Dec): rank all voices honestly, remove every voice that is not YouTube-grade, best first

Step 1 — Bar. Collect 5–8 narration clips from top engineering-disaster / mega-project documentary channels
(500K+ view videos). Write down what their narration does: pace (wpm), pitch range, pauses, emphasis, warmth,
breath. Save as `/mnt/project-files/research/NARRATION-BAR.md`. Use the platform's YouTube agent where it helps.

Step 2 — Rank. Score every voice (all 10; Jisan/Rim in each style, at least explain and story) on the same passage with:
the existing bench (WER, pitch movement, pace, loudness), a naturalness MOS predictor made for TTS (UTMOS / UTMOSv2 or
similar free model; DNSMOS alone is not enough), and the same measures on the YouTube clips from Step 1 as the reference.
If you can, add a blind listening test (the owner can listen to 2–3 finalists). Write one ranked list per gender with
numbers and say plainly which scores are machine-only.

Step 3 — Cut. Set a written cut-off from Step 1–2 (for example: within X of the YouTube reference on MOS and inside
the bench gates). Remove every voice below it from the picker (`voice-library.mjs`, both copies, and the tests).
Keep the code and recipes in git so a voice can come back. Never leave zero voices: keep at least the best male and best
female so films still render, and say plainly if even those are below the bar.

Step 4 — Order. Put the best voice first for each gender (it becomes the default). Do not put Jisan/Rim first unless
the numbers say so. Rebuild `public/app.js`, run tests, merge, confirm the live picker shows the new list.

Step 5 — Better engine, if all are below the bar. Research free/open TTS models that beat Kokoro for long English
documentary narration and can run on free GitHub runners (CPU) or the platform's own free capacity: licence must allow
commercial YouTube use. Test 1–2 candidates on the same passage and the same scores. If one clears the bar, add it as a
new narrator behind the existing `NARRATORS` / narrate path (no second system), with the same mastering (−16 LUFS).

Step 6 — Report to the owner in Bengali, short: kept voices with scores, removed voices, the cut-off, and whether
the best voice now reaches YouTube grade (measured vs estimate marked).

### Acceptance checks (all must be true)

- Ranked list per gender with numbers saved in `/mnt/project-files/research/VOICE-RANKING.md`, method written down.
- Cut-off written down; every voice in the picker is above it, or the report names the ones kept below it and why.
- At least one male and one female voice in the picker; first voice of each gender = best measured.
- `engine` tests and `npm test` pass; `public/app.js` rebuilt; the live Text → Voice picker shows the new order.
- A 2–3 minute narration with the new top voice renders through `voice-film.yml` without errors (one test at a time:
  do not run two long film tests together, they drain the free picture quota).
- WORK-LOG line written for each step.
