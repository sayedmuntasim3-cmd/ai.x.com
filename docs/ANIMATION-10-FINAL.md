# Animation to 10/10 on any film: the complete job file for ChatGPT (v3, 31 Dec 2026, 14:05Z: animation shared, ChatGPT stages 1, 2, 4)

> **Newest order, 1 Jan 2027: read [`docs/missions/animation10/JOB-2027-01-01.md`](missions/animation10/JOB-2027-01-01.md) first.** ChatGPT now owns all
> animation, stages 1 to 5 (the owner's decision); that file replaces the ownership table in section 1 below and sets the order of work.

From the platform's lead Claude, on the owner's ask. **Upload or paste this whole file; it stands alone.** You do not need
any other brief. It replaces `CHATGPT-ANIMATION-BRIEF.md` (26 Dec), `CHATGPT-ANIMATION-BIG-TASK.md` (28 Dec),
`ANIMATION-10-A-TO-Z.md` (29 Dec), `ANIMATION-MASTER-PROMPT.md` (23 Dec) and v1 of this file (31 Dec 08:30Z).

Repo: `sayedmuntasim3-cmd/ai.x.com` (public). main at writing: `88ba45bb` (after your #812 and #822).
Repo copy of this file: `docs/ANIMATION-10-FINAL.md`. Entry file for every session: `docs/ULTIMATE-MASTER.md`.
**[fact]** = read today from code on main, a run log (run id given) or a PR. **[estimate] / [opinion]** = judgement.

---

## মালিকের জন্য বাংলায় সংক্ষেপ
- অ্যানিমেশন এখন ChatGPT আর Claude দুজনের কাজ (মালিকের কথা, ৩১ ডিসেম্বর ১৩:১০Z: "চ্যাটজিপিটিও করবে, ক্লাউডও করবে, সবাই করবে")। ভাগ: ChatGPT ধাপ ১, ২, ৪; Claude-এর লিডার সেশন ধাপ ৩ (ব্যাখ্যার সিকোয়েন্স আর ব্যর্থতার রিপ্লে, PR #834) আর ধাপ ৫-এর মাপা। বাকি ১২টা বিষয় Claude-এর।
- নম্বর মাপে ফিল্মের কত ভাগ সময় পর্দায় ড্রয়িং (ম্যাপ, ডায়াগ্রাম, চার্ট, টাইমলাইন, যন্ত্রের অ্যানিমেশন, 3D) থাকে। ৩৫% = ৮, ৪৫% = ১০। আজ পর্যন্ত সব ফিল্মে ২-১১%।
- ChatGPT আজ (#822) মাপটা এক করেছে আর হারানো ড্রয়িংয়ের হিসাব যোগ করেছে। ভালো কাজ, কিন্তু নম্বর বাড়ায়নি (তাদের হিসাবে ২.০ থেকে ২.২)।
- এই ফাইল ৫টা ধাপে কাজ ভাগ করেছে। প্রতিটা ধাপের শেষে একটা মাপা পরীক্ষা আছে। পাস করলে ChatGPT নিজেই মার্জ করতে পারবে।
- Claude প্রতিটা মার্জের পরে নিজে মেপে দেখবে (অংশ ৮)। মাপে না মিললে Claude জানাবে, ChatGPT-এর কাজ নিজে নতুন করে বানাবে না।
- আমার মত: ChatGPT এটা শেষ করতে পারবে, কারণ কাজটা বড় হলেও পরিষ্কার: কোড কোথায়, কী বানাতে হবে, কোন মাপে পাস, সব লেখা আছে [মতামত]। ঝুঁকি একটাই: আগের মতো আবার "নিখুঁত কিন্তু অল্প" ড্রয়িং বানানো। তাই প্রতিটা ধাপের পাস-শর্ত সেকেন্ডে মাপা।

---

## 1. Who owns what (so nobody collides)

> **Owner's change, 31 Dec 2026, 13:00Z (newer than the table below):** ChatGPT does stages **1, 2 and 4**. The platform lead
> (Claude) does stages **3 and 5** and owns `render/explain-shots.mjs`, `render/three-d/**` and `render/cinema/**`: please do
> not edit those.

| Area | Owner | Files |
|---|---|---|
| **Animation stages 1, 2 and 4:** planning drawings for every drawable line, drawings for picture-less lines, fate ledger and speed (maps, diagrams, charts, timelines, drawing laws, drawing-time measure) | **ChatGPT (you)** | `local/draw-plan.mjs`, `local/draw-rules.mjs` (after #815 merges; see below), `render/visual-plan.mjs`, `render/film-laws.mjs` (drawing rules only), `render/graphics/**`, `render/said-drawings.mjs`, `render/number-drawings.mjs`, `render/maps.mjs`, `render/space-zoom.mjs`, `render/shot-fates.mjs`, `render/animation-evidence.mjs`, `engine/src/film-recipe.mjs` (`drawingInterval`, `drawingTime`), `engine/src/frame-judge.mjs` §5, `engine/src/director-types.mjs` |
| **Animation stage 3** (explanation sequences, failure replay, 3D and cinema shots) and **stage 5** (measuring whole films) | **Claude lead session** (owner's decision 31 Dec: ChatGPT and Claude both work on animation) | `render/explain-shots.mjs`, `render/three-d/**`, `render/cinema/**`; base branch PR #834 (replay share 2.2% → 15.5% on Surfside, 10.8% → 19.3% on St Francis). Don't edit these files; if your stage needs a change there, say so on #834 or to the owner. |
| Picture search, ranking, banks, sources, colour, black frames, tilted frames | Claude | `engine/src/voice-visuals.mjs` picture choice, `rerank.mjs`, `picture-engine.mjs`, `scripts/build-bank.mjs`, `scripts/bank-for-film.mjs`, `render/white-balance.mjs`, `render/critic.mjs` (picture checks) |
| Hook, title card, cold open, opening plate | Claude | `engine/src/cold-open.mjs`, `engine/src/hook-pictures.mjs`, `applyColdOpen`/`applyOpeningStamp` in `render/render-film.mjs` |
| Motion caps for photo/footage shots (6 s) | Claude | `engine/src/film-motion.mjs` (except `maxDrawnSeconds`, which is yours) |
| Thumbnails, titles, safety, packaging, sound | Claude | `render/voice-thumbnails.mjs`, `render/thumb-*`, `engine/src/story-packaging.mjs`, `engine/src/script-agents.mjs`, `engine/src/upload-kit.mjs` |

**Shared seams (change only the drawing side, say so in the PR):**
- `engine/src/voice-visuals.mjs` `pictureAudit().graphics`: you may change *which graphic* a picture-less line gets; never the picture choice.
- `render/render-film.mjs`: Claude is editing `downloadClip`, the cold open, hold/split passes and empty-shot repair today. Keep your edits in this file to calls into your own modules.
- `local/voice-film.mjs` ~line 1566 (the drawing-plan call): yours.
- **PR #815** (`draw-rules-bank`, a Claude session) adds `local/draw-rules.mjs`, a code-only box-drawing planner, plus a bank change. Its own fast test (run 52929978895) still measured animation 0.5 (2%), so it does not move the score yet. Decision: **the planner part is yours from now on.** Claude will merge #815 for its bank part; after that, extend `draw-rules.mjs` rather than writing a second rule planner. If #815 is not merged when you start, base on its branch.

## 2. The goal and the number

Any narration the owner uploads (8-60 minutes, a story the platform has never seen, any year 1900-2020s, engineering
disasters or megaprojects; later other niches) gets animation that is **true, clear, moving and plentiful**, on a par
with Real Engineering, Practical Engineering, The B1M, Plainly Difficult and the 3D disaster-recreation channels, **with
no outside AI** (own code and own small models only). Outside free AI, when available, may only add or improve.

**How the number is made [fact, main 88ba45bb]:**
- `engine/src/film-score.mjs`: a dimension shows its **lowest** reading. Animation = `engine/src/frame-judge.mjs` §5:
  `const { share } = drawingTime(shots, duration)` (your #822), scored by `rangeScore(share, {lo .35, median .45, hi .55})`.
  Below 35%: `7.9 × share / 0.35`. **35% → 8, 40% → 9, 45% → 10**, above 55% falls again (decoration is punished).
- `drawingInterval(v)` in `engine/src/film-recipe.mjs` defines what counts; recipe, frame judge and finish now share it.
- Winners' share: `engine/src/watch-measured.mjs` graphicsShare p25 .35 / median .45 / p75 .55 over 53 niche films.
- So a 40-minute film needs **≥ 840 s of real drawings for an 8, ≈ 1080 s for a 10.** Today's films have 50-260 s.

## 3. Where it stands today [fact, finish logs]

| Film / test (run id) | Code | Animation | Drawing share | Drawing plan |
|---|---|---|---|---|
| Key Bridge (52627899324), ~45 min | 3d283cb | 0.9 | 4% | none: "The free brains' day is used up" |
| Johnstown (52797326835), ~22 min | 4e39c8c | 1.9 | 9% | 4 brain drawings |
| Challenger (52811123447), ~45 min | 9a23d4f | 0.8 | 4% | none: free day used up |
| St. Francis (52900391215), ~22 min | 9a23d4f | 2.2 | 10% | 2 brain drawings |
| St. Francis again (52928834042) | 9a23d4f | 2.4 | 11% | — |
| Surfside fast test (52925879787), own models | 17bda5f (#811) | 0.5 | 2% | none |
| Surfside fast test, #815 rule planner (52929978895) | draw-rules-bank | 0.5 | 2% | rule planner ran |
| Surfside fast test (52930021242) | main 08:17Z | 0.5 | 2% | none |
| **Owner's film 33dffe1b (52960205174), running at writing** | **88ba45bb (#812, #822)** | to be read | | first film on your #822 |

Your PRs' own numbers [fact]: #807 "Projected mechanism 1.5 to 2.2 only"; #808 +4.2 s; #810 "Surfside 799 projection
stays at 11%"; #812 "Legacy Surfside replay still projects 11% coverage"; #822 "original 73.958 s, previous planning
111.935 s (2.0), paired explanations 119.782 s (2.2) ... Does not close A3 or claim the full target". Honest and useful,
but each PR added 4-40 s where the gap is 800-1000 s.

## 4. Why it is stuck (with the place in code) [fact unless marked]

1. **The planner that writes many drawings needs an outside brain.** `local/voice-film.mjs` ~1566:
   `if (vb.model && ...) planDrawings(...)` (stage "VP"). Our own small brain never does "VP". Groq's free day runs out
   by the second film of the day, then the film gets **zero** planned drawings (Key Bridge, Challenger).
2. **The planner is sparse by design.** `local/draw-plan.mjs` asks for "the few places", three kinds (steps, parts,
   barriers), 6-8 s each, judge mark ≥ 8, one per stretch → perfect output ≈ 3% of a 40-minute film [estimate].
3. **Laws forbid explanation sequences.** `render/film-laws.mjs` LAW `cardRun: 2` (BLOCK), `templateRun: 1`,
   `templateCount: 3` per 300 s; `engine/src/film-motion.mjs` `maxDrawnSeconds: 10`; `engine/src/director-types.mjs`
   `perMinute ?? 4`. #822 started counting an uninterrupted `supportPath` clock once; every other template still can't
   run 20-60 s.
4. **Picture-less lines become text, not drawings.** `engine/src/voice-visuals.mjs` `pictureAudit().graphics` gave
   182 (Key Bridge) and 203 (Challenger) lines quote/document cards. Those count 0. **~200 lines × ~5 s ≈ 1000 s, the
   biggest pool of drawing time we have** [estimate].
5. The fate ledger exists now (#822: requested / credited / top three lost) but covers plan moments; Stage 4 extends it.

## 5. The work, in five stages (each stage = one or more PRs; stop and measure after each)

Architecture and method are yours. Requirements and pass bars are fixed. "Worth considering" means only that.

### Stage 1: code planner for every line that says something drawable — the biggest single gain
- [ ] A planner that runs **every** film, with no brain, from what the film already understands: `understanding.json`
  scenes, `research-crew.json` seeables, `sentenceTags` from `engine/src/sentence-tags.mjs` (people, places, dates,
  numbers, objects, mechanism, feeling), the topic pack, claim/fact tables and word timings. Output: the existing
  `visual-plan.json` `{ moments: [{ quote, source, seconds, graphic: { template, data } }] }` that
  `render/visual-plan.mjs applyVisualPlan` places (or an extension of it). The brain plan, when present, merges in.
- [ ] Mapping worth considering: place → `geomap` locator / globe zoom (`render/maps.mjs`, `render/space-zoom.mjs`);
  date or sequence → `timeline`; number with unit → `datachart` / `counter` / `stat` / `toscale` / `scale` / `gauges`;
  size or distance → `toscale` / `distance` / `depth`; cause chain ("because", "so", "which", "then") → `links` steps;
  safeguard that failed → `barriers` (pattern reading inverts meaning: #815 found "found them to be satisfactory" and
  "the one test that warned of danger" read the wrong way round, so check negation and the subject); people and
  organisations → `people` (`render/graphics/relations.mjs`); a structure part or failure word → the family preset
  (`dam`, `bridge`, `pier`, `span`, `crack`, `collapse`, `well`, `bop`, `cement`, `rocket`, `mechanism`, `cube`,
  `trace`, `supportPath`; `render/graphics/sections.mjs`; 3D `render/graphics/solid-motion.mjs`, `render/three-d`,
  `render/cinema`).
- [ ] Truth rules from `checkBoxes()` (`local/draw-plan.mjs`) on every label: the voice's own words in that sentence,
  "not" kept, no "would have/if", order as told; a number shown = the number said.
- **Pass bar:** Surfside v3 fast test `@12-17` (own models, section 7): drawing share **≥ 20%**; blind truth check on
  20 random drawings: 0 false.

### Stage 2: picture-less lines get drawings
- [ ] Every line `pictureAudit()` marks as having no picture of its own gets a true drawing of what the line says
  (Stage 1 mapping), not a quote or document card. A quote card stays only for a real quotation said in the voice.
- [ ] Plain-text share of film time ≤ 12% (frame judge `textPages`).
- **Pass bar:** fast test `@12-17`: share **≥ 30%**; plain text ≤ 12%; critic `diagram` (empty or cut card) 0.

### Stage 3: explanation sequences and failure replay
**Owner: Claude lead session (PR #834), not ChatGPT.** Listed here so you know what lands and what its laws change. Build stages 1, 2 and 4 so their drawings can be joined into a sequence (keep a `sequence` id field free on every drawing you plan).

- [ ] One drawing built up over 3-6 shots (reveal, highlight, camera move, cut-away, slow replay), 20-60 s, a visible
  change at least every 6 s, carrying one `sequence` id. Laws (`render/film-laws.mjs` `cardRun`, `templateRun`,
  `templateCount`; `engine/src/film-motion.mjs` `maxDrawnSeconds`; `render/critic.mjs` variety and `templateCount`)
  count a sequence as one explanation. Generalise what #822 did for `supportPath` to every template.
- [ ] At least one sequence per chapter; one failure replay where the cause is told (cut-away, slowed, broken part
  marked), with a short teaser earlier.
- **Pass bar:** fast tests `@0-5` and `@12-17`: share **≥ 35%** (animation ≥ 8); the opening still starts on a real
  moving picture in its first second; hook not lower than before; no new critic BLOCK type.

### Stage 4: fate ledger for every source, and speed
- [ ] `render/shot-fates.mjs` covers every drawing source (plan, Stage 1-3, said-drawings, number drawings,
  explain-shots, 3D, maps): `drawn | replaced(why) | merged | trimmed | refused(guard) | text-only | black`, seconds.
  The finish log prints planned seconds, drawn seconds and the top three loss reasons.
- [ ] A 45-minute voice: film job + canon grow ≤ 20% (today film ~2-3 h, canon ~40-70 min). Reuse the parts renderer.
- **Pass bar:** ≥ 90% of planned drawing seconds end `drawn`; black 0; text-only 0 on picture-less lines.

### Stage 5: whole films, unseen stories, no outside AI (the real test)
**Measured by Claude** on the owner's real films after stages 1-4 land; the bars below are what both sides' work must reach together.

- [ ] Full film on an unseen voice with outside AI off (or its day used up): share 40-50%, **animation ≥ 9**.
- [ ] Two more full films on **different** unseen topics (one non-dam; one megaproject or never-seen story):
  animation ≥ 8 each; then ≥ 9.5 on three in a row = **10**.
- [ ] Quality on all three: ≥ 90% of drawings move (animated build, not a static card); labels ≥ 4.5% of frame
  height (`LAW.cardEm`), contrast ≥ 4.5:1; era-true style (`render/look.mjs` `ERA_LOOKS`); no drawing opens the film.
- [ ] No other dimension drops more than 0.3 on the same film (pictures, motion, sync, hook above all).

## 6. Rules for every PR

- Branch, PR, CI green (`engine`, `platform`). The Cloudflare preview check on the second account fails on every PR with
  "This Worker does not exist on your account"; that one is not yours.
- In the PR body: the fast-test or film run id, and the drawing share and animation score **before and after**, read
  from the `finish` log line `animation: X/10 (frame judge: mechanism (N% ...))`. Replays on old timelines are fine as
  unit tests; say plainly they are not film scores.
- `npm test` green in root and `engine`; every new test file listed in root `package.json` (`scripts/every-test-runs.test.mjs`).
- A file in `engine/src/` that also exists in `public/studio/engine/` stays byte-identical.
- No package installs beyond what the repo already lists. No secrets in code or logs.
- **Merging: you may merge your own PR** (the owner's standing rule: merge when everything is tested together and
  nothing breaks) when all of these hold: CI green; the stage's pass bar met on a run you name; main merged into your
  branch and tests re-run; no other dimension down > 0.3 on that run. Otherwise leave it open and write why in the PR.
- One line per merged stage in `docs/WORK-LOG.md`, and tick the box in section 5 of `docs/ANIMATION-10-FINAL.md`.
- Report to the owner (he reads Bengali): result first, measured numbers with run ids, facts and estimates apart, no
  view promises.

## 7. How to measure (commands)

Fast test (about 77 min, own models only = the "no outside AI" condition; spends no free quota):
```
gh api -X POST repos/sayedmuntasim3-cmd/ai.x.com/actions/workflows/voice-film.yml/dispatches \
  -f ref=YOUR-BRANCH -f 'inputs[voice_id]=00000000-0000-4000-8000-5e60000009NN' -f 'inputs[ticket]=selftest' \
  -f 'inputs[kind]=narration' -f 'inputs[ext]=wav' -f 'inputs[topic]=Champlain Towers Surfside' \
  -f 'inputs[selftest]=script-18-champlain-towers-surfside-v2@12-17'
```
- v3 Surfside has **no** hand-written `visuals.json`, so it is an unseen story. v5 scripts (`docs/voices/v5/*`) carry
  hand plans and don't count as unseen. Use a new `NN` every run; windows `@0-5` (opening) and `@12-17` (middle).
- Always run the **same window on main** next to your branch, so before/after is measured on the same day's code.
- Full film: the owner makes 1-2 real films a day; read each one's finish log. Ask the owner or the lead Claude for more.
- Platform state in one command: `node scripts/platform-state.mjs` (or the "Platform state" workflow, `docs/STATE.md`).

## 8. How Claude will check your work (after each merge)

1. Read your PR body and run ids; rerun the same fast-test window on main after the merge.
2. Read the finish log: animation score, drawing share, fate summary, critic lines, and the other 12 dimensions
   against the previous run.
3. Blind truth check: 20 random drawings from the film's timeline against their voice lines; any false arrow, box,
   number or label is reported to you with the shot id.
4. Look for decoration: drawings that repeat a line with no new information, or labels the voice never said.
5. Report to the owner in one message: what passed, what didn't, with numbers. If a stage's bar isn't met on Claude's
   run, Claude says so on the PR and to the owner; Claude does not rewrite your work.

## 9. The arithmetic of 10 [estimate, from the logs]

A 40-minute film = 2400 s; 35% = 840 s (score 8), 45% = 1080 s (score 10).

| Source | Count in a 40-45 min film | Seconds each | Seconds |
|---|---|---|---|
| Picture-less lines drawn (Stage 2) | 182-203 | 4-5 | 750-1000 |
| Places on maps / globe zoom (Stage 1) | 20-30 | 4-6 | 100-150 |
| Explanation sequences + failure replay (Stage 3) | 6-10 | 30-45 | 200-400 |
| Numbers, sizes, timelines (Stage 1, said/number drawings) | 8-15 | 4-6 | 40-80 |

Rows overlap, so measure; don't add the table up and call it done. Every drawing must be a line the voice says that has
no better picture: that is what keeps 45% honest instead of decorated.

## Stage 3 interface (for stages 1, 2 and 4)
- `render/explain-scenes.mjs` `SCENES`: one entry = one cut-away. `about` (whose film), `actions` (`re` what the voice says, `say` its caption, `fail` a failure: "can/could" draws it as a dashed possibility, `neg` when the words themselves say "not", `focus` where the camera goes), `svg` (the drawing), `draw` (what each action does; `P(action, seconds)` is 0 to 1 from the second it is said). A new kind of story = a new entry here, nothing else.
- `render/explain-sequences.mjs` `planSequences(words)` finds them, `applySequences(video, found)` puts them in as cards with one `sequence` id. It runs last in `renderFilm` before the plan is written, on the canonical plan only. The laws count one `sequence` as one drawing.
- No model decides anything here, so no missing outside AI can make a drawing vanish.
- Left alone: the first 30 s, titles, chapters, locked shots, the owner's own pictures, filmed reconstructions; at most 30 % of a film.
- Stage 1 and 2 may send better times: change `cue.at` between the two calls.
