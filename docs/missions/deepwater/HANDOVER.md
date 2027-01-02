# Deepwater: handover (2 Jan 2027, 12:30 UTC; branch `claude/deepwater-film-3`)

## Now (read this first)
- In main: #961, #969, #972 (pictures and cards on empty lines; stretches over 6 s with nothing said on screen: 24 / 278 s -> 16 / 159 s
  by replay), #971 (loosened picture rules). PR 975 (rig view at 4 changes of place, one name card per person from `people`) waits for CI;
  the Boss lands it. None of this has run on a film.
- Night segment: NOT yet started (Teton run 53283047503 was still running). A watcher in the session dispatches it when that run ends.
  Check the run list of `voice-film.yml` for voice id `00000000-0000-4000-8000-5e6000002603`; write the number here.
  Dispatch by hand: ref main, voice_id above, ticket `selftest`, kind `narration`, ext `wav`, topic `Deepwater Horizon`,
  selftest `script-26-deepwater-horizon-v5d@11.8-16.8+eyes`.
- Whole film: NOT started. If the segment goes well, the same dispatch with selftest `script-26-deepwater-horizon-v5d+eyes` and a new
  5e6 voice id, from main. Never two judged films at once.
- After the segment: one frame per ten seconds, count wrong / topic-only / empty shots by eye; compare with run 53217443717 (pictures 4.7).
- Open: "3D reconstruction" label on the rig view (same small label as the cinema shots; next PR after 975). Night 3D shots
  (`NIGHT-3D-SHOTS.md`) are built by other sessions and attach through `engine/data/cinema/deepwater-horizon.json`.
  Casting of true portraits or signs: PR 973, another session, same `people` entry.

---

## Older (1 Jan)
# Deepwater: handover (1 Jan 2027, about 19:40 UTC; branch `claude/deepwater-film`)

## Where it stands
- Full run 53135727203 (v5b, commit 9cfbd784): 8.3/10 mean, DRAFT. Pictures 1, animation 6. 228 of 452 shots wrong or weak by eye:
  `docs/missions/deepwater/RUN-53135727203-FAULTS.md`. It ran with outside eyes, brain and drawings off (self-test share used up);
  the log shows "Candidates:" and no "NOT RANKED". Reported to MASTER BOSS.
- Artifacts of that run: `voice-00000000-0000-4000-8000-000101011230-film` (scorecard, timeline; 76 MB), `film-...` (mp4, 700 MB).
- **Label fix (fix 1): NOT started.** **Side-by-side: NOT done.** **Voice round: only partly (below).**

## The split (MASTER BOSS, 1 Jan 18:38)
- This lane: fix 1 only, as a general rule: no name, place or number label on a picture not proven to show it; the named dead never
  over an oil slick or a stranger. Prove it by replay on this film's records, merge through a PR.
- Picture Boss 9: fixes 2 and 3 (protest/politics, order of events, officials as crew). Do not touch them. Job 1 session merges #887.

## Next, in order
1. The label fix. Cases to replay: "First rig" on the burning Horizon (4:35, 4:39; SC0039-2), "Horizon" on a fishery-closure map (4:42),
   "Randy Ezell" on a protest band (8:46), "Andrea Fleytas" on other officers (14:03), "3 men" (6:20), "100 survivors" (13:54) and
   "11 men" (16:47) on strangers, the dead's names over an oil slick (16:49-17:00, SC0138). Causes not yet looked up in the code.
2. Voice round: `docs/voices/v5/26-deepwater-horizon-v5c.{txt,facts.md,visuals.json}` has the BP supervisors line (UPI, as recorded in
   DEEPWATER-LAUNCH.md; page not re-read). The number up front is already there ("Eleven men died", heard at 0:08). Film name: title
   already says Deepwater Horizon. Still to do: cut weak passages from 26:52 towards 23 minutes, facts unchanged; then voice once.
3. Side-by-side of THIS cut with three top films of the craft ledger: first 30 s, one explanation, climax, ending; who wins and why.
4. One message to MASTER BOSS when the fix is merged and the side-by-side is written.
5. Do NOT start the final film until fixes 1, 2, 3 and #887 are in main and a segment of the worst stretch (outside eyes on) shows
   pictures 8 or more. 4 January no longer binds; quality does.

## For the final film
- A self-test film has no saved narration, so "Swap a shot" will not work on it (read from the code, not run). Make the final one a real
  studio film (upload the narration; the studio renders `main`, so script and drawings must be merged first). The studio API answers
  through this environment's proxy (GET /api/voice returned 200).
- Gate: all 13 dimensions 8+, all pictures judged, side-by-side not losing, watched start to end. Thumbnail C is weak. Publish nothing.

## Update, 1 Jan about 21:10 UTC
- Merged (PR 917): label proof (`engine/src/label-proof.mjs`), `SIDE-BY-SIDE.md`, script **v5d** (about 23 min; use it from now on).
- #887 and Picture Boss 10 (#913) are in main. Next: after 00:00 UTC (outside eyes' share resets) one segment,
  `selftest=script-26-deepwater-horizon-v5d@11.8-16.8+eyes`, new 5e6 voice id, ref main. Segment uses a test narrator;
  the final film is a real studio film narrated by Victor.

## Armed, 1 Jan 22:30 UTC
- Held full film (studio record `1acb4c34-a54d-4303-874b-d7c61b564d97`, Victor, 22 min 47 s, script saved): not started.
- Segment run 53209243200 (v5d @11.8-16.8, `+eyes+wait+then`): waits until 00:01 UTC, then releases the held film by itself.
- If the `then` job fails, start it: `POST /api/voice/<id>/start-held` (studio key).
- After the segment: read its scores, report; full film only labelled "Ready" at 13 of 13 at 8+, else draft.
