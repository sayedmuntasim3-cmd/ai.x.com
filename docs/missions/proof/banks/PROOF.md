# B1 part 2 — the topic picture banks: proof

Everything here was produced by `scripts/build-bank.mjs` on 30 Nov 2026 in the freebuff sandbox, with no
stock key and no studio key. Nothing was uploaded from here: the files live in R2 under `banks/<topic>/`
once `bank-build.yml` runs with the owner's `STUDIO_TOKEN`.

## Deepwater Horizon

| | |
|---|---|
| assets | 480 |
| photos / footage | 480 / 0 (no `PEXELS_API_KEY` or `PIXABAY_API_KEY` in this session) |
| licences | 320 public domain, 43 US government work, 110 CC BY, 7 CC0 |
| sources | 437 Wikimedia Commons, 43 NASA |
| bytes | 278.8 MB (not in git; R2 only) |
| refused | 212 licence, 188 too small, 37 duplicate, 363 unrelated category members, 779 wrong kind, 0 logo |

Files: `deepwater-horizon-manifest.json` (every asset with credit, licence, source page, size and caption),
`deepwater-horizon-build.json` (counts and refusals), `deepwater-horizon-coverage.json`.

### The 60 top picks, looked at

`deepwater-horizon-top60.jpg` — one frame per pick, 10 × 6. The picks come from ranking the bank against
the 117 sentences of the owner's own script (`docs/first-film/deepwater-horizon/script.json`), one new
picture per sentence, never the same asset twice.

What I saw:

- no black frame, no frame with a picture small inside black;
- no broadcaster logo, no watermark, no TV-news record;
- no repeated picture in the sheet;
- 56 of 60 are the event itself: the rig before the fire, the rig burning, the sinking, the slick from
  above and from the air, the boom at work, controlled burns, clean-up crews, Coast Guard and National
  Guard responders, response vessels (`Q4000`, `Discoverer Enterprise`), satellite passes, protests,
  dead wildlife, and two data figures (the “largest oil spills since 1969” chart and the response
  organisation chart).
- 4 of 60 are weak: two NOAA SOSx viewer screenshots (a photo inside a software window), one instrument
  screen of mass-spectrometer results, and one community group standing on a lawn. They are recorded here
  rather than hidden; the bank keeps the evidence screens because a report figure is a legitimate rung,
  and the next build drops `screenshot` records by title/category (`scripts/build-bank.mjs`), which these
  four do not carry in their metadata.

### Does the film take its pictures from the bank?

An offline, bank-only pass through the real media path (`chapterMedia` with only the bank provider,
`holdWeak` off, no network): the script's 117 sentences as S5 shot lines →

| shots | answered by the bank | share | missing |
|---|---|---|---|
| 117 | 110 | **94 %** | 7 |

The 7 missing sentences name nothing a camera can show (“None of this was hidden.”), which is the rung
designed moments and labelled illustrations exist for. The 90 % target is met on this measurement.

**Not verified here:** no film has been rendered with the bank (the free brain's day was spent and this
sandbox holds no studio key), so the contact sheet is of bank picks, not of a finished film's frames; the
gate's 80 % relevance floor is set by the rerank/CLIP pass and was not measured; footage is 0 without the
stock keys. The workflow, with the owner's secrets, is what fills those.
