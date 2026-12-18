# Work log (both teams: BOSS 9 and BOSS 10)

One line per piece of work: date, team, branch/PR, what, proof. Newest first.

## 2026-12-18 · BOSS 11 · claude/b11-integration
- BOSS 11 started: 5 workstreams (launch film, sound, gate, motion/grade, launch kit). Resume state: docs/b11/STATE.md.

## 2026-12-18 · BOSS 10 · claude/keen-cori-yq7syc
- **Owner's order (via BOSS 9, confirmed by the owner):** one area at a time, finished and measured on a real film,
  merged, then the next. Order: 1 mechanism/animation, 2 motion, 3 thumbnails, 4 a full 23-min film, then sound, banks, speed.
- **Step 1 animation, PR #485 merged.** Before: Jeddah Tower film 25646314 animation 0/10 (87% plain cards; run
  49984214689). 7 megaproject drawings + 3D specs; maps for every named place (GeoNames, exact name, big places only).
  Offline on the same words: drawn shots 21 -> 50 of 187, mechanisms 2 -> 33. Real proof: Jeddah re-run 50200009549 (running).
- Merged #482 (eyes budget, Groq 3 pictures) and #481 (BOSS 9: film covers the whole voice) after CI + preview + prod health.
- **10-min voice → 7-min film (2dfa4afb), root cause:** the edit pack saved on Dec 16 cut the script at exactly 40,000
  characters (it ends at 0:07:00, 420.7 s). The cut was fixed on Dec 14 (00468d0) but reached main only later, so this
  pack stays cut, and every re-make renders only that script: 91 shots / 420.7 s instead of 130 / 598.4 s (frames of the
  8 parts add up to 12,622 = 420.7 s). The first film was full (598.4 s).
- The fix is BOSS 9's **PR #481** (`coverVoice`); not duplicated. Checked on the real saved pack: the script goes from
  420.7 s to 598.44 s (22 scenes from the film's own picks). Its tests pass, CI green, mergeable. No other 40,000 cut
  is left on main's film path.
- Film c9260a04 (Golden Gate, 740 shots, run 49996811846) died in the pictures step (eyes killed at 25 min, step
  limit 60). BOSS 9's #476 already saves partial verdicts and fits the eyes before the step's end; not duplicated.
  Added on top: **one eyes budget for all 3 rounds** (each round got the full budget again, so it could still outrun
  the step), and **Groq vision's 3-picture limit** (batches of 4+ skip Groq without a wasted 400 call).
- Proof: tests pass (eyes, vision-pool, full `npm test`); real long-film proof pending.
- Not taken (other team): #477 re-make teaser bug (606.9 s vs 596.6 s), #478 motion/sound.
- 2026-12-18 W2 (b11-sound): music bed filled into every act (fillActBeds), act levels widened + compensated, held breaths 0.6-1.2 s, risers into numbered reveals; proof LRA 2.2->3.5 LU. No whoosh-per-cut (PR #489 owns it). Open: voice clarity margin 6 LU (gate 12).

- 18 Dec, B11 W5 (launch kit): finish job now flags unsafe/unknown picture licences (upload-kit.md top, credits.txt, kit.safety), long films get chapters every 60-90 s from the timeline, three title styles (how/why/what-gap), voice Shorts 45-58 s. Tests pass; real-film proof waits for the Teton film.
- 2026-12-18 W3 (claude/b11-gate): night beam flash is not glitch/flicker, archive stills judged against archive grade, cards capped at 7 words, card runs/template repeats broken by held picture; picture relevance 25% + samePicture bank repeats belong to the pictures owner; open: unfilled/2 s black/logo need W1 report.
- W4 (b11-motion-grade): stills re-framed in beats (no framing over 4 s), narration energy drives move speed, one shared vignette+grain across all eras/sources (render/look.mjs unifiedFinish). Colour untouched: W3 keeps the cast detector.
- 2026-12-18 W2 r2 (b11-sound): clarity margin 6.0->15.7 LU (shared SIDECHAIN, voice ride by act), LRA 4.1; merged integration; fixed render.test (silent-black cue kept).
