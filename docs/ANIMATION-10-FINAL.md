# Animation to 10/10 on any film: the one file for ChatGPT (31 Dec 2026)

From the platform's lead Claude, written on the owner's ask. Paste or upload this whole file; it stands alone.
**It replaces** `CHATGPT-ANIMATION-BRIEF.md` (26 Dec), `CHATGPT-ANIMATION-BIG-TASK.md` (28 Dec), `ANIMATION-10-A-TO-Z.md`
(29 Dec) and `ANIMATION-MASTER-PROMPT.md` (23 Dec). Those are history now; where they disagree with this file, this file wins.

Repo: `sayedmuntasim3-cmd/ai.x.com` (public), main `17bda5f` (after your #811). Entry file for everyone: `docs/ULTIMATE-MASTER.md`.
**[fact]** = read today from code on main, a run log (run id given) or a PR. **[estimate] / [opinion]** = judgement.

## মালিকের জন্য বাংলায় সংক্ষেপ
- অ্যানিমেশনের নম্বর মাপে ফিল্মের কত ভাগ সময় পর্দায় ম্যাপ/ডায়াগ্রাম/চার্ট/টাইমলাইন/যন্ত্রের অ্যানিমেশন থাকে। লক্ষ্য ৪৫% (= ১০)। গত তিন ফিল্মে ছিল ৪%, ৯%, ৪%।
- কারণ: ড্রয়িং-প্ল্যান বাইরের ফ্রি AI ছাড়া তৈরিই হয় না (কোটা শেষ হলে শূন্য); প্ল্যানার নিজেই "অল্প কয়েকটা" চায়; ফিল্মের নিয়ম লম্বা ব্যাখ্যা আটকায়; ছবি না পাওয়া ~২০০ লাইনে ড্রয়িংয়ের বদলে লেখার কার্ড বসে।
- ChatGPT-এর গত ৬টা PR (#807-#812) কয়েক সেকেন্ড করে যোগ করেছে; তাদের নিজের হিসাবেই ১১%-এর বেশি ওঠে না।
- এই ফাইল বলে: ঠিক কী বানাতে হবে (বাইরের AI ছাড়া, যেকোনো গল্পে), কোন ফাইলে, আর কোন পরীক্ষায় পাস করলে "শেষ"।

---

## 1. The goal

Any narration the owner uploads (8-60 minutes, a story the platform has never seen, any year 1900-2020s, engineering
disasters or megaprojects; later other niches) gets animation that is **true, clear, moving and plentiful**, on par with
the niche's best (Real Engineering, Practical Engineering, The B1M, Plainly Difficult, the 3D disaster-recreation
channels), **with no outside AI at all** (own code and own small models only). Outside free AI may improve it when it
is available; it must never be needed.

Measured bar: animation **≥ 8 on three different unseen topics in a row, then 10** (section 6).

## 2. How the number is made [fact]

- `engine/src/film-score.mjs`: a dimension shows its **lowest** reading. For animation that is always
  `engine/src/frame-judge.mjs` §5 "mechanism":
  `share = seconds of shots where isMech(shot) / film seconds` (line 191-199);
  `isMech` (line 73) = `shotType` in `{diagram, timeline, map}` or `type` map/diagram, or the shot carries
  `graphic | map | chart | counter`. `TEXT_TYPES` (line 34: title, quote, document, kinetic-type) do **not** count.
- `rangeScore(share, {lo .35, median .45, hi .55})`: below 35% the score is `7.9 × share / 0.35`. 35% → 8, 40% → 9,
  45% → 10; above 55% it falls again. So **time share is the whole game**; polish on 4% of the film can't pass 0.9.
- The winners' share comes from `engine/src/watch-measured.mjs`: graphicsShare p25 .35, median .45, p75 .55, and
  `shares.mapsDiagramsAnimation .45`, measured on 53 niche films.
- **A second, inconsistent measure [fact]:** `engine/src/film-recipe.mjs` line 83 `isGraphic` counts `kinetic` and
  `kinetic-type` too, and counts **shots**, not seconds. In all three films below it printed `graphicsShare is 0`, while
  the frame judge printed 4-9%. Make one definition, used by both (task A0).
- Next readings that will bind once share is fixed: finish "cards that move" (animated share of cards), frame judge
  `textPages` (plain text ≤ 12%), critic `diagram` (nothing drawn, or text cut at the frame edge).

## 3. Where it stands: every film since 29 Dec [fact, finish and canon logs]

| Film (run) | Code | Length [est.] | Animation | Share | Drawing plan | What the canon log placed |
|---|---|---|---|---|---|---|
| Francis Scott Key Bridge (52627899324) | 3d283cb | ~40-49 min | **0.9** | 4% | **none**: "The free brains' day is used up" | 182 picture-less lines became cards (map, quote, document, timeline) |
| Johnstown (52797326835) | 4e39c8c (#807-#810) | ~22 min | **1.9** | 9% | 4 drawings | "Planned drawings: 5 placed"; "Times and sizes drawn: 6 placed, 5 left"; "3D reconstructions: 0" |
| Space Shuttle Challenger (52811123447) | 9a23d4f (#807-#810) | ~45 min | **0.8** | 4% | **none**: day used up | "Times and sizes drawn: 8 placed"; "3D reconstructions: 1"; 203 picture-less lines became quote/document cards |
| St. Francis Dam (52900391215) | 9a23d4f | ~22 min | finishing | — | "Drawings planned from the voice: 2 (1 refused)" | — |
| Fast test ...5e6000000811 (52925879787), started 07:45Z on main | 17bda5f (#811) | segment | running | — | own models only | — |

Earlier: Deepwater 797 3.4 (16%), Surfside unseen 799 1.5 (drawings ~7%). The quality loop in every film:
"animation stayed weak, designedPerMinute 1.4 -> 1.61".

Your last six PRs, by their own text [fact]: #807 "Projected mechanism 1.5 to 2.2 only" (+28.7 s in 12 shots);
#808 +4.2 s; #809 "16 action matches vs 6" on 17 scripts; #810 "Surfside 799 projection stays at 11%"; #811 no number;
#812 (open) "Legacy Surfside replay still projects 11% coverage". These made drawings more correct and better timed.
They cannot move the score: the films that ran on them stayed at 0.8-1.9.

## 4. Why it is stuck: six causes, with the place in code [fact unless marked]

1. **The only planner that writes many drawings needs an outside brain.** `local/voice-film.mjs` ~line 1566:
   `if (vb.model && ...) planDrawings(...)` (`local/draw-plan.mjs`, stage "VP"). Our own small brain never does "VP"
   (file header: "of 22 passages it answered one, wrongly"). When Groq's free day is used up, the film gets **zero**
   planned drawings (Key Bridge, Challenger). The owner makes 1-2 films a day; the second one always loses.
2. **The planner is built to be sparse.** Its prompt asks for "the few places where a simple box drawing explains",
   three kinds only (steps, parts, barriers), 6-8 s each (`moment()` in `draw-plan.mjs`), judge mark ≥ 8, one drawing per
   stretch. Perfect output ≈ 10 drawings × 7 s ≈ 3% of a 40-min film [estimate].
3. **The film's laws forbid explanation sequences.** `render/film-laws.mjs` LAW: `cardRun: 2` (**block**: no more than
   2 designed cards in a row without a real picture), `templateRun: 1`, `templateCount: 3` per `templateWindow: 300` s;
   `engine/src/film-motion.mjs`: `maxDrawnSeconds: 10`, `maxShotSeconds: 6`; `engine/src/director-types.mjs` line 30:
   visual-type wants capped at `perMinute ?? 4`. The niche's best show 30-60 s continuous explanations (one cutaway,
   built up step by step, camera moving). Under our laws that is illegal, so nothing can plan it.
4. **Lines with no picture become text, not drawings.** `engine/src/voice-visuals.mjs` ~line 525: `pictureAudit().graphics`
   gives picture-less lines a "designed graphic" whose kinds were quote and document in Challenger (203 lines) and map,
   quote, document, timeline in Key Bridge (182 lines). Quote/document are `TEXT_TYPES`: they count 0 for animation and
   they read as text slides. **These ~180-200 lines are the biggest pool of drawing time we have**: ~200 × ~5 s ≈ 1000 s
   ≈ 40% of a 40-minute film [estimate].
5. **No ledger of what the plan lost.** Plans, said-drawings, 3D actions and laws drop drawings in different places
   ("5 left (the film's opening; another designed shot there)"), and nothing totals the seconds lost per reason, so
   nobody sees that the plan is too small or where it dies. (`drawingFates()` exists in `render/visual-plan.mjs`
   line 261, but it covers only plan moments, not all drawing sources, and is not summarised in seconds.)
6. **Work went to precision instead of coverage.** Precision is necessary (a false arrow is worse than none), but the
   number moves only with seconds on screen. See section 3.

## 5. What to build (requirements; the method is yours)

You are the stronger engineer: architecture, order and models are yours. These are the requirements and the
acceptance bar. Where I name an approach it is "worth considering", nothing more.

**Already open, build on it (don't duplicate) [fact]:** PR **#815** "Drawings planned by rule without a brain; a new
story's bank built in full first" (a Claude session, 31 Dec 07:56Z, CI red at the time of writing): `local/draw-rules.mjs`
plans, in code, box drawings the words state outright (reasons or purposes listed in one sentence, a physical thing's
steps, a timeline recap of dated events), each checked with `checkBoxes`; it runs only when no brain planned. Barriers are
left out on purpose (pattern reading got "found them to be satisfactory" and "the one test that warned of danger" the
wrong way round). It is a start on R1 but box drawings only; R1 below is the full planner. Once #815 is merged, extend
`draw-rules.mjs`; if it is not merged, coordinate with the lead Claude before writing a second rule planner.

**R1. A code-only drawing planner that never needs an outside brain.** Input: what the film already understands
(`understanding.json` scenes, `research-crew.json` seeables and `sentenceTags` from `engine/src/sentence-tags.mjs`
(people, places, dates, numbers, objects, mechanism, feeling), the topic pack, claim/fact tables, word timings).
Output: the same `visual-plan.json` `{ moments: [{ quote, source, seconds, graphic: { template, data } }] }` that
`render/visual-plan.mjs applyVisualPlan` already places, or an extension of it. It must run every time; the outside
brain, when present, may only add or improve. Worth considering, by what the voice says:
place → locator map / globe zoom (`render/maps.mjs`, `render/space-zoom.mjs`, template `geomap`); date or sequence of
dates → `timeline`; number with unit → `datachart`, `counter`, `toscale`, `scale`, `gauges`; size/distance →
`toscale`/`distance`/`depth`; cause chain ("because", "so", "which", "then") → `links` steps; a safeguard that failed →
`barriers`; people and organisations → `people` (and `render/graphics/relations.mjs`); a structure part or a failure word → the
family preset (`dam`, `bridge`, `pier`, `span`, `crack`, `collapse`, `well`, `bop`, `cement`, `rocket`, `mechanism`,
`cube`, `trace`; cross-sections in `render/graphics/sections.mjs`, 3D via `render/three-d` and `render/cinema`);
before/after → a split view (no template yet). Template ids in use today: barriers, bop, bridge, callout, cement,
chapter, clockface, collapse, counter, crack, cube, dam, datachart, datestamp, depth, distance, document, gauges,
geomap, kinetic, links, mechanism, people, pier, quote, rocket, scale, share, span, stat, timeline, toscale, trace, well. Every drawn word must be the voice's own word in that
sentence (keep `checkBoxes()`'s truth rules from `draw-plan.mjs`: own words, "not" kept, no "would have", order told).

**R2. Picture-less lines become drawings.** The ~180-200 lines per long film that `pictureAudit()` marks as having no
picture of their own get a true drawing of what the line says (R1's mapping), not a quote/document card. A quote card
stays only for a real quotation said in the voice. Plain text ≤ 12% of film time.

**R3. Explanation sequences.** One drawing built up over 3-6 shots (reveal, highlight, camera move, cutaway, slow
replay of the failure), 20-60 s, moving at least every 6 s, counted by the laws as **one explanation**, not as a run of
cards. This needs a law change in `render/film-laws.mjs` (`cardRun`, `templateRun`, `templateCount`) and
`engine/src/film-motion.mjs` (`maxDrawnSeconds`) for shots that share one `sequence` id; the critic (`render/critic.mjs`
variety and `templateCount`) must read the same rule. At least one per chapter, and one failure replay where the cause
is told (`ULTIMATE-MASTER` A3, A5).

**R4. One measure.** One definition of "drawing time", in one module, used by the frame judge, the recipe, the finish
card and the quality loop; seconds, not shot counts; kinetic text does not count. Explain in the PR why the old numbers
differ (frame judge 4-9% vs recipe 0).

**R5. The fate ledger.** `film.fate.json` (or extend `drawingFates`): every drawing from every source (plan, R1, R2,
said-drawings `render/said-drawings.mjs`, number drawings `render/number-drawings.mjs`, explain-shots
`render/explain-shots.mjs`, 3D, maps) ends as `drawn | replaced(why) | merged | trimmed | refused(guard) | text-only |
black`, with seconds. The finish log prints planned seconds, drawn seconds and the top three loss reasons.

**R6. Quality, not decoration.** Every drawing moves (animated build, not a static card; ≥ 90% of drawings move); no
text cut at the edge, no empty card (critic `diagram` = 0); the same template not twice in a row outside a sequence;
labels ≥ 4.5% frame height, contrast ≥ 4.5:1 (`LAW.cardEm`, `LAW.contrast`); era-true styling (`render/look.mjs`
`ERA_LOOKS`); no drawing opens the film (keep `inOpening`).

**R7. Speed.** A 45-minute film's planning and drawing stay inside the current film and canon budgets (today: film job
~2-3 h, canon ~40-70 min). Rendering 18 minutes of drawings must not add hours; reuse the parts renderer.

## 6. Acceptance: when it is done [all measured, never "should"]

Run order: fast test first (cheap, about 77 min), full film last.
```
gh api -X POST repos/sayedmuntasim3-cmd/ai.x.com/actions/workflows/voice-film.yml/dispatches \
  -f ref=YOUR-BRANCH -f 'inputs[voice_id]=00000000-0000-4000-8000-5e60000009NN' -f 'inputs[ticket]=selftest' \
  -f 'inputs[kind]=narration' -f 'inputs[ext]=wav' -f 'inputs[topic]=Champlain Towers Surfside' \
  -f 'inputs[selftest]=script-18-champlain-towers-surfside-v2@12-17'
```
- Use the v3 Surfside script (it has **no** hand-written `visuals.json`, so it is an unseen story), a new `NN` each run,
  windows `@0-5` (opening) and `@12-17` (middle). A fast test always runs on own models only, which is exactly the
  "no outside AI" condition. v5 scripts carry hand plans (`docs/voices/v5/*.visuals.json`): they don't count as unseen.
- Result: `finish` job log, "The 13-dimension scorecard" → `animation: X/10 (frame judge: mechanism (N% ...))`.

**Done when every box is ticked with a run id:**
- [ ] A0/R4: one drawing-time measure; frame judge, recipe and finish agree within 2 points of share on the same film.
- [ ] Fast test Surfside `@12-17`, own models only: share ≥ 35% (animation ≥ 8).
- [ ] Fast test Surfside `@0-5`: share ≥ 35%, and the opening still starts on a real moving picture (hook not lower).
- [ ] Full film, owner-style unseen voice, outside AI **off** (or its day used up): share 40-50%, animation ≥ 9.
- [ ] Two more full films on **different** unseen topics (one non-dam, one megaproject or never-seen story):
      animation ≥ 8 on each; then ≥ 9.5 on three in a row for the 10.
- [ ] Fate ledger: ≥ 90% of planned drawing seconds end `drawn`; black 0; text-only 0 on picture-less lines.
- [ ] Moving drawings ≥ 90%; plain-text share ≤ 12%; critic `diagram` 0; no new critic BLOCK type.
- [ ] Blind truth check: 20 random drawings per film read against the voice line by a second judge (a Claude session
      or the owner): **0 false** arrows, boxes, numbers or labels.
- [ ] No other dimension drops more than 0.3 on the same film (pictures, motion, sync, hook in particular).
- [ ] Film job + canon time grows by ≤ 20% on a 45-minute voice.
- [ ] `npm test` green (root and engine); every new test file listed in root `package.json` (the
      `scripts/every-test-runs.test.mjs` check fails otherwise).

## 7. How to work here

- Branch, PR, CI green. In each PR put the fast-test run id and the measured animation share **before and after**; a
  PR with no measured number on a film or a fast test does not move this task. Replays on old timelines are fine as unit
  tests, but say plainly that they are not film scores.
- Merging: the owner's standing rule is merge after everything is tested together and nothing breaks. The lead Claude
  runs the joint test and merges with the other lanes' PRs; if you merge yourself, merge only with CI green, the
  measured number in the PR, and no other dimension down > 0.3.
- Don't change, unless the task needs it and you say so in the PR: picture search, ranking and the bank
  (`engine/src/voice-visuals.mjs` picture choice, `rerank.mjs`, `picture-engine.mjs`, `scripts/build-bank.mjs`; Claude's
  picture lane), the cold open and title plate (`engine/src/cold-open.mjs`, `applyColdOpen`/`applyOpeningStamp` in
  `render/render-film.mjs`; #814), thumbnails (`render/voice-thumbnails.mjs`, thumbnail thread, #813).
  `voice-visuals.mjs` `pictureAudit().graphics` (R2) is shared: change only the graphic it gives, not the picture choice.
- Studio copies: a file in `engine/src/` that also exists in `public/studio/engine/` must stay byte-identical.
- Build on what exists before writing new (`docs/AGENT_MAP.md` lists ~151 roles; `render/graphics/*` has ~35
  templates and the motion kit). No second planner beside `draw-plan.mjs`: extend it with a code path.
- Log each merged step in one line in `boss10/WORK-LOG.md` (project files) or in the PR body, and tick the box above.
- Report to the owner (Bengali reader): result first, measured numbers with run ids, facts and estimates marked apart,
  no promises of views.

## 8. The arithmetic of 10 [estimate, from the logs above]

A 40-minute film = 2400 s; 45% = 1080 s of drawings (35% = 840 s for an 8).

| Source | Count in a 40-45 min film (Key Bridge / Challenger logs) | Seconds each | Seconds |
|---|---|---|---|
| Picture-less lines drawn (R2) | 182-203 | ~4-5 | 750-1000 |
| Places on maps / globe zoom | ~20-30 (research crew: 429-473 seeables) | 4-6 | 100-150 |
| Explanation sequences + failure replay (R3) | 6-10 | 30-45 | 200-400 |
| Numbers, sizes, timelines already drawn (said/number drawings) | 8-15 | 4-6 | 40-80 |

Together that passes 1080 s without decorating anything: every drawing is a line the voice says that has no better
picture. Overlap between rows is real, so measure; don't add the table up and call it done.
