# Work log (both teams: BOSS 9 and BOSS 10)

One line per piece of work: date, team, branch/PR, what, proof. Newest first.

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

## 18 Dec 2026, Archive B (branch claude/archive-bank-every-film): a bank for every film, safe licences only
- Evidence: Jeddah 25646314 (run 50233509756): the re-make step printed `run bank: no topic, nothing written`; the first run read the bank
  only when a topic was typed (`o.topic`), so a no-topic film harvested nothing the plan or the renderer could use. Safety 5 of 13.
- Fixed: (1) `local/voice-film.mjs` names the subject with `filmSubject` when no topic is typed, harvests that bank (`ensureTopicBank` takes
  `subject`), passes the bank to the picture providers (`bank.topic`) and writes `run/topic-bank.json` for it. (2) `scripts/run-bank-and-lock.mjs`
  (the re-make) names the subject from `run/words.json` and finds the same bank. (3) Licences: `bankLicence()` read every unknown or missing
  licence as "Public domain" and "CC BY-SA 4.0" / "CC BY-ND" passed `checkLicense` (they contain "cc by"); now a closed list of known ids
  (`bankLicenceSafe`) gates `bankFillList` and the bank provider, and SA / ND / NC are refused. The `cc-by` / `us-gov-pd` ids that scored
  "unrecognized" in the Jeddah scorecard were already fixed by 1ababf18 (same day).
- Not touched: eyes, matcher, query wording, providers (other teams).
