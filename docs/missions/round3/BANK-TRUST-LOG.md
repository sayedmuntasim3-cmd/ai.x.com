# BANK-TRUST-LOG (Box 3, 5 Dec 2026)

Trusted = the item's own Commons category or archive series names the event (bankTrusted:true in the manifest).
Counts read from https://ai-x-com.sayedmuntasim3.workers.dev/api/banks/<topic>/manifest.json on 5 Dec 2026, after the Hyatt rebuild.

| topic | assets | trusted | built at |
|---|---|---|---|
| hyatt-regency-walkway | 5 | 4 | 2026-12-05T14:18:50.727Z |
| tacoma-narrows | 78 | 0 | 2026-12-04T09:49:33.127Z |
| st-francis-dam | 233 | 0 | 2026-12-04T10:51:28.733Z |
| teton-dam | 400 | 0 | 2026-12-04T10:11:04.756Z |
| silver-bridge | 318 | 0 | 2026-12-04T10:25:06.934Z |
| i-35w-bridge | 284 | 0 | 2026-12-04T06:00:17.727Z |
| champlain-towers | 163 | 0 | 2026-12-04T05:09:51.228Z |
| boston-molasses-flood | 118 | 0 | 2026-12-04T10:15:54.062Z |
| oroville-dam | 400 | 0 | 2026-12-04T10:15:54.380Z |
| johnstown-flood | 216 | 0 | 2026-12-04T10:41:48.630Z |

## Hyatt Regency walkway: the rebuild (bank-build.yml run 47529079370, from main after PR #289)

- Before: 72 assets, 5 of them event pictures (the rest generic Kansas City: Ford convention contact sheets, a Westin view).
- After: **5 assets, 4 trusted** (target was 60+; **not reached**). Every Commons file in "Hyatt Regency walkway collapse" and in the
  National Archives series category "Records Relating to the Kansas City Hyatt Regency Walkway Collapse" (crawled recursively,
  depth 4) was read: Commons holds only these 5 pictures of the event (the NARA figures 5.4, 5.6, 5.7, 5.30 a ...). The
  generic ones are refused by the topic's own mustSay rule ("350 refused (mustSay)"), on purpose.
- **BLOCKED: the 60+ pictures live in NARA's own catalog** (the same series on catalog.archives.gov, not copied to Commons).
  The NARA harvester (scripts/bank-sources.mjs `harvestNara`) needs the free `NARA_API_KEY` (NARA issues it by email); it is
  not set in this repository, so the run logged "nara: NARA_API_KEY not set, skipped". With the key, add it as a repository secret
  and re-run bank-build.yml (topic hyatt-regency-walkway); nothing else needs to change.
- The other nine banks were not rebuilt in this box, so their `bankTrusted` count is 0 (the field did not exist when they were built).
