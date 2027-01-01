# Research handover (1 Jan 2027)

Read first: `WHY-PEOPLE-WATCH.md`, then `DEEPWATER-LAUNCH.md`.

## Done
- Hits against misses on 1,672 videos; comments; Deepwater launch sheet (already in main).
- Openings, 6 hits against 6 misses (`data/openings-hits-misses.json`, section 9): no difference that holds, no new rule.
  The films are the ids in that file; do not ask Gemini for them again.
- Fast new channels (section 10): one thumbnail template on strong and weak films; no common length or title form.
- Watcher route tries the next Gemini model when one is overloaded (with test).

## Open
- Deepwater sheet: any last change is due by **3 January 12:00 UTC**. As of 1 Jan nothing in the research calls for one.
- The sheet's script line fixes (first 60 seconds, broken lines, the manslaughter sentence) were not yet in
  `docs/voices/v5/26-deepwater-horizon-v5.txt`. The script owner's work; check before the voice is made.
- The finished film has not been watched by this research.
- The hook check rejects some Gemini answers ("firstMapAtSec out of range", "titlePromisePaidAtSec out of range"), so some
  films get no opening record. Not changed.
- After five published films: replace borrowed numbers with our own click rate and retention.

## Next step
Before 3 Jan 12:00 UTC: read the v5 Deepwater script and the sheet side by side, and change the sheet only if something differs.
