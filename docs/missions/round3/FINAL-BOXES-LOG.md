# FINAL-BOXES-LOG (file 20, boxes 2-16), 5 Dec 2026

Box 1 was #283. "Done" means code merged or in an open PR with CI green, tested, with a measured number. Merged = on main; open = PR waiting for its Cloudflare preview.

| box | PR | status | measured |
|---|---|---|---|
| 2 eyes bench | #285 | merged | accuracy 64%, true-yes 32%, false-yes 4% (50 pairs, runner run 47527088981) |
| 3 Hyatt bank | #289 (+ #298 log) | merged / log open | **5 assets, 4 trusted; 60+ not reached: BLOCKED (NARA_API_KEY)** |
| 4 real topic packs | #299 | open | Hyatt pack: 5 real pictures (other packs 78-80) |
| 5 match score + 90% gate | #286 | merged | fixture film 17 of 20 = 85%, held |
| 6 pictures fast | #296 | open | fixture: 1.48 s cold, 0.02 s warm (real film not measured) |
| 7 source registry | #297 | open | registry filter + "sources: N searched, M returned, K used from S" line; ~30 sources parse, ~180 have no recipe: partial |
| 8 moving clips 1-2 | #288 | merged | fixture: moving 30%, still 33.3%, graphic 36.7%, median clip 6 s, 11 changes/min; synthetic clip starts at 4.0 s |
| 9 moving clips 3-5 | #290 | merged | 12.9 cuts/min on a 14 s fixture line (3 beats) |
| 10 sound 10/10 | #291 | merged | fixture sound score 3.6/10 on 2 measured parts; clean fixture 10 |
| 11 fast, never stuck | #292 | merged | planned 55 min for 9 min of voice; measured before 194-251 min |
| 12 proof loop + sharpness | #293 | open | 1 soft picture replaced on the fixture |
| 13 script coach | #294 | open (docs) | already on main (9503cc9); 16 of 16 coach tests pass |
| 14 growth | #295 | open | 4 topics ranked by the radar (anniversaries, 60 days) |
| 15 wiring + loop | #300 | open | 181 of 282 modules reached (on the branch) |
| 16 Hyatt restart | - | done | voice-film.yml run **47530550739** started 14:26 UTC |

Boxes done of 16: 15 coded (1 earlier + 2,4-16), 1 blocked in part (3).

## BLOCKED / partial, with the reason
- Box 3: Commons holds only 5 event pictures; the rest of the NARA series needs the free NARA_API_KEY (repository secret), then re-run bank-build.yml.
- Box 7: 217 registry entries are addresses without query/parse recipes; only the ~30 archives with a parser are searched.
- Box 6/11: no real film has run with the new code yet; the numbers are fixtures and a plan. The Hyatt run above is the first with boxes 5, 8-11.
- Box 12: the three proof films were not run; no PROOF-LOG rows.
- Box 14: no YouTube upload scope in the OAuth, so upload and learning stop at "needs-oauth".
- Box 13: Part 3's own-channel lessons still open.
- Cloudflare did not build a preview for several PRs (no "Workers Builds" check), so they wait.
