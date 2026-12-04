# Voiceover port log (4 Dec 2026)

The owner's task (VOICE-AGENTS-PORT.md) moved the Idea-film agents into the voiceover film, in order.
This page lists every role moved, the file it runs in, its test, and what it changes in a real film.
Everything here is free code; no paid API, no Claude API. No gate, critic or test threshold was lowered,
and one role that already did its job in code was extended, never rebuilt: the voice master
(`engine/src/voice-chain.mjs`, `engine/src/voice-master.mjs`) already runs the cleaning chain.

Not touched (other workers own them): `engine/src/research-crew.mjs`, the Boss review round and viewer
panel, and `engine/src/voice-visuals.mjs` picture planning.

## Part 1 — the upload kit (squad 10, Viral SEO & Thumbnails)

| Role | File | Test | What it changes in a real film |
|---|---|---|---|
| audience-title | `engine/src/upload-kit.mjs` `rankedTitles`, `titleCheck` | `engine/test/upload-kit.test.mjs` | ten ranked titles, each under squad 10's rules (3-8 words, one all-caps word, a number or a stake, no bait, no unsourced accusation), plus the title contract: the first 30 s must pay the title off or the check fails |
| audience-metadata | `engine/src/upload-kit.mjs` `descriptionFor` | `upload-kit.test.mjs` | the description: two hook lines, the chapters, the pictures by domain and title, the attribution, the AI disclosure line |
| audience-thumbnail | `engine/src/upload-kit.mjs` `uploadKit` (briefs) + `render/thumbnails.mjs` (style gate) | `upload-kit.test.mjs` | TH-A/TH-B/TH-C in the kit; 1280×720, 2-4 words, the style gate refuses a broken brief |
| audience-midpoint | `engine/src/upload-kit.mjs` `midFilmRehook` | `upload-kit.test.mjs` | one re-hook line from the scene nearest the film's middle, with its timecode |
| audience-cta | `engine/src/upload-kit.mjs` `descriptionFor` (CTA slot) | `upload-kit.test.mjs` | a call-to-action slot at the end of the description the owner fills |
| story-chapter-arc | `engine/src/upload-kit.mjs` `chaptersFor` | `upload-kit.test.mjs` | chapters cut from the real scene timings: first at 0:00, at least three, each 10 s or more, at most 15 |
| audience-platform-specs | `engine/src/upload-kit.mjs` `KIT` | `upload-kit.test.mjs` | the numbers the film is packaged to: thumbnails read at 168×94, captions 2 lines × 42 characters, chapters from 0:00 |

The kit is written by `local/voice-film.mjs` as `upload-kit.json` and `upload-kit.md`, and shown on the
film page in the studio (`engine/src/film-page.mjs`, section "Upload kit"). Never a promise of views:
the check `no-view-promise` reads the title, the description and the pinned comment.

## Part 2 — safe for YouTube and advertisers

| Role | File | Test | What it changes in a real film |
|---|---|---|---|
| quality-defamation | `engine/src/film-safety.mjs` `safetyAdvice` | `engine/test/film-safety.test.mjs` | the timecode of every accusation about a named person with no court or regulator finding, as advice |
| quality-sensitive-context | `engine/src/film-safety.mjs` | `film-safety.test.mjs` | graphic deaths flagged with their timecode; a victim's picture refused by the picture step (`refusesVictimPicture`), and the privacy note names who needs a release |
| quality-claim-language | `engine/src/film-safety.mjs` | `film-safety.test.mjs` | absolute claims ("the worst", "the only") with no source, with their timecode |

His words are never edited: a finding carries advice, never rewritten text. The findings go into
`upload-kit.md` under "Safe for YouTube and advertisers", and into `upload-kit.json` under `safety`.

## Part 3 — the owner's own voice, cleaned

| Role | File | Test | What it changes in a real film |
|---|---|---|---|
| voice-voice-guardian | `engine/src/voice-repair.mjs` `repairDecision` | `engine/test/voice-repair.test.mjs` | the cleaned voice is measured against the recording; the voice-to-noise gap may not fall more than 1 dB |
| voice-tone-dynamics | `engine/src/voice-repair.mjs` | `voice-repair.test.mjs` | the loudness range (LRA) is never lowered by more than 0.5 LU |
| voice-repair-engineer (was planned) | `engine/src/voice-repair.mjs` (judgement) + `engine/src/voice-chain.mjs` / `voice-master.mjs` (the chain) | `voice-repair.test.mjs` | when the cleaning measures worse, the original recording is the film's voice (`voice-repair.json` says why); target -14 LUFS, true peak under the ceiling |

The chain itself was not rebuilt: it already runs de-clip, gentle noise reduction, high-pass, a light
compressor, de-ess, -14 LUFS and a true-peak limiter. What was missing and is now built is the
judgement, wired in `local/voice-film.mjs` `master()`.

## Part 4 — pictures that look like a real documentary

| Role | File | Test | What it changes in a real film |
|---|---|---|---|
| cinematography-shot-variety | `engine/src/picture-craft.mjs` `shotMix` | `engine/test/picture-craft.test.mjs` | wide, medium and close measured on the shot plan; one size over 70 % is a finding |
| cinematography-environment | `engine/src/picture-craft.mjs` `environmentOpenings` | `picture-craft.test.mjs` | every chapter's first picture must be a place, a map or a wide frame, else a finding that the auto-fix re-picks |
| footage-provider-coverage | `engine/src/picture-craft.mjs` `providerCoverage` | `picture-craft.test.mjs` | pictures per source with the archive share, so the owner sees archives used before stock |
| color-archive-grade | `engine/src/picture-craft.mjs` `archiveGrade`, `gradeAsArchive`; `render/render-film.mjs` | `picture-craft.test.mjs` | archive stills are restored first in the chain (denoise, deband, sharpen, a clean lanczos upscale of a small still); a stock picture or a clip is never graded as archive |

The repeat rule (`engine/src/footage-variety.mjs` `REPEAT_RULE`) is reported, never changed, and the
report is written as `picture-craft.json`.

## Part 5 — captions

| Role | File | Test | What it changes in a real film |
|---|---|---|---|
| quality-subtitle-text | `engine/src/subtitles.mjs` `subtitlesFor` | `engine/test/subtitles.test.mjs` | `film.srt` from the real word timings: at most 2 lines of 42 characters, no line ends on a weak word, cues 0.8-7 s and never overlapping, names take the script's spelling |

## What is not verified here (honest limits)

- No real film was run in this session: the code paths and the tests pass, but a film has not been
  rendered end to end, and the archive grade's ffmpeg chain has not been drawn on a real photograph.
- `render/thumbnails.mjs` drawing the three thumbnails needs ffmpeg; the kit carries the briefs, the
  drawing itself was not run here.
- The Cloudflare preview and production checks belong to the PR, once CI has run.
