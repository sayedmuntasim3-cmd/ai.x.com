# Moving clips in the niche's best films, and what our voice film does today (BOSS 6 research worker, 5 Dec 2026)

Owner's claim: the best documentaries in our niche hold viewers mostly with short MOVING CLIPS, not stills.
Every number below is tagged **[measured]** (in this repo or a public source I read) or **[estimated]** (my reading, not measured).
No view count is promised. No video was downloaded. Nothing was copied.

## 1. What was already known (read, not redone)

`docs/research/CRAFT_LEDGER.md` [measured, metadata only]: 30 films, 15-60 min, 14 channels; median 10 chapters, 2.2 min per chapter, 23 min long; the free
metadata carries no shot length and no footage share. `docs/research/YOUTUBE_WATCH_MEASURED.md` [measured by Gemini watching 15 films, "use as medians, not law"]:
median **4.5 s per shot** (25th 4.2, 75th 7.4), maps/diagrams/animation share median 45 % (28-60 %), first number at 15 s, first stake at 51 s; its shares
line (archive 5 %, on-screen text 5 %, talking heads 10 %, stock 13 %) does not say what is MOVING versus still, so it cannot answer the owner's question.
`docs/research/REFERENCE_STANDARD.md` line 58: "no public source gives a per-documentary median shot length, moving-footage share..."; its moving-footage row is "my reading".
`PICTURE-ENGINE-LOG.md` (BIG-6): `tools/research/measure-visuals.mjs` was built to read storyboard cuts and classify frames, but it was **never run with ffmpeg and a
YouTube route** (bot wall on the VM), so `engineering-visuals.json` has no numbers. `WORLD-CLASS-ANALYSIS.md`: our Hyatt film scored 2/10, 91 of 97 shots were
repeated filler; BIG-13 fixed repeats and matching, BIG-16 added sources, BIG-10 added newsreels, BIG-11 added still motion. None of them measures or targets the
**moving share** or picks **which seconds of a clip** to show.

## 2. The top films: what can be said honestly

This session's free means (two web searches, the repo data) returned **no public per-film moving/still split**. Web results only gave general craft advice
(Ken Burns pan and zoom is "used mostly out of necessity where footage is scarce", masterclass.com; a new beat every 5-7 s for Shorts, opus.pro). I did not
invent per-film percentages for Practical Engineering, The B1M, Real Engineering and the others. What follows is the best honest picture.

| Fact | Value | Tag |
|---|---|---|
| Median seconds per shot across 15 watched films | 4.5 (4.2-7.4) | measured (Gemini counts) |
| New picture every... | about every 4-5 s, so a 10-minute film has ~130 picture changes | measured median, derived |
| Graphics (maps, diagrams, animation) share | median 45 % | measured (Gemini) |
| So the rest, real pictures + footage, is about | 55 % of screen time | derived |
| Of that rest, moving vs still | **not measured anywhere** | gap |
| Estimated moving share of the real-picture part, archive-led channels (B1M, Real Engineering, Mentour Pilot style) | 60-80 % moving (stock, news, drone, CGI) | estimated, my reading |
| Estimated, channels built on one narrator + animation (Practical Engineering, Wendover) | 30-50 % real footage, the rest own footage or graphics | estimated |
| Typical moving clip length on screen | 3-6 s, rarely over 8 s; cut inside a long source | estimated (follows the 4.5 s measured shot) |
| How an archive still is made to move | slow push/pull/pan (Ken Burns), sometimes 2.5D parallax on layered subject; few seconds each | estimated; Ken Burns role sourced (masterclass.com) |
| Real event footage vs generic B-roll | real footage of THE event wherever it exists (news, agency, government film), generic B-roll only for context ("a crane", "a city") | estimated |
| Clip matched to the words | footage starts on the named action, cut at the sentence edge; the cut lands on the stressed word | estimated |
| First 30 s | one moving, striking image of the event within 2 s, narration states the stake, a cut every 2-4 s (faster than the body) | estimated; first-stake median 51 s measured, first number 15 s measured |

Conclusion I can defend: shot length 4-5 s [measured]; the owner's "mostly moving clips" [estimated, plausible, unmeasured]. The first job of BIG-17 is to **measure it**
(Part 1) before tuning to it. Targets in the code come from the measurement, never from this table.

## 3. Our pipeline for clips (read in code)

- Moving sources: Pixabay and Pexels generic stock (`engine/src/film-media.mjs` ~lines 606-655), NASA, Internet Archive public-domain collections incl. newsreels
  (`film-media.mjs` ~787-830), BIG-16 registry (`engine/src/source-picker.mjs`).
- Ranking: `render/asset-rank/rerank.mjs` line 610, `total = 10*relevance + ... + (video ? VIDEO_EDGE : 0)` and `VIDEO_EDGE = 0.5` (line 105), which its own comment says is only
  about 0.05 of CLIP relevance. A fair still beats a middling clip.
- The eyes (`render/asset-rank/eyes.mjs` lines 133-171) look at `previewUrl`, ONE thumbnail per candidate, never at the seconds that will be shown.
- Which seconds: `engine/src/timeline.mjs` line 786, `sourceIn = min(3, (clipSeconds - shotSeconds)/2)`: a window near the start of the clip, whatever the words say.
  An Internet Archive newsreel can be many minutes; the shot gets its first seconds.
- Repeat control: `engine/src/footage-variety.mjs` `enforceVariety` (lines 129-200): when a clip would repeat, it swaps in another PICK, and a still with a Ken Burns move
  ("a still stands in for footage that would repeat", line ~187), `sourceIn = 0`. It never takes another window of the same long clip when the clip is long.
  Each swap to a still LOWERS the moving share. `GRAPHIC_SHARE = 0.25` caps graphics (line 21); nothing sets a floor for moving footage.
- Still motion: `engine/src/motion.mjs` push/pull/pan/tilt/drift, rationed per profile. The film-run prompt (`engine/src/film-run.mjs` line 150) tells the writer "portraits float in
  parallax"; I found **no depth or layer code** in `motion.mjs` (only a regex that maps the word "parallax" to a plain `drift`). Unverified for the renderer: grep found no layer renderer.
- Black/empty window guard exists (`render/clip-probe.mjs`, `engine/src/clip-black.mjs`, scene cuts via `detectSceneCuts`): the pieces to pick a window are already there.
- Moving share of our own films: `footageUse` (`footage-variety.mjs` line 50) counts clips and cards but not moving-versus-still, and nothing prints it per film.

## 4. The five biggest gaps for clips

1. **Moving share is unmeasured, for the top films and for ours.** Gemini's watch and `measure-visuals.mjs` never report moving/still or clip length; `footageUse` does not either. We cannot target or gate what we do not count.
2. **The clip is judged by one thumbnail and shown from a blind start.** Eyes use `previewUrl`; `timeline.mjs:786` takes the first ~3 s. The seconds that show "the bridge sways" are never searched for in a 4-minute newsreel.
3. **Stills are preferred to clips.** `VIDEO_EDGE = 0.5` (about 0.05 relevance), and `enforceVariety` falls back to a Ken Burns still instead of another window of the same clip. No floor for moving footage in the critic or the release gate.
4. **Shots are not cut to the top films' cadence with distinct clips.** Median 4.5 s per shot [measured] but a clip must be at least as long as its shot (`fits`) else it is dropped; long spoken lines hold one picture. Nothing splits a long line into 3-5 s beats, each with its own clip window.
5. **Archive stills only get flat pan/zoom.** No layered 2.5D parallax even though the writer prompt promises it; real-event stills are the most common picture in disaster films, so this is the cheapest way to make the largest share of our pictures move.

(Not repeated here: BIG-13 repeat cap, match score, Held ladder; BIG-14 topic packs; BIG-16 source registry; BIG-10 newsreel collections; BIG-11 era grade, transitions.)
