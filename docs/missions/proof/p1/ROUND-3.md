# P1 round 3 — the outside review's eight rules, enforced in code

Date: 2 Dec 2026 · Branch `freebuff/p1-proof-loop` · Base: `main` @ `25fdee5` (PR #156).

Round 1 fixed the writer (the owner's words are never rewritten) and recorded the voice. Round 2 repaired the
shot type that stopped a daily film, and planned the first film in this VM (223 shots, 0 findings). Round 3
takes the outside engineer's review of the B2 motion reel (6.8/10) and turns every point into a number the
film path enforces and the critic checks. Nothing here lowers a threshold.

## 1. The rules, as code

New module **`render/film-laws.mjs`** (pure, no imports but the brand palette). It reads a film's own timeline —
the same object `render/critic.mjs` judges — and returns findings with the number that failed.
`render/critic.mjs` calls it and adds each finding with its English and Bengali sentence
(`engine/src/messages.mjs`, 14 new keys). A law that fails is a `block` on the release gate.

| § | Rule | Where it is enforced | Test |
|---|---|---|---|
| 1 | No still on screen longer than 5 s, even with a zoom | `shot-plan.mjs` cuts every shot before 5 s (`SHOT_MAX`); `filmLaws` stillHold | `shot-plan.test.mjs` "the outside review's 5 s law"; `film-laws.test.mjs` |
| 2 | The same design template never twice in a row; ≤ 3 in 5 minutes; no stretch of dark cards | planner drops a repeated template next to the last one; `templateVariety` (back / crowded / darkRun) | same two files |
| 3 | ≤ 7 words a card; every on-screen word ≥ 4.5 % of the height; contrast ≥ 4.5:1 | `PRIMARY_EM` (read from the templates' CSS), `cardReadability`, `contrastRatio`; the `quote` template's long form raised 4.2 → 4.6 em and its compact form 3.6/4.4 → 4.6; the diagram's label 4 → 5 units | `film-laws.test.mjs` |
| 4 | The subject fills ≥ 40 % of the frame | `picture-taste.mjs` already blocks under 85 %; the law re-states the floor as ≥ 40 % and takes the measured fills | `film-laws.test.mjs` |
| 5 | A route map shows start, end, route and one plain label each | `mapLabels` (a map with a destination needs a label at each end) | `film-laws.test.mjs` |
| 6 | A reconstruction is labelled; no still claims "real footage" | `honesty` (`RECONSTRUCTION_LABEL`, `REAL_MOTION_CLAIM`) | `film-laws.test.mjs` |
| 7 | Real motion from the US federal archives for Deepwater | **not done** — needs the owner's YouTube key on the bank workflow (see §5) | — |
| 8 | Moving picture in the first second, hook by 13 s, stake by 33 s, no title card before the hook | `opening` (hook and stake read from the narration's own times) | `film-laws.test.mjs` |

## 2. Measured on the real reel the review scored

`docs/missions/proof/motion/reel.json` is the B2 reel's own report (10 scenes, 60 s, 1920×1080), read as
shots by `fromReportScenes` and judged by the new laws:

```
$ node -e "… filmLaws(fromReportScenes(reel.json.scenes)) …"
[["stillHold","block",{"count":3,"worst":7,
  "shots":"M02 6.5 s, M06 6.5 s, M08 7 s"}],
 ["mapLabels","block",{"count":1,"id":"M05"}]]
```

- **§1 the held still is real**: the review's first point ("one still held too long") is measured at three
  beats — the living photo 6.5 s (0:04.5–0:11), the counter 6.5 s (0:27–0:33.5) and the quote 7 s
  (0:43–0:50). All three are over the 5 s law; the reel predates it.
- **§5 the route carries no names in its own report**: the route scene (M05) declares no label for either end.
  The plan is the input the renderer gets, so this is a real gap in the reel's data, not only in its drawing.
- **§2 the templates do vary**: map (fly-in) → route (track) → counter → timeline are four different
  templates, and a card laid over a photograph is a picture with a title on it, not a dark card. What the B2
  log called the "dark plain 16–43 s stretch" is therefore not "one template twice": it is four full-frame
  designs with no real picture between them. The new law blocks three full-frame cards in a row
  (`cardRun`), and the reel sits exactly at the cap of two (map, route) — it is the *counter* and the
  *timeline* (a card and a card over a dark ground) that fill that stretch, and the empty/low-detail measure
  in `render/visual-audit.mjs` is what caught it. **Stated as a gap, not closed.**
- **§8 the opening**: the reel opens on a chapter title over a rocket picture, so the first second does carry
  a moving picture. With no narration, the hook and stake laws cannot be judged on a reel.

## 3. What changed in the film path (not only in a report)

1. **`engine/src/shot-plan.mjs`** — `SHOT_MAX = 5`: the cut formula now also divides by 5 s, so no planned
   shot is longer than the law allows (the genre's own `rhythm.max` may be 7–8 s). No film has to be sent
   back for a held still, because one is never planned.
2. **`engine/src/shot-plan.mjs`** — the same design template is never planned next to itself (dropped, and the
   45 s gap fill finds another line for the space).
3. **`render/graphics/templates.mjs`** — the quote card's long form now sets 4.6 em (was 4.2), its compact
   form 4.6 em (was 3.6/4.4), the diagram's label 5 units (was 4): the phone floor is 4.5 % of the height.
4. **`render/critic.mjs`** — every law is a finding on the real timeline, with `msg()` in en + bn.
5. **`public/studio/engine/`** — synced (`npm run sync`, 91 modules).

## 4. Checks run here

```
$ node --test render/film-laws.test.mjs                    9 pass, 0 fail
$ (cd engine && node --test test/shot-plan.test.mjs)     14 pass, 0 fail
$ node --test render/critic.test.mjs render/motion-reel.test.mjs render/graphics/graphics.test.mjs
                                                          47 pass, 0 fail
$ (cd engine && npm test)                                642 pass, 0 fail
$ (cd engine && npm run typecheck)                       pass
$ npm run check  (wrangler dry-run)                      pass
```

One engine run before the message fix failed on `test/film-media.test.mjs` (a 5 s timeout against the
Library of Congress / Met / Smithsonian, which this VM reaches only intermittently); on the full re-run after
the fix the whole suite passes, 642 of 642.

## 5. What this round does NOT claim, and what still blocks

1. **No Deepwater film exists, again.** This VM has no `gh`, no GitHub token, no studio key and no Cloudflare
   token (`ROUND-1.md` §1), so no workflow can be dispatched and the Worker cannot be redeployed. Every
   *film* number the task asks for (critic verdict, `summary.vision`, relevance %, black/empty, LRA, cue %,
   stage minutes, V8 coverage, D1 judge score and its 5 gaps) is still missing, and none is invented.
   What is proven is the law on a real 60 s master (the reel) and the laws on the planner (unit tests).
2. **§3 is only half closed.** The law reads the *planned* card's words and the *template's* declared size.
   Secondary micro-type (document dateline 2 em, quote byline 2.3 em, template kickers 2.4 em, diagram
   captions 2.4 em) is still below 4.5 % of the height. Raising it to 4.5 em would break those layouts, so it
   is listed in `GAPS.md` §6 as an open item for the Boss's decision (shorter lines, or bigger secondary
   type), not silently passed.
3. **§7 (archive motion) is not done.** It is a data change in the bank plus one `bank-build.yml` run, which
   needs the owner's YouTube key on that workflow. In Bangla for the owner: *এই ধাপে আমার হাতে চাবি নেই,
   তাই সরকারি আর্কাইভ (CSB, USCG, NOAA, DVIDS) থেকে ভিডিও ব্যাংকে যোগ করা যায়নি — চাবিটা Action-এ দিলে
   করব।*
4. **The reel is not re-rendered.** `reel.mp4` is the fixed B2 artifact; the laws name its three held beats.
   Re-cutting it under the 5 s law is a render job (needs Chromium + ffmpeg here) and is listed, not claimed.
5. **PR:** not opened from this VM (no `gh`, no signed-in browser). Push is on
   `freebuff/p1-proof-loop`; the PR is one tap from the compare link, and the preview/merge checks belong to
   that step.
6. **Still no narration music/score measurement for the film**: round 2's mix could not be rendered here, so
   LRA and the cue coverage of the Deepwater mix remain unmeasured.

## 6. Next round

1. Run one Deepwater film (owner's tap, `FINAL.md` §3), pull the report, and fill ROUND-4 with the film's own
   numbers against the laws — the three still holds of the reel are what the planner now prevents, and that
   claim needs a film to be seen, not planned.
2. Take the biggest blocker the film's critic names, fix it, make the film again.
3. Decide with the Boss on the secondary micro-type (§5.2) before raising it.
