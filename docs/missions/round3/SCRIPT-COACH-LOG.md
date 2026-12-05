# Script coach and the channel that learns: what was built, what was measured, what was not

The task: **the owner gets a marked-up coach report on any script before he records**, any new topic
gets an automatic shot script, and a published film feeds its own retention lessons back (BIG-4,
`docs/missions/round3/`). Four parts, in order, one PR each. This log is filled as each part lands,
so nothing here is a claim about work that is not in `main`.

## Part 1. The Script Coach (this PR)

### Changed
- `engine/src/script-coach.mjs` (new, pure: browser and Node, no server, no key, no network):
  - **Rules in code**, each with a mark, a reason and one suggested rewrite (the owner's words are
    never rewritten): the disaster named in the first 30 s of read time; the first number or name
    inside 30 s; an open loop at least every 90 s (the ending's tail is not a gap); a re-hook near the
    middle (10 % of the film, at least 30 s); sentences over 38 words; an acronym never written out
    (its full name spelled before it is accepted); an absolute claim; a living person or company
    blamed with no source; every number with no source in the draft or its own shot script; a year its
    shot script does not carry; chapters he marks, against the ledger's 121 s chapter.
  - **Score card**: hook, open loops, pace, clarity, facts, safety, each measured 0-10. A rule that
    cannot be measured (no topic, no chapter marks, no shot script) is null and named as unmeasured,
    never quietly passed.
  - **The free-brain pass** (`coachWithBrain`): one optional pass through the owner's own free brain.
    The brain's quotes must be in the draft word for word; an invented quote is dropped, and a brain
    that fails changes nothing. The code's marks always stand.
  - Read time 2.4 words a second (145 a minute), the same number the shot script counts.
- `engine/src/messages.mjs`: every new message in en + bn (the marks, the fixes, the score names,
  the unmeasured reasons, the tab).
- `public/studio/`: a third tab, **Script coach** (the landing look is unchanged): topic, paste or
  drop a .txt draft, check, score card, marked text, every mark with Accept / Ignore, a report
  download, and the one free-brain pass (it asks for the same studio token as the film form).
  `public/studio/engine/` is the synced copy.
- `worker/index.mjs`: `POST /api/coach` (Bearer `STUDIO_TOKEN`) runs only the optional free-brain
  pass; the code itself runs in the page.
- `local/coach-voices.mjs`: writes the ten reports to `docs/missions/round3/script-coach/` and
  `INDEX.md`, and `--check` fails when a report drifts.
- `engine/src/agent-roster.mjs`: the 13 roles the coach wires (research fact ledger, date check,
  statistics, counterevidence; story chapter arc, open loops, narration, continuity; screenplay hook
  doctor, realism auditor; quality claim language, defamation; audience midpoint) now name the coach
  in their `ROLE_STATUS` note. The studio's copy is synced.

### Measured (this machine, 4 Dec 2026)
- `node --test engine/test/script-coach.test.mjs`: **16 of 16 pass**, including the ten recorded
  drafts, the saved reports vs a fresh run, and the brain pass (a real quote survives, an invented
  one is dropped, a failing brain changes nothing).
- The ten drafts: every score measured on all ten (6 of 6 each); they are marked with the code:
  - hook: 9 of 10 score 10 (St. Francis scores 7: the name lands late);
  - open loops: 5-7 of 10, the same weakness in every draft (the first real question often lands
    after the first minute);
  - pace 9-10, clarity 8-10 (NTSB and NIST are never written out in two drafts);
  - facts 10 for all ten: their own shot scripts carry every number and year, so the coach does not
    invent a source, it says the film's script does;
  - safety 3-10: "never", "nobody" and "proof" are the usual absolute claims.
- Chapters are unmeasured on all ten: a draft with no chapter marks has no chapter lengths, and the
  report says so instead of scoring zero chapters.
- `cd engine && npm test`: **796 pass, 0 fail**; `npm run typecheck`: 0; `npm run check` (wrangler
  dry-run): 0; `npm run sync`: 109 modules.
- The root `npm test` on this VM: 505 tests, 460 pass, 3 fail, all of them the machine, not the
  change: `spawnSync ffmpeg ENOENT` (no ffmpeg here) and two motion-kit browser tests
  (`chrome-headless-shell` cannot start: the system libraries Playwright needs are not installed and
  there is no root). CI installs both with `npx playwright install --with-deps chromium` and
  `apt-get install ffmpeg`; the engine suite they belong to passes here.

### Not measured
- **No recording was heard and no frame was rendered**: this VM has no audio for the ten voices and
  no ffmpeg. The coach measures words and read time, not the delivery.
- The free-brain pass was tested with a fake brain, not the owner's real free brain: no key is set on
  this machine. The studio shows it as one optional button; the code-only marks never need it.

## Part 2. Shot script from any new script, automatically
Not started.

## Part 3. The channel learns from its own viewers

New module: `engine/src/retention-doctor.mjs` — classifies each retention dip from the film's own data:
- picture-mismatch, long-hold, text-card, slow-line, music-drop, promise-unpaid.
- `classifyDip()`: classifies a single dip based on context (shotSeconds, hasTextCard, musicGain, etc.).
- `classifyDips()`: classifies a list of dips with optional context provider.
- `lessonFromDip()`: builds a lesson entry for the craft ledger (type, at, lossPct, perMinute, lesson in en+bn).
- 9 tests, all passing.

The retention module (`engine/src/retention.mjs`) already maps retention curves to scenes/shots. The
audience-retention-doctor adds classification on top. Writing lessons into the craft ledger as "own channel"
entries weighted above other channels (once 3+ films) is the next integration step.

Still open: shot script from any new script (Part 2), craft ledger "own channel" weighting, film page display of lessons.

## Part 4. Report and docs
This file is part 4's record for part 1; the remaining parts append their own sections when they land.
