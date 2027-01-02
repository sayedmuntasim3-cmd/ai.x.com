# Drawings for any story: handover (2 Jan 2027)

## State
PR #911 and #925 are merged. Production checked after #925: build green on the owner's Cloudflare, site and tools page open with no errors.
Old River @4-8, run 53208184904 (main with #911 and #923, before #925): 8.6/10 (without house-rule scores 8.0), not Ready.
animation 4.1 (before: 0.7; 18 % maps, diagrams and animation, target 35-55), pictures 6, thumbnail 7.1.

## Lead's next order (2 Jan), in this order
1. List every drawing planned and lost in run 53208184904 with its reason, repair wrong losses. Known from its log:
   placed 4 (gChannel 63 s, gDate 85 s, gCut 203 s, gDate 221 s); left 3: gDate 0 s (film's opening), gDate 161 s and 192 s
   ("a title or a filmed shot stands there"). Not yet checked: whether those two losses are right.
2. A scene runs on over the next sentences of the same idea, with something new at each sentence; no stretching over other things.
   Code: planGeneral in render/explain-general.mjs (`STILL`, `GENERAL.stay`, `most`, `quiet`). Measure that alone, held-out apart.
3. History and decision lines: place map with route, river or structure over the years, who-decided timeline with true dates.
   No bare text cards. 0 false in 30 read.
Merge in parts. A film run only when the replay shows 30 % or more on Old River.

## Replay shares (%), after #925
hyatt 24, tacoma 20, st francis 21, teton 17, silver 18, i35w 13, surfside 29, molasses 14, oroville 23, johnstown 17,
old river 19, deepwater 30, willow 38, buffalo 38, skyway 46. Developed 23.8, held-out 18.0.
Developed: silver surfside oroville hyatt deepwater stfrancis willow tacoma. Held-out: teton i35w molasses johnstown oldriver buffalo skyway.

## How to measure and look
No script in the repository. Replay: each story's latest script in docs/voices, words at 2.5 a second, 5 s plain photos,
planSequences + planGeneral through applySequences (perFilm GENERAL.perFilm). Stills: EXPLAIN_SCENE.html for a card's data
with offset 0, __seek at 12 %, 55 %, 97 % of span, tiled with ffmpeg. Browser tests need the installed Chromium
(/opt/pw-browsers/chromium as executablePath); after `npm test` restore render/__pycache__.

## Still plain
gates and water split change little; silt shows an empty river until its word; year and clock drawings show only the ground
before their word.

## Handover, 2 Jan (after #932, #933, #934): the next session starts here

State: replay developed 24.2 %, held-out 18.6 %, old river 19 %. Of 100 undrawn held-out lines: 27 a scene exists, 14 a scene is missing, 59 nothing to draw. The film's own small brain as chooser failed (3 of 12 false). Word rules are at their end.

Lead's order (2 Jan), not started:
1. The script's visuals file (docs/voices/v5/*.visuals.json) may name, per sentence, an existing general scene with its parameters; the film uses it before the word rules, after a strict check (each named thing, number and action is in the sentence or the facts file, else refused and logged). First grep how the film reads visuals.json today and extend that path.
2. docs/missions/any-story/VISUALS-PROMPT.md: one copy-ready page a strong model follows to make that file for any new story (scene catalogue with what each needs, when to answer "none", nothing invented), plus one command that checks a file.
3. Follow it for old river, i35w and molasses; measure the share; read 30 against their lines, 0 false wanted.
4. Merge; then the Old River @4-8 film if its replay is 30 % or more and the full Deepwater film is not being judged.

Where things are: rules and planGeneral in render/explain-general.mjs (STILL is exported, the scene/action list is its keys with SCENES from render/explain-scenes.mjs); a sequence is {scene, start, end, holes, cues, marks, text, general, facts:{g, visit}}; the film joins them in render/render-film.mjs near "planGeneral(spoken". Replay: words at 0.4 s each, 5 s plain photos, planSequences + planGeneral through applySequences with perFilm GENERAL.perFilm. Experiment: local/draw-choose-bench.mjs.

## Visuals files (2 Jan, the lead's order 1 to 3)

A script's `<name>.visuals.json` may now carry `drawings`: one entry per sentence (general scene, actions on words of that sentence, what is
written on it; `"scene": "none"` keeps the photograph). The film takes them before the word rules after `render/named-drawings.mjs` refuses
whatever is not in the sentence or the facts. Prompt for a new script: VISUALS-PROMPT.md; check: `node scripts/check-visuals.mjs <script>.txt --list`.
Replay before -> after: old river v5 20.1 -> 30.5 %, i35w v6 15.2 -> 30.7 %, molasses v6 15.2 -> 32.6 % (0 refused). i35w and molasses have no
facts file, so only their own sentences count. Still open: the other saved scripts, weakest first; gFlood shows houses, so do not name it for
water over empty land; gCut looks plain.

Next (order 5), weakest first by replay without drawings: johnstown v5 16.8 %, teton v5 17.1 %, silver v6 20.2 %, st francis v5 21.6 %,
tacoma v6 21.7 %, hyatt v5 24.3 %, oroville v6 24.4 %. Way of work: list each script's sentences, write the entries, run the check with
`--list`, look at one sheet of stills (a new browser page per still). The Old River @4-8 film waits for full film run 53238680121 to end.

## 2 Jan: Johnstown, Teton, Silver Bridge done
Replay before -> after: johnstown v5 16.8 -> 23.5 %, teton v5 17.1 -> 24.3 %, silver v6 20.2 -> 23.8 % (0 refused; none padded to 30 %).
Still to do by replay: st francis v5 21.6 %, tacoma v6 21.7 %, hyatt v5 24.3 %, oroville v6 24.4 %.
Seen on stills: gSize with a size of a few feet draws only the person; gDate after an earlier year writes the gap between them,
which can differ from the sentence's rounded "forty years later". Do not name either case.

PR #940 merged and production checked. Old River @4-8 film (order 2): not started; it waits for full film run 53238680121
(started 02:55 UTC, about 4.5 to 5 hours) and for no other Deepwater run to be active. First look whether someone started it.
Then order 3 (repair what the film shows, for every story). The four stories above come after that.

## 2 Jan, 04:05 UTC: handover (chat near its limit)
Silver Bridge went in with #941 (#940 had left the file untracked). Johnstown, Teton, Silver are in main.
Lead's new order, not started:
1. Visuals files for St Francis v5, Tacoma v6, Hyatt v5, Oroville v6, the same way, one PR.
2. From all visuals files' stories, list the sentences that want a drawing and have no scene, grouped by kind with counts over all
   stories; build the two kinds that cover most lines, general for any story. No 3D moment-of-failure sequences (dam from inside,
   walkway, truss, column, ship and pier): that is ChatGPT's job 6.
3. Old River @4-8 film: the session that wrote #940 has a wake at 07:22 UTC to start it; do not start a second one.

How: list sentences (split on sentence ends, mark the ones the word rules already draw), write `scene|quote|action:word|{g}` lines,
add them as `drawings` in the visuals file, `git add` new files, run `node scripts/check-visuals.mjs <script> --list`, then one still
per sequence at 93 % of `data.span` (EXPLAIN_SCENE.html with offset 0). Without a facts file only the sentence's own words pass.

## 2 Jan: St Francis, Tacoma, Hyatt, Oroville files
Replay before -> after: st francis 21.6 -> 24.9 %, tacoma 21.7 -> 25.8 %, hyatt 24.3 -> 27.1 %, oroville 24.4 -> 31.0 %.
Next: the missing scene kinds (lead's order, part 2), then the Old River film.

## 2 Jan: two new general scenes (gPlace, gMessage)
Counted over ten stories' undrawn sentences (rough, by pattern): word sent from one to another about 45 in 7 stories, a part
changed about 22 in 9 (too mixed for one drawing), people leaving 13, where a place is 12 in 8 (undercounted). Built: gPlace and
gMessage, named only from a visuals file (no word rules). Replay now: teton 25.9, johnstown 24.6, st francis 26.2, silver 24.5,
tacoma 26.4 %. Not yet seen in a rendered film.

## 2 Jan, 04:50 UTC: handover, next order (not started)
The lead's order: ChatGPT's 3D earth dam sequence (#944, branch chatgpt/job6-earth-dam; render/cinema/failure_delivery.py,
failures/earth-dam.json) is the best drawing there is, nothing uses it, and it is too slow to render inside a film.
Render once, use in every story:
1. A workflow on the free runner renders such a sequence shot by shot in parallel at 1920x1080, film frame rate, and stores each
   shot as a clip in the general library (the way #927's clips went in), marked schematic drawing, kind of structure and cause recorded.
2. A scene the visuals file can name (sequence + shot) that plays the stored clip with the normal on-screen label. The strict check
   lets it stand only where the line or facts tell of that cause: internal erosion is true for Teton, not for Johnstown
   (overtopped). It counts as a drawing because it is one; change no weight or threshold.
3. Try with shots 1 to 4 (5 and 6 are still being repaired). Measure minutes with one shot first; stop and tell the lead if one
   shot needs more than two hours over all parts. Walkway, ship and pier, bridge member and column come the same way later.

## 2 Jan: stored 3D failure shots, and how the next sequence comes in
Dam shots 1-4 (whole, cutaway, erosion, cavity): 1920x1080, 30 fps, 12 samples, about 48 s a frame on a free runner
(run 53254355358, six at once, clips checked between frames: no flicker). 5 and 6 wait for the repaired water.
For the next one (hanging walkway, ship and pier, bridge member, concrete column):
1. `render/cinema/failures/<name>.json` (kind, cause, shots) and `render/cinema/<name_with_underscores>_failure.py`, same arguments as the dam's.
2. One row in `render/failure-clips.mjs`: the cause's words, and per shot the words a line must say.
3. One command on main: `gh workflow run failure-3d.yml -f sequence=<name> -f shots=1,2,3,4,5,6`.
4. In a script's visuals file add `"failure":{"sequence":"<name>","shot":"<id>"}` to that sentence's drawing entry;
   `node scripts/check-visuals.mjs <script>.txt --list` shows `[3D <shot>]` or why it was refused (the flat drawing stays).
Shots 5 and 6 of the dam later: `gh workflow run failure-3d.yml -f sequence=earth-dam -f shots=5,6`, then name them in Teton's file.

## 2 Jan: Old River @4-8 on main, run 53270791351
Scorecard 8.4 (before 8.6), without house rules 7.9. animation 7.6 (4.1; 38 % maps and drawings, target 35-55), pictures 6,
hook 8.8, thumbnail 7.1, sync 10, motion 4 (8.8). Named drawings in the window: gChannel x2 scenes, gSilt, gSplit, gCut, gDate on
screen; two gRoute fell in the film's opening and one gChannel "next to other cards" (both by rule).
Motion 4 came from the dated timeline (gDate): its draw returned before the camera and notes, so it froze 3 x 3 s. Fixed.
