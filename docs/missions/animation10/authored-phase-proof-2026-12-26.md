# Source-bound mechanism correction

Three already-authored Deepwater mechanism moments in `docs/voices/v5/26-deepwater-horizon-v5.visuals.json` keep their existing quoted cues, six-second requests, source ledger references and total moment count (77). No footage picker, editor or hook changes.

| Actual 728 shot | Actual slot (s) | Correction |
| --- | --- | --- |
| SC0059-1-V14 | 451.500–458.633 | Centering and intended cement coverage; no unsupported actual cement gap. |
| SC0077-1-V17 | 581.780–587.933 | Qualitative reduced well pressure versus rock pressure, no leak before the conditional explanation. |
| SC0160-1-V34 | 1186.267–1194.267 | Pipe bends off center and pressure difference; no early seal failure. |

Source: official [DOI joint investigation](https://www.bsee.gov/sites/bsee.gov/files/2024-12/DWH%20DOI%20Vol%20II%20Final.pdf#page=52), [BSEE pressure-test overview](https://www.bsee.gov/sites/bsee.gov/files/reports/safety/dwhfinal.pdf#page=93), [CSB Macondo Vol. 2 pp. 41–43](https://www.csb.gov/assets/1/7/vol_2_final_version.pdf). Drawings are abstract, not surveyed geometry or measured pressure.

Actual aligned words matched the three existing cue starts at 451.84, 581.78, 1186.52 s. Existing planner `planSeconds` remained six seconds. We independently rendered the replacement diagrams in the existing native graphics engine at each original final slot length (24 fps rounded), 171 + 148 + 192 = 511 decoded frames. All three passed nine sampled motion frames and had zero detected label margin or collision issues. Actual sampled frame sheets were visually inspected. This is a local picture-only demonstration of the three corrections, not a new whole film or evidence of audience retention.

Separately, a passing full-failure 3D bank clip must not override a phase-limited fallback. `threeDClipForShot` now keeps phase-limited graphics on the existing 2D path; the regression verifies that the original full-preset clips remain eligible.

Combined exact scoped suite: 135 passed, zero failures, including actual browser animation and chunk-render tests. No production merge. Full-film replacement, updated remote CI, and quality score remain to verify.

The first remote full platform run (51827715813) caught two shape-through-label overlaps missed by the lighter QC. The pressure comparison's decorative line was removed; the pipe diagram's “Original center” and “Bent pipe” labels were moved clear of the rectangle. The exact full authored-layout browser test then passed locally (216 s) without waiving the rule. Both corrected native clips were rerendered and decoded (148 and 192 frames), each passed 9/9 motion samples and no sampled label collisions. The four targeted graphic tests plus 17 existing explain/3D tests also passed. The prior 21-second review is evidence of the earlier local version, not the corrected label geometry.
