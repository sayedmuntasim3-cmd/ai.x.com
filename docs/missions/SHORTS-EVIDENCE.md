# Phase 2 — Shorts measured-evidence foundation (draft, not calibrated)

**Status: incomplete.** No overall quality number or readiness claim. A2 (external held-back correlation) and the 9-Short acceptance tests remain blocked by the missing visual benchmark / film inputs. Phase 2 has only a measurement foundation, not the final judge.

## Code and reuse
- `engine/src/shorts-score.mjs`: lists all 11 required dimensions, explicitly reports missing checks, uses `frame-judge.mjs:rangeScore` and existing `VOICE_SHORT_LIMITS` for the provisional length score. All other scores stay null pending complete evidence; overall score null/ready false. The existing studio exact-copy invariant requires the identical generated mirror at public/studio/engine/shorts-score.mjs (not a second implementation). Raw master black, freeze, empty, LUFS and peak facts are separate from unverified phone-size safety, source motion or voice clarity. Hook words count is from the planned string, not evidence of burned text. The existing loop proxy is recorded, not treated as proof of replay.
- Exact source-ASR vs ASS highlight/whole phrase audit uses `wordsOf` and `captionChunks` to check against `render/cuts.mjs:toAss` events. Timed matching tolerance 0.044s (one 30 fps frame plus ASS rounding). No OCR/independent soundtrack transcription implied. Zero-duration tokens with the phrase present are unresolved rather than claimed absent. Omitted, extra, malformed, early and incorrect events are failures; estimated or empty reference remains unknown.
- `render/shorts-evidence.mjs` uses actual ffprobe raster/duration and the existing `measureMaster` (no duplicate meter); in the existing narration-only `render/shorts.mjs` it reuses the already read final master, adds a per-Short quality object and one-line log; does not block successful delivery if judging fails. Explicit supplied narration picks now load their word evidence. The narration report declares its actual 45–58 s target. Quran paths and long-film owners unchanged; no new source search or API.
- Standalone `node render/shorts-evidence.mjs <run-dir> <shorts-dir>` reads existing MP4/ASS/words/manifest, outputs JSON without rewriting film or Shorts.

## Real baseline
**Fact**: Teton run [51131939625](https://github.com/sayedmuntasim3-cmd/ai.x.com/actions/runs/51131939625), three authorized original Shorts and accompanying run words. Reproducible using the standalone command above. Before/after full-film acceptance still unavailable; this is the original baseline only.

| Short | Planned hook word count (3–7 required) | Source ASR expected / matched highlights | Unresolved | Loudness | Overall |
|---|---:|---:|---:|---:|---|
| 1 | 12 | 143 / 142 | 1 | -14.1 LUFS | null |
| 2 | 12 | 134 / 134 | 0 | -14.1 LUFS | null |
| 3 | 12 | 137 / 137 | 0 | -14.0 LUFS | null |

At 46.57 s in Short 1 an ASR token has zero duration; the phrase is present in ASS, but an individual highlight is not established. No claim that a spoken word is absent in rendered pixels. All three hook lengths fail. All three have exactly one complete scored dimension (length), and no overall score. The final pure evidence report was identical when calculated twice from the same measured inputs for each of 3 Shorts. A3 overall stability cannot be certified until an actual overall score exists. Earlier standalone CLI runs before the zero-duration correction were byte-identical, and the final tests cover the correction.

**Fact**: 29/29 focused tests passed in the initial implementation, and 7/7 new pure tests passed after adding the zero-duration case. First stable root run: engine 1747/1748, one required studio mirror missing. Added only the exact generated mirror; 15/15 studio + judge tests pass. Full root rerun in progress; not yet certified. Strict engine typecheck passed on the final source with writable npm cache (exit 0). This draft must not be merged based on these partial results alone.

## Research addendum (Fact and limitations)
YouTube's [official Shorts discovery guidance](https://support.google.com/youtube/answer/11914225?co=YOUTUBE._YTVideoType%3Dshorts&hl=en) describes watch choice, time watched, completion and satisfaction signals, and the influence of topic appeal/competition/seasonality. [Shorts analytics](https://support.google.com/youtube/answer/12942217?co=YOUTUBE._YTVideoType%3Dshorts&hl=en) and [content performance](https://support.google.com/youtube/answer/12220281) distinguish choosing to stay and engaged views from raw total views. Public rounded view labels are not viewer-retention data.

Calibration-only descriptive within-channel ranges from Phase 1: B1M 24K–207K (approx 8.6x), Practical Engineering 336K–3.2M (9.5x), Plainly Difficult 18K–88K (4.9x), Fascinating Horror 33K–78K (2.4x), Real Engineering 203K–5.3M (26.1x). **Estimate:** ratios divide rounded labels, not exact counts. **Opinion:** compare high/low examples within channel with similar topic and age before proposing production patterns. Missing age/duration and opening/ending/visual metrics mean why those videos succeeded is not established. No calibration tuning or held-back leakage, and no protected external media fetched.

## Phase log
24 Dec 2026 UTC, current base `68b0513b5826f1a19289ba3b036ccc509d9645f1`: open PR file lists inspected #676, #675, #674, #672, #667, #665, #646, #612, #611, #610, #587, #95, #6, #4. No overlap in these Shorts module/test paths. Phase 0 #675 owns SHORTS-LOG.md while Phase 1 #676 is a separate draft; no edits to those open branches or shared files. The integrator decides merges. No claim of final quality; no other workstream touched.
