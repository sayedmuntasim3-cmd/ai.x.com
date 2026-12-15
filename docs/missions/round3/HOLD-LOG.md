# HOLD-LOG: after the click, hold the viewer (BIG-8)

**5 Dec 2026, freebuff.** The task file is `BIG-8-hold-every-viewer.txt`. Four parts, each its own commit on
`freebuff/61731c49fa12ec0101b2e8fd`. Nothing was deleted, no threshold was lowered, the landing page is untouched.

## What is merged
**Nothing yet.** This session has no GitHub write access and no `gh`, so it cannot open a PR or merge one. The work
is in three commits on the branch above; the owner opens the PR (one per part, or one for the three, see below) and
the merge rules (CI green, preview 200 on `/`, `/studio/`, `/api/health`, then production) apply as written.

| Part | Commit | What it holds |
|---|---|---|
| 1. Measure the top films' holding craft | `3b5147a` | the holding measures, in the SAME BIG-6 tool and Monday run |
| 2. The holding rules, on every voice film | `b5c5b45` | `engine/src/holding.mjs` |
| 3. The predicted 5 s curve and its gate | `811d016` | `retention-proxy.mjs`, `voice-boss.mjs`, `release-gate.mjs`, the page, delivery |

## Part 1: what is measured, and where
`tools/research/measure-visuals.mjs` already reads the public storyboard stills and caption track for the 30
reference films (BIG-6 part 1). The same run now also measures, per film:

| Measure | From | Stored as |
|---|---|---|
| seconds to the first sight of the disaster | the stills' picture classes (the BIG-6 eyes) | `disasterShownAtSec` |
| seconds to the first stake (deaths, money, danger) | the caption track's words | `firstStakeAtSec` |
| the thumbnail's promise kept, and by which second | the title's words/number against the captions (**the picture itself is not in the free data: this is the promise in words, and the doc says so**) | `promiseKeptAtSec` |
| open loops a minute, seconds until each is paid, the share never paid | the caption track through `open-loops.mjs` (one ledger, not a second one) | `openLoopsPerMinute`, `loopPayoffSeconds`, `unpaidLoopShare` |
| re-hook spacing | the big jumps between the public storyboard frames | `rehookSpacingSeconds`, `rehookMaxSeconds` |
| longest stretch with no new fact | between captions that say a figure | `longestNoFactSeconds` |
| longest stretch with no visual change | between the stills' own cuts | `longestNoChangeSeconds` |
| pattern interrupts a minute | cuts big enough to be a punch-in or a switch | `interruptsPerMinute` |
| on-screen clocks and timelines | the words that count time ("4 hours before", "at 7:05", "T-12") | `clockMarks` |
| chapter cards a minute | the ledger's own chapter timings | `chapterCardsPerMinute` (target) |
| the ending | the last caption that says a figure, and the seconds after it | `endingNewFactAtSec`, `endingSeconds` |

**What the free data cannot give, and is never guessed:** sound hits and silence beats (they need the audio track,
which nothing here downloads), the thumbnail's actual picture, and the real retention curve (YouTube Analytics is
private). Each is written in `unmeasured` with its reason.

**Today's numbers are honest nulls.** `engine/data/craft-ledger.json` has **0 films read** for the visual recipe
(`visualFilms: 0`), so every holding target there is `null` and the film is held to the house floor. The Monday
`youtube-watch.yml` job fills them the first time the runner can read the stills and captions; nothing else is
needed, the run is the same one BIG-6 built.

## Part 2: the rules, and the promise that the words never move
`engine/src/holding.mjs` runs after the shot plan and the Boss's round and before the edit and the render. Each rule
carves its card out of picture time the scene **already had** (a shot is split in place), so no shot start moves and
the owner's narration stays exactly where he recorded it. A test asserts the film's first start and last end are
unchanged and that every half-second still has a picture.

Rules: thumbnail continuity by the measured second; the flash-forward cold open (3–8 s on the disaster's strongest
**true** picture the plan already found — never a made-up face); a visible marker for every open loop and the unpaid
ones named for the script coach; an on-screen clock where the narration counts time; a chapter card at every chapter
from the upload kit; no slow zone (a card breaks a gap over the target); a sound hit at the measured interrupt
interval; and an ending that keeps a picture into the end-screen area.

Measured in this session, on the module's own tests (not a real film): 8 tests, all passing, including the
"clock untouched" assertion above.

## Part 3: the curve and the gate
`retention-proxy.mjs` now carries the predicted holding curve, one point every 5 s, from the pictures the render
will really use: the holding rules' changes, designed moments, maps, sound hits and cuts. Since W6 (15 Dec 2026) the
curve is a proportional decay calibrated per minute (`HOLD_DECAY`): the opening loses fastest, then a plain window loses
about 2.8% of those still watching per minute; changes, designed moments, sound hits and chapter cards slow that, and an
empty window runs 3x (more in a row). The first model subtracted a fixed amount every 5 s (about -28 points a minute),
so every 23-45 min film hit its floor of 5 by the middle and was blocked however well it was cut. The rates are a
house assumption, not a measurement (no retention number exists in the repo). The verdict compares 0:30 and the
midpoint with the floor: **70 of 100 at 0:30, 50 at the middle** (for a longer film the middle floor is 90% of what a plain cut in every window keeps there, `midpointFloor`: 42 at 23 min, 31 at 45 min) — a house standard, written down because the top
films' real curves are private, and replaced by the channel's own numbers after upload (BIG-4 part 3).

- The worst windows go to `voice-boss.mjs` as findings of the one review round that already re-cuts leave scenes, so
  the re-plan happens once and by the same decision path.
- `render/release-gate.mjs` reads `hold.json` (or `report.hold`) and stops a film below the floor, printing the
  numbers in English and Bengali. Tested: a film at 55/41 is blocked, the same film at 82/66 is cleared.
- The curve is written to `hold.json`, `delivery.md` (a table of the sampled points), the film page (a line with the
  floor drawn) and sent to the studio as an extra.

**Not measured yet:** the weights in the curve are a reasoned model, not a fitted one. They become real when a
published film's YouTube retention replaces the prediction.

## Part 4: proof — what was run here, and what was not
Run in this session:

- `cd engine && node --test` — **989 tests, 989 pass, 0 fail** (includes the 8 new holding tests, the 4 new curve
  tests and the new gate test).
- `cd engine && npm run typecheck` — **pass** (TypeScript 5.9.3 over `engine/jsconfig.json`).
- `node --test render/release-gate.test.mjs` — the pre-render gate test and the new hold-floor test pass; the
  post-render master-gate test needs `ffprobe`, which this machine does not have (it fails on `ffprobe` before any
  assertion, the same way it did before this work). Not a pass: **the master gate was not exercised here.**
- `node --test render/voice-delivery.test.mjs scripts/dup-guard.test.mjs engine/test/film-page.test.mjs` — pass.
- `npm test` (the root suite) and `npm run check` (the wrangler dry run) were **not** run: the root `node_modules`
  is not installed in this workspace, and installing it is a build step this session did not take. CI will run both.

**Not run: the three real films (Hyatt, Deepwater, Tacoma).** They need the owner's recordings, the media keys and a
render machine; this workspace has no recording and no keys. So there are **no before/after numbers from a real
film** in this log, and the frame-by-frame first-60-s and midpoint watch the task asks for has not been done. That is
the one row of "done means" this session cannot claim.

How to get those numbers, once a recording exists: `node local/voice-film.mjs …` writes `hold.json`, `hold-rules.md`
and `hold-rules.json`; open `hold.json` for the 5 s points, `delivery.md` for the same table beside the finished
film, and the film page's **Predicted hold** section for the line. Then upload and let the real retention replace it.

## Still below the top films
- The holding targets are `null` until the Monday job reads the films; every rule runs on the house floor meanwhile.
- The curve is a model; it has never been checked against a real retention curve of ours.
- The flash-forward can only use a picture the plan already found; a film whose plan holds no disaster picture gets a
  note in `hold-rules.md` instead, and that gap stays.
- Thumbnail continuity is checked in **words** (the title's promise said by 15 s), not against the thumbnail image,
  because the thumbnail is drawn after the plan. A future pass should feed the chosen thumbnail's promise back in.
