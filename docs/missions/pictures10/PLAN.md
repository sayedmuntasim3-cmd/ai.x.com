# The owner's plan for the pictures: targets, phases, tests, rules

Taken word for word from the owner's master prompt of 23 Dec 2026 (its sections 2, 5, 6 and 7). Where it stands, and two corrections: `STATE.md`.

## 2. What 10/10 means: measurable targets

A picture score of 10 = as good as the niche's best films, measured, on **three different topics** (one dam, one
other disaster, one megaproject), on **two runs each** (the judge is noisy: same code gave hook 6 vs 8.8 — [fact]
runs 51131939625 / 51156623535). The house scorecard (`engine/src/film-score.mjs`) shows the *lowest* of several
picture readings; all must pass.

| # | Measure (where it is printed) | Now [fact, run] | 10/10 target | Source of target |
|---|---|---|---|---|
| T1 | Shots that show their words — `namesSubject` (finish log) | 193/318 = 61% (Teton 51286365009); 57.8% (Old River 51360071052 film log) | **≥ 90%** | house rule |
| T2 | Shots with a word they speak under them — `wordsUnderPictures` | 144/232 = 62% | ≥ 85% | house rule 80%, raised |
| T3 | Frame-judge mean relevance (sampled shots) | 18 of 36 under the 0.25 floor (batch 3 run 51114870495) | mean ≥ 0.30 and ≤ 10% of samples under 0.25 | house rule |
| T4 | Distinct pictures — `distinctPictures` | 193/285 = 68% (51286365009); frame judge 53% | **≥ 90%** | house rule |
| T5 | Same footage within 600 s — `critic.repeatWindow` | 62 (BLOCK) | 0 | house rule |
| T6 | Same-picture pairs — `critic.samePicture` | 131 pairs | ≤ 3, none back to back | house rule |
| T7 | Seconds per shot (median) | 3.3 s | **4.1-5.7 s** (winners' range, measured) | PICTURE-CEILING / frame judge |
| T8 | Word cards used because no picture was found | 143 of 535 shots (Old River) | ≤ 3% of shots | [opinion] top films almost never do this |
| T9 | Shots never judged by any eyes | 258 of 535 (Old River, critic had no own model) | 0 | needed for honest numbers |
| T10 | Real moving footage share of picture time | not measured per film; clips 191/195 stock (Old River) | ≥ 25% moving, and ≥ 50% of clips about the event/place itself | VISUAL-MIX: realFootage median 26% |
| T11 | Real archive of the event itself (house rule) | passes 0.35 on Teton | ≥ 0.35 on every topic | house rule |
| T12 | Black-and-white share on screen (uncoloured) | ~39% of picture time before colourise; after: not re-measured | ≤ 5% | VISUAL-MIX: winners 1% B&W |
| T13 | Sharpness: blurry / soft share of picture time; `softPictures` | blurry 5-6%, soft 40-43% (Teton, sharp-audit 50672565095); softPictures 2 | blurry ≤ 1%, soft ≤ 15%, softPictures 0, nothing under 1080 px effective unless real event archive | step-3 audit |
| T14 | Burned-in logos/watermarks (`logos` in join log) | 1-12, varies run to run | 0 on 3 runs | house rule |
| T15 | Colour cast shots (`critic.cast`) | 13 | ≤ 2 | house rule |
| T16 | Picture from another part of the story / another place (`pictureOutOfPlace`) | 2 (Teton), 8 of 14 "moments" were another spillway (Old River) | 0 | house rule |
| T17 | Empty/black stretches, unfilled (<85% frame), tilted | 3 black (owner film a566fb73), unfilled 3-15 | 0 | house rule |
| T18 | Licence: every picture with source page; borrowed (unlicensed) pieces | 355/356 safe; 187 with source page | 100%; borrowed ≤ 4 a film, transformed and logged | owner's rule 21 Dec |
| T19 | AI-made pictures: shown as real archive | rule exists (owner-library.mjs) | never; every AI picture/clip disclosed in the upload kit | YouTube altered/synthetic rule |
| T20 | Scorecard "pictures" dimension | 3.7 (51247132161), 4.9 (51286365009) | **≥ 9 on all 3 topics, both runs** | — |
| T21 | Human-eye check: 40 random shots, blind "does it show the line?" | never done | ≥ 36/40 yes | your own frame review |

Also hold the line on other dimensions: a picture change must not drop motion, sync, sound, hook or the 13-dim
average by more than measured noise (BOSS 12's sync/sound numbers must not fall).

Honest note [opinion]: T1 90% with T4 90% at the same time is hard. PICTURE-CEILING [fact] shows a film has only
78-119 distinct good candidates for 319-513 shots, so with today's supply only 16-27% of shots can get a picture over
the floor without repeats. **10/10 is not reachable by tuning the picker. It needs much more true supply plus fewer,
longer, moving shots.** That is the shape of the plan below.
## 5. The plan: phases, in order (start at Phase 0)

Each phase: its own branch(es) `claude/pic-<name>` from fresh `main`, one PR per job, proof numbers in the PR.
Expected gains are **[estimate]**; prove them.

### Phase 0 — Orient and baseline (day 1, no code)
1. `git fetch`; list open PRs; read `docs/missions/round5/BOARD.md` + `HANDOFF-2.md`; see what is running:
   `gh api "repos/sayedmuntasim3-cmd/ai.x.com/actions/runs?status=in_progress"`.
2. Read the Old River film's finish log (run 51360071052) when it ends, and Teton 51286365009: fill the T1-T21
   table with today's numbers for both. This is your baseline. Write it to `docs/missions/pictures10/BASELINE.md`.
3. Open each film's contact sheet / edit pack and look at 40 random shots yourself (T21). Note every failure kind.
4. Tell the lead session (via `BOARD.md` note + `boss10/WORK-LOG.md`) that you now own pictures, and which files you
   will touch. Grep every open PR's diff for those files first.

### Phase 1 — Honest, fast picture measurement (days 1-2)
Why: without it a good change and a bad one look alike (noise; 258 shots unjudged; a film takes ~4.5 h).
1. **Every shot judged without outside AI**: give `render/critic.mjs` (and the frame judge's sampling) an own-model
   path using the existing own eyes (`own-eyes.mjs`, Qwen3-VL-2B, OpenCLIP) instead of the free brain. Target T9 = 0.
   Extend; don't build a new judge. Never loosen a target.
2. **Picture replay**: from a finished run's saved plan/candidates/timeline (`candidates-C1.json`, timeline), re-run
   the picker + picture readings in minutes, no render. Check first: `tools/research/early-search-replay.mjs`,
   `local/topic-rehearsal.mjs`, and whether Boss Top 2's WS1 "replay bench" exists (`docs/missions/top2/`). Extend
   what exists. Golden set: Teton, Old River, St. Francis, Johnstown, Deepwater + one megaproject.
3. Print one picture block in every finish log with T1-T19 (some already printed; add T7, T8, T10, T12, T13).
Done when: replay reproduces a finished film's picture readings within noise on 3 runs; T9 = 0 on one real film.

### Phase 2 — SUPPLY (days 2-6) — the 80%
1. **Owner library index, once, reused by every film.** Index all 11,928 Drive files: per file, own-eyes caption +
   OpenCLIP embedding + scene kind (wide_establishing/before/failure_moment/aftermath/people/diagram) + subject tags,
   stored as a compact data file or R2 object, updated incrementally (new files only) by the nightly bank job.
   A film then searches it in seconds (embedding similarity against each line) instead of downloading folders.
   Lift the 400-per-folder cap for the index (keep it for downloads). Keep the honesty rule: kind `ai-illustration`/
   `ai-clip`, never presented as real archive, always disclosed. Extend `owner-library.mjs`,
   `owner-library-harvest.mjs`, `build-bank.mjs`; don't make a second library module.
2. **Reels**: wire `manifest-30day.json` so every "Reels - <film>" folder the owner makes is matched to its prompts
   (the #539 method: match by look). Add folder ids to `owner-library.json` as they appear (read-only Drive listing).
3. **A checked bank for every topic, automatically**: any new topic gets a bank with a `mustSay` wall, `others`
   (namesakes held to their own lines) and the official report figures (`report-figures` step exists). Finish
   Deepwater's wall. Then the next topics in the owner's queue (St. Francis, Johnstown, Oroville, Silver Bridge,
   I-35W, Surfside, Molasses, Tacoma, Hyatt; megaprojects: Hoover, Golden Gate, Panama...).
4. **Real event footage**: archive film parts (#543) reach more topics; DVIDS/NARA/Pexels/Flickr once keys exist;
   a working route around `loc.gov` 0 (other endpoint or mirror the LoC itself offers, never a scraped copy);
   thumbnail fetch retries with host rest (#628) for Pixabay 429. Borrowed clips only per the owner's rule (≤ 4,
   transformed, logged).
5. **Labelled realistic recreations where no true picture exists**: Workers AI drawings (`illustration.mjs`) with
   a prompt built from the line + the script's facts table (`*.facts.md`) + era/place, photorealistic colour,
   labelled, disclosed; never for a claim that needs proof (a real person's face, a document, a number).
Done when: on the golden set, distinct good candidates per film ≥ 1.2 × planned shots (now 0.2-0.3 ×), T8 ≤ 3%.

### Phase 3 — SEARCH and CHOICE (days 5-8) — the 20%
1. Queries that name the subject + place + era (no "America construction"); planned visuals (`.visuals.json`
   `most`/`never`) used for pictures, not only drawings; object pictures for abstract lines (#558) widened.
2. **Truth check on the top pick**: CLIP ranks, then own eyes answer one question per pick — "does this show
   <subject> at <place>, <era>?" — and refuse another dam/bridge/building (the Jackson Lake / Fontenelle cases).
   Consider wiring `majority-vote.mjs` (unused) for close calls.
3. Documents/contact sheets/title cards only on lines about a document (with the highlight — edge 1).
Done when: T1 ≥ 85%, T3 met, T16 = 0 on replay of the golden set.

### Phase 4 — Fewer, longer, moving shots; zero repeats (days 7-9)
1. Shot length to 4.1-5.7 s median: extend `weak-joins.mjs` (PICTURE-CEILING item 2: stray one-word lower-third
   titles and the 6 s still limit block joins; a 7 s replay gave +1.0 [fact, replay only]).
   **Coordinate**: shot timing touches motion (ChatGPT) and sync (BOSS 12) — agree with the lead first.
2. Stills always move (slow push/pan; already partly done by motion work — reuse); real clips preferred where they
   show the line.
3. Repeats to T5/T6 targets with the new supply; check the critic's dHash over-calls (landscapes) separately.
Done when: T4 ≥ 90%, T5 = 0, T6 ≤ 3, T7 in range, and motion/sync not dropped.

### Phase 5 — Look: vivid, sharp, present-day (days 8-10)
1. B&W share ≤ 5%: colourise everything grey that is shown (stills done; add B&W video, test on St. Francis 1928).
2. Sharpness: upscale every soft still that stays (budget per part), sharp spare first; T13.
3. One grade, casts ≤ 2 (#589/#619 exist — extend); logos 0 on three runs.
4. Then-and-now: an archive shot match-cut to the same spot today (satellite/ground) at least twice a film
   (edge 4; space zoom is another session's — call it, don't change it).

### Phase 6 — Any niche, any topic (days 10-11)
Run the golden set + one megaproject + one topic never seen before (no bank, no visuals.json). Niche and topic stay
data (`owner-library.json` categories, topic seeds). Fix what breaks.

### Phase 7 — Final proof (days 11-12)
Three topics × two full runs, one at a time. All T1-T21 targets in a table with run ids, plus your own 40-shot eye
check per film. Anything still short is written as short, with its cause.

---

## 6. How to test (non-negotiable)

- Judge only on **real full-length films** (20+ min). 19-line self-tests hide the problem (they scored pictures 6
  while the real film scored 3.3). Use the replay bench for quick A/B, then confirm on a full film.
- Dispatch: Actions > `voice-film.yml` with `selftest=teton` (or `script-<name>` for v5 scripts, e.g.
  `script-25-st-francis-dam-v5`), a topic typed (e.g. "Teton Dam"), `ticket=selftest`, `ext=wav`, a fresh
  `voice_id` `00000000-0000-4000-8000-000000000NNN` (check the last used NNN in BOARD.md / WORK-LOG).
- **One full film at a time**, never while an owner film or the lead's film runs (7 at once gave 23-28% match vs
  46-56% alone — the free eyes quota ran out). Self-tests may run in "saver mode" (#555/#583): say so in every number.
  AI drawings work only from `main`.
- Read numbers from logs: `gh api repos/sayedmuntasim3-cmd/ai.x.com/actions/jobs/<id>/logs` (film job: "match: N of
  M", "Eyes:", "Held-ladder"; join job critic lines; finish job "### Scorecard", "- pictures:", namesSubject,
  distinctPictures, wordsUnderPictures). Artifact zips can't be downloaded from cloud sessions.
- Before/after on the same script, both numbers in the PR. A change that improves one reading and drops another more
  than noise does not merge.

## 7. Rules

- Owner's rules in `PLATFORM-A-TO-Z.md` section 3 all hold: zero cost, no paid API, no Claude API inside the product;
  **delete nothing**; no duplicate systems (151 agents: `docs/AGENT_MAP.md`, `engine/src/agent-roster.mjs`); judge
  all 13 dimensions; find problems yourself; report only what is truly done.
- **The platform must work if every outside AI is gone**: own eyes/brain on the runner or Workers AI by default;
  Groq/Gemini only an optional extra.
- Pictures direction (owner, 19 Dec): vivid realistic present-day look, not grey archive; every shot the best picture
  for exactly what its line says; object pictures where the line names no subject; AI pictures disclosed.
- Unlicensed material (owner, 21 Dec): only where nothing good is free, about 1-4 pieces a film, auto-transformed,
  logged in the source log; change course only if a channel warning comes. Private people's names blurred.
- Git: new branch from fresh `main`; PR; CI green; Cloudflare preview opened; merge (owner's standing permission,
  23 Dec, for what helps; what could harm stays out); then check production `/api/health`. Never force-push, reset
  or delete a branch. Never push to a PR frozen in someone's test batch.
- **Repo is PUBLIC**: no personal details, emails, Drive owner info or secret values in commits, PRs or docs. Keys
  only by name.
- Don't touch other owners' areas without agreeing with the lead: animation/motion (ChatGPT `codex/` branches),
  maps/space zoom and narrator voices (outside Claude), sound/sync (BOSS 12 numbers must not drop), thumbnails/hook
  (thumbnail-design session), story/scripts/facts (story brain). Open PRs never merged or deleted without the owner:
  #4, #6, #95. Leave #587, #610, #611, #612, #646 as the lead left them.
- Never start a full film when the lead's or the owner's film is running.
- Log every finding: repo `docs/WORK-LOG.md` (short) and project file `boss10/WORK-LOG.md` (one line per milestone,
  date + run id + numbers). Keep `docs/missions/pictures10/STATE.md` current so any AI can continue after a limit
  stop. When a usage limit stops you, resume from STATE.md; restart nothing from scratch.
