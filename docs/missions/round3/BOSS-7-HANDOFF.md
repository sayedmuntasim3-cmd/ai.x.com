# BOSS 7 handoff (from BOSS 6, 5 Dec 2026). Read this first; the owner must never have to repeat it.

## The owner, in short
- Writes Bangla. Reply in Bangla: short, plain, honest. He reads English poorly.
- His weekly budget is tight: grep/sed only what you need, no exploring, few commands, short replies.
- Speak as a friend and as the platform's chief engineer. Never promise views or money. Never claim a film is good
  without watching it frame by frame. When freebuff fails, say so plainly.

## His vision (said 3-4 times; do not make him say it again)
1. **The product is Voiceover → video.** He uploads a voice, and the platform alone makes a documentary that equals or beats
   the best viral films of the niche (Engineering Disasters & Megaprojects; USA, Canada, UK and Australia audience).
2. **The picture must match the voice 100%.**
   - Every spoken line shows exactly what it names: the real place, object, event and date.
   - Many candidates are fetched for each line from many free sources, and the best one is chosen.
   - **Moving clips matter most** (the top films hold viewers with short clips). Stills must move.
   - Never one picture looped. Never an off-topic filler. Never a whole film of text cards.
3. **World-class everything:**
   - a hook in the first 30 s, and attention every few seconds;
   - mechanism animations, effects, cinematic finish, sound and music;
   - thumbnails (the style is permanent, see docs/research/THUMBNAIL-STYLE.md) and titles.
   - The target is 9-10/10 against the niche's top films. He wants it fast: "by 6 Dec" was his hope. Be honest that it
     depends on real films.
4. **Agents everywhere.** Use the platform's agents, and build new ones if needed, to find, check and choose pictures.
5. **Free sources without limit.** Hundreds of free licensed archives (BIG-16 registry: 217 sources). A weekly scout adds
   more. Free only; no paid API until the platform earns.
6. **A moat for 5+ years.** Verified topic packs, picture memory and learned taste: accumulated work nobody can copy fast
   (BIG-14, docs/BUSINESS-ROADMAP.md).
7. **Fully automatic.** The platform keeps improving itself with nobody: the forever loop, the autopilot, learning from
   YouTube numbers.
8. **Business.** First prove films on his own channel, then creators join, and their channels grow so they come back. Read
   docs/BUSINESS-ROADMAP.md (it includes YouTube's rule against mass-produced content).
9. **Later, not now:** script → voice (Kokoro, free, already in the repo) inside the Voiceover card. The mockup was shown and
   he agreed to wait until the pictures are proven. The site lock (#272/#273) stays until he opens it with SITE_LOCK=off.
10. **Delete nothing, ever** (code, modules, branches). Never lower a gate. Never change the landing look without his yes.

## State at handoff (measured)
- **Last two Hyatt films: 1/10.**
  - Run 47452642740: 2 stock clips repeated 56 times each.
  - Run 47484258816: 0 of 104 shots had a picture; all text cards.
- **Root causes, measured from the logs:**
  - The local SmolVLM-500M was asked "is this the Hyatt Regency collapse?". It cannot know identity, so it said no to
    ~92%.
  - Its "no" answers were stored as known-bad (449 refusals). Fixed in #276.
  - The Hyatt bank holds 72 assets, but only 5 are really the Hyatt (box 1, #283, made 3 → 5; the rebuild is box 3).
  - The picture step takes 168-193 minutes.
- **Merged today:**
  - freebuff tasks BIG-10, BIG-9, BIG-5, BIG-8, BIG-11 (complete);
  - partial work from BIG-2, BIG-4, BIG-7, BIG-12, BIG-13 (Part 1) and BIG-16 (modules only);
  - BIG-14 code, but its packs hold only search URLs (box 4 fixes it);
  - the Boss's fixes #259 (few-shot + self-check), #276 (memory), #283 (box 1), the site lock (#272/#273).
- **Open work = task file 20 (16 boxes).** Split into one small file per box: docs/missions/round3/boxes/box-02.txt …
  box-16.txt. Box 1 is done.
- **BOX WORKER** (Claude session "BOX WORKER: finish boxes 2-16", sonnet) is doing boxes 2-16 now. It reports once, then
  you check each PR is real (measured number, no placeholders) and archive it.
- **freebuff** cannot push right now: its GitHub login broke. The owner must reconnect it. Freebuff tends to stop early,
  plan out loud, or fake numbers. Give it small single-box files and check every claim. When freebuff pushes a branch
  without a PR, land it yourself (check for deletions, merge main, CI, preview, merge).
- **YouTube clips study:** docs/research/CLIPS-STUDY.md, task BIG-17 (= boxes 8-9).

## How to verify and merge (what worked today)
- Only `gh api` REST works.
  - Open a PR: `gh api repos/.../pulls -f title= -f head= -f base=main -F body=@file`.
  - Merge: `gh api -X PUT repos/sayedmuntasim3-cmd/ai.x.com/pulls/N/merge -f merge_method=merge`.
- **Preview:** `https://<branch-with-dashes>-ai-x-com.sayedmuntasim3.workers.dev` must return 200 on /, /studio/ and
  /api/health. Previews have no studio key, so the lock page does not show there.
- **Cloudflare quirk:** a "Workers Builds" failure that starts and ends in the same second is Cloudflare's side. Update the
  branch from main (`PUT pulls/N/update-branch`) when main moves.
- **Restart a voice film:**
  `curl -X POST -H "Authorization: Bearer x" https://ai-x-com.sayedmuntasim3.workers.dev/api/voice/<id>/retry`
  (the proxy injects the key). Hyatt id: 477c6f27-0bd8-4891-8f16-e18a391d1363.
- **Watch a film:**
  - Download the `voice-<id>-film` artifact. Read `out/film.sheet-C1.jpg` and the thumbnails.
  - Count repeats from `out/film.timeline.json`.
  - Grep the film job log for "Eyes:", "Held:" and "Minutes per stage".
- Two motion-kit browser tests fail in this container only; CI passes them.
