# BIG-5: cinematic picture, no freezes, the Boss runs every voice film (freebuff, 4 Dec 2026)

Owner's bar: every voice film should look like a cinema-grade documentary that someone would pay to buy.
Evidence comes from the Deepwater film (GitHub run 47253377273, voice cc9c19a4) watched frame by frame by the Boss: **3/10**.
Rules: work in a branch and open a **PR** (never push to main). Run `npm test`, `cd engine && npm run typecheck`, and
`cd engine && npm run sync` after editing engine/src. Free only. Never change the landing page colours, fonts or the
"Idea | Voiceover" switch. Each part ends with a measured proof in the PR text, not a claim.

## PART 1. The picture never stutters or freezes (top blocker)
Taken by DEPT EDIT session, 4 Dec — not for freebuff
Evidence: `film.report.json` → `freezes` (ffmpeg freezedetect, render/render-film.mjs:113) found the picture frozen
almost continuously from 251 s to 500 s. The owner sees it too: "it pulls in, then gets stuck, then moves again."
Causes to fix:
- `zoompan` rounds x/y to whole pixels (render-film.mjs:688, engine/src/motion.mjs `moveFilter`). Small moves
  (amount 0.05–0.07 over 3–4 s) step instead of gliding. Upscale the plate before zoompan (e.g. 4× width) or replace
  zoompan with per-frame `scale`+`crop` expressions. Either way, the move must be sub-pixel smooth.
- `easeExpr("inOut")` starts and ends every still at zero speed, so each shot visibly stops at its cut. Documentary
  camera moves run at constant speed across the cut. Default stills to linear (or a very soft ease that never
  reaches 0 speed), and keep the direction continuous between neighbouring shots.
- Plain black kinetic cards stand still for 3 s (19 of them inside 251–500 s). See PART 2.
- On one render part the depth camera was off: `depth.py` could not `import numpy`
  (render-chunked.yml "Install the depth camera"). Make the install verify `python3 -c "import numpy, onnxruntime"`
  using the same python3 that depth.py runs with.
Proof: render the Deepwater timeline (or a 60 s cut of it). freezedetect (same settings) must report **0 freezes
over 1 s** outside designed holds. Add a frame-difference check: no run of more than 6 identical frames in any moving shot.

## PART 2. Words on screen are designed, never black filler and never planner code
Taken by DEPT EDIT session, 4 Dec — not for freebuff
- `render/picture-taste.mjs holdOverCards` (called at render-film.mjs:523 with kinetic=true for voice films) turns
  every kinetic-type card into a copy of the nearest picture. That is one cause of 272 shots having only 56 distinct
  pictures. Instead, draw the card's quoted words as kinetic type **over** a moving picture (lower third or centred,
  house font, fade/slide in on the spoken word) using the graphics kit. Keep the text-on-black look only for a
  deliberate chapter title.
- Shots typed `diagram` or `kinetic-type` must render as the graphic (render/graphics templates or the research
  crew's FX-CHART / FX-MAP / mechanism specs), never as a random photo. Count them in the report:
  `designed planned` vs `designed drawn`. They must be equal.
Proof: contact sheet of the Deepwater cut. Every diagram/kinetic shot shows a drawn graphic or words over a picture.

## PART 3. The Boss (bossism + supervise) runs every voice film, the way it runs the Idea film
**Taken by DEPT HOOK, 4 Dec — not for freebuff.**
The owner paid about $40 for the Boss: `engine/src/bossism.mjs` + `engine/src/supervise.mjs` (graph, preflight,
gates, review, one revision round, release). Today the voice film only uses `masterGate` at the end
(render/release-gate.mjs), plus the pre-render review round from PR #195.
- Wire the voice film (local/voice-film.mjs and the voice-film.yml stages) through the Boss's graph. Preflight checks
  that the bank, eyes and keys answer **before** the long work starts. Each stage has a gate (words, plan, pictures,
  render, mix). A failed gate gets one revision round, then the release decision.
- The pictures gate: at least 90% of picture shots have their own picture (the Deepwater run had 43 of 210).
  No picture is used more than twice in 10 minutes. 0 off-topic flags from the critic. A failing pictures gate
  re-searches only the weak shots (bank first, then the archives), then re-checks.
- The release gate gives a score out of 10 with the reasons in en + bn (engine/src/messages.mjs), and marks the film
  **Ready** only at >= 8. The film page shows Draft or Ready, progress %, and the plain bn reasons.
Proof: one voice film run log that shows preflight → gates → revision → release, and the score line.

## PART 4. The eyes answer
Taken by DEPT PICTURES, 4 Dec — not for freebuff.
- GitHub Models answers every vision call with a plain "OK" (worker/vision-pool.mjs, 105 calls in run 47253377273:
  `Unexpected token 'O', "OK " is not valid JSON`). Find out why: wrong endpoint, the token needs `models: read`, or
  the response needs a different header. Fix it or drop the provider with one clear log line.
- 187 thumbnails could not be fetched in the same run. Log the top 5 hosts and errors, and fix the fetch
  (headers / user agent / thumb URL form for Wikimedia).
- Workers AI is capped by our own 30-looks-a-day guard. Raise it to what the free allowance really supports, measured.
Proof: the Eyes line of a run shows >= 80% of picture shots scored by a vision model.

## PART 5. Speed
The target is a 16-minute voice going to a finished film in 60 minutes or less. Today it takes 202 min in
"listen and plan" alone. Picture search is now 6-way (PR #201); measure it. Then cut the rest: cache searches per
topic, never search a shot the shot script / bank already answers, and run the eyes in parallel.
Proof: "Minutes per stage" line from a real run.

## Order
PART 1 → 2 → 3 → 4 → 5. Each part is its own PR, so the Boss can merge as you go.
