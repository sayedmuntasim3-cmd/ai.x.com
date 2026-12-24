# Mission: the next three steps (from 24 Dec 2026, 7 PM Dhaka)

বাংলায় এক লাইনে: একসাথে ২টার বেশি ফিল্ম/সেশন নয়; চূড়ান্ত থাম্বনেল যেন প্রতিটা ফিল্মে পৌঁছায় ও দেখায়; AI ছবির লাইসেন্স বাগ ঠিক করা; Deepwater ফিল্মকে ১৩টা দিকেই ৮+ করা, মূলত অ্যানিমেশন দিয়ে।

You are the lead for this mission. You are a strong engineer: this file gives goals, the verified state, what
"done" means and what already exists. How you do the work is yours to decide. Work at world-class level and keep
token use lean. You may start all tasks at once in your own session, or open helper sessions where that is cheaper
and better, as long as rule 1 below holds.

Read first: `docs/PLATFORM-A-TO-Z.md` (repo; copy at /mnt/project-files/handoff/PLATFORM-A-TO-Z.md),
`docs/missions/round5/BOARD.md`, `docs/missions/round5/HANDOFF-3.md`, `CLAUDE.md`, and the owner's full report Doc
"প্ল্যাটফর্মের পূর্ণ রিপোর্ট — ২৪ ডিসেম্বর".
The owner writes Bengali, wants blunt honest reports (facts, estimates and opinions marked), one complete report
when work is truly done, no small separate questions.

## Rules (owner's, non-negotiable)

1. At most 2 full films running at once (free picture/brain quota and GitHub runners; concurrent self-tests have
   ruined measurements before: WORK-LOG 22 Dec). At most 2-3 working sessions on this mission.
2. Merge only by `CLAUDE.md`: PR, CI green, Cloudflare preview opened, production checked after, and for anything
   that touches a film, one real film no worse than the last comparable one (show both averages: all 13, and
   without the four counted tens).
3. Delete nothing, no force-push, no rewriting others' branches. Leave ChatGPT's open PRs alone
   (Shorts #675-#683 on `dot/*`, animation #674 and `codex/*`) except to avoid conflicts with them.
4. Do not rebuild what exists. Before writing anything new, find the module that already does it (the platform
   has ~151 agents; see PLATFORM-A-TO-Z.md and docs/AGENT_MAP.md).
5. Thumbnails: the owner researched and chose the style ("The Seam", `docs/research/THUMBNAIL-STYLE.md`) and the
   platform already makes it (`render/thumb-guarantee.mjs`, `render/thumb-pop.py`). No new thumbnail design or
   research. The job is only that the chosen thumbnails reach and show on every finished film.
6. YouTube publishing, new accounts and anything sent outside are the owner's.

## Verified state (24 Dec 2026, main 395a2c7)

- No film has passed the gate yet. Best: Teton run 51247132161, 8.0 / 7.1 without the counted tens. Latest full
  film: Deepwater run 51461947355 (voice ...709), 7.9 / 7.0. Deepwater + #667 (run 51495794150): 7.6
  (animation 2.1 -> 2.4, but retention 10 -> 6 from one 8.42 s shot).
- Deepwater scorecard (51461947355): thumbnail 8.7, title 10*, hook 8.6, retention 10*, script 10*, pictures 4.7,
  animation 2.1 (9% maps/diagrams; winners 35-55%), motion 6 (longest still 7 s, limit 6), grade 7 (3 warnings),
  sound 9.6, sync 10, safety 6 (2 warnings), packaging 10*. (* = counts rules, not quality.) Real 8+: thumbnail,
  hook, sound, sync. Below 8: pictures, animation, motion, grade, safety. Hook varies 6-8.8 on the same code.
- Deepwater bank: 406 on-topic pictures; 8 hand-picked U.S. Coast Guard clips (#670, #684). Bank rebuilt on main
  24 Dec (run 51535810715). PICTURE-CEILING.md: about 80% of weak shots have no better picture left; more search
  alone will not fix pictures.
- A film run 51534959760 (voice ...711, branch claude/modest-johnson-fh6ou8) was still rendering at 10:20Z.
  Read its result first.
- Owner's film today, run 51515395274 (2.5-min voice, Teton): draft. Release gate blocks: stake late (36.3 s),
  missing transition, 4 same-picture pairs, a 12.57 s hold, visual sync 50% (needs 60%), words under pictures 50%
  (needs 80%). Also took 38 AI illustrations from the hyatt-regency-walkway niche pool into a Teton film (film log:
  "topic bank: 347 AI illustrations in the niche pool (hyatt-regency-walkway)").
- Thumbnail not shown: thumbnails were made (3 of 3, TH-C "11 DEAD", score 9) at 06:27:49Z, but the film was
  delivered at 06:16:02Z: in `.github/workflows/voice-film.yml` the deliver step (line ~821) runs before
  `thumb-guarantee` (~937) and `voice-runner.mjs extras` (~945). The film page stops polling at status "draft"
  (`src/voice-film.tsx` ~395), so an open page never shows them; the film list cards show no thumbnail at all.
- AI-picture licence: `render/kit-finish.mjs` (checks in `engine/src/kit-credits.mjs`) fails `pictures-licensed`
  and `licences-safe` for Workers AI FLUX illustrations ("unknown or unsafe licence"). This is the upload-kit
  check, not the release gate, but it marks every film that uses them as unsafe to upload.
- Open PRs that matter here: #685 (three voices only; CI green, owner's decision), #667 (planned drawings keep
  their time; caused the retention drop above), #665 (conflicts; #667 is built on it).
- Length: the owner's range is 8 to 60 minutes. The workflow allows a 60-min voice (job limit 355 min) but no film
  under 8 or near 60 minutes has ever been run; longest real film 36 min (prep 2 h 04 min).

## Tasks and what counts as done

1. **Thumbnails reach every film.** Done when: on a fresh film the studio film page and the film list show the
   chosen thumbnail without a manual reload, for released films and drafts; measured on one real film and shown
   in a screenshot or the API view.
2. **AI-picture licence.** Done when: platform-made Workers AI illustrations are recorded with their true licence
   and source, `kit-finish` passes both licence checks on a film that uses them, and the upload kit labels them
   as AI illustrations. Also: a film never takes AI illustrations from another topic's pool.
3. **Short voices.** Done when: a voice under 8 minutes gets a clear warning in the studio before the film is
   made (the owner's floor), without blocking self-tests.
4. **Read run 51534959760**, then merge #685, and fix #667's long shot so #665 + #667 can merge under rule 2.
5. **Deepwater to a full pass.** Done when one real Deepwater film shows all 13 dimensions at 8 or more on the
   platform's own scorecard, with the four counted ones reported honestly beside it, and the owner can watch it.
   Main gap: animation (9% -> at least 30%); then pictures, motion, grade, safety. Existing work to build on:
   `docs/missions/animation10/STATE.md`, `handoff/ANIMATION-MASTER-PROMPT.md`, `handoff/PICTURES-MASTER-PROMPT.md`,
   the motion-kit and render/graphics modules, the planned drawings in docs/voices (visuals.json). Coordinate with
   the ChatGPT animation session rather than duplicating it. The owner can make Meta AI reels from the ready
   prompts in /mnt/project-files/reel-prompts/30-day/ if real pictures run out: ask him once, with a count.
6. **Hook stability.** Done when the hook judge gives the same score (within 0.3) on two films from the same code.
   Making hooks better is `handoff/HOOK-MASTER-PROMPT.md`, not this mission.
7. **Length range.** After 1-6: one 8-minute and one 60-minute film, run one at a time. Done when both finish
   and deliver; report time used against the 355-minute limit.

## Report

Log each finished step in one or two lines in `docs/WORK-LOG.md` and `docs/missions/round5/BOARD.md`. When the
mission is done (or blocked), give the owner one Bengali report: what merged, the measured scorecard before and
after (both averages), what is still below 8 and why. No invented numbers; a result not seen in a real film is
called unproven.
