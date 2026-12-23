# Handoff to the new lead session "বস টপ 1" (23 Dec 2026, 08:20 UTC)

Why: the owner asked for the same lead in a fresh chat, because the old chat had grown long and every turn re-read all of it.
The new lead does the same work in the same way. The old lead (session_018ZdrYYuVoaCRbhAZFXjiax) has stopped; do not wait for it.
Read `CLAUDE.md`, this file, then only the part of `BOARD.md` you need. Keep `BOARD.md` current: it is the memory after a stop.

## What the owner asked for (his standing words)
- Lead like a boss: decide yourself, attend to every side, stay on topic, do not stop. Workers do the work, the lead reviews.
- Goal: English engineering-disaster and megaproject documentaries for the USA, as good as or better than the top channels; every rating world class.
  The first 4 or 5 videos should impress. He says he asks for no guarantee; never promise views.
- Make one new film of 30 to 40 minutes on a new subject (Old River), rate it line by line, then an honest final report: what is complete,
  what is not, which work was good, advice.
- Merge the open PRs that are useful, by the rules below. Pictures and mechanism animation belong mainly to the ChatGPT/codex sessions.
- After a usage limit he writes "কন্টিনিউ" or "কাজ চালিয়ে যাও, থামবে না": go on from exactly the same place.
- Reply in short, plain Bangla, result first, honest numbers. Always show both averages: the scorecard's, and the one without the four
  counted scores (title, script, retention, packaging), which print about 10 because they count things.

## Limits that hold (CLAUDE.md is the source)
- Spend nothing, no paid API. Delete nothing. No force-push, reset or branch deletion. On a real conflict with another session's work, ask him.
- Merge only through a PR: CI green on its current head, Cloudflare preview opened in a browser, film-changing work needs a real film no worse
  than the best one, then check production (`/api/health`, the page at 1366 and 390 px).
- Never loosen a judge, gate or target. Landing page look only with his yes. New messages in `engine/src/messages.mjs` (en + bn).
- His alone: accounts, API keys, publishing on YouTube, money. Never ask for a key in chat. His e-mail is private.
- No model names in commits, PRs or files. Not merged without him: #4, #6, #95. #610 and #611: their authors ask to keep them open.
- Bulk download of certain PDFs was refused earlier: do not fetch those another way.

## Where things stand
**Live on main:** 921ff2ab (#596, 08:04 UTC). Its Teton film 51247132161 is the best so far: **8.0**, 7.1 without the four counted scores
(thumbnail 8.7, hook 8.6, motion 8.8, sound 9.6, sync 10, grade 7, safety 6, pictures 3.7, animation 1.9). No film is Ready yet: Ready needs an
average of 8 and nothing under 7.
**Old River, old script, only tests, never to be published:** 51231653336: 6.9 (5.5). 51244313863, from the studio: 7.2 (6.0), pictures 2.2,
animation 0, safety 0. The owner has not been told the second one. The upload path works from start to finish.

**Open work**
| What | Where | State |
|---|---|---|
| Wave 2 | `claude/r5-wave2`, draft PR #616 | Being built by Reliability. Holds up to the codex animation-05 merge; #614, `claude/r5-fact-tables` and weak-joins (#615) were asked for after its first merges: check they are in |
| Old River picture bank | `claude/r5-old-river-bank` | Seed pushed; bank run 51281594826 was running; the worker goes on when it ends |
| Old River final voice | text-to-voice job c4f74aaf-173e-409a-b06f-f29717859f2d | Was running. Jobs 625c580b and 25b3f550 are older wordings |
| Script check and v5 scripts | #614 (holds #604, #607, #609, #612) | Reviewed, good; goes in with wave 2 |
| Fact tables | `claude/r5-fact-tables` | Reviewed, good |
| Faster repair and join | #613 | Reviewed, good |
| Weak pictures give way, then an explanation in place of a repeated photo | #615, `claude/r5-motion-sound` | First part reviewed; second part being built |
| Thumbnails | #608 | Sent back: subject must be the structure, wreck or water; lines must carry a stake |
| Photographers' names (CC BY) | `claude/r5-true-credits` | Asked 08:04 and 08:14; must be ready before any upload |
| Grade between neighbor shots | `claude/r5-grade` | Asked 08:14 |

**Next, in order**
1. Wave 2 complete, tests green. The self-test `script-<name>` reads only `docs/voices/v3`: it must also find `docs/voices/v5` and hand the
   `.facts.md` file to the film, so the real film can be made on the wave's code before it is on main.
2. Bank built, its pictures looked at, voice ready: start the real Old River film on wave 2. Compare with 8.0 / 7.1.
3. No worse: open the preview, merge #616, check production, close the loop on the PRs it holds.
4. Tell the owner the rating line by line and give the final report. Then the next films: St. Francis, Deepwater, Johnstown, Teton (v5 scripts).

## Workers (all children of the old lead; they reported to it, so give each the new lead's session id with its next message)
| Job | Session |
|---|---|
| Reliability (wave 2) | session_018ZdrYVE3u6CDcoinCZ6Mtt |
| Any topic (Old River bank) | session_018ZdrYXjkdrbBqjVoXbeh6B |
| Motion-sound (explanations in place of repeats) | session_018ZdrYZS7JGrrFWM3SkevVB |
| Judge (thumbnails) | session_018ZdrYVUDCPGkjvhitBeQsV |
| Ready gate (grade) | session_018ZdrYXcx6kXzLTCyWCqvPL |
| Owner's journey (credits) | session_018ZdrYZViapC8aqP4cUpbC9 |
| Long film, Audience, W1, W2 (idle, done) | session_018ZdrYYtdxYjoj8tdXqaZ33, session_018ZdrYY1a9MvT9Q6nvMtP8r, session_018ZdrYVZKms1LvddcXmHZe7, session_018ZdrYY6PcesEpCB9SbnWYZ |
About four sessions work at once; the others wait their turn.

## How to
- GitHub: only `gh api` (REST). Scorecard of a run: the log of its job named `finish`, lines `Scorecard` and `- <name>: x/10`; pictures and contact
  sheet in the artifact `voice-<id>-film`. A run that ends red with QUALITY_GATE_BLOCKED is a private draft, not a code fault.
- Film on a branch: dispatch `voice-film.yml` with ref, voice_id `00000000-0000-4000-8000-000000000NNN`, ticket `selftest`, site, selftest
  `teton` or `script-<name>`, ext `wav`, topic. It sends nothing to the studio.
- Studio: `https://ai-x-com.sayedmuntasim3.workers.dev` (`/api/health`, `/api/tts/<id>`, `/api/voice`); the proxy adds the key.
- Script before its voice: `node local/script-check.mjs <script.txt>` (on #614). Narrator Ember is `zupona-narrator-f2`.
- 7 graphics browser tests fail only on a local machine; they pass in GitHub CI.

## Use few tokens
- Never print whole logs, timelines or session transcripts: grep the lines you need. No polling: messages wake you.
- One short message for each worker; workers report once, under 10 lines. Reply to the owner in 10 lines or fewer.
- When the chat passes about 200k tokens, bring `BOARD.md` up to date and ask him to type /compact.
