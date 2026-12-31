# Phase 4 — actual Shorts pixel probe (draft, partial)

**Fact:** This phase measures existing narration Shorts; it does not yet change cropping, captions, story selection or release readiness. The Phase 2 renderer is still in draft #677 and Phase 3 picker in draft #678. The standalone probe is intentionally independent; after integrator resolves these, wire it into the narration-only quality report and fix the known rendering issues. No changes to shared renderer, long-film or Quran paths in this PR.

## What was implemented
- `render/shorts-pixel-evidence.mjs` reads existing local 1080x1920 <=60.5s Shorts via ffprobe and two ffmpeg video-only passes at reduced 180x320 raster. No media generated, no audio decoded for measurement, no network.
- Cropdetect on each decoded frame, reset per frame, with the existing `clip-bars.mjs:barCrop` thresholds; invalid boxes stay unknown. Count actual decoded metadata records against ffprobe's recorded frame count. Dark scenes or text affect cropdetect: **flags are not a true black-bar count or subject size**.
- Existing `parseLuma`, `clip-probe.mjs:HELD_DIF` and `heldWindow` used on the central 90% width x 32% height crop to reduce overlay masking. A >2.5 s low-change stretch is a review finding, not proof of still-source footage. Count frame changes in first second (not semantic footage or actual event recognition).
- Existing `STROBE_STEP` applied to whole-frame average luma; opposing repeated transitions within 1s are review flags only, because cuts and camera exposure can also trigger them. No photosensitivity or accessibility safety clearance; not a spatial/red-flash test.
- Read declared Cap ASS style right/bottom margin and nominal 360px scaled font. This is not the final glyph bounding box, OCR, or actual phone readability. It makes existing caption declaration risk explicit instead of turning it into a pass.
- No positive quality verdict. Missing metadata, unknown geometry or invalid input cannot be a passing score; failure of standalone audit does not alter/destroy source film or Shorts.

Reproduce with verified existing artifact:
```
node render/shorts-pixel-evidence.mjs <directory-containing-shorts-json-and-mp4s>
node --test engine/test/shorts-pixel-evidence.test.mjs
```
Actual artifacts: Teton run [51131939625](https://github.com/sayedmuntasim3-cmd/ai.x.com/actions/runs/51131939625), finish artifact 17603555052, SHA256 `aa4fb371f4689bb0a38ed49750c961444541a1562864a8eaf59ae4808ddd2b83` (re-downloaded and verified against run manifest). This is the *original* rendered Shorts, not before/after acceptance.

## First actual full pass (Fact; final per-file audit rerun started, Short 1 confirmed identical key measures)
| Short | Decoded/recorded frames | Valid crop boxes | Flagged crop candidates | Near-black frames at 98%/32 threshold | Changed central frames in first second | Central low motion span(s) >2.5s | Repeated luma-step review |
|---|---:|---:|---:|---:|---:|---|---|
| 1 (54.4s) | 1632/1632 | 1453 | 896 | 0 | 3/29 | none flagged | 54.000–54.133s (4 opposing steps) |
| 2 (48.767s) | 1463/1463 | 1239 | 520 | 0 | 6/29 | 1.833–4.467s; 39.900–42.533s (2.633s each) | none flagged |
| 3 (50.767s) | 1523/1523 | 1510 | 648 | 0 | 28/29 | none flagged | 7.200–7.267s (3 opposing steps) |

4,618 decoded frames in all three; 2,064 crop flags among the 4,202 valid boxes; 416 boxes unresolved. Cropdetect can miss bars behind overlays and confuse dark imagery with bars, so A6 is unresolved. Zero near-black flagged frames is at the reduced raster and configured threshold only. All three actual ASS files declare 7% right margin (brief excludes last 12% at right), 26% bottom margin (target >=20%), nominal 26px font at 360 wide. No individual glyph safety is established. Sampled actual frame inspection of the flagged intervals (not a flash safety cert): Short 1 at 54.000–54.133s shows a dark/bright/dark transition with outro text and then an archive image; Short 3 at 7.233s has a visibly blocky grayscale transition between outdoor images, followed by washed-out frames; Short 2's 1.833–4.467s is a nearly static ‘2 days’ card and 39.9–42.533s is a static yellow document plate while the captions change. These confirm review targets, not a determination of the physical cause of the source defect. Final pure guard tests verify partial evidence is unknown and duplicate clocks do not attest coverage. All original MP4 hashes preserved, no media output rewritten.

**Opinion / prioritized integration fixes:** after #677/#678 are integrated, prefer event/source shots at first second; avoid dark dedication title/card and partial hook; use actual subject rectangle geometry rather than one blurred mode for all shots; adapt renderer hook/CTA and caption safe band, and inspect flagged 1 and 3 abrupt transitions plus 2 low-motion spans in source. Do not fit a numeric quality score from these evidence proxies or promise views. Actual frame-by-frame safety, center subject size, visual match and final re-render still require source film and integration.

## Tests / phase log
24 Dec UTC, base `84a29eecba9cd8cc82e87af2834860dc34a8101e`; 16 open PR file lists checked (#679, #678, #677, #676, #675, #674, #667, #665, #646, #612, #611, #610, #587, #95, #6, #4). No overlap in standalone probe/test/doc; shared renderer belongs to #677 so untouched. 6 new tests, focused 23/23 pass (pixel probe, existing picker/studio). Engine strict JSDoc retry using writable npm cache passed (exit 0); first direct cache invocation was unavailable (missing cached TypeScript executable). Full root CI pending; don't merge until integrator evaluates Phase 2/3 and calibration/full-film quality requirements. Not A5/A6/A7/flash clearance.
