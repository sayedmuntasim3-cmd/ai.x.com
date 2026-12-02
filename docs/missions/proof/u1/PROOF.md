# U1 — the creator's own photos on a voice film (local self-test)

This is the local proof for PR #120 ("Add your own photos and clips to a voice film"). It runs the
**same** path a studio film runs, on this 2-CPU container:

```
# the eyes look at the creator's files and decide which shot each belongs on
node render/own-place.mjs --pictures run/own --run run --words run/words.json --python <python with open_clip>

# the film, through the normal --pictures path
node render/render-film.mjs --run run --out film.mp4 \
  --one-track run/voice.m4a --words run/words.json --pictures run/own
```

- **Voice:** the first 32 s of `docs/missions/proof/narrator/E.mp3` (the free narrator sample, bm_fable).
- **Words:** the film's own script (`docs/missions/proof/narrator/paragraph.txt`, first four sentences)
  cut into 8 scenes of 3–6 s.
- **Shots:** planned by `engine/src/shot-plan.mjs` (the real planner) → 10 shots.
- **Own files:** `own-1.jpg`, `own-2.jpg`, `own-3.jpg` in this folder — the three pictures a creator
  would have uploaded. The eyes are the real OpenCLIP model
  (`hf-hub:laion/CLIP-ViT-B-32-laion2B-s34B-b79K`), the same one `render/asset-rank` uses; the match
  floor is `OWN_MEDIA_MATCH_FLOOR = 0.22`. Placement took 6.2 s.

## Which shot used which picture

`placement.json` in this folder is the file the run wrote (scores included).

| Shot | Seconds | Picture on screen | Source |
|---|---|---|---|
| SC0001-1 | 0.0–2.5 | town street at dawn | stand-in still (see limits) |
| **SC0001-2** | **2.5–5.0** | **own-1.jpg** — the dam holding the reservoir at dawn | **the creator's** |
| **SC0002-1** | **5.0–9.0** | **own-3.jpg** — the crack in the inspection gallery wall | **the creator's** |
| SC0003-1 | 9.0–13.0 | workers pouring concrete | stand-in still |
| **SC0004-1** | **13.0–16.0** | **own-2.jpg** — the town below the dam, seen from the crest | **the creator's** |
| SC0004-2 | 16.0–19.0 | the mountain slope above the dam | stand-in still |
| SC0005-1 | 19.0–21.0 | engineers at the reports | stand-in still |
| SC0006-1 | 21.0–27.0 | (designed diagram card — held the previous picture, see limits) | — |
| SC0007-1 | 27.0–30.0 | the control-room clock | stand-in still |
| **SC0008-1** | **30.0–32.0** | **own-2.jpg** — the town below the dam, seen from the crest | **the creator's** |

Per file:

- **own-1.jpg** — one shot: SC0001-2 (2.5–5.0 s), score 0.329.
- **own-3.jpg** — one shot: SC0002-1 (5.0–9.0 s), score 0.259.
- **own-2.jpg** — two shots: SC0004-1 (13.0–16.0 s, score 0.248) and SC0008-1 (30.0–32.0 s, score 0.252).

**No own file sits on two shots in a row.** own-2.jpg's two shots are five shots apart
(SC0005-1, SC0006-1, SC0007-1 sit between them), and `placeOwnMedia` will not hand the same file to
two neighbouring shots. own-1.jpg and own-3.jpg are used once each.

## What the contact sheet shows

`contact-sheet.jpg` is one frame every 2 s (16 frames, 4×4). Checked:

- **no black frame** — `ffmpeg blackdetect` finds 0 black runs in the 32 s film;
- **no logo** — none of the pictures carries one;
- **no picture small inside black** — every picture is full frame (two shots are flagged as filling
  83 %/78 % of the frame by the picture-taste pass, none is letterboxed);
- **the cut follows the words** — the gallery crack sits on "The reports said so: a crack, four
  millimeters wide, in a gallery"; the town below the dam sits on "twelve thousand people
  downstream"; the dam and reservoir sit on "It was 7:14 … the valley learned the truth about its
  dam". One loose match: own-2.jpg (the town) also landed on "nothing to suggest the mountain
  behind it had been moving for a decade" (13–16 s), because OpenCLIP scored the town-and-hills
  picture 0.248 against those words — the floor is 0.22.

## Limits of this proof (honest list)

1. **This is not a studio film.** A real film, started from the studio with a real uploaded voice and
   the creator's own photos, is still to be done by the Boss. Nothing here proves the upload form,
   R2 or the GitHub job — those are covered by the worker tests and the browser check on the PR.
2. **Word times are estimated.** No TTS alignment ran on this machine, so each scene's words were
   spread across its window by length. The *words* per shot are the real script; the caption timing
   is approximate, so the captions are not a proof of caption accuracy.
3. **No graphics browser here.** The movie's designed moments need Chromium; without it the R1
   diagram shot (SC0006-1, 21–27 s) rendered as a plain text card, and the house rule "a plain card
   holds the nearest picture" then put the engineers still on it — that is the one repeated picture
   in the sheet (19–27 s), and it is not one of the creator's files.
4. **The stock stills are stand-ins.** There is no stock API key on this machine, so the five shots
   the creator's pictures did not take use locally generated stills, labelled as such in the film
   report. They are not real archive footage and prove nothing about stock selection.
5. **The render's own critic blocks this 32 s run** (`critic.designed`, `critic.opening`,
   `critic.unfilled`, `critic.samePicture` — own-2.jpg twice, five shots apart). Those are the
   expected verdicts for a synthetic one-chapter test with no designed moments; no threshold was
   lowered to make them pass, and the run is not presented as a released film.
