# Zupona AI Studio: working rules (read first, every session)

**Entry point (29 Dec 2026): read `docs/ULTIMATE-MASTER.md` first, then `AGENTS.md`.** One file with the audit, the bars, the any-story plan and the work list; every session takes the top unticked item in its lane.

**Before any work, read `AGENTS.md`** (working rules for every person and AI: at most 2 sessions at once, one owner per area, check existing code and open PRs first, work is done only when merged to `main`, merge yourself when tested together and nothing breaks, fix or revert any breakage, always report to the owner, measure on a real film, keep `docs/WORK-LOG.md`).

Owner writes in Bangla: reply in Bangla, short and plain. Work continues on the
branch you are on; never spend money or add a paid API.
Merge and deploy: the owner gave written permission on 20 Nov 2026 ("মার্জের অনুমতি আমি দিছি, লিখিত অনুমতি
দিয়ে দিয়েছি"). Do it only through a PR: CI green, Cloudflare preview checked in a browser, then merge and verify
production. Never force-push, reset or delete branches; on a real conflict with the other session's work, ask him.

## Owner's decisions (newest first; never undo without him)
- 2 Jan 2027 (owner, before sleeping): **"You have my permission to merge, always, 100 %. Write it down."** Every session merges its own finished work without asking, by the merge rules above
  (PR, CI green, preview opened, production checked after). The other limits stay: no money, delete nothing, no force-push, landing page look unchanged, nothing published to YouTube by us.
  Same night: no messages to him and no chatter between sessions, work only; a session whose chat is full hands over to a new one; colour work is never begun twice
  (it is in main: `render/grade-match.mjs`, #823, #854); thumbnails come from YouTube Studio for now.
- 1 Jan 2027 (owner, tokens are nearly gone): **only the Master Boss runs on Opus; every other session runs on sonnet.** At most six sessions work at once (thumbnails and research always among them).
  Work goes out in this order: platform (the 13 dimensions, for any story) and the first film together, never one alone. Replay on saved films before any new film; joined
  branches land as one group with one CI round, not one by one. Short outputs (`| tail -20`, `cut -c1-200`), one background wait per run, one report per task.
  At about 200k tokens: write a handover file, push, and a new small session goes on. After the 5-hour limit the Master Boss wakes the sessions again.
- 31 Dec 2026: the owner renamed **New Documentary to Victor**, for his deep voice. Only the name on the page changed: same sound, same id `zupona-documentary`. Older notes that say New Documentary mean Victor.
- 31 Dec 2026: the owner likes the voices. **New Documentary stays the main voice.** Each voice on the Voice page carries a small line under its name with the kind of film it suits (niche, or "All categories").
  On the page a voice takes two short lines: the name; then rank, one word of tone, and the niche small in the right corner. Nothing longer (he marked it on a screenshot).
  He gave the choice again: keep what is world class, take out what is not, put back a good voice that came off by mistake. Not every voice has to be strong or thick. The list is now **Victor (New Documentary), Miles, Jisan (original), Emon; Clara, Zoey**.
  Rim came off (not to his taste), Emon is back, last in the list: the owner had once taken him off as robotic, heard him again on 31 Dec and likes him. Nothing is deleted.
- 31 Dec 2026 (owner): **the lead works silently.** No progress messages; every message costs him tokens. One short Bangla report when a round is finished and merged, or when only he can decide. The lead builds, tests and merges without asking, and leaves no finished work in a PR. State and rules: `docs/missions/BOSS-HANDOFF.md`.
- 28 Dec 2026 (owner): **one studio only**: https://ai-x-com.sayedmuntasim3.workers.dev/ . The old advanced studio page (/studio/) is closed and its tools (script check, topic radar, YouTube retention, daily report) live at `#/tools` (`src/tools.tsx`). The second Cloudflare account (254c..., ai-x-com.sayedmuntasim4.workers.dev, old landing page and branch previews) is not the platform: never connect work, links or tests to it.
- 25 Dec 2026: **anything about YouTube or YouTube Studio: read `docs/missions/YOUTUBE-HANDOFF.md` first** (what he asked, what is done, what is open).
- 25 Dec 2026: **thumbnail, title, hook, story and upload rules live in `docs/research/YOUTUBE-RULES.md`** (YouTube Studio's own adviser, each rule checked against our 2,570 films). Read its part before you touch any of them. **Every area (pictures, animation, hook, voice, editing, thumbnail) has its orders in section 13.** His order: follow no single adviser (YouTube, Claude or anyone); compare all and keep what is truly the best. He gave his yes to rebuild the thumbnails: huge words on a dark left side, the true failure large on the right (`THUMBNAIL-STYLE.md` section 13). One of the three shows the broken part drawn in a round window (his pick, 25 Dec). No useless rings, no stock picture as the event, death counts last. The 5 Dec "permanent style" line below now means this look.
- 25 Dec 2026 (later than the Maya line below): the owner gave the choice of voices away: "put directly on the landing page what is world class, take out what is not, and merge; I do not want to talk about it any more".
  His taste: a voice people remember and come back for, no drama; the woman light, soft and cute, the man medium, not thick. So the Text → Voice list is now **New Documentary, Miles, Jisan (original); Clara, Rim**.
  Emon and Maya came off the list (weakest marks), with recipe, id and preview kept in the code. Chosen by measurement (melody, phrase change, pauses, words), not by ear: docs/missions/voice-hero/STATE.md.
- 25 Dec 2026: the owner approved adding the existing Ember voice under the display name **Maya**, first in the female Text → Voice list, with **Rim second**. Keep the original `zupona-narrator-f2` recipe, preview, ID and delivery exactly as heard in film 722; leave all three male choices and Rim unchanged. Five approved voices total.
- 24 Dec 2026: the platform keeps exactly **four voices, in his order: New Documentary, Jisan (original) and Emon (male), Rim (female)**, as they sound now (Emon added by him the same day). No other voice on the landing page or for a new film; the old recipes and ids stay in the code (delete nothing). A new voice joins only when it is good and he says yes. List: `TEXT_VOICE_LIBRARY` in `engine/src/voice-library.mjs`.
- 23 Dec 2026: the owner gave a standing permission to merge, for all open PRs and not only the Boss's own ("তোমাকে আমি অনুমতি সারা জীবনের জন্য দিয়ে
  দিছি ... যেগুলো কাজে দিবে এগুলো ভাই অবশ্যই মার্চ হবে ... যেগুলো ক্ষতি করবে এগুলো বাদ"). Do not ask him for each merge and do not delay: what helps the platform
  is merged (CI green, preview opened, production checked after), what would harm it stays out. The other limits are unchanged: delete nothing, no force-push,
  no money, no landing page look change without his yes.
- 18 Dec 2026: the owner asked for a "Text → Voice" mode on the landing page, like ElevenLabs: paste a script, pick the studio's Female or Male narrator, get the voice with no hassle (Download MP3, or make the film from it). This is his yes to add that mode to the landing switch ("Idea | Voiceover | Text → Voice") in the page's own colours; nothing else on the landing page changes. Same day: he likes the female narrator; the male one must be made younger and warmer.
- 14 Dec 2026: the owner asked the Boss to rethink the thumbnails ("I don't like them; do what the market clicks on in this niche"). This is his yes to change docs/research/THUMBNAIL-STYLE.md and engine/data/thumbnail-style.json, based on evidence from the niche's top thumbnails, truthful, never copying a channel. Films: 23-minute target (longer than the main competitor's 20).
- 5 Dec 2026: the thumbnail style (docs/research/THUMBNAIL-STYLE.md, engine/data/thumbnail-style.json) is permanent for every film; change it only with the owner's yes.
- 4 Dec 2026: **delete nothing.** No file, module, archive source, tool or branch is removed, even if unused
  or duplicated. He will widen the niche later (more niches, Quran, Bangla), and that work cost him a lot.
  Unused or twin code is studied and its useful logic is brought into the live voiceover path; the original stays.
  Build niche-agnostic where cheap (niche and topic as data). Any removal needs his explicit yes first.
- 4 Dec 2026: **Voiceover → video is THE product. Idea → video is paused** (it costs money and cannot pass 3 minutes).
  Every feature, agent, thumbnail, effect, animation and upload-kit item must work in the voiceover film
  (`local/voice-film.mjs`, `voice-film.yml`) first. Anything that runs only in the Idea film is a bug to fix
  for voice, not a reason to work on Idea. Do not spend time on Idea → video unless he asks. This replaces
  the 28 Nov "two equal products" rule.
- 4 Dec 2026, the standard every film is measured against (his words: "write it down"): **the best
  documentaries in our niche on YouTube** (the craft ledger's top films). Hook in the first 30 seconds, attention
  every few seconds, pictures that show exactly what is said, mechanism animations, effects, editing, sound,
  thumbnail, title. Ours must be as good or better. A film is Ready only at 8/10 or more against that
  standard; the Boss watches every frame before telling him anything, and fixes the platform (not the one
  film) so the next film needs nobody.
- 2 Dec 2026: the live site **https://ai-x-com.sayedmuntasim3.workers.dev/** IS the platform, and it is final.
  The earlier build was made by mistake: forget it, never restore it, never compare against it or copy its
  screens, and treat what this URL serves today as the only truth about the product.
- 28 Nov 2026: freebuff may merge its own PRs under the merge rules (CI green, preview checked, production verified). Round 3 tasks and log: docs/missions/round3/.
- 28 Nov 2026: the platform has TWO equal products: Voiceover → video and Idea → video. The Boss drives both
  every day without being asked; never let one sit while working on the other. Target: by 2 Dec the owner
  uploads a voice himself and gets a world-class film automatically, for his YouTube channel (no view counts
  are ever promised). Freebuff gets BIG tasks (round-two pack: N1 G1 C1 S1 T1 E1 U1 M1 L1 Q4); Claude is for
  decisions, review, merges and watching every finished film frame by frame. Workers are archived the moment
  they report. Nobody changes the landing page look (colours, fonts, layout, the "Idea | Voiceover" switch)
  without asking him first (a worker replaced the switch on 28 Nov; it was restored in PR #104).
  Same day, his standing order to the Boss: own the whole platform like its owner. Look at everything every
  day (both products, every finished film, the site), find what keeps a film from world-class, and fix it
  without asking: open as many sonnet workers as the work needs (archive each when it reports), merge through
  PRs. Credits spent on real Boss work are fine; waste is not. This replaces "at most ONE worker" below.
- 26 Nov 2026: the Boss has full authority over the platform (after the owner). Every film follows
  `docs/OWNER_BRIEF.md`. Check every instruction, even the owner's own prompt: if it is wrong, correct it and do better.
  Main target: English documentaries for a USA audience. The niche is FIXED: Engineering Disasters & Megaprojects
  (disasters, megaproject histories, hidden infrastructure, engineering mysteries). The master directive is
  docs/missions/ENGINEERING_DOCUMENTARY_MASTER_ROADMAP.md. No view counts are ever promised.
- 20 Nov 2026: written permission to merge and deploy (see top). Zero cost, no Claude API: free brains only.
- 19 Nov 2026: Content languages: American English documentaries and Arabic Quran recitation only
  (Bangla/Hindi off: `ACTIVE_VERSION_IDS`). No branch deletion, force push or reset; on any conflict, ask him first.
- 16 Nov 2026: the landing page design at `/` IS the product's face; future studio screens use it.
  Unmerged on purpose, never deleted: PR #4 and PR #6 (each sets a different Worker entry).

- 19 Nov 2026 (measured, film aef9b9c1): the owner's free Gemini key allows **20 requests per day per
  model** (`GenerateRequestsPerDayPerProjectPerModel-FreeTier = 20`, resets at midnight Pacific). A film
  needs far more, so no film can finish on it. The Worker now stops with that reason instead of retrying.
  The earlier "Google Search has no quota" reading (PR #12) was wrong: it was this daily limit.
  A brain that can finish a film needs the owner's choice (Gemini billing, a Claude key, or his own computer).

## Start of every session (cheap)
1. `git fetch origin -q && git log --oneline -5 origin/main`; read `docs/ROADMAP.md` (the plan, in order) first,
   then `docs/ENGINEERING_STATE.md` section 0 and 6 only if needed.
2. Before building: `git grep -n -i "<feature word>" origin/main -- worker engine/src render public/studio`.
   If it exists, extend it; never build a second copy (a session built a second script Worker on 16-17 Nov).
3. Quote file and line for claims, or say "my opinion". Never assume a free tier works (Gemini's does not on his account).

## Save tokens (the owner pays for every token)
- Owner's order, 27 Nov 2026 (weekly plan ran hot): coding goes to freebuff first (free; task pack:
  docs/missions/NEXT_TASKS.md and the Boss's copy-ready list). At most ONE Claude worker at a time, on
  sonnet, reporting once. The Boss reviews and merges; it writes no code a worker or freebuff can write.
- Every turn re-reads the whole chat: the Boss uses no send_later check-ins (wait for the worker's report),
  replies in 10 lines or fewer, and asks the owner to type /compact when the chat passes ~200k tokens
  (same chat, no new session).
- Do NOT explore the repo or re-audit it. The state is in two files; read only
  the section you need: `docs/ENGINEERING_STATE.md` (state, next work in order),
  `docs/ARCHITECTURE.md` (devices, jobs, Bossism, failure handling).
- Never open whole: `prompts/*.txt` (73 KB+), `productions/` (15k lines),
  `engine/data/`, `render/assets/`, `public/studio/engine/` (a copy of
  `engine/src/`), `package-lock.json`. Use `grep -n` and `sed -n 'a,bp'` on the
  lines you need; open a file whole only when you will edit most of it.
- Do not spawn subagents unless the owner asks. No web searches unless needed.
- While working, run only the test file you touched
  (`node --test engine/test/x.test.mjs`); run the full checks once before each commit.
- Batch small edits; do not re-read a file you just edited.
- One milestone = one commit + push. Summaries short; no long reports.

## Map
- **Agents:** `docs/AGENT_MAP.md` says where all 151 roles and their instructions live and how to move or add one (read it before any agent work). Main product since 4 Dec 2026: Voiceover → video.
- `engine/src/` pure modules (browser + Node): `film-run.mjs` (the film run,
  15 model stages), `bossism.mjs` + `supervise.mjs` (graph, preflight, gates,
  revision, release), `jobs.mjs` + `job-runner.mjs` (durable queue),
  `messages.mjs` (every message in en + bn), `agent-roster.mjs` (151 roles, ROLE_STATUS).
- `worker/` Cloudflare Worker: `index.mjs` routes, `brain.mjs` (local|claude|gemini),
  `local-brain.mjs`, `jobs-api.mjs` (queue over HTTP, R2 compare-and-swap).
- `local/` owner's machines: `run-film.mjs`, `jobs.mjs` (add/work/status), `folder-store.mjs`.
- `render/` ffmpeg renderer, `release-gate.mjs`. `public/studio/` the studio page.

## Checks before a commit
`npm test` · `cd engine && npm run typecheck` · `npm run check` ·
after editing `engine/src/`: `cd engine && npm run sync` (the studio serves a copy).

## Rules that must hold
- No stage may assume Claude: use `canSearch(model)` / `canSee(model)`.
- Every new user-facing message goes in `engine/src/messages.mjs` (en + bn).
- Never claim something works without running it; say what is unverified.

## Owner's decision (16 Nov 2026): the landing page design IS the product
- The site's face is the landing page at `/` (PR #3: page.tsx, public/index.html, public/app.js).
  Every future studio screen must use this design. Do not replace it with another look.
- Since PR #7 (19 Nov) its brief sheet starts real films through `/api/films` (studio key asked once,
  progress followed). `/studio/` stays the full engine UI. Two sessions work in parallel (the landing
  work came from branch `ccr-00e313f2-4u4e00`): fetch `main` first and extend, never rebuild.
- Next work: one short real test film (3 minutes) and fix what breaks.
- Live state on 16 Nov: Worker `ai-x-com` on the owner's Cloudflare account; secrets set:
  GEMINI_API_KEY, PIXABAY_API_KEY, STUDIO_TOKEN (GROQ_API_KEY set but unused by the code).
  YOUTUBE_API_KEY not seen by the Worker yet (name to re-check). No film has run yet.
- Not merged on purpose: PR #4 and branch ccr-3f6f211f-agtnzh (each sets a different Worker entry
  in wrangler.jsonc). Nothing on them is deleted.
