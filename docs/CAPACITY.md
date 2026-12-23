# Capacity: which outside models a film depends on, and what it loses without them

Written 22 Dec 2026 (task "own-model capacity", milestone 1). Every number below is read from the job logs of real
runs by `local/capacity-report.mjs`; anything else is marked **estimate** or **opinion**.

## The short answer

1. **No film gets full strength today, alone or not.** All 18 finished films checked (19-21 Dec) had at least one stage
   that got no answer from its model. So "run fewer tests" cannot fix quality by itself.
2. **The 21 Dec drop was not mainly the quota.** Seven Teton tests did overlap, but three scored 23, 23.8 and 28% and
   the other four 41.5, 46.1, 46.9 and 49.1%. In the three low ones the director brain answered every batch (3 of 3); in
   the four better ones it answered 0, 0, 0 and 2 of 3. What the three share, and the four do not have, is commit
   `0bb2b417` (now on main through #552). See "The 21 Dec drop".
3. **Archive searches are a capacity limit too.** Among the 14 Teton films without that commit, the more Wikimedia
   searches were skipped, the lower the picture match: rank correlation -0.84. This is a correlation across different
   branches, not a proof.

## Stage by stage

| Stage (file) | Model it asks | When the free day is gone | What the film loses (evidence) |
|---|---|---|---|
| Director beats, V3 (`engine/src/shot-plan.mjs`) | Groq, then Gemini | the words of the scene are used | 0 of 3 batches in 9 of 18 films |
| Scene pictures, V4 (`engine/src/voice-visuals.mjs`) | same | the scene's own words | no brain in 12 of 18 films |
| Edit Director, V5 (`directEdit`) | same | code cues only, "0 transitions" | silent in 14 of 18 films; it runs last, after the day is spent |
| Plan audit, viewer panel, V6-V8 | same | code checks only | silent in 14 of 18 films |
| Searches for each shot (`rerank.mjs` `writeQueries`) | same | the shot's own words | 50578359205: 161 of 310 by a brain; 50668592374: 0 of 318 |
| Choosing by titles (`chooseByWords`) | same | shots stay unjudged | 36-114 silent batches in every Teton film |
| Local eyes on candidates (`render/asset-rank/eyes.mjs`) | **our own** SmolVLM on the runner | no quota, but a fixed 25-minute budget | 134-274 looks left unread in 10 of 18 films |
| Second look, final look at the cut (`rerank.mjs`) | Groq, Gemini, others | OpenCLIP's order stands | stops after 0-4 looks when the day is gone |
| The owner's 347 AI pictures (`local/voice-film.mjs`, `ai-pool.mjs`) | Groq only | another topic's pictures are not used | 0-3 of 347 used in 17 of 18 films, 12 in one |
| Self-check of the finished film (`render/shot-check.mjs`) | Groq, then the pool | shots stay unread | 10-18 of about 18 unread in 9 of 18 films |
| Reference judge (`render/film-judge.mjs`) | Gemini watches the film | frame judge in code scores instead | scorecard still complete (13 of 13) |
| Speech to text, narrator voice, picture ranking, captions | **our own** faster-whisper, Kokoro, OpenCLIP | never gone | nothing |

GitHub Models answers "OK" instead of a reply, and OpenRouter and Mistral list no model our name filter calls a vision
model, so in every self-test the six-provider "pool" of eyes was really Groq and Gemini (an owner's film also has the
Worker's Workers AI eyes, at most 90 looks).

## The runs

| Run | Match % | Pictures | Average | Brain: director | Brain: edit | Searches by brain / by words | Local eyes read / unread | Wikimedia asked / skipped | Search cache | Owner AI pictures used | Final check read / unread |
|---|---|---|---|---|---|---|---|---|---|---|---|
| 50524753032 | 51.4 | 3.3 | 7.5 | 0/3 | 0 | 55 / 264 | 120 / 0 | 390 / 0 | restored | 0 of 347 | 2 / 17 |
| 50536700611 | 48.9 | 4.5 | 7.8 | 2/3 | 0 | 37 / 282 | 73 / 25 | 674 / 0 | restored | 0 of 347 | 2 / 17 |
| 50556828702 | 55.8 | 4.8 | 7.1 | 2/2 | 1 | 58 / 96 | 91 / 62 | 233 / 69 | restored | 3 of 347 | 3 / 13 |
| 50578359205 | 59 | 3.1 | 6.7 | 3/3 | 1 | 161 / 149 | 88 / 66 | 624 / 0 | restored | 0 of 347 | 0 / 18 |
| 50648004699 | 43.1 | 3.2 | 7.4 | 3/3 | 0 | 58 / 253 | 67 / 0 | 193 / 295 | restored | 2 of 347 | 11 / 4 |
| 50652310380 | 48.9 | 3.2 | 7.7 | 0/3 | 0 | 52 / 267 | 124 / 195 | 521 / 45 | none | 2 of 347 | 2 / 17 |
| 50664901166 | 49.2 | 3.4 | 7.8 | 0/3 | 0 | 131 / 192 | 35 / 0 | 629 / 0 | restored | 0 of 347 | 18 / 0 |
| 50668592374 | 39.6 | 3.4 | 7.7 | 1/3 | 0 | 0 / 318 | 100 / 218 | 381 / 300 | none | 0 of 347 | 3 / 15 |
| 50668837745 | 46.9 | 4.2 | 7.8 | 0/3 | 0 | 91 / 227 | 168 / 150 | 594 / 40 | none | 2 of 347 | 18 / 0 |
| 50669752386 | 43.3 | 2.9 | 7.4 | 0/3 | 0 | 39 / 284 | 29 / 0 | 196 / 248 | restored | 1 of 347 | 17 / 0 |
| 50670119660 | 56.4 | 3.9 | 7.9 | 0/3 | 0 | 40 / 279 | 84 / 235 | 567 / 43 | none | 0 of 347 | 7 / 11 |
| 50845485678 | 23.8 | 2.8 | 7.3 | 3/3 | 2 | 205 / 114 | 24 / 0 | 280 / 221 | none | 12 of 347 | 4 / 15 |
| 50848013391 | 23 | 2.7 | 7.7 | 3/3 | 5 | 56 / 266 | 188 / 134 | 300 / 294 | none | 0 of 347 | 1 / 16 |
| 50848271300 | 28 | 3.3 | 7.5 | 3/3 | 0 | 0 / 318 | 76 / 242 | 459 / 64 | none | 0 of 347 | 17 / 0 |
| 50852836161 | 46.1 | 4.3 | 7.7 | 0/3 | 0 | 35 / 284 | 80 / 239 | 598 / 190 | none | 0 of 347 | 12 / 1 |
| 50853344445 | 41.5 | 3.4 | 7.8 | 2/3 | 0 | 40 / 278 | 120 / 274 | 232 / 354 | none | 0 of 347 | 17 / 0 |
| 50856029460 | 46.9 | 3.6 | 8 | 0/3 | 0 | 20 / 300 | 100 / 213 | 338 / 96 | none | 0 of 347 | 18 / 0 |
| 50856527170 | 49.1 | 3.9 | 7.9 | 0/3 | 0 | 19 / 299 | 180 / 138 | 485 / 126 | none | 0 of 347 | 17 / 0 |

"?" = the log does not say. "Final check" = `shot-check` on the finished film. 50556828702 is the owner's own film; the
rest are the 23-minute Teton self-test.

## The 21 Dec drop

Facts:
- Runs 50848013391 (23%), 50845485678 (23.8%) and 50848271300 (28%) contain `0bb2b417`. The four overlapping runs
  without it scored 41.5-49.1%. Run 50668837745, on the same branch one commit earlier (`1c80b58e`), scored 46.9%.
- `0bb2b417` removed the "second choice" step. In the 14 Teton films that still had it, it filled 50-87 shots a film
  with the shot's own best-ranked picture. Those shots now go to the film-pool step (`Held-ladder (b2)`).
- The film-pool step picks by words shared with the title and writes the pick with an empty score (`score: {}`), so the
  match test sees no OpenCLIP similarity for it and it can pass only by its title.

Estimate: 50-87 of about 319 shots is 16-27 points of match, the size of the drop. Part of it is therefore the
measurement and part the pictures: the separate judge of the finished film also gave these three 2.7-3.3 against
3.4-4.3 for the other four.

Not proven: no run has been made with only that commit changed. The step belongs to the pictures sessions, so it is
reported here and not changed. Opinion: OpenCLIP has already compared every picture with every line by then, so the
film-pool step could pick by that similarity and record it, at no extra model time.

## What parallel films really share

- **Groq and Gemini days**: one key for all films, so one film's use starves the next.
- **Search answers kept between runs**: all seven 21 Dec films and four on 20 Dec started with "Cache not found".
  Every run on every branch saves its own copy and GitHub keeps 10 GB in all. Likely cause (**estimate**; the cache list
  cannot be read from this session): the copies pushed main's out, and a branch can read only its own and main's.
- **Picture embeddings**: the cache key never changes (`asset-rank-v3`), and GitHub never overwrites a key, so nothing
  learned after its first save is kept ("Cache hit occurred on the primary key asset-rank-v3, not saving cache").
- **Not shared**: the runner's CPU. Each film has its own, so a model that runs there cannot be starved by other films.

## How to repeat this

    node local/capacity-report.mjs --runs 50848013391,50856527170

## Milestone 2: our own eyes answer first (22 Dec)

`scripts/own-models.sh` starts a small open vision model (Qwen3-VL-2B, Apache-2.0, llama.cpp server) on the film's own
runner. No key, no quota, one copy a film. Fetching and starting it took 6-7 s on GitHub, so it is not cached. If it
cannot start, the film uses the eyes it had before.

| Question, on the 50 labelled pairs | Right | Wrong pictures accepted | Time a look |
|---|---|---|---|
| Candidate check, SmolVLM before (runs 50137008775, 50137004746) | 78% | 4% | about 7x its 500M version |
| Candidate check, own eyes, GitHub runner (51139876088) | 86% | 0% | 1.7 s |
| Critic's question, own eyes asked for JSON (51137402430) | 50% | 84% | 8.2 s |
| Critic's question, own eyes read by probability (51139876088) | 86% | 16% | 2.4 s |
| Self-check's question, by probability (51139876088) | 78% | 40% as "yes" or "partly" | 2.0 s |

What this taught: a model this small must not write its reasons. Asked for JSON it says "fits" to almost everything; asked
the same question for one word, its probability of "Yes" is a good judge. `ownLook` therefore rewrites each stage's question
and gives the answer back in the stage's own format, so no stage's code or decision changed.

Limits: 50 pairs of 25 pictures is a small test, and the 0.3 threshold of the candidate check was chosen on the same pairs.
Both runners that ran the bench were Intel Xeon 6975P; GitHub also hands out AMD EPYC 7763, which may be slower.

Also in this milestone:
- The second opinion on the opening minute never comes from our own eyes (it would only repeat itself).
- The owner's AI pictures were looked at once and the answers kept (`engine/data/ai-pool-looks.json`: 347 pictures, 263 of
  them accepted, run 51139876088); no film waits for Groq. The answers were read for sense, not checked one by one.
- The pictures step's clock and the eyes' budget grow with the film (they were fixed at 50 and 25 minutes).
- Embeddings, looks and archive answers are kept for the next film. Only films on main save them, so branches no longer
  fill the 10 GB store.
- OpenRouter's picture models are no longer refused by their names.

## Milestone 3: our own planning brain stands behind the free ones (22-23 Dec)

`local/own-brain.mjs` + `scripts/own-models.sh start eyes brain`: Qwen3-VL-4B (Apache-2.0) on the film's own runner. The
outside free brains answer first while they last; when one is out of quota, or there is no key, ours answers.

Models of this size lose the stages' long briefs (up to 4,600 tokens in one call), so ours gets one short question a scene
and the code writes the answer in the format the stage already reads. A line asked once is not asked again.

| The 23-minute Teton script (bench, run 51143847875) | With no brain | Our own brain | Clock time |
|---|---|---|---|
| Director: what to show in each beat | 0 of 176, from code | 176 of 176 | 4.6 min |
| Scene pictures | from code | all, reused from the director | 0 |
| Edit Director: transitions and punch-ins | none | 55 scenes | 2.3 min |
| Searches | 0 of 352, from the line's words | 352 of 352 | 6.5 min |

Memory with the eyes loaded beside it: 5.6 GB of 16.

**The first full film on our own eyes and brain only** (self-test 51145296277, no outside model at all, a slower AMD
EPYC 7763 runner), next to the 18 films of milestone 1:

| | 18 films before | Our own models only |
|---|---|---|
| Director batches answered | 0 to 3 of 3 (0 in nine films) | 3 of 3 |
| Edit Director batches answered | 0 to 5 | 10 of 10 |
| Searches written by a brain | 0 to 205 | 280 of 322 |
| Shots the critic left unjudged | 25 to 203 a film | 10 of 322 |
| Final check looks that failed | up to 18 a film | 0 of 30 |

The score did not go up with it: pictures 3.4/10, average 6.7/10, 29.5% of shots show their words. So starvation was real,
but it is not what holds the picture score down. What does (from the scorecard): 44% distinct pictures, 10% maps and
animation, and a finishing finding. Those belong to the pictures and motion work. This film ran on the code of 22 Dec
midday, before batch 4.

Found by that film and fixed: 42 searches fell to the words because calls sent together had their waiting time added up,
so 10 real minutes were counted as 40.

Tried and left out: letting this model do the critic's reading of candidate titles, a stage that got no outside answer in
any of the four films checked (51111500013, 51131939625, 51181647116, 51145296277). On 16 shots of the real film it refused the actual Teton documentary for nearly every line and
accepted dry-lake drone stock with probability 1.00 because the tags say "dam, reservoir". The critic's eyes judge the
picture itself instead.

Limits:
- Answered does not mean good. Read by hand, most pictures the director asks for fit their line, but some are invented
  ("massive, layered ice formation at its base" for a line about how thick the dam is). The picture judge still decides.
- The plan audit (V6), the viewer panel (V7), the research crew and the Boss notes are refused on purpose: a model this
  small says yes to everything there. With no outside brain they stay in code, and the film's report says so.

## Milestone 4: fair scheduling and the saver-mode flag (22 Dec)

Built on #555 (which this includes).
- **A self-test takes nothing from the free day.** It runs on our own eyes and brain only: no outside eyes, no outside
  brain, no Workers AI drawings. The owner's films keep every outside model as a bonus. #555 let the first two self-tests
  of a day use them; that share is now 0, because nobody knows in the morning what the owner needs by evening. The repo
  variable `SELFTEST_FULL_PER_DAY` turns it back on.
- **The cost of that:** a self-test no longer shows what the outside models or the drawings add, so it can score a little
  below the owner's film. Self-tests can be compared with each other, not directly with his films.
- **Two films at once** each have their own runner, models and clock. What they still share: the archives' own rate limits
  (Wikimedia's most of all) and, for the owner's films, the outside free day.
- **Every film says how it ran.** `local/saver-mode.mjs` writes "Full strength" or "Saver mode" with the reasons into the
  run's summary, `film.saver.json`, `film.scorecard.json` and `.md`. Only what changes the pictures and the edit counts;
  reviews done in code are listed beside it. A missing record counts as saver mode, never as full. By this rule all 18
  films of milestone 1 ran in saver mode, and the self-test 51145296277 on our own models did not.
- **The machines are shared too** (23 Dec). The account runs about 20 GitHub jobs at once and one film's render asks for 16,
  so three self-tests could hold every machine while the owner's film waited. A self-test now renders 5 parts at a time, and
  a branch's newer commit replaces the checks of its older one. GitHub has no real priority between runs: with many other
  jobs waiting, the owner's film still queues for a free machine.

## Milestone 5: proof, three films at once (not run yet)

The check is ready: `node local/capacity-report.mjs --runs A,B,C --alone D` compares three films with one that ran alone on
the same commit and says for each whether pictures and the 13-dimension average are within 0.3. The four films have not
been made; no claim is made here before they are.

Before it, the second film on our own models only (23 Dec, self-test 51214479875, with the brain's clock corrected):

| Measured | 51145296277 | 51214479875 |
|---|---|---|
| Searches written by the brain | 280 of 322 | 320 of 320 |
| Shots the critic left unjudged | 10 of 322 | 9 of 320 |
| Final check, read / unread | 30 / 0 | 30 / 0 |
| Pictures that name their line | 29.5% | 31.3% |
| Pictures | 3.4 | 3.7 |
| 13-dimension average | 6.7 | 7.6 |

- Fact: the second film's own report said "Full strength". It was still blocked by the quality gate and is not Ready
  (animation 1.5, pictures 3.7, safety 4.0).
- Not shown: that the models caused the rise. The two films ran on different code, with other sessions' work in between.
- Opinion: with every model answering and pictures still at 3.7, model capacity is no longer what holds the pictures back.

## Early searches: the picture search starts while the searches are being written (23 Dec)

In run 51214479875 our own brain wrote the searches of 320 shots in 10 minutes; only then did the asking start, and it took 20
minutes more. The brake is the archives' own pace: Pixabay takes 80 questions a minute. `render/asset-rank/early-search.mjs`
asks each batch's searches as soon as that batch is written, through the same limiter, and keeps the raw answers for the
pass, which runs unchanged. The harvested archives are not asked early, because their questions are chosen from all the
searches together. `ZUPONA_EARLY_SEARCH=off` turns it off.

Replay of that run on today's code (`tools/research/early-search-replay.mjs`, the run's recorded answers at the providers'
real pace, brain batches of 150 s, harvested archives left out):

| | Before | Early |
|---|---|---|
| Writing and asking | 17.1 min | 10.9 min |
| Live calls to Pixabay / Wikimedia / Met / Art Institute | 620 / 471 / 471 / 471 | the same |
| Shots with the same candidates in the same order | | 320 of 320 |

- **In a real film expect about 3 minutes less, not 6** (estimate): the harvested archives still start after the last search is
  written and took up to 239 s in that run.
- The pass now waits until those archives' pools are full. Before, the first searches could read a pool still filling, so
  a real film can only be offered more there, not less.
- The picks were not replayed: they need the picture model. They are made from these candidates by code that did not change.
- #616 had already cut the Pixabay questions of this film from 1175 to 620 before this change.

## Early lines: our brain writes the searches while the first picture pass runs (23 Dec)

In run 51214479875 our own brain stood idle for 9 minutes while the first picture pass waited for the archives. Later the film
waited 10 minutes while the same brain wrote the searches of its 320 shots, one question a shot. `local/early-lines.mjs`
asks those questions in the idle time. The shot plan is worked out early, in code, only to know the questions; the film never reads
it. Every answer is kept by its exact question (`own-brain-answers.json` in the run folder). A question that comes back the
same is answered at once, a changed one is asked as before.

Replay of that run (`tools/research/early-lines-replay.mjs`, its measured idle time and question time, a stand-in for the model):

| | Before | Early |
|---|---|---|
| Questions the film waits for | 300 | 50 |
| Time it waits for them | 9.9 min | 2.0 min |
| Searches written | | identical |

- The first picture pass, the Boss round and the edit are not touched, and no archive is asked more often.
- Only when our own brain is the one answering, and never past 60% of its minutes. `ZUPONA_EARLY_LINES=off` turns it off.
- Not shown yet: a real film. The real model shares the machine with the picture pass, so it may get through fewer questions.
- Tried and left out: running the shot plan and the edit beside that pass. The Boss round reads that pass's picture audit (24 of
  its 38 findings in this run), so its decisions could change.
