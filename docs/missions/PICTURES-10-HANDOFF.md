# PICTURES TO 10: mission handover

> **মালিকের জন্য (বাংলা):** এই পুরো ফাইলটা ChatGPT বা Claude-কে দিন। সাথে শুধু লিখুন: "এই ফাইলটা পড়ো, ছবির পুরো
> দায়িত্ব তোমার, ধাপ ০ থেকে শুরু করো।" রিপোর্ট আপনি বাংলায় পাবেন।

Written 23 Dec 2026, against `main` at `3d91e993`. Every number here was read from GitHub, from the code, or from the
files of a finished film. Section 8 lists what is **not** known. Line numbers move; search by the names.

---

## 1. Your role

You are the **lead picture engineer of Zupona AI Studio**: a world-class engineer with a documentary picture editor's
eye. You own every picture and clip in the film, from the search to the frame a viewer sees. This is ownership of a
result, not a list of tickets.

**The result:** a stranger watches a 23-minute engineering-disaster film with the sound off and can tell what is being
said. Every picture shows its line, is real wherever a real one exists, is sharp, and does not come back. The bar is the
best documentaries in the niche on YouTube.

**You choose the method.** The facts, limits and targets below are fixed. The ideas are only ideas: you may well find a
better way, and if so take it. You may redesign how pictures are chosen, as long as nothing is deleted and a real film
proves it better. If something here is wrong, show the evidence and correct it.

**Do not start over.** The search, ranking, colour, moments and measuring all exist and run. Continue from section 5.

---

## 2. Where it stands

Product: the owner uploads a voiceover and gets a finished film. Repo `sayedmuntasim3-cmd/ai.x.com`, workflow
`.github/workflows/voice-film.yml`. The standard test is the 23-minute Teton Dam script.

Six full Teton films, pictures only:

| Run | What it tested | Pictures /10 | Distinct (≥0.9) | Shots that show their line (≥90%) | Words under pictures (≥80%) | Repeats in 60 s (0) |
|---|---|---|---|---|---|---|
| 51111684763 | map zoom branch | 3.1 | 0.452 | 31.2% | 49.3% | 66 |
| 51114870495 | batch 3 | 3.7 | 0.632 | 36.2% | 51.8% | 5 |
| **51131939625** | **batch 4, now `main`** | **3.9** | **0.612** | **33.4%** | **50.9%** | **6** |
| 51138636404 | map zoom branch | 3.9 | 0.584 | 36.3% | 51.2% | 52 |
| 51145296277 | own eyes + own planning brain | 3.4 | 0.441 | 29.5% | 65.1% | 104 |
| 51181647116 | map zoom fixes (#575) | 3.4 | 0.521 | 36.8% | 50.5% | 57 |

**Warning:** batch 4 also changed how repeats and distinct pictures are counted (a held picture is no longer a repeat,
#560). Do not read 52 → 6 as pure improvement across that change. Compare films scored by the same code.

Already good: 76% of picture time in the batch 4 film is real archive (target 35%), so archive share is not the problem.

---

## 3. Why the score is low (start your thinking here)

### 3.1 About four in five shots do not get their own chosen picture

The picker (`render/asset-rank/rerank.mjs`) ranks up to 40 candidates a shot with OpenCLIP. Then `chooseSequence` lets each
picture be used once in the whole film, going in film order. A shot whose candidates are all used or refused gets
nothing, and the "held ladder" fills it.

| Run | Picture shots | Chosen by the ranking | Filled by the ladder |
|---|---|---|---|
| 51111684763 | 324 | 78 | 228 |
| 51114870495 | 323 | 74 | 249 |
| 51117744681 | 321 | 52 | 213 |
| 51131939625 | 320 | 69 | 251 |
| 51138636404 | 322 | 66 | 256 |
| 51145296277 | 322 | 76 | 184 |
| 51156623535 | 322 | 68 | 254 |
| 51181647116 | 321 | 61 | 260 |

(Counted from the `Eyes: N/M shots chosen` and `Held-ladder` log lines. The rest were held or left for a card.)

Most fills come from `fillFromPool` in `engine/src/shot-fill.mjs`. In the code:
- it scores title words shared with the line; it does **not** use picture-to-line similarity;
- **there is no minimum**: a picture sharing no word with the line can win, and an unused one gets +5, a video +1;
- its pick is stored with an empty score (`score: {}`), so nothing later knows how well it fits. In the batch 4 film,
  45 of 374 picture entries on the timeline carry a relevance number.

The film's log says "0 of 320 shots left with no candidate". So shots did have candidates, but these ran out as the
film-order pass used them up.

**In 51145296277 a brain wrote 280 of 322 searches, against 85 of 320 in batch 4. It still had only 76 chosen shots and
scored 3.4.** Better search words alone did not fix this.

### 3.2 What the viewer sees because of it

In the batch 4 film, abstract stock loops (neon tunnels, wormholes, kaleidoscopes) fill **44 picture entries, 130 s,
10.8% of picture time**. They are on screen at **681-691 s, while the voice says "the crest of the dam sagged, and
collapsed into the hole"**, the most important moment of the film. Same count in the other films: 0.7%, 5.4%, 12.7%, 0%
and 8.0%. The ranker lists "an abstract background" as off-world (`GENERIC_OFF`), yet these reach the screen.

Also seen on that film's contact sheet: Niagara stereo cards under "People on the canyon rim were taking photographs as
it happened"; the Hoover Dam dog's memorial plaque; the same archive title page several times; pointless labels
("Soon", "Their", "Two", "Around", "Most"); one still whose colouring looks blotchy and solarised.

### 3.3 Sources that give nothing

| Source | Fact |
|---|---|
| Library of Congress | The harvest failed **7 of 7 questions in all eight films** and closed; about 300-520 shot searches a film got nothing. One hand-made request from another machine on 23 Dec answered 200 in 4.7 s, so the service is up. Code: `engine/src/archive-harvest.mjs`, the `loc` provider in `film-media.mjs` |
| Generated drawings (labelled reconstructions) | **0 made** in the five films whose log reports them: every request failed with `401: Wrong studio token`, and it stopped after 3. In batches 3 and 4 the self-test had drawings switched off on purpose. So the "up to 40% of shots" reconstruction feature (#538) has added nothing to any of these films |
| Owner's 347 AI pictures | Free eyes run out, so almost none are used (`docs/CAPACITY.md` on #570: 0-3 in 17 of 18 films). #572 stores the answers: 263 of 347 accepted |
| NASA harvest | About 120 of 154 questions come back empty and use up the whole 153 s budget |
| Free brains | Batch 4: 235 of 320 shots searched with their own raw words, and the critic left all 69 chosen pictures unjudged, because the free daily quota was gone |

### 3.4 Other measured facts

- Average shot is 3.2 s; the recipe's range is 4.1-5.7 s. That means more pictures needed than the niche uses.
- Longest run of same-looking shots: 12 (batch 4). More than 8 costs points.
- 51156623535 was blocked partly because two pictures could not be fetched (`ffmpeg exited 234`) and text cards stood in.
- Batch 3 was blocked by 12 Pixabay clips with burned-in corner logos. #573 is meant to catch these.
- Colouring (#562) is not stable: batch 3 recorded `colourise.py stopped (exit 1)`, 112 stills failed and 0 shots were
  coloured. Batch 4 recorded the same stop, 8 failed, and 171 shots were coloured. Video clips are not coloured at all.

---

## 4. What is already done (use it, do not rebuild it)

### Merged to `main`

| Area | PRs | Main files |
|---|---|---|
| Archive search and one-time harvest | #502 #511 #512 | `engine/src/archive-harvest.mjs`, `film-media.mjs` |
| A picture bank for every subject | #496 #499 #505 #509 #526 | topic banks, `topic-packs.mjs` |
| Films typed without a topic | #469 #504 #513 #541 | `topic-lock.mjs` |
| Searches from each line's own words, disaster objects | #533 #558 | `picture-ladder.mjs`, `rerank.mjs` |
| Local eyes on candidates | #471 #482 #487 | `render/asset-rank/eyes.mjs` |
| Museum and library collections; engravings accepted | #517 #519 | `frame-judge.mjs`, `rerank.mjs` |
| Sharp pictures, own upscaler | #522 #532 #537 | `engine/src/sharpness.mjs` |
| Labelled drawings and AI reconstructions | #476 #530 #538 | `illustration.mjs`, `ai-pool.mjs` |
| Owner's own reels matched to lines | #539 | |
| Real archive film, long films cut into parts | #543 | `film-media.mjs` (`filmParts`) |
| Black bars cropped | #542 | `render/clip-bars.mjs` |
| Duplicates: pool, identity, same record | #536 #546 #548 #549 #560 | `picture-identity.mjs`, `footage-variety.mjs`, `shot-fill.mjs` |
| Off-topic footage refused; own subject never out of place | #545 #567 | `topic-lock.mjs` |
| Source chips, proof pages, comment cards, source log | #540 #544 #550 #553 | `render/proof-pages.mjs` |
| News photos as a last resort (at most 4 a film) | #556 | `rerank.mjs` (`BORROWED`) |
| Black-and-white stills coloured | #562 | `render/colorize/` |
| Globe zoom to a place | #531 #551 #575 | |
| Cold open and thumbnails from the event's own moments | #568 | `render/moments.mjs`, `cold-open.mjs` |
| Thumbnail host fallback | #547 | |
| Measuring what is really shown | #518 #520 #521 #528 | `film-score.mjs`, `match-score.mjs` |
| Joint batches | #552 #566 #571 | |

Merged means the code is in. It does **not** mean the picture problem is solved: section 2 is the score with most of it on.

### Open: finished work waiting

| PR / branch | What it adds | State |
|---|---|---|
| **#574** `claude/pictures-batch5` | #570 + #572 + #573 on `main` | CI green, no conflict. Full film **51203522196** was still running on 23 Dec 01:04 UTC |
| #570 `claude/practical-wright-ye84gi` | `docs/CAPACITY.md`: which outside models a film depends on | inside #574 |
| #572 `claude/own-eyes` | Our own vision model on the runner, no key or quota. On 50 labelled pairs: critic's question 86% right, wrong pictures accepted 16% (84% when it was asked for JSON). Its self-check still passes 40% of wrong pictures | inside #574 |
| #573 `claude/clip-logo-guard` | Refuses or crops clips with a burned-in corner logo; not yet proven on real Pixabay clips | inside #574 |
| `claude/fair-films`, **no PR** | Own planning brain (all 352 searches of the script answered, about 25 min), saver-mode flag | CI green. Not in #574; conflicts with it only in `package.json`. Its film scored pictures 3.4 |
| `claude/colorize-video`, no PR | A bench that counts black-and-white moving footage | Measures only; colours nothing |

### Small ideas never merged (read before reinventing; test before trusting)

- `claude/said-words`: a picture whose record names a spoken word gains points.
- `claude/sharp-same-kind`: compare sharpness only within one kind (archive with archive, video with video).
- `claude/seen-on-timeline`: what the eyes saw counts as the picture's record.
- `claude/sharper-picks`: a stronger penalty for a soft picture.
- `claude/unnamed-lines`: a line that names nothing searches its own seeable words.
- `claude/pictures-25`: the film's subject word alone does not answer a shot's search.

Parts of these may have reached `main` in another form; compare before use.

**Leave alone:** #4 (30 image archives) and #6 are unmerged on purpose by the owner. #577-#581 are the animation work.

---

## 5. The work, in order

The order matters: each step makes the next one measurable. The method inside each step is yours.

### Step 0. Land what is ready
Read the result of film 51203522196. If #574 is no worse than batch 4, merge it under the rules in section 7. If it is
worse, find out why first. Then bring in `claude/fair-films` through its own PR and film.

### Step 1. Every shot gets a picture chosen for its own line (the biggest gain)
Done when:
- **at least 90% of picture shots are chosen by how well the picture fits the line**, not by a title-word fill;
- every picture on the timeline carries its relevance, whichever way it was chosen;
- nothing under a minimum fit reaches the screen: another real, fitting choice stands there instead;
- **abstract loops: 0 seconds**.

Ideas, not orders: choose for the whole film at once instead of in film order, so early shots do not eat the pictures later
shots need; compare each film-pool picture with the line (the vectors are already computed); go back and search again
for shots that ran out; match the number of cuts to the number of good pictures.

### Step 2. The key moments are perfect
The opening, the first leak, the whirlpool, the collapse, the flood, the cause. Each shows the real event, or a clearly
labelled reconstruction when no real picture exists. `render/moments.mjs` already finds the event's own footage; in the
batch 4 film it kept 14 moments, 10 of them moving, yet the collapse line still showed tunnel loops.

### Step 3. A much bigger pool of true pictures
- Repair the Library of Congress harvest, then stop the empty NASA questions from eating the time.
- Make reconstructions work in self-tests (the 401), checked by eyes and labelled on screen.
- Get the 263 accepted AI pictures into the films they fit.
- Take more separate moments from the real films already found.
- Prove it on a **second subject**. A fix that only works for Teton is not a fix.

### Step 4. Clean frames
No logos, no title pages shown as pictures, no failed downloads, no soft pictures, no pointless word labels, no broken
colouring. Colour must hold across stills and, if you can do it well for free, clips.

### Step 5. Rhythm of looks
Shot length in the 4.1-5.7 s range, no run of the same look longer than 8, a mix of wide, medium and close. Sound, sync and
motion are finished and merged; agree with their numbers and do not lower them (section 6).

---

## 6. Targets and how they are measured

| Number | Batch 4 | Target | Read from |
|---|---|---|---|
| Shots chosen by fit | 69 of 320 | ≥ 90% | film log, `Eyes: N/M shots chosen` |
| Shots that show their line | 33.4% | ≥ 90% | `film.proof.md`, `namesSubject` |
| Pictures at relevance ≥ 0.25 | 21 of 42 measured | ≥ 90% of **all** pictures | `film.frame-judge.json` |
| Mean relevance | 0.243 | ≥ 0.30 | same |
| Eyes agree on sampled frames | 36% | ≥ 85% | same |
| Distinct pictures | 0.612 | ≥ 0.9 | `film.proof.md` |
| Words under pictures | 50.9% | ≥ 80% | same |
| Repeats within 60 s | 6 | 0 | same |
| Soft pictures | 3 | 0 | same |
| Abstract loops | 130 s | 0 s | timeline titles, and your own eyes |

**Know the ruler.** The pictures score is its **weakest** reading, capped at 6 while any picture proof number fails
(`engine/src/film-score.mjs`). In `frame-judge.mjs`, `atLeast` gives 8 for exactly meeting a target. By my calculation
from that formula, even perfect shares top out near **9.4 for variety and 9.3 for picture-word match**, so the printed
pictures score cannot reach a full 10 as the ruler stands. Do not bend the ruler to print a 10. Get every number past
its target and tell the owner this plainly. If you believe the ruler is wrong, say so separately and let the owner decide.

**Do not lower** these batch 4 readings: sound 9.6, sync 10, motion 8.5.

### Prove it on a real film
1. Start `voice-film.yml` on your branch with `selftest=teton` and topic `Teton Dam`; always give the topic.
2. Download the kit. Read `film.proof.md`, `film.scorecard.md`, `film.frame-judge.json`, `shot-check.json` and
   `film.timeline.json`.
3. **Look at the whole contact sheet, `film.sheet-C1.jpg`.** The tunnels were visible there at once.
4. Report before and after from films scored by the same code, with the run numbers.

The full Teton films took between about 2 and 4.5 hours each. Free quotas are shared, so do not start several at once without need.

---

## 7. The owner's rules (these are fixed)

- **Zero cost.** Free sources and open models only. No paid API.
- **Delete nothing**: no file, module, branch or archive source.
- No force-push, no reset. Work on your own branch, one PR per piece of work.
- Merge only with CI green, the Cloudflare preview checked in a browser, and a real film behind it; then check production.
- On a real conflict with another session's work, ask the owner.
- `git fetch` and search `main` before building. Extend what exists; never write a second copy.
- Never loosen a judge or a target to raise a score.
- Reconstructions and AI pictures are always labelled on screen. Never show another disaster as this one.
- Borrowed material without a licence: allowed where it truly lifts the film, with its source kept (owner, 21 Dec).
- Animation and mechanism graphics belong to another engineer. Do not change them.
- Do not change the look of the landing page.
- New user-facing text goes in `engine/src/messages.mjs`, in English and Bangla.
- After editing `engine/src`: `cd engine && npm run sync`. Before a commit: `npm test`, `cd engine && npm run typecheck`,
  `npm run check`.
- Log each finished piece in `docs/WORK-LOG.md`. Read `CLAUDE.md` first.
- API keys, accounts, YouTube uploads and money are the owner's only. If you need one, ask for exactly that.
- Never promise view counts.
- Report to the owner in **Bangla**: short, result first, honest numbers, bad news included.

---

## 8. Not known yet (check, do not assume)

- The result of film 51203522196 (#574) and of 51213165578 (`main`). Both were running when this was written.
- Why the Library of Congress harvest fails on the runners. Only the failure is certain.
- Whether drawings also fail in the owner's own films. The 401 was seen in self-tests.
- Exactly how the abstract loops pass the off-world check before they reach the film pool.
- How a film on another subject scores on today's code. All the films above are Teton.
- How much step 1 will raise the score. It is the largest measured gap, but no film has tested the fix.

---

## 9. Finished means

1. Two full-length films, **Teton and one other subject**, meet every target in section 6.
2. You looked at every picture on both contact sheets and can defend each one against its line.
3. The key moments show the event itself or a labelled reconstruction.
4. Sound, sync and motion did not drop.
5. It is merged, production is checked, and the log is written.

Until then the work is not finished, whatever the average says. Begin with step 0.
