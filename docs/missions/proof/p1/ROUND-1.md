# P1 round 1 — the first film, judged against the best

Date: 1 Dec 2026 · Branch `freebuff/2e64957d9bd2c99fbbd911e7` · Base: `main` @ `668f252`
(round 3: A1 A2 A3 C1 D1 Q4 L1 B1–B4 D2 D3 PR #150, A4).

## 1. The film run: not started from this sandbox, and why

A real film cannot be dispatched from this VM. Checked, not assumed:

| What a run needs | State here |
|---|---|
| `gh` CLI | not installed (`which gh` empty) |
| a GitHub token in the environment | none (`GH_TOKEN`/`GITHUB_TOKEN` unset) |
| the studio key that `/api/voice` takes | not held, and it must never be pasted into a chat |
| reading a finished run's artifacts | the repo is public, so run *metadata* is readable anonymously, but artifacts answer `401` (checked on run `46578204407`, today's panama-canal film) |

So this round is the audit + the code fix + the narration, and the film itself is started by the owner on his
phone in two minutes (exact steps in `FINAL.md` §3, in Bangla). Nothing below is written as if a film ran.

For the record, the platform's own daily film is alive: **run 46578204407, "Daily film panama-canal",
2026-12-01 04:46 UTC, success**, after run 46536728225 (hoover-dam, 30 Nov) — the path works; it just cannot be
pointed at the handwritten first film (see §3).

## 2. What the first film is, measured from its script

`docs/first-film/deepwater-horizon/script.json` — 2,391 words, 10 chapters, 16.8 min at 142 wpm.
These are plan numbers, not film numbers; the film numbers need the film.

| Measure | Value | Note |
|---|---|---|
| Chapters | 10, one every ~101 s of speech | measured winners turn every 383 s; the film is 3.8× faster |
| First number spoken | 0.0 s | winners' median 15 s |
| Stated stake ("Eleven men will not come home") | 41 s | P1 target ~33 s; the two closest comparators stake at 1 s |
| Central question | 70 s | winners ask it as the last sentence of the open |
| Words per chapter | 177–293 | one chapter (177 w) is under the 220-word floor the others hold |
| Visual hints | 6–8 per chapter, 66 in the film | 1 per 1.5 sentences; a hint list, not a shot list |
| Designed pictures in the script | a card, a rising line chart, a drawn cross-section of the well, an annotated BOP, a timeline of the 87 days | if all survive planning: ~1 per 100 s, against a 1.2/min floor |

## 3. The blocker fixed in this round

**`render/daily-script.mjs` `writeScript()` ignored `topic.written`.** For `deepwater-horizon` it went to
Wikipedia and asked the free brain to write a fresh 40-minute script — overwriting the owner's words that
`worker/daily-film.mjs` promises to protect ("the writer must never generate a second version of a film
someone wrote by hand"). Every path that named the first film would therefore have filmed the wrong script,
and would have burned the free brain's day to do it.

Fix, wired into the existing path, no new path:

- `writeScript()` returns `writtenFilm(...)` when the topic carries `written`: it reads the file, refuses an
  empty chapter, an empty film or a film under 400 words (the critic's two-minute floor), and copies the
  script into `run/script.json` and `run/script.md` **unchanged**.
- No brain call, no Wikipedia fetch, no story critic (those exist to police model-written words; the owner's
  words are not rewritten).
- The rest of the daily voice job already reads `run/script.json`, so narration and everything after it are
  untouched.

Proof (run here, real files):

```
$ node render/daily-script.mjs --topic deepwater-horizon --out /tmp/written-run
script: 2391 words, 10 parts, the owner's written film, narrated as written
script: 2391 words, 10 parts, 0 brain calls (), 0 min
```
(`BLOCK: POST /progress failed` follows it: that call needs the Worker ticket the daily job holds, and a
standalone run has none. It happens after the script is written and does not touch it.)

Tests: `node --test render/daily-script.test.mjs` → **14 pass, 0 fail**, including the two new ones:

- *a written film is copied into the run as written, with no brain call and no source fetch* — the brain and
  the fetch are both traps that throw if called; the copied `script.json` deep-equals the owner's file.
- *a written film with nothing to narrate is refused, not half-filmed* — an empty chapter and a 2-sentence
  film are both rejected with their reason.

## 4. The narration, made here

The narrator is the one the platform uses (Kokoro-82M, `render/kokoro_tts.py`, A4's documentary read and
voice master, parallel pool), run in this VM with no key of any kind:

```
node render/daily-voice.mjs --run ~/p1run \
  --script docs/first-film/deepwater-horizon/script.json \
  --out ~/p1run/narration.mp3 --workers 2
```

Measured on the finished file (ffmpeg `ebur128`, `ffprobe`) — numbers in `FINAL.md` §1, filled when the render
ends. This is the recording the owner uploads on the Voiceover tab; the film is then made by
`voice-film.yml`, the product path that is live in production today.

## 5. What this round does NOT claim

- No Deepwater film exists yet, so **no critic findings, no `summary.vision` (scored X of Y), no relevance %,
  no black-frame count, no LRA, no cue %, no minutes per stage, no V8 coverage, no D1 judge score and no
  5 gaps** are reported here. They are the input to round 2 and are left blank rather than invented.
- The contact sheet does not exist yet. The 2 s/frame check is the first thing round 2 does.
- The comparison in `GAPS.md` is script-plan against measured winners, and says so in every row.
- The narration is a measurement of the *voice*, not of the film's mix.

## 6. Next round (as soon as a film exists)

1. Pull the report: critic findings, vision score, relevance, black/empty, LRA, cue %, per-stage minutes, V8
   coverage, judge score and its 5 gaps → `ROUND-2.md` with the run link.
2. Contact sheet at 2 s/frame; check no black, no logo, no letterboxed picture, no repeat, every picture
   fitting its sentence.
3. Take the biggest blocker the critic or the judge names — not the one that looks easiest — fix it with a
   test, and make the film again.
