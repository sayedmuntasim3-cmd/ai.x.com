# Shorts benchmark — Phase 1, research snapshot (incomplete)

**Status: INCOMPLETE / not a calibrated quality bar.** No quality score, correlation, or readiness asserted. This preserves real observations and the fixed sample for an integrator; it does not unlock A2/A3.

## External sample

Fact: On 24 Dec 2026, the official YouTube Shorts listings of five channels displayed 85 eligible entries. The 44 unique URLs in SHORTS-BAR.json are a deterministic stratified sample (seed `shorts-bar-20261224-v1`, SHA256 selection and split). Calibration and held-back halves were fixed before any tuning; no score has been fitted. Titles are identification metadata, not copied scripts.

| Source | Calibration | Held back |
|---|---:|---:|
| The B1M | 8 | 8 |
| Practical Engineering | 4 | 4 |
| Plainly Difficult | 4 | 4 |
| Fascinating Horror | 3 | 3 |
| Real Engineering | 3 | 3 |

Fact: counts are rounded labels on the channel page, not exact statistics or retention. Public text lookups for four actual video URLs did not return the video metadata. Video-level duration, publication date, opening 0–1/0–3 sec, caption details, framing proportion, cut rate, hook and final shot remain null. No external video/audio downloaded, no external music fetched or reproduced. A visual benchmark requires authorized visual-only source observations; do not use the thumbnail as proof of motion, assign guessed measurements, or fit on held-back rows. Views are confounded by channel size, age, distribution and topic; audience retention is private.

## Owned Teton baseline (fact, separate from external data)

Verified finish and run archive digests, actual MP4 hashes and raw master meter output are in JSON; GitHub Actions run [51131939625](https://github.com/sayedmuntasim3-cmd/ai.x.com/actions/runs/51131939625). We decoded the three existing 1080×1920 Shorts, with the repo's `measureMaster` and sampled real frames at 0, 0.5, 1, 2, 3, 5, then every 5 seconds and near the end. No source footage or soundtrack altered.

| Short | Actual duration (s, ffprobe) | Meter LUFS / dBTP | Caption time (report) | Loop proxy | Empty/dark detector flags (seconds) |
|---|---:|---|---:|---|---|
| 1 | 54.4 | -14.1 / -2.3 | 89.6% | Fail | 2.5–8, 12.5–14.5, 17–19, 35–40, 44.5–46.5 |
| 2 | 48.767 | -14.1 / -2.9 | 90.2% | Fail | 2–4.5, 11–13, 45.5–46 |
| 3 | 50.767 | -14.0 / -2.9 | 89.5% | Pass | 25.5–30 |

All three use blurred backgrounds; master meter found no black interval ≥1.5 s and no freeze interval ≥2 s at its configured threshold; this does **not** prove no static source (animated captions can mask it). The dark/flat flags are candidates for human review; some are text cards, not necessarily empty or black. No claim of full flash or frame-by-frame caption safety.

Actual frame observations:
- #1, 0–5s: a dedication/title card, not the event implied by the voice caption. The hook is visually split across three lines and displays missing-glyph boxes. At 45s the graphic says 7 while the caption says 11 (internal inconsistency; neither the true count nor correction established here).
- #2, 2–3s: a static time card; 20s shows flowers while caption describes the dam toe. 35s shows abstract magenta shapes while caption describes the dam face. Link to subject is not established. Ending is a setup for the next event rather than a demonstrated payoff (opinion).
- #3, 0.5–3s: wide overhead dam/reservoir picture with only the central horizontal strip as the sharp view; opening overlay breaks at an incomplete quantity and contains missing-glyph boxes. 40s portrait appears with a gasoline-tank caption; relevance not established. The image motion and all words have not been verified from these sampled stills.

These are defects to prioritize in Shorts selection, safe cropping and hook construction. No 8/10 release claim. A2 external footage metrics and A3 held-back correlation unavailable; A4–A9 and A10 beyond this three-Short baseline remain untested. The complete Teton source movie archive still cannot be materialized from its artifact; no substitute MP4 or new long render used.

## Phase log: 24 Dec 2026 UTC

- Phase 0 [PR #675](https://github.com/sayedmuntasim3-cmd/ai.x.com/pull/675) is still open; this independent draft deliberately does not edit the same SHORTS-LOG.md until the integrator merges Phase 0.
- Current main checked at `bca629266b51459266392bde0d1fd3507fae7095`. All 14 open PR changed-file lists inspected: #675, #674, #672, #670, #667, #665, #646, #612, #611, #610, #587, #95, #6, #4. None touches these two benchmark documents; #675 owns the shared log. No production code changed. Earlier root test had 1163 passes/12 failures in one test stage and browser executable errors; checkout changed during the run, so A1 is not certified. Focused 22 tests from Phase 0 were green.
- Next: establish authorized, visual-only external measurements or retain null with the benchmark gate blocked; independently build deterministic raw meter and hard-fail checks using existing Shorts modules, without claiming calibrated scores.
