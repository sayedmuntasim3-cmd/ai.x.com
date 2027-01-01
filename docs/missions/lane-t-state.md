# Lane T: thumbnails, state (1 Jan 2027)

## HANDOVER for the next thumbnail session (2 Jan): the owner's new look, not yet built
Relayed by the Master Boss. `claude/thumb-owner-look` is joined into `claude/lane-t-boss3`.
Read `docs/research/thumbnails/owner-look/README.md` (rules), look at its picture once, use `make-owner-look.py`.
**The job (everything on the old looks and the "B rivals" stops):**
1. Build the look in `render/thumb-pop.*` as the FIRST thumbnail of every film: two-word true verdict about 45 % wide; one photo-real
   prop the viewer knows; the event's own real photo uncovered on the right, the WHOLE subject recognisable; left side falls into the
   photo's own dark; sea and sky cool and quiet, fire warm. No drawn ring or flat drawing.
2. Small prop library chosen by the story's cause (gauge, cracked concrete, sheared bolt, snapped cable, rusted plate, valve,
   blueprint, clock, inspection tag): public domain / CC0 cut-outs or real-looking Blender. No true object: the part's real photo or
   bigger words. Never an AI picture of an event.
3. Deepwater: A = the owner's picture; B and C of the same quality but truly different. Then Surfside, Hyatt, Skyway, Buffalo Creek,
   Willow Island, by the code. No empty line ("THE CAUSE": segment run 53158779352 still picked it).
4. Judge at 168x94 beside the niche's hits; merge; one message with ONE joined sheet.

**How to redraw saved films:** `pip install onnx opencv-python-headless`; download artifacts `prep-<id>` of runs ending 000031120001
(Deepwater), 5e6000000077 (Hyatt), ..081 (Surfside), ..086 (Skyway), ..090 (Willow), ..091 (Buffalo Creek); call `popThumbnails` with
`run` = the prep `run/` folder, narration from `understanding.json`, topic = `bank-gate.json` title, aliases from `topicSeed(topic)`
(without the topic name and aliases the lines differ from the film job's). About 90 s a film.

## Boss 3 (2 Jan; branch `claude/lane-t-boss3`, PR #898)
Sheet: `docs/missions/lane-t-sheet-2jan.jpg`. Deepwater's three are in `docs/research/thumbnails/launch-1jan/`.
**Done:** one drawn gauge, nothing cut in the window; "SHUTOFF FAILED" on the real preventer (U.S. Coast Guard, public domain,
`render/assets/causes/photos/README.md`); a small fire brought closer on the frame with no words; a labelled drawing fills the frame;
death counts and any-disaster lines only where too little else is in hand; a crop without report labels wins.
**Measured:** 17 of our pictures against 17 of the niche's hits, 168x94, sides and order mixed by a script, one pass, judge not blind to our
style: 7 won of 18 (Willow has no third: a loss). Before 8 of 18. Deepwater's three won 3 of 3. Not equal to the hits yet.
**Still weak:** Willow Island (two report prints, no third; a label still shows on "LOADED TOO SOON"); Buffalo Creek's grey print; the
drawings lose against true photographs (both drawing pairs lost); no real part photograph but Deepwater's.
**Next:** real photographs of the failed part for other films (same `real` field, free licence only); Willow Island.

## Three kinds (1 Jan, later; branch `claude/lane-t-kinds`)
Contact sheet: `docs/missions/lane-t-sheet-kinds.jpg`. Deepwater's three for the first upload: `docs/research/thumbnails/launch-1jan/` (titles 1-3 of DEEPWATER-LAUNCH, not 4). Rules: THUMBNAIL-STYLE.md 13.z.

**Done:** one photograph with its line, one labelled drawing of the failed part, one with no word; drawn two-gauge window; "THEY SAID SAFE" / "IT SAID NO"; generic lines and dead counts last; quiet colour on full frames; no report writing on a full frame.
Redraw of the six saved films: prep/voice artifacts of the runs on the sheet plus `popThumbnails` (needs `pip install onnx` for the upscaler). No film job run yet.

**Still weak:** with only two true photographs and no known part (Willow Island) one photograph is worn twice. Days-after pictures took 7 of Deepwater's 14 moment places: fix in `render/moments.mjs`. Willow Island keeps its report's labels on the dark-left look. Buffalo Creek stays grey and weak. Skyway and Hyatt lines share pictures or are lab prints.

**Fair test:** see "Test" below.
Branch `claude/lane-t-world-class`, on top of `claude/round-jan1` (#846). Contact sheet: `docs/missions/lane-t-sheet-1jan.jpg`.

**Done (1 Jan):** an event's namesake is never a picture (a Wyoming bridge stood for Buffalo Creek), linen postcards out, the failed part's own photograph found in the bank (Hyatt torn box beam), a full-frame look beside the dark-left one,
report labels kept off full frames, three different pictures where the bank has them, cause windows for anchor, pier and seepage, stronger lines (1-DAY-OLD CONCRETE, LOADED TOO SOON); generic lines score lower.

**Measured:** six films redrawn from saved banks. Blind-ish pairs at 168x94 against the niche's hits (the judge made ours, so not truly blind): final draw 6 of 17 won (earlier draws 5 to 9). Not equal to the hits. Scores 3.4 to 9.0; most chosen ones under 9.
The scorer is still nearly a coin against real clicks (54 %). No scorer change raised any score.

**Still weak:** Willow Island (one official report, its labels show on the panel look), Skyway (two true photographs only, so one repeats), Deepwater words, Surfside "A MAJOR ERROR", grey Buffalo Creek pictures, dead counts.

**Headline look (1 Jan, later):** the full frame now sets one short white line across the natural picture, as most new channels' million-view films do; subject floor on full frames 35 -> 18 %.
Skyway "HIT 4 TIMES BEFORE" 6.0 -> 9.5, Hyatt "TOO WEAK" 7.2 -> 9.7 (scorer unchanged). Blind-ish pairs about 7 of 17: no clear change.

**Market (1 Jan, public YouTube pages, 22 searches twice):** 231 films with 1 M+ views found; 157 channels read; 124 films flagged new (2026), few videos (30 or less) or 8x the channel's usual. Many are off niche; about 24 on-niche ones studied.
What they share: one bright full frame of the whole thing or the moment of failure, no dark side panel, 2-3 words on top or bottom or no words at all. Several are AI renders, which we cannot use for a real event.
The same channels' weak films often use the same picture style, so the thumbnail alone does not explain the views.
Ids (views in millions): Eg0djVfKXU8 4.9, gmfTRFt-WYw 2.5, yKmK0ZnrW3M 3.3, 1X7ffvMdb6o 2.7, aRYq2kuHL2E 1.2, LzBD_lPku0g 1.8, t6oNKMt9P8o 1.1, F8nRpF8VJ5w 7.3, IahJsBXHCS4 4.4, qsWmUtN1WsA 1.1, SRYwDFT7chE 2.2.

**Not done:** clean cut-away render, before/after and no-word kinds; a blind tournament (the only judge here made the pictures and saw the labels).
Style inventory sheet: `docs/missions/lane-t-inventory-1jan.jpg`.

**Next:** inventory sheet of every style; market study of new channels with million-view films; four or five different kinds for the same six stories; tournament with hit and weak controls; the winner becomes the default.
After the first Test & Compare, type the winner in (`tools/thumb-winner.mjs`).

## Earlier (31 Dec)
Branch `claude/lane-t-thumbnails`, from `claude/lane-a-stage3`. Rules and reasons: `docs/research/THUMBNAIL-STYLE.md` section 13.y.

**Done:** natural look, letters that fill the side, print mats cut (`rims`), quiet colour for old prints, `whole` / `point` / `colourised` from the moments step, a dozen candidates scored and the best different three kept,
ten-point scorer in the scorecard (old reading in the detail), winner record and command, new true lines (`thumb-claims.mjs`), reference numbers as data, `tools/research/thumb-refs.py`.

**Measured:** 21 thumbnails of 7 films drawn from their real scripts and picture banks: 6.2 to 9.7, median 8.5, 9 of 21 at 9 or more. The 15 old ones: 3.7 to 8.3, median 3.9. Hit above weak film: 0.64 on the 24 and 20 the bars were
set on, 0.54 within a channel (nearly a coin). Drawing one film's set: 25 to 65 s here on 4 cores.

**Not run:** the GitHub film job itself. The moments step now needs opencv for the colouriser (added in `voice-film.yml`) and its limit went from 900 to 1200 s.

**Open:** not every thumbnail reaches 9 (the brief's aim); weak ones are named in 13.y. The lead decides whether the saliency bar of #821 stays: the numbers speak against it.

**Next:** one real film through the job; read `moments.json` for `point` and `colourised`, and the log line "drawn candidates read". After the first Test & Compare, type the winner in.
