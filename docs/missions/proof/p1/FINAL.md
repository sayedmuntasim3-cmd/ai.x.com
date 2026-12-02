# P1 FINAL — what the Boss has on Thursday, 3 Dec 2026

Status: **everything that can be built and measured before a film is built and measured; the film itself is
one tap away on the owner's phone.** Round 4 (`ROUND-4.md`) verified the YouTube Data API key, added 15
Deepwater/offshore films to the watcher's list, lifted the document's dateline and the quote's byline to the
phone floor, and closed ADD-ON §7: 55 federal-archive films inventoried and 4 real 1280×720 NASA clips cut
into the topic bank. **Still no film:** every film number below stays missing on purpose. No mp4 and no contact sheet exist yet, and nothing in this document pretends they do. Round 3 added
the outside review's eight laws to the film path (`ROUND-3.md`): the critic now blocks a still held past 5 s,
a repeated design template, a card too long or too small for a phone, a route with no names, and a title card
before the hook — proven on the real B2 reel and on the planner's tests, not yet on a Deepwater film.

## 1. The narration (finished here, 1 Dec 2026)

| | |
|---|---|
| File | [deepwater-narration.mp3](deepwater-narration.mp3) — 14.8 MB, mono 44.1 kHz, 128 kbps |
| Report | [deepwater-narration.report.json](deepwater-narration.report.json) |
| Words | 2,391 — the owner's script, read exactly as written, nothing added |
| Length | **16 min 08 s** (968.08 s) |
| Pace | 148 words a minute (winners 140–147; the script's plan was 142, so the read is 4 % quicker) |
| Paragraphs | 10 of 10 recorded, **0 failed**, 15.3 min to render on this 2-CPU VM with 2 voice workers |
| Loudness | **−16.5 LUFS** integrated, true peak **−1.2 dBFS**, LRA 1.7 LU (A4's two-pass linear master, as designed) |
| Names | Macondo, Halliburton, Schlumberger, Transocean, BOEMRE, BSEE, Damon Bankston carry the film's own pronunciation list |
| Cost | nothing: Kokoro-82M (Apache-2.0) on a CPU, no API key, no brain call |

**Read this before the mix:** the voice alone is a −16.5 LUFS wall with an LRA of 1.7 LU. The critic blocks a
film below 2 LU and warns below 3.5 LU (`render/critic.mjs` `STANDARD.lraBlock/lraMin`). The dynamics must
come from the score and the sound cues — they cannot come from the voice, which is mastered flat on purpose.
That is the first thing to check on the finished film's `ebur128` reading.

## 2. What is proven, and how

| Claim | Evidence |
|---|---|
| The owner's words are never rewritten | `render/daily-script.mjs` `writtenFilm()`; `node render/daily-script.mjs --topic deepwater-horizon` wrote 2,391 words in 10 parts with **0 brain calls** |
| That path cannot half-do it | `render/daily-script.test.mjs`: a written film with an empty chapter, or under 400 words, is refused with its reason |
| The narration is real, not a mock | the mp3 above, measured with `ffprobe` and ffmpeg `ebur128` |
| Nothing else was measured | no film run, see §5 |

## 3. The one thing the owner must do (Bangla — phone, ২ মিনিট)

১. ফোনে **ai-x-com.sayedmuntasim3.workers.dev** খুলুন।
২. উপরের **Voiceover** ট্যাবটা বাছুন (Idea নয়)।
৩. **Choose file** চেপে এই ফাইলটা বাছুন: `deepwater-narration.mp3`
   (GitHub-এ `docs/missions/proof/p1/` ফোল্ডারে আছে; ফোনে নামিয়ে নিলেই হবে)। ফাইলের সাইজ ১৫ মেগাবাইট।
৪. নিচের **"What is it about?"** ঘরে লিখুন: `Deepwater Horizon, 2010`
৫. **Create documentary** চাপুন। ফিল্ম নিজে থেকেই তৈরি হবে — পিকচার, ভয়েস, মিউজিক, ক্রিটিক, সব।
   ২০–৪০ মিনিট লাগতে পারে। শেষ হলে ফিল্মটা "My films"-এ থাকবে।
৬. ফিল্ম শেষ হলে **লিংকটা আমাকে পাঠান** — আমি ফ্রেম ধরে ধরে দেখে ROUND-2 লিখব।

কেন এই পথ: আপনার লেখা স্ক্রিপ্টের ভয়েসটাই আপলোড হচ্ছে, তাই ফিল্মে ঠিক আপনার কথাগুলোই থাকবে।
`daily-film.yml` দিয়ে করা যায় না, কারণ Worker কখনো হাতে লেখা ফিল্মটা ডাকে না (কারণ `GAPS.md` §4-এ)।

## 4. If the owner wants the workflow instead

`daily-film.yml` can narrate the written film but cannot be pointed at it: its `start` job asks
`POST /api/voice/daily`, which always returns the next **daily** topic, and `WRITTEN_FILMS` is deliberately
outside that queue. Pointing it at the first film is a Worker change plus `npx wrangler deploy` — listed as
the next code task in `GAPS.md` §5, not done here because a half-deployed start path is worse than none.

## 5. What is still blocking, honestly

1. **No film run.** This sandbox has no `gh`, no GitHub token and no studio key, so a run cannot be dispatched
   (checked, `ROUND-1.md` §1). The platform's own daily film does run — 46578204407 panama-canal, 1 Dec,
   success — it just cannot be aimed at this film.
2. **Therefore no:** critic findings, `summary.vision` (scored X of Y), relevance %, black/empty count, LRA of
   the film, cue %, minutes per stage, V8 coverage, D1 judge score, 5 gaps, contact sheet, mp4 link.
   Every one of them is a round-2 input and none of them is invented here.
3. **PR:** the branch is pushed and its CI is green, but it is **not merged** — there is no `gh` here to open
   the PR, and merging without the preview check the rules require would be a merge on trust. Open it with one
   tap and it can go in:
   https://github.com/sayedmuntasim3-cmd/ai.x.com/pull/new/freebuff/2e64957d9bd2c99fbbd911e7
   - `npm test`: engine 640 pass / root 438 pass, 0 fail; `cd engine && npm run typecheck` pass;
     `npm run check` (wrangler dry-run) pass.
   - CI "Engine checks" on this branch: **success** —
     https://github.com/sayedmuntasim3-cmd/ai.x.com/actions/runs/46615800319
   - Not done: the Cloudflare preview 200 on `/`, `/studio/`, `/api/health` (that check belongs to the merge
     step and needs the deployed preview for this branch).

Everything else the round asked for that could be done without a film is done: the measured comparison with the
best (`GAPS.md`), the biggest blocker found and fixed with tests, and the voice of the film, measured.
