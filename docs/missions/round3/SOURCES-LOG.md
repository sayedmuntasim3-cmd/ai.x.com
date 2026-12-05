# SOURCES-LOG: the real material (BIG-10, freebuff, 5 Dec 2026)

Merged: Part 1 PR #251, Part 2 PR #252, Part 3 PR #253, and this log in its own PR. Every one of them was merged
only after its CI (engine, platform, Workers Builds) was green; nothing was deleted and no threshold moved.

Task: `docs/missions/round3/BIG-10-real-sources-newspapers-footage-music.txt`. Nothing was deleted, no threshold was
lowered, the landing page was not touched, no paid service was added, and no second archive client or music module was
written: every source lives in the files the task named (`scripts/bank-sources.mjs`, `scripts/build-bank.mjs`,
`engine/src/open-archives-lib.mjs`, `engine/src/film-media.mjs`, `render/music-kit.mjs`, `render/score-synth.mjs`).

## What was added, file by file

| Part | File | What it does now |
|---|---|---|
| 1 | `engine/src/newspaper-shot.mjs` (new) | Reads a page's ALTO OCR for the masthead, the headline and its box; `newspaperCrop` keeps the top of the page (masthead + date line) down past the headline; `newspaperCropFilter` is the ffmpeg cut; `newspaperDateLine` is the credit line. Pure, so the studio serves it. |
| 1 | `scripts/bank-sources.mjs` | `parseChroniclingAmerica` (loc.gov `collections/chronicling-america`, `dates=<year>/<year>`): only pages to 1963 (`NEWSPAPER_PUBLIC_DOMAIN_UNTIL`), refused when the record is restricted or claims a copyright; IIIF 1920 rendition through `locIiifUrl` (which now also reads `.jp2`/`.tif`); `chroniclingOcrUrl`, `newspaperNameOf`, `indexDateOf`; `cropImage` (ffmpeg cut with the file cap). |
| 1 | `scripts/build-bank.mjs` | `harvestNewspapers`: the page's own ALTO OCR names the headline, which becomes the asset's title and caption, and the close-up is cut **at download time** — so the bank holds the shot and the film's ordinary `stillMove` push lands on the words. `harvestReport` now writes kind `report-figure` with the figure number and the caption (`pdftotext` + `figureCaption`), the page number from `pdfimages -list`. `REPORT_CATALOG` + `resolveReportPdf` find each topic's official report from the agency's landing page (never an invented PDF path). `--no-report`, and the `chronicling-america` source id, are in `--help`. |
| 1 | `engine/src/topic-banks.mjs` | `bankMediaResult` carries `bankTrusted` and `assetKind`; `bankTrusted()` honours the builder's flag (#233): a report figure or a newspaper page whose own record names the event skips the eyes. |
| 2 | `engine/src/film-media.mjs` | The Internet Archive provider's public-domain collections now include `universal_newsreels`, `usnationalarchives`, `usarmycorpsofengineers` beside `nasa` and `prelinger`. The licence filter is unchanged and still refuses anything not public domain. |
| 2 | `render/clip-probe.mjs` | `parseSceneCuts`, `firstSceneAfter`, `detectSceneCuts`: one ffmpeg pass (`select=gt(scene,0.3),showinfo`) for the clip's cuts. |
| 2 | `scripts/build-bank.mjs` (`fetchExcerpt`) | The bank's cut now starts on a scene cut after the bumper (`sceneIn`), so an excerpt is the event's footage, not the middle of a shot; a clip ffmpeg cannot read keeps the old bumper skip. The renderer's own slate/black guard (`engine/src/clip-black.mjs`, `render/clip-probe.mjs` `safeClipWindow`) is untouched. |
| 3 | `render/music-kit.mjs` | Moods (`MUSIC_MOODS`, `moodOf`) from the cue's S4 brief; a licensed library (`readMusicLibrary`, `libraryTrackOk`, `chooseLibraryTrack`) that fails closed — no licence (CC0 / public domain / PDM / CC BY) or a CC BY track without an attribution is refused; Freesound CC0 music searched by mood (`FREESOUND_API_KEY`, the free key #218 already wired); ElevenLabs only when the paid key is set; every track's licence and credit in `music-kit.json`; `musicAttribution` and `musicCreditsFromRun` feed the upload kit. |
| 3 | `engine/src/upload-kit.mjs`, `engine/src/voice-crew.mjs`, `local/voice-film.mjs`, `render/kit-redo.mjs` | The description gets a `Music` block automatically, from the run's own `music/music-kit.json` or `music/score-kit.json` — so a licensed track is credited in the exact words its licence asks for, and a synth score says it is ours. |
| 3 | `render/score-synth.mjs` | Unchanged: it is the free fallback and keeps its own licence line. |

## Licences (all free; every item is checked on its own record, fail closed)

- **Chronicling America / Library of Congress**: public domain to 1963 ("no known restrictions on publication"). A page
  after 1963, a restricted page, or one whose record claims a copyright is refused and counted (`refusedLicence`).
- **Official report figures** (NBS/NIST, NTSB, CSB, the Oroville Independent Forensic Team): US government works, public
  domain (`US-GOV-PD`), credited with the report, the figure number and the page.
- **Internet Archive**: only items whose own record is public domain or CC0 (the existing `parseIaSearch` rule); the
  provider's collections are the public-domain film collections, and a licence claim on the item still decides.
- **DVIDS / USCG**: US government work, public domain (existing path, `DVIDS_API_KEY`).
- **C-SPAN**: not used. Its terms do not license documentary reuse of its footage; the task says never otherwise.
- **Music library**: CC0 1.0, public domain mark, and CC BY only; CC BY needs a non-empty attribution on the record or
  it is refused. Free Music Archive, Incompetech / Kevin MacLeod and Musopen entries go in through the library JSON
  (`--library` / `MUSIC_LIBRARY`, file or URL); **Freesound** CC0 is searched live with the existing free key.
- **score-synth**: our own composition, no third-party recording, no content-ID match.

## Counts

What this workspace could verify (no outbound access to loc.gov, archive.org, csb.gov or nist.gov from the sandbox —
only the npm registry and the GitHub API answered):

- engine suite: **978/978 tests pass**; typecheck clean; `npm run check` (wrangler dry-run) OK.
- new tests: `engine/test/newspaper-shot.test.mjs` (7), the 8 new cases in `scripts/bank-harvest.test.mjs` (34 total),
  `render/music-library.test.mjs` (7), 3 new cases in `render/clip-probe.test.mjs`, 1 in
  `engine/test/upload-kit.test.mjs`.
- **not run**: a real voice film (no recording, no ffmpeg, no Playwright Chromium in this VM), so there is **no
  measured shot count** for Hyatt, Tacoma or Deepwater yet, and no newspaper/report-figure/footage share to compare
  against the BIG-6 measured shares. The task's Part 4 measurement is therefore open — see the gaps below.
- **not verified live**: the loc.gov Chronicling America JSON shape, the ALTO URL
  (`chroniclingamerica.loc.gov/lccn/.../ocr.xml`), the `REPORT_CATALOG` landing pages and the report-to-PDF resolver,
  the archive.org `universal_newsreels` / `usnationalarchives` / `usarmycorpsofengineers` collection names, and the
  Freesound music search. Each is written to the shape documented by its service and tested with mocked responses;
  every one of them fails closed (no rights text, no page, no cut: the item is refused or skipped and reported in
  `stats.errors`), so a wrong endpoint costs shots, never a licence.

## Gaps, honestly

1. **No film has been watched with these sources in it.** The task's DONE line ("every film draws on newspapers …")
   needs one real voice film per topic on a machine with ffmpeg; that machine is not this workspace. The code path is
   wired into `buildOne` (`chronicling-america` and the topic's official report run before the stock sources) and into
   `fetchAsset`, but its effect on a film is unmeasured.
2. **`REPORT_CATALOG` covers four topics** (Hyatt, Deepwater Horizon, I-35W, Oroville). Other topics take `--report <pdf>`
   or wait for their agency's landing page to be added; a landing page that links no PDF is reported, not guessed.
3. **The music library itself is the owner's to fill.** No track is bundled: a track without a licence and an
   attribution on its record is refused by code, and the owner's hand-picked tracks are kept because a file that
   already exists in the music folder is never replaced.
4. **Freesound previews are 128 kbps mp3** (that is what its API serves without OAuth download); they are a bed under a
   voice, not a mastered score. A hand-picked library track is the better score where the owner has one.
5. **Newspaper page OCR is read for the first 8 pages per topic** (one request each) to stay inside the bank job's
   minute budget; more pages are a `--per-source`-style knob away, not built.
