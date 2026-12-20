# Zupona AI Studio: the whole platform, A to Z (handoff file)

Written 20 Dec 2026 (~05:00Z) from: the repo `sayedmuntasim3-cmd/ai.x.com` at main `64948bf3` (PR #533), the shared
notes (`boss10/WORK-LOG.md`, `HANDOFF.md`, `BOSS10/11/12-START.md`, `GAPS.md`, `VISUAL-MIX.md`,
`boss9-redo/PLATFORM-INVENTORY.md`, `archive-sources/API-KEYS.md`) and the logs of the latest real film runs.
Tool-neutral: any AI (Claude, ChatGPT, other) or a human coder can work from this file alone.
Every number says where it came from. "Measured" = the platform's own judge on a real run. "Estimate" or
"opinion" = a judgement, not a measurement. Nothing here is a promise of views or income.

---

## বাংলায় সংক্ষেপ (Bengali summary)

- **প্ল্যাটফর্ম কী:** Zupona AI Studio। মালিক নিজের কণ্ঠে (বা স্টুডিওর নিজস্ব narrator দিয়ে) ভয়েসওভার দেন, প্ল্যাটফর্ম
  নিজে থেকে পুরো ডকুমেন্টারি ফিল্ম বানায়: ছবি/ভিডিও খোঁজা, ম্যাপ, গ্রাফিক্স, মিউজিক, সাউন্ড, থাম্বনেইল, টাইটেল,
  ডেসক্রিপশন। নিশ (niche): Engineering Disasters & Megaprojects, আমেরিকান দর্শক, ২০-২৫ মিনিটের ফিল্ম।
- **লক্ষ্য:** প্রতিটা ফিল্ম ইউটিউবের ৫-৬ লাখ ভিউ পাওয়া engineering-disaster/mega-project ভিডিওর পাশে রাখার মতো হবে,
  পরে ২০-৪০ লাখ ভিউয়ের মানে। বাইরের AI (Claude, Gemini, Groq) বন্ধ হয়ে গেলেও প্ল্যাটফর্ম চলবে। টাকা খরচ হবে না।
- **এখনকার স্কোর (মাপা, ১০-এর মধ্যে):** ২৩ মিনিটের Teton Dam ফিল্মে গড় 7.5; মালিকের নিজের শেষ ফিল্মে গড় 7.1।
  কোনো ফিল্ম এখনও "Ready" হয়নি; সব ফিল্ম draft হিসেবে আসছে।
- **সবচেয়ে দুর্বল (ক্রমানুসারে):** ১) অ্যানিমেশন 1.9-2.3, ২) ছবি মিলানো 3.3-4.8, ৩) সাউন্ড 4.9-6, ৪) মোশন 5.5-6,
  ৫) সিঙ্ক 6, ৬) শুরুর ৩০ সেকেন্ড (হুক) 6-9, ৭) গ্রেড 6-7।
- **সৎ সতর্কতা:** title 10, script 10, retention 10, packaging 10 প্ল্যাটফর্মের নিজের নিয়মে মাপা। এগুলো সংখ্যা গোনে
  (যেমন chapter আছে কিনা), শীর্ষ চ্যানেলের সাথে মানের তুলনা না। আমার মতে আসল মান এর চেয়ে কম (নিচে টেবিলে আলাদা করে লেখা)।
- **নতুন কেউ শুরু করবে কোথা থেকে:** এই ফাইলের "Start here" অংশ, তারপর রিপোর `CLAUDE.md` আর `docs/AGENT_MAP.md`।
  নতুন করে পুরো অডিট করা লাগবে না।

---

## 0. Start here (for a new AI or coder)

1. Read this file top to bottom once. Then read only what a task needs: `CLAUDE.md` (rules), `docs/AGENT_MAP.md`
   (where every agent lives), `docs/WORK-LOG.md` and the tail of the shared work log (section 13).
2. Do NOT re-audit the repo. The state is here. Check a claim with `git grep` on the one file it names.
3. Before building anything: `git grep -n -i "<feature word>" origin/main -- worker engine/src render local public/studio`.
   If it exists, extend it. Never build a second copy (section 9 lists twins that already exist).
4. Current top job (owner's order, 19-20 Dec): **pictures, in 4 stages, one at a time; animation only after all
   picture work is done** (section 11). Stage 1 merged (#533). Stage 2 is running.
5. Prove every change on a real full-length film (`selftest=teton`, the owner's 23-minute Teton Dam script), with
   before/after scorecard numbers. 19-line self-tests hide the real problems (they score pictures 6 while the real
   film scores 3.3).
6. Answer the owner in Bengali, short, result first, honest numbers. No routine questions.

---

## 1. What the platform is

- **Name:** Zupona AI Studio. **Live site (the product, final):** https://ai-x-com.sayedmuntasim3.workers.dev/
  (Cloudflare Worker `ai-x-com`). The landing page at `/` is the product's face; its look (colours, fonts, the
  "Idea | Voiceover | Text → Voice" switch) is not changed without the owner's yes.
- **Main product (since 4 Dec 2026): Voiceover → video.** The owner uploads one narration (his own recording, or
  one made in the studio's "Text → Voice" mode with the studio's own Female/Male narrator). The platform makes the
  whole film, thumbnails, titles, description, chapters, tags, captions and Shorts, and delivers it privately to his
  film page in the studio.
- **Paused:** Idea → video (`engine/src/film-run.mjs`, 15 model stages; costs money, cannot pass 3 minutes).
  Quran films (Arabic recitation) exist as a second line (`quran-*.yml`) but are not the focus.
- **Niche (fixed):** Engineering Disasters & Megaprojects (disasters, megaproject histories, hidden infrastructure,
  engineering mysteries). English, USA audience. Film length target 23 minutes (20-25).
- **Owner:** the owner, writes Bengali. Small budget: everything must be free. He opens accounts, enters API
  keys and uploads to YouTube himself.

## 2. The goal and the bar

- Owner's bar (20 Dec, his words): every film is judged side by side with engineering-disaster / mega-project
  YouTube videos that got **500K-600K views**; later the **2-4M** level. A viewer who clicks once should keep
  watching. Earlier (18 Dec) he spoke of 20-30M-view potential; the honest answer given: views cannot be promised.
- Internal bar: the 13-dimension scorecard (section 6). **Ready = all 13 measured, average 8+, none below 7.**
  Aim 9-10, where 10 means as good as the top channels' best films (B1M, Real Engineering, Plainly Difficult,
  Fascinating Horror, AI-recreation disaster channels).
- **Standing requirement (20 Dec):** the platform must keep making strong films even if Claude, Gemini, Groq or any
  outside AI disappears. Every step must work on free sources and models the platform runs itself (OpenCLIP and
  faster-whisper on the runner, Kokoro TTS, the owner's Cloudflare Workers AI); outside AI is an optional extra.

## 3. The owner's standing rules (all sessions, all AIs)

1. Zero cost. No paid API, no Claude API in the product. Free brains only. Never spend money.
2. **Delete nothing** (4 Dec): no file, module, archive source, tool or branch is removed, even if unused or
   duplicated. Unused code is studied and its useful logic is wired into the voice film; the original stays.
3. Research the existing systems (151 agents) before building. No duplicate systems; extend what exists.
4. Judge every film on all 13 dimensions, never one or two.
5. Merge only through a PR: CI green, test everything together on one branch with a real film, warn of breakage
   risk first. Since 15 Dec the owner said: merge ready worker PRs directly and tell him afterwards what was merged.
   No force-push, no reset, no branch deletion. On a real conflict with another session's work, ask him.
6. Low token use, but saving tokens does not mean stopping needed work.
7. Honest numbers: facts, estimates and opinions marked apart; no inflated views/RPM/income; say plainly when he
   is wrong; no flattery.
8. Research his spur-of-the-moment ideas first; skip what doesn't truly help.
9. Find problems yourself; don't wait for him to point them out. Report only when work is truly done and confirmed.
10. His only: new accounts, API keys (entered by him in GitHub secrets, never in chat), YouTube publishing, money.
11. Every user-facing message goes in `engine/src/messages.mjs` (English + Bengali).
12. The thumbnail style (`docs/research/THUMBNAIL-STYLE.md`, `engine/data/thumbnail-style.json`) changes only with
    his yes (he gave one on 14 Dec: follow what the niche's market clicks, truthfully, never copying a channel).
13. Pictures direction (19 Dec): not the old black-and-white archive look; vivid, realistic, present-day-looking
    pictures and clips (like the Japan disaster video he saw); every shot shows exactly what its line says; a place
    name gets a globe-from-space zoom to the place; AI pictures must carry YouTube's altered/synthetic disclosure.

## 4. Where everything lives

| What | Where |
|---|---|
| Code | GitHub `sayedmuntasim3-cmd/ai.x.com` (default branch `main`) |
| Rules for coders | `CLAUDE.md` (owner's decisions, newest first), `docs/AGENT_MAP.md` |
| Plan / state docs (older, partly stale) | `docs/ROADMAP.md`, `docs/ENGINEERING_STATE.md`, `docs/ARCHITECTURE.md` (Nov; still right on queue/failure design) |
| Research | `docs/research/` (e.g. `YOUTUBE_WATCH_MEASURED.md` 41 winning films, `YOUTUBE_VISUAL_MIX.md` 8 disaster films, `THUMBNAIL-STYLE.md`) |
| Work logs | `docs/WORK-LOG.md` (repo) and the shared `boss10/WORK-LOG.md` (project files, ~73 KB, read the tail) |
| Live site / API | Cloudflare Worker `ai-x-com` (`worker/index.mjs`, `wrangler.jsonc`), R2 bucket `zupona-films`, Workers AI binding `AI`, cron every 30 min |
| Film runs | GitHub Actions `voice-film.yml` (film, 8-16 render parts, join, finish) |
| Platform's own "brain" on Cloudflare | Workers AI (drawings via `worker/illustrate.mjs`, eyes via `worker/vision-pool.mjs` / `vision-relay.mjs`), brain pool `worker/brain-pool.mjs` |
| Owner's picture library | Google Drive: 10 folders (shared "Anyone with the link: Viewer" on 18 Dec), incl. ~347 realistic AI pictures he made with Google Flow; used by the film step (`render/own-pictures.mjs`) |
| Picture catalog snapshot | project files `picture-catalog/catalog.json` (4.4 MB, 17 Dec) |
| Narrator voice files | project files `voice-f1/` (studio female narrator samples); code `render/kokoro_tts.py`, `render/narrate.mjs`, `worker/tts-api.mjs` |

### Secrets and variables (names only; values live in GitHub/Cloudflare, never in files or chat)

GitHub Actions secrets read by the workflows (count = workflows that use it): PIXABAY_API_KEY (8), PEXELS_API_KEY (7),
GROQ_API_KEY (7), GEMINI_API_KEY (5), SMITHSONIAN_API_KEY, OPENROUTER_API_KEY, MISTRAL_API_KEY, EUROPEANA_API_KEY,
DVIDS_API_KEY (3 each), YOUTUBE_API_KEY, NYPL_API_TOKEN, NARA_API_KEY, FREESOUND_API_KEY, FLICKR_API_KEY,
ELEVENLABS_API_KEY, DIGITALNZ_API_KEY (2 each), STUDIO_TOKEN, SAMBANOVA_API_KEY, FAL_KEY, ELEVENLABS_VOICE_ID,
CEREBRAS_API_KEY (1 each). Variables: AI_BUDGET_USD, AI_EDIT_MODEL, AI_IMAGE_MODEL, AI_VIDEO_MODEL, MUSIC_AUTO,
NARRATOR, ZUPONA_NARRATOR.
Cloudflare Worker secrets (from CLAUDE.md, 16 Nov): GEMINI_API_KEY, PIXABAY_API_KEY, STUDIO_TOKEN, GROQ_API_KEY,
WORKER_TOKEN (machines), YOUTUBE_API_KEY (name to re-check).
**Missing keys (18 Dec list, `archive-sources/API-KEYS.md`):** NARA_API_KEY (request mailed to NARA by the owner
on 18 Dec 16:19Z; reply may take days), PEXELS_API_KEY, FLICKR_API_KEY, DIGITALNZ_API_KEY: code supports them,
films skip them while blank. Not verified today which of these the owner has since added.
Note: `wrangler.jsonc` vars name a paid hosted model and BUDGET_USD 60 for the paused Idea product; the voice film
does not use it.

### Free picture sources
Working with no key: Wikimedia Commons, Library of Congress (but `loc.gov` returned 0 in every recent run, likely
blocking runner IPs), Internet Archive (frequent timeouts: 10,740 s of request time in one film), NASA, The Met, Art
Institute of Chicago (thumbnails 403 to runners), HABS/HAER, Rijksmuseum, Wellcome, Cleveland, Smithsonian Open Access.
With a key: Pixabay, Smithsonian, Europeana, DVIDS, NYPL. Not coded yet: DPLA.

## 5. How a film is made, end to end

1. **Upload:** the owner uploads a recording (or makes one in Text → Voice) on the site; he should type the topic
   (no topic = the subject must be guessed from the words; on 16 Dec this made 109 of 165 shots text cards; fixed by
   #469/#504 but typing the topic is still better). The Worker stores it in R2 and dispatches `voice-film.yml` with a
   one-recording ticket. Inputs: voice_id, site, ticket, kind (narration|quran), ext, topic, resolution (1920x1080),
   selftest (`yes`, `dam`, `teton`...), swaps (re-make only the swapped shots).
2. **film job** (`local/voice-film.mjs`, up to 355 min): faster-whisper writes every word with timings; understand
   the story (subject, era, places); master the voice; V3 director (beats, hook, shot plan, `engine/src/shot-plan.mjs`);
   V4 pictures (`voice-visuals.mjs`, `film-media.mjs`, topic banks, archive harvest, own Drive pictures, AI drawings);
   OpenCLIP ranks every candidate (`render/asset-rank/rank.py`, `rerank.mjs`), local eyes check picks
   (`render/asset-rank/eyes.mjs`); V5 edit director (cuts, transitions, sound hits); V6 QA audit; holding/retention
   plan (`holding.mjs`, `retention-proxy.mjs`); sync audit; script agents and safety; V7 viewer panel and packaging.
   Each finished stage is saved so a retry continues instead of starting over.
3. **render:** plan, canon, then 8-16 parts on parallel runners (`render/render-film.mjs`, graphics from
   `render/graphics/`, maps `maps.mjs`, globe fly-in `motion-kit.mjs` GEOMAP, 3D via Blender `render/three-d/`),
   then **join** (limit raised to 120 min).
4. **finish job** (60 min): check the film; send it to the studio privately; music credits; style/story/licence
   checks; upload kit; proof numbers; contact sheet; reference judge (free Gemini, against the niche's best);
   edit pack (every shot + 6 alternative pictures, for swaps); Shorts (3 vertical); self-check of every picture;
   thumbnails (3 x 1280x720); the **13-dimension scorecard**; the quality loop (fix, re-score, remember);
   teach picture memory and the craft ledger; release gate verdict.
5. **Release gate** (`render/release-gate.mjs`, master gate in `engine/src/bossism.mjs`, critic `render/critic.mjs`,
   auto-fix `render/autofix.mjs`): a film that fails after the auto-fix rounds is delivered as a **marked private
   draft**, and the GitHub run ends red (QUALITY_GATE_BLOCKED). So a red run usually means "draft delivered", not
   "crashed". Every voice-film run in the last 2 days ended this way.
6. **Re-make:** the owner swaps shots on his film page; only the parts holding them are rendered again.
7. **Watchdog:** `worker/voice-watchdog.mjs` (cron every 30 min) re-dispatches recordings whose run failed.

Commands and checks: `npm test` (root: engine + worker + render/local tests), `cd engine && npm run typecheck`,
`npm run check` (wrangler dry-run), after editing `engine/src/` run `cd engine && npm run sync` (the studio serves a
copy). Run one film: Actions > voice-film.yml > Run workflow (`selftest=teton`, topic `Teton Dam`). Read job logs with
`gh api repos/sayedmuntasim3-cmd/ai.x.com/actions/jobs/<id>/logs` (artifact zips can't be downloaded from cloud
sessions). Scorecard is in the finish job log under "### Scorecard". Health: `/api/health` on the site.

Deploy: Cloudflare Workers Builds builds every PR (preview) and deploys `main` to the Worker. Merge only after CI
green and the preview checked in a browser, then check production `/api/health`. Known: the Workers Build on a second
Cloudflare account (id starting 254c) fails on every main push; the owner's own account builds succeed (ignore the
other unless he asks).

## 6. Scorecard: the 13 dimensions, now

Code: `engine/src/film-score.mjs` `scorecard()`, run by `local/film-quality-report.mjs --scorecard` in the finish job;
weakest reading wins; absent = "not measured" (never 0).

**Two real runs, both with all 13 measured (my reading of their finish-job logs, 20 Dec):**
- **A = Teton Dam, 23-min owner script**, self-test run 50524753032 (19 Dec 18:38Z, branch `claude/own-words-rank`,
  most of it merged as #533). Average **7.5**. Draft (gate blocked).
- **B = the owner's own latest film**, voice a566fb73 (no topic typed), run 50556828702 (20 Dec 00:00Z, main with
  #533). ~154 shots (length not read; estimate ~8-10 min). Average **7.1**. Draft (gate blocked).

| Dimension | A Teton 23-min (measured) | B owner film (measured) | Why (judge's own words, shortened) | My honest score vs 500K-view films (opinion) |
|---|---|---|---|---|
| Thumbnail | 10 | 9 | meets the niche's thumbnail rules; subject 31.7% of frame vs top 44.4% (B) | 6-7: rules met, but picture quality and B&W look limit it |
| Title | 10 | 10 | no problem found (stake, curiosity gap, ≤60 chars) | 7: rule-checked, not tested on real viewers |
| First 30 s (hook) | 9 | 6 | A: 8 cuts in 30 s, number at 0:00; B: cold-open hook missing (moment + hit + title by 40 s) | 5-6 |
| Retention | 10 | 10 | predicted hold 66-73 of 100 (a model, not YouTube data); earlier Teton attention 37/100 | 4-5: pictures that don't match the words lose viewers whatever the model predicts |
| Script | 10 | 10 | house rule: story-arc problems 0 | 7: the owner writes it; checked by rules, not by a human editor |
| **Pictures** | **3.3** | **4.8** | A: 22 of 37 sampled pictures under 0.25 relevance, mean 0.246 (target mean 0.3); B: 76% distinct, 198 same-picture pairs, 51% of shots show their words (floor 80%), 11 clips with a TV logo | 3-4 |
| **Animation** | **1.9** | **2.3** | only 9-10% of the film is maps, diagrams, animation (target 35-55%) | 2 |
| Motion | 6 | 5.5 | A: 2 freezes; B: 95% of frames move (target 90%+) but judged 5.5 | 5 |
| Grade | 7 | 6 | finish warnings (B: 4); 34 shots with a colour cast (B) | 6 |
| Sound | 6 | 4.9 | sound score 7.1 (A) and 4.9 (B) vs target 8; music under 100%, 5.7 hits/min | 5 |
| Sync | 6 | 6 | 1 cue off by more than 0.3 s; Teton earlier: picture sync 51.8% within 0.5 s | 6 |
| Safety | 8 | 8 | 1 warning | 8 |
| Packaging | 10 | 10 | counts: 3852-char description, 7-15 chapters, 15 tags, 4-8 titles, 3 thumbnails | 7: complete, but quality not judged |
| **Average** | **7.5** | **7.1** | Ready needs avg 8, none below 7: both fail on pictures, animation, motion, sound, sync (+hook, grade in B) | **~5.5** (opinion) |

Also from B's critic (20 Dec): 3 stretches of black/empty picture (37.5 s, 144.5 s, 283.5 s), the same footage comes
back within 600 s 34 times, 3 pictures fill under 85% of the frame (worst 21%), 1 text-on-black card, 1 tilted
picture, 5 pictures out of their story place ("Dubai street"), first shot SC0001-1 was a text slate that could not be
downloaded. Gate BLOCK reason: the renderer's problem on SC0001-1.

Short self-tests (19 lines) score higher (7.3-8.0, pictures 6) and should NOT be used to judge progress.

History of the average (measured): 6.5 (16 Dec integration film) → 6.2 (16 Dec post-merge) → 7.3-7.7 (18-19 Dec
self-tests) → 7.5 (19 Dec Teton 23-min) / 7.1 (20 Dec owner film). Audit estimate on 15 Dec (before measurement):
pictures 1, motion 2, retention 2, thumbnail 3, animation 3, hook 4, grade 5, sync 5, title 5, safety 5, packaging 5,
script 6, sound 6.

## 7. Weakest areas, ranked (facts first, then what to do)

1. **Animation (1.9-2.3).** Fact: 9-10% of film time is maps/diagrams/animation vs 35-55% target (and the 41 winning
   films measured average ~45% maps/diagrams/animation). Mechanism presets exist for only ~25 known films; with no
   preset a line becomes a kinetic text card; the overtopping preset hard-codes "South Fork Dam". 3D (Blender,
   `render/three-d/`, specs `engine/data/mech-3d.json`) exists but rarely reaches a film. Owner: animation is his /
   another session's, and comes after pictures.
2. **Pictures (3.3-4.8).** Facts on the 23-min film: shots showing their words 26.6% (owner's real Teton film, before
   fixes) → 46-51% after stage 1 (target 80%); distinct pictures 0.44-0.51 (target 0.9); mean relevance 0.224 →
   0.246 (target 0.3); ~160 shots have no fitting free real picture left; B&W stills dominate while top disaster films
   are 1% B&W, 26% real colour footage, 18% people, 5-85% realistic recreations. AI drawings made 0 pictures in branch
   tests (Worker accepts the GitHub OIDC token only from main). No colorize step (decided: not needed; top films are 0%
   colorized; use colour recreations instead). TV-station logos burned into clips (11 in B).
3. **Sound (4.9-6).** Score 4.9-7.1 vs 8; loudness range flagged (1.6 LU vs 3.5+ wanted, 18 Dec); hits counted from
   plan vs render differ.
4. **Motion (5.5-6).** Freezes; stills held up to 7.4 s (18 Dec); video picks were 0 of 47 before stage 1, 22-36 after.
5. **Sync (6).** Cue off by >0.3 s; on the real Teton film picture sync was 51.8% within 0.5 s, cards on time 26 of 73.
   Sync was 10 on 16 Dec and fell after retention/shot-plan changes (HOOK shotMax 4→3 s suspected, not proven).
6. **Hook / first 30 s (6-9).** Varies by film: owner's no-topic film had no cold-open hook.
7. **Grade (6-7).** Colour casts across 34 shots, exposure warnings.
8. **System problems that hurt every dimension:**
   - Free brain quota: self-tests (43 in 25 h on 18-19 Dec) use up the Groq day before the owner's films; the Teton
     film ran with 0 brain calls; edit director "no brain answered, 0 transitions". Decision still open: limit
     self-tests or make self-tests skip brain stages.
   - Owner's films are re-run many times (Dec 19-20: a566fb73 3 runs, 1ebbf67a 5 runs, aa3a82ed 4 runs, b8b805cb 5).
     Likely the watchdog re-dispatching drafted (red) runs; not confirmed. Each run burns runner minutes and brain day.
   - Every film is a draft: the gate blocks on pictures every time, so the owner never gets a "Ready" film.
   - `loc.gov` 0 results every run; archive.org timeouts; artic.edu thumbnails 403.
   - Four free keys still blank (section 4).
   - Small: release gate prints "BLOCK undefined: undefined"; a stray "undefined" line after the hold line.

## 8. The 151 agents (verified today with `rosterStatus()`)

151 roles in 15 squads: 93 code, 40 model (a brain prompt), 18 planned (never built). Details: `docs/AGENT_MAP.md`
(7 places agents live) and `engine/src/agent-roster.mjs`.

| Squad | Roles | code / model / planned |
|---|---|---|
| Research & Evidence | 10 | 4 / 6 / 0 |
| Transcript & Story | 10 | 4 / 6 / 0 |
| Cinematography & Visual Direction | 10 | 4 / 4 / 2 |
| Animation & Motion Graphics | 10 | 9 / 0 / 1 |
| Footage Discovery & Rights | 10 | 9 / 1 / 0 |
| Editorial & Timeline | 10 | 8 / 2 / 0 |
| Voice, Sound & Music | 10 | 9 / 1 / 0 |
| Color, Finishing & Encoding | 10 | 9 / 0 / 1 |
| Fact, Safety & Technical QA | 10 | 6 / 3 / 1 |
| Audience, Retention & Distribution | 10 | 3 / 7 / 0 |
| Intake & Understanding | 10 | 9 / 0 / 1 |
| Voice Studio | 10 | 10 / 0 / 0 |
| Quran & Islamic Content | 10 | 4 / 0 / 6 |
| Story & Screenplay | 11 | 3 / 8 / 0 |
| Language Versions | 10 | 2 / 2 / 6 |

Known (15 Dec inventory): only 10 of the 40 model roles reach the voice film (`engine/src/role-craft.mjs`, generated by
`local/role-craft-build.mjs`); 30 live only in the Idea film's prompts (e.g. research-date-check, story-emotional-arc,
quality-defamation, audience-title, 8 screenplay roles). Planned and never built: 6 Quran roles, 6 language-version
roles, lighting check, flashing/accessibility check (2), animation FX QC, skin tone, rights intake.

Key voice-film agents (file → job): `voice-understand.mjs`/`voice-scenes.mjs` words and scenes; `script-coach.mjs`;
`shot-plan.mjs` director + V6 audit; `voice-visuals.mjs` V4 pictures; `film-media.mjs`, `topic-banks.mjs`,
`scripts/build-bank.mjs` banks; `render/asset-rank/*` OpenCLIP rank, eyes, rerank; `worker/vision-pool.mjs` eyes;
`footage-variety.mjs` no repeats; `render/film-agents.mjs` storyPlace, pictureMatch, tilt/hold/cast/exposure;
`picture-engine.mjs` match gate; `visual-recipe.mjs` top films' recipe; `holding.mjs`, `retention-proxy.mjs`
attention and hold; `edit-director.mjs` V5; `pacing.mjs`, `render/dynamics.mjs`, `sound-kit.mjs`, `music-kit.mjs`;
`sync-audit.mjs`; `render/graphics/*` graphics, maps, GEOMAP globe fly-in (`gazetteer.mjs` places); `render/three-d/*`
3D; `script-agents.mjs`; `voice-crew.mjs` panel and packaging; `upload-kit.mjs`; `film-safety.mjs`; `subtitles.mjs`;
`voice-repair.mjs`; `era.mjs`, `render/look.mjs`, `motion.mjs` finish; `render/voice-thumbnails.mjs`,
`thumb-pictures.mjs`, `thumb-variants.mjs`, `render/thumb-compose.mjs` thumbnails; `film-score.mjs` scorecard;
`local/quality-loop.mjs`; `viral-patterns.mjs` (RIVAL patterns); `local/youtube-watch.mjs` + `worker/youtube-watch-api.mjs`
(Gemini watches top films; `--mix` measures the visual mix); `render/release-gate.mjs`, `critic.mjs`, `autofix.mjs`.

## 9. Duplicates and unused modules (never delete; wire useful logic instead)

| Unused module | Live twin / status |
|---|---|
| engine/src/sync-retime.mjs | sync-audit.mjs (wired) |
| engine/src/release-board.mjs | render/release-gate.mjs (wired) |
| engine/src/yt-description.mjs | upload-kit.mjs (wired) |
| engine/src/upload-plan.mjs | nothing wired: real gap (YouTube upload body, private/scheduled) |
| engine/src/map-anim.mjs | motion-kit GEOMAP + maps.mjs (wired) |
| engine/src/media-search-opt.mjs | voice-visuals.mjs + research crew (wired) |
| source-harvester.mjs, source-picker.mjs, source-scout.mjs | film-media.mjs, asset-rank, rerank, banks (wired) |
| engine/src/voice-quality.mjs | voice-repair / voice-chain (different scope) |
| engine/src/majority-vote.mjs | nothing wired: real gap for hook and picture choice |
| engine/src/openrouter-models.mjs | nothing wired |
| engine/src/dvids-video.mjs | nothing wired: an unused public-domain video source |
| engine/src/film-quality.mjs | report only; not trusted (counts missing as 0); scorecard replaces it |
| render/edit-reel.mjs, narrator-bench.mjs, own-media.mjs | not called by any workflow |

Open PRs never to merge or delete without the owner: #4, #6 (each sets a different Worker entry), #95 (Quran).

## 10. History: what was done, what failed (short)

- 12-16 Nov: Cloudflare studio, durable job queue (R2 compare-and-swap), Bossism gates, landing page. Free Gemini key
  allows only 20 requests/day/model (measured 19 Nov): no film can finish on Gemini alone.
- 26 Nov-4 Dec: niche fixed; 151 roles; Voiceover → video made THE product; "delete nothing"; top-films standard.
- 14-16 Dec (BOSS 9): integration branch of ~15 PRs (chapters, 23-min scripts, grade, hold gate fix, graphics,
  thumbnails, scorecard #466, file-name topic fix #469); first measured scorecard 6.5. Studio female narrator (#468,
  #491 voices done; owner rated 9.5/10 and asked for more emotion; male to be younger/warmer).
- 16-18 Dec: quality loop, viral pattern library; retention 2 → 7.5-9.6 (#489, #506); sound to 8.4-9 (#500);
  motion/grade (#501); gate false alarms (#498, #525); launch kit (#497); safety detectors (#523); quota-proof film
  on code fallbacks (#524); thumbnails and cold open (#493, #508, #516); archive reach (#502, #512, #517, #519).
- 18-19 Dec (pictures thread, tests 18-35): measurement fixes (#518, #520-#522, #532); AI pictures get the Groq key
  (#530); globe-to-site fly-in on first place mention (#531); re-make 404 loop fixed (#514, #529); visual mix of top
  disaster films measured (#528). Tried and NOT merged (no measured gain): harvest-distinct, seen-on-timeline,
  SOFT_PENALTY 3, same-kind sharpness, said-words bonus.
- 19 Dec: true baseline on the 23-min film (pictures 3.3) showed self-tests hid the problem; stage 1 merged (#533):
  shots showing their words 26.6% → 46-51%, eyes-chosen 47 → 146, video picks 0 → 22-36; nightly topic-pack bot no
  longer drops curated lists.
- 20 Dec 04:00Z on: stage 2 started (see 11).

## 11. Current open work and owners (20 Dec ~05:00Z)

- **Pictures, 4 stages (owner's order; one at a time; pictures thread in this project owns it):**
  1. Every line shows what it says: DONE as far as free real pictures go (#533); not at 80%.
  2. Vivid present-day look (RUNNING): use the owner's 347 AI pictures (#530); labelled realistic recreations
     where no real picture fits (branch `claude/recreations`: illustration cap 0.15 → 0.4, historic drawings in
     photorealistic colour, B&W pictures pay GREY_COST 0.8); colour thumbnail picture. Teton test on main
     dispatched 04:00Z (run 50578359205, voice 0543) to see drawings work. Measure against the 8-film visual mix.
  3. Sharp and clean: video sharpness from real frames (not 256 px thumbnails); upscale small archive; no soft,
     watermark or logo picture; framing/crop; licence/credit 100%.
  4. Motion: real video clips instead of stills; globe fly-in on a real film; search cache and picture memory;
     then one full-length check of all 4 stages → picture score 8+, aiming at 10.
- **Animation:** owner and another session (BOSS 10) after pictures. Do not touch while pictures run.
- **Other open items:** sync 6 → 9, motion, sound loudness range (BOSS 12 list); brain-quota decision for
  self-tests; watchdog re-runs of drafted films; release gate "undefined" finding; NARA key reply; mega-project
  (not only disaster) topics tested on one film; Text → Voice male narrator younger/warmer.

## 12. Merge and test rules in practice

- Branch `claude/<name>`; one milestone = one commit + push; PR; CI green; preview checked; merge; check
  production `/api/health`. Never force-push.
- Run only the test file you touched while working (`node --test engine/test/x.test.mjs`); full checks once before a
  commit. Tests count ~2000 (18 Dec).
- Always type a topic for a test film. Judge on `selftest=teton`.
- Log every finding in `docs/WORK-LOG.md` and append a short line to the shared work log.

## 13. Logs and notes to read next (only the part you need)

- Shared project files (Claude project only): `boss10/WORK-LOG.md` (tail), `boss10/GAPS.md`, `boss10/VISUAL-MIX.md`,
  `boss10/BOSS10/11/12-START.md` (session briefs), `boss9-redo/PLATFORM-INVENTORY.md`, `archive-sources/API-KEYS.md`.
- Repo: `docs/WORK-LOG.md`, `docs/research/*`, `docs/b11/*`, `docs/audit/*`.
- Planning doc (claude.ai): "Zupona AI Studio: অডিট ও দশে আট পরিকল্পনা" (six phases: measurement, pictures,
  story/hook, animation/motion/sound, packaging, per-scene editing).
