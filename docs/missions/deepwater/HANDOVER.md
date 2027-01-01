# Deepwater: the first film to upload (handover, 1 Jan 2027, about 12:30 UTC)

## Running now
- `voice-film.yml` run **53135727203**, ref `claude/deepwater-film`, commit 9cfbd784, voice id `00000000-0000-4000-8000-000101011230`,
  selftest `script-26-deepwater-horizon-v5b`. Started about 12:10 UTC, takes about 5.7 h.
- Branch = `claude/grade-finish` + `claude/round-jan1` (ranking fix 12c6f4b7) + `claude/picture-supply` (#858) + script v5b.
- NOT yet checked: the ranking step. In the `film` job log there must be "Candidates:" and no "NOT RANKED"; else cancel and tell the boss.
- This film is for finding faults only, not the one to publish.

## Script v5b (docs/voices/v5/26-deepwater-horizon-v5b.{txt,facts.md,visuals.json}; v5 kept)
Names Deepwater Horizon in line 1; question at 0:19; no lecture over 15 s in the first 2 minutes; the rig's history and BP's record cut;
broken sentences fixed ("so close to destruction" of a destroyed rig). No new facts. Titles and thumbnail words for the upload kit:
`docs/research/DEEPWATER-LAUNCH.md` on origin/claude/research-why-people-watch.

## Better pictures (Picture Boss 6, by eye, lines 1-60; bank `deepwater-horizon`; line numbers of the v5b film he read)
- L1: dwh-clip-night-close / -far. L8: dwh-night-flares. L11: dwh-fire-boats or dwh-clip-night-close. L13: dwh-fire-boats, dwh-fire-close.
- L15/16: 3a2e08b9d35f82a9, 1bc54dbb0ac7bb1f. L18/20: dwh-cg-1095697 (a relief-well rig, not Deepwater itself).
- L43: dwh-fire-boats, report-8e4840e081c44856. L60: dwh-cg-1098147, dwh-cg-1098142.
- Wrong in the earlier film: L6 people in a room; L7-9 stock sea; L28 stock wetland; L30/34/35 oil slick before any spill; L32 stock boat;
  L38 protest sign; L52 Rush Limbaugh cartoon (#866 stops it); L53 static-kill diagram; L54-55 crane, containment chamber.
- Never the "Crew on deck secure the recovered equipment" clip as the crew before the blast: it is the recovery.
- Other lines of 1-60 need a drawing or card. Right already: L12, 14, 16, 22, 25.

## Order of work
1. When the run ends: first score (13 dimensions from `out/film.scorecard.json`), kept as the platform's honest number. Report it.
2. Look at every shot's mid-frame; list wrong ones (shot, time, line, why). Give each fault and its cause to Picture Boss 6/7 or docs/WORK-LOG.md.
3. ChatGPT draws the 46 lines of the first 60 (docs/missions/chatgpt/JOB-1-DEEPWATER-DRAWINGS.md on main); wait for its PR saying
   "READY FOR THE DEEPWATER FILM". Deadline **3 January 06:00 UTC**; after that go on without and tell the boss.
4. Make the film to publish: a new branch from latest main (has #863: the last look must not take the burning rig off the opening) + v5b + drawings.
5. Repair single shots with "Swap a shot". Check the first 10 s by eye.
6. Check the first 60 s and the upload kit against docs/research/YOUTUBE-RULES.md section 4 (stake before numbers, one question by 60 s,
   no more than 15 s without a person, danger or clock); list failures by second; if the narration is the fault, name the lines.
   Three thumbnails from the thumbnail session's new work, not the old set.
7. Film ready to watch for the owner by **4 January**. Publish nothing.

## Bars
0 wrong pictures; none repeated within 60 s; every dimension 7 or more, mean 8 or more; watched start to end. The repaired score is
reported apart and marked "repaired by hand". Pictures house bar 85 % line-match; never loosen a bar or a judge.

## Commands
- Start: `gh api -X POST repos/sayedmuntasim3-cmd/ai.x.com/actions/workflows/voice-film.yml/dispatches -f ref=BRANCH
  -f 'inputs[voice_id]=00000000-0000-4000-8000-<12 new digits>' -f 'inputs[ticket]=selftest'
  -f 'inputs[selftest]=script-26-deepwater-horizon-v5b' -f 'inputs[topic]=Deepwater Horizon'`
- Artifacts: `gh api repos/.../actions/runs/RUN/artifacts`; `voice-<id>-film` (scorecard, timeline, ~40-80 MB), `film-<id>` (mp4).
- Job log: `gh api repos/.../actions/runs/RUN/jobs`, then `gh api repos/.../actions/jobs/JOB/logs`.
- Swap a shot: POST /api/voice/:id/swaps (studio key; worker/voice-api.mjs) or the workflow's `swaps` input. Faults by eye: one labelled
  set of run 53097949687 is on branch claude/eye-labels-53097949687.

## Traps
- A self-test film is not sent to the studio, so "Swap a shot" may not work on it (NOT checked). Settle this before making the publish film.
- A `@0-4` cut never narrates the failure, so the before-failure picture rules are off there.
- The eyes judge may reach under 80 % of shots; the planned "name their line" number is not the screen.
- Background commands are stopped after 2 h at most: wait inside that and start one more when needed. No force-push, delete nothing.
