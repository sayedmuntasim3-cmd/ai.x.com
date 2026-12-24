# Voice system (System B): any voice file to a film

Next phase (owner, 13 Nov 2026): the Quran recitation documentary, `docs/QURAN_DOCUMENTARY.md`.

The owner gives a voice file (own recording, ElevenLabs, anything ffmpeg reads).
The system first understands it, then plans pictures scene by scene and makes
the film. **The spoken words are never changed**: code puts them back and
checks them; no model is trusted with them.

## Pipeline

| Step | What happens | Where |
|---|---|---|
| 1 Intake | ffmpeg makes a 16 kHz mono WAV *copy* for listening machines; the original file is kept untouched for the film. Voice report: duration, loudness (LUFS), true peak, clipping, silence share, SNR, problems | `local/voice-film.mjs` (`--audio`), reuses `engine/src/wav.mjs`, `engine/src/loudness.mjs` |
| 2 Words | `transcribe` gives `{language, engine, model, modelVersion, words:[{text,start,end,confidence}]}`. Engines: faster-whisper (word timestamps, best), pocketsphinx (weak, but its model ships inside the pip wheel, so it runs where model hosts are blocked), or the transcript that came with the voice (ElevenLabs alignment, SRT, VTT, Whisper JSON) | `local/stt/transcribe.py`, `engine/src/transcript.mjs` |
| 3 Understand | language (`detectLanguage`), kind: Quran recitation (`matchRecitation` against Tanzil: exact ayat, per-ayah times) or narration (`classifyInput`); narration is cut into scenes on word times (`splitVoiceScenes`); structure summary: topic words, sections, named people, places, dates | `engine/src/voice-understand.mjs` |
| 4 Pictures | the brain fills only ANCHOR, SHOTS, LOOK of a skeleton whose times and NARR are fixed; `restoreVoiceFields` then `checkVoiceChapter` must find no changed word. No brain: a plan from the scene's own nouns. Media from keyless free providers first; a licence is recorded per asset. Quran: `quran-visual-adab-guard` | `engine/src/voice-visuals.mjs` |
| 5 Render | the voice is the only narration track; captions from the recording's own word times | `render/` (one-track path) |

## Interfaces (all pure, browser + Node, except step 1-2 runners)

- `normalizeTranscript(raw, {format})` → transcript; `checkTranscript(t, seconds)` → problems.
- `understandVoice({transcript, totalSeconds, kind, quranIndex, surahNames})` →
  `{kind, language, classification, scenes | quranPlan, structure, problems}`.
- `planVoiceVisuals({understanding, brain?, providers?})` → per scene `{sc, start, end, narration, shots, assets[{url, licence, source}]}` + `findings`.
- `quranVisualAdabGuard({plan, assets, meanings})` → problems + gaps.

## Reused, not rewritten

`voice-scenes.mjs`, `voice-plan.mjs` (chain, NEVER_DONE_TO_A_VOICE), `content-intel.mjs`,
`quran.mjs`, `quran-film.mjs`, `film-media.mjs` providers, `loudness.mjs`, `wav.mjs`,
`canSee`/`canSearch` (no stage assumes Claude), `messages.mjs` (every new message en + bn).

## Rules held in code

1. Words: scene NARR equals the transcript's words (case and punctuation aside), in order, none added or dropped.
2. Time: scenes run 0 → end of recording, no gap, no overlap; times come from words, never from a model.
3. The voice is never sped up, slowed, re-ordered or re-synthesised; Quran is never synthesised.
4. Quran: no music, SFX or ambience; no living beings, faces or AI pictures; on-screen text is verbatim Tanzil; a meaning line only from a translation whose licence is recorded and allows it, otherwise the gap is reported, never filled.
5. Every asset carries its licence; an asset without a free licence is refused.

## Exit criteria

- A public-domain English recording runs steps 1-4 from the command line; the words-unchanged check passes in code and a test.
- Transcript adapters tested with recorded fixtures (Whisper JSON, ElevenLabs alignment, SRT, VTT).
- Live speech-to-text reported only where it really ran, with engine, model and version.

## Open risks

- This cloud box cannot reach model hosts (Hugging Face) or archive.org's file servers, so faster-whisper cannot run here; it runs on the owner's PC or a GitHub runner.
- pocketsphinx is much weaker than Whisper: good enough to prove the path, not for a film.
- General STT is weak on Quran recitation; a Quran-tuned model is still needed (matching tolerates slips, but not a bad transcript).
- No licensed Quran translation is bundled yet; meanings stay a reported gap.
- Picture choice without a seeing brain uses titles and tags only (`canSee` false): it cannot judge a picture.

## State (12 Nov 2026, verified by running it)

Run: `node local/voice-film.mjs --audio a.mp3 --stt faster-whisper [--script text.txt] [--topic "..."] [--media]`,
then `node render/render-film.mjs --run voice-runs/a --out film.mp4 --one-track a.mp3 --words voice-runs/a/words.json`.

- Real faster-whisper (small.en) on the LibriVox Gettysburg Address: GitHub Actions run 43270503417 (`voice-stt.yml`, runs on push of STT code); 268 words, first word heard "IV" for "Four". Output kept as `engine/test/fixtures/voice/gettysburg-librivox-whisper.json`; `engine/test/voice-exit.test.mjs` runs steps 2-4 on it.
- pocketsphinx ran here on an espeak-ng reading: 23% of words right, but with the script, 9 of 10 sentence starts land within 0.13 s of the truth (all within 0.54 s).
- Live Commons search (`--media`) returned public-domain Gettysburg pictures with licences; files could not be downloaded here (upload.wikimedia.org blocked), so the test render used text cards.
- One-track render: narration.wav is sample-identical to the recording (resampled to 48 kHz); the film can end up to one frame before the recording's last sample.
- Not built: upload route, studio switch, brain in the CLI (Gemini key invalid; any `Model` works in `planVoiceVisuals`), picture judging, Quran STT, Uthmani text, licensed meanings.

## Voice mastering engine (design and state, 13 Nov 2026)

Takes an ordinary recording and masters it. Priority 1 Quran recitation, 2 US English
narration. All DSP is pure JS in `engine/src/` (deterministic, same result on the owner's
PC, a GitHub runner and in tests; no model download). ffmpeg only decodes the input to
48 kHz mono float and encodes AAC. The voice is treated as mono; the reverb is stereo.

**Rule update (owner, 13 Nov 2026).** A recitation may get a beautiful, smooth hall /
mosque style *reverb* (what the owner calls "echo"). Discrete echoes or delays that repeat
syllables stay forbidden, as does everything else in `NEVER_DONE_TO_A_VOICE` (no pitch,
formant, speed, auto-tune, re-synthesis, generative enhancer). Nothing is laid under a
recitation. English documentary narration stays close, warm and nearly dry: that is what
top documentaries use, so the narration profile adds a touch of room at most.

| Stage | What it does (every setting comes from the measurement) | Module |
|---|---|---|
| Analyze | noise floor, SNR, hum 50/60 Hz, DC, clipping, plosives, sibilance, tonal balance vs a target voice curve, existing room reverb, LRA, crest, LUFS, true peak, pauses, sustained notes, f0 track; coded en+bn messages | `voice-analyze.mjs` |
| Clean | DC, high-pass placed under the lowest sung pitch, hum notches only on measured harmonics, spectral denoise with depth scaled to SNR (never deep), de-click, clipped peaks rounded | `voice-chain.mjs` |
| Tone | corrective EQ toward the profile's target curve (bounded, half-strength), de-esser only as deep as measured | `voice-chain.mjs` |
| Dynamics | three gentle stages: slow leveller, soft-knee compressor (threshold from the level histogram), a peak stage that eases only what towers over the voice; recitation keeps more range than narration | `voice-chain.mjs`, `voice-master.mjs` |
| Space | impulse responses synthesised in code (seeded noise, per-frequency decay, pre-delay, early reflections, high-cut), FFT convolution, send automation from pauses / phrase ends / sustained notes (ayah ends when known), ducking under the voice | `voice-reverb.mjs` |
| Master | gain to -14 LUFS, look-ahead limiter, true peak <= -1 dBTP, measured again and corrected (two-pass); WAV 48 kHz 24-bit + AAC | `voice-master.mjs` |
| Proof | same sample count (plus a reverb tail at the very end only), alignment lag by cross-correlation in the 1-3 kHz band at start/middle/end, f0 contour of the mastered voice against the original (and of the finished mix), before/after numbers, measured decay of the applied reverb, echo-free check of the impulse | `voice-proof.mjs` |

Profiles and presets: `quran` = `clean` (no added space), `mosque-hall`, `grand-hall`;
`narration` = `dry`, `warm-room`. Presets set only the *space target* (decay, pre-delay,
level); cleanup, tone and dynamics are always derived from the file. The reverb level is
lowered when the recording already carries a room, and the decay is shortened when the
reciter's pauses are short.

Limits said plainly in the report: heavy room echo already in a recording cannot be
removed; clipped peaks are rounded, not recovered; denoise is capped (6 dB recitation,
10 dB narration) because deeper reduction smears letters; meaning-aware ("feeling") send
variation exists only as a bounded hook (+-1.5 dB), OFF for the Quran until the owner
approves it by ear. Quality is shown by measurements and a listening pack; nothing here
claims to be the best in the world.

CLI: `node local/voice-master.mjs --audio <file> --profile quran|narration [--preset <name>|all] [--from s --to s] [--source elevenlabs] [--lufs -14] [--understanding understanding.json] [--lang bn]`
gives `<preset>.wav` (48 kHz 24-bit), `.m4a` (AAC 256k) and `.report.json`; `--preset all` adds the untouched original (the listening pack).
In the film path: `node local/voice-film.mjs --audio a.mp3 --kind quran --master [space]` asks `planVoice` for profile and space, runs the engine, and names `master/<space>.wav` for `--one-track`.

### Mastering state (13 Nov 2026, verified by running it)

- Built and tested (V0-V6): analyzer, cleanup, tone, three-stage dynamics, synthesised reverb with automation,
  two-pass loudness, proofs, CLI, `voice-film --master`, narration profile. 36 tests on synthetic signals
  (`engine/test/voice-{analyze,chain,reverb,master}.test.mjs`, `local/voice-master.test.mjs`).
- Real recordings, GitHub Actions run 43374825142 (`voice-master.yml`, runs on a push of the mastering code): 60 s
  each of two archive.org recitations their uploaders marked CC0 (`jawad-farogi/Az-Zuha.mp3`,
  `001AlFaatihah_201305`; used for the test only, never committed) and the public-domain LibriVox Gettysburg
  reading. All 8 masters passed their own proofs: -14.0 LUFS; true peak -1.38 to -4.29 dBTP (AAC decoded again:
  -1.39 to -4.30); voice within 0.021 ms of the original, no drift; voice pitch median difference 0.62-1.24
  cents, contour correlation 0.9996-1.0; applied reverb measured 1.47-2.26 s at 500 Hz (shortened from 2.4 / 3.8 s
  because those reciters pause for about 0.4-0.6 s), echo-free check passed.
- What the numbers say honestly: both recitations were already loud, processed files (-7 and -9.5 LUFS, one
  with true peak +4.7 dBTP), so the engine turned them *down* and they are not the "ordinary raw recording"
  this is for. Noise fell 2.4 dB and 8 dB (floor), the narration's 5.1 dB with its pauses dipped; the
  narration's tallest peaks stood 21.5 dB above the voice and were eased to 14 dB, leaving the limiter 0.25 dB.
- Speed and memory (this box): 60 s in about 6 s; 10 minutes in 53 s with 1.1 GB. About ten float buffers are
  held at once, so an hour needs roughly 7 GB: recordings over about 30 minutes need chunked processing (not built).
- Not verified: how it sounds. No one has listened yet; targets (tone offsets, reverb level -14 / -12.5 dB,
  thresholds) are engineering starting points to tune with the owner by ear. No test yet on a raw phone
  recording, on ElevenLabs audio, or with real ayah times from the understanding layer (the hook is tested with
  given times only).
- Not built: stereo in the film renderer (it mixes mono, so a film gets the reverb in mono; the standalone
  WAV / AAC are stereo), chunked processing for long files, de-reverb (a heavy room cannot be removed), breath
  control, a feeling model (only the bounded hook exists, off), studio page and upload route.

## Free narrator: the Zupona narrator (19 Nov 2026, verified by running it)

Why: without an ElevenLabs key every film rendered **without a voice**. The studio now has its own
narrator for American English, at no cost, on any CPU (the owner's machine, the GitHub runner).

| Item | Value |
|---|---|
| Engine | Kokoro-82M v1.0 through kokoro-onnx 0.6.1; weights and voice styles Apache-2.0, kokoro-onnx MIT, onnxruntime MIT: commercial use allowed, no account, no per-character fee |
| Identity | `zupona-narrator-1`: a fixed blend of three stock styles (am_michael 0.6, am_fenrir 0.25, bm_george 0.15), American phonemes. Sounds like no single stock voice; imitates no real person or company voice |
| Files | `engine/src/narrator.mjs` (identity, 6 delivery presets, sentence plan, refusals, caption timings, checks), `render/narrate.mjs` (CLI, resumable, checksums), `render/kokoro_tts.py` (the worker), workflow step in `render-film.yml` |
| Presets | cinematic (default), historical, science, nature, investigative, islamic-calm (English only). Each sets speed and the pause after a sentence and after a question |
| Never | Quran recitation, Arabic, a line with Arabic text (refused with the reason, before any sound). The owner's own recording always wins over it |
| Captions | sentence edges measured exactly; words spread evenly inside a sentence |

Benchmark (same 76-word passage, this container, 4 CPUs, Whisper small.en hearing it back):
- 6 stock voices and a first blend compared (int8 model, one speed): every word heard in every take;
  errors only on "Sanlúcar de Barrameda" (all) and "cloves" heard as "clothes" (am_fenrir, am_onyx,
  bm_fable). 0.28-0.31 s of CPU per second of speech; the full model used by the narrator: 0.27.
- The narrator in all 6 presets: word error 4.1-5.5 %, all of it the Spanish place name; 140-153
  words a minute; no clipping (fixed gain 0.75, ceiling 0.97).
- With a lexicon respelling ("San Lookar day Barra-mayda"): **0 % word error**. The S4 pronunciation
  lexicon is applied to every line, so hard names are fixed per film.
- Real chapter (saved production `ramesh-babu/USA`, chapter 1): 48 scenes, 1,163 words, 7 min 21 s of
  narration in 2 min 2 s; pace 158 words a minute (the check refused 161 at a faster setting, which was then lowered).

Not measured (a person must listen): warmth, emotion, how "human" it sounds next to ElevenLabs over 40
minutes. Bangla and Arabic narration: no free voice was tested; Arabic recitation is never synthesized.
Candidates not adopted now: IndicF5 and Indic Parler-TTS (Bangla; Bangla is switched off), MOSS-TTS and
other large models (need a GPU; hosting is not free).

### Free voice benchmark, second round (20 Nov 2026; owner: Kokoro "not extreme level")

Same two passages (Magellan 76 words, Apollo 85 words), this container (4 CPUs, no GPU). Scores:
torchaudio SQUIM subjective MOS against a clean LibriVox human reference, Whisper small.en word error.

| Voice | Licence | MOS (human ref 4.50) | Word error | Pace (wpm) | CPU s per s of speech |
|---|---|---|---|---|---|
| A Kokoro, Zupona narrator | Apache-2.0 | 4.41-4.42 | 1.1-3.9 % | 143-144 | 0.27 |
| B Chatterbox 0.1.7, Zupona identity (reference = the narrator's own synthetic take) | MIT, Perth watermark kept | 4.41 | 5.3-6.4 % | 137-141 | 5.2 |
| C Chatterbox, its own voice | MIT | 4.42-4.44 | 6.6-8.5 % | 186-191 | 4.5 |

Result: the MOS model cannot tell them apart (all within 0.03); Chatterbox mishears more words and is
15-20x slower (a 40-minute film: about 3.5 CPU hours, possible on GitHub runners split by chapter).
No objective evidence that Chatterbox is better; the owner listens to A/B/C and decides. Not yet tried:
NeuTTS Air (Apache-2.0), VoxCPM-0.5B (Apache-2.0); GPU-only models (Orpheus, Higgs Audio, VibeVoice)
cost money to host. UTMOS could not be run here (torch.hub blocked; the PyPI package needs fairseq,
which fails on Python 3.11).

### 40-minute stability test of the Zupona narrator (20 Nov 2026)

The whole saved film `productions/ramesh-babu/USA` (6 chapters, 243 scenes, 6,127 words), voiced by `render/narrate.mjs`
in one run: **39 min 46 s of speech, 0 failed scenes, 10 min 46 s of CPU (0.27 s per second of speech)**.
- Level: speech level -22.21 / -22.21 / -22.19 dB in the first, middle and last third; the 243 takes differ by sd 0.34 dB. No drift.
- Pace: 157.6 / 157.6 / 153.7 words a minute (whole film 154.1, inside the 140-160 band); no clipping (peak 0.94).
- Words heard back by Whisper small.en, 14 takes from each third (about 360 words each): word error 6.3 / 8.6 / 6.8 %. The same in all
  thirds, so no degradation over length. Higher than the 1-5 % of the short passages: this film is full of names, money amounts and
  numerals, which a speech-to-text model also writes differently from the script, so part of it is the checker's. Not separated yet.
- Not measured: whether it stays pleasant to listen to for 40 minutes (a person must listen to a stretch from the end).

### Documentary read and voice master (task A4, 1 Dec 2026, verified on samples)

The narrator used to pause only at a full stop, and its takes were written as the voice left them
(-27 LUFS on the sample). Both are now the studio's house sound:

| Part | Value | Where |
|---|---|---|
| Comma breath / colon / dash | 0.24 / 0.30 / 0.32 s | `DOCUMENTARY_READ` in `engine/src/narrator.mjs` |
| Full stop, question | the delivery preset's own pause (0.42–0.75 s) | `DELIVERY_PRESETS` |
| Chapter turn | **1.2 s**, on each chapter's `lastScene` | `planNarration({ chapterStarts })`, fed by `narrate.mjs` from `film.json` |
| Emphasis | a clause with a figure, a price, a share or a name is read at 0.94× speed, plus an 80 ms beat | `carriesEmphasis`, `splitClauses` |
| Joins | 5 ms cosine fades at every clause edge, no clicks | `render/kokoro_tts.py` |
| Tone | 80 Hz low cut, de-esser i=0.35/m=0.5, +1 dB @220 Hz, +2 dB @3.2 kHz, 2.5:1 compressor | `render/narration-master.mjs` |
| Voice level | **-16 LUFS**, true peak **-1.5 dBTP**, measured on the written take | same |
| Film level | unchanged: -14 LUFS, -1.5 dBTP | `render/mix.mjs` (`MASTER`) |
| Parallel | one worker per core (default `min(4, cores-1)`), scenes side by side, a stuck job fails after 10 min | `kokoroPool` in `render/narrate.mjs` |
| Fallback | `--no-master` (the old take), same voice | `render/narrate.mjs` |

Blind test, same 60 s paragraph, this 2-CPU container (samples and full table:
`docs/missions/proof/narrator/`): six of seven candidates mishear 0.0–0.6 % of words, the seventh
(`am_fenrir`, 161 wpm) 5.8 %; every mastered take lands -16.05 to -16.38 LUFS at -1.5 dBTP; 52–83
CPU s per minute of speech. The blend `zupona-narrator-1` (147 wpm, 0.6 % misheard) stays the default
because it is the only candidate inside the 140–160 pace band, intelligible, and not a stock voice.
The same voice without the read and the master measured -27.2 LUFS at -8.7 dBTP: that is what the
chain is for. Not measured: whether a voice pleases a listener for 18 minutes (the owner's ear), and
the wall-clock gain of the pool end to end.

## Voiceover films from the studio (20 Nov 2026, workstream B)

A creator uploads a finished voiceover and gets a film back; the recording's words are the script.

| Piece | Where |
|---|---|
| Upload, private R2 storage, progress, download | `worker/voice-api.mjs` (routes `/api/voice...`, listed at the top of the file) |
| Film machine (free GitHub runner) | `.github/workflows/voice-film.yml`: fetch, `voice-film.mjs` (faster-whisper small.en, tighten, master dry, keyless media), `render-film.mjs --one-track`, release gate, film back to R2 |
| Runner helper (ticket, progress, film upload in pieces) | `render/voice-runner.mjs` |
| Landing page Voiceover mode | `src/voice-film.tsx` (only the brief sheet's voice part; the landing design is unchanged) |
| Studio Voiceover tab | `public/studio/voice-upload.js` |
| Progress messages en + bn | `voice.stage.*` in `engine/src/messages.mjs` |

How it is safe: the file goes up in 16 MiB pieces (R2 multipart, so a 2 GB WAV fits under Cloudflare's 100 MB
request limit), stays under `voice/<id>/` in the private bucket, and every route needs the studio key. The runner
never gets the studio key: the Worker gives it a ticket (HMAC of the key over the voice id, purpose and expiry, 7 h)
good for this one recording only; the creator's download link carries a separate 2-hour download-only ticket.
Quran: the surah must be given (never guessed), the recitation is aligned to the Tanzil text, mastered in a
mosque hall without music, pictures pass the adab guard, and the finished film is marked "awaiting review": it is
delivered privately and never published before a scholar's review.

Verified (20 Nov 2026, this container, the real routes over a local R2 stand-in, the workflow's steps run by hand):
a 1 min 42 s Zupona-narrator recording went up, was fetched by ticket byte for byte, 251 words heard by
faster-whisper small.en, 13 scenes, mastered (-15 LUFS, timing within 0 ms), 13 licensed pictures, rendered
1280x720, passed the final check, came back in pieces and downloaded identical (7.9 MB). Bug found and fixed: the
final check blocked every one-recording film ("1 of 13 scenes have a voice"); the report now counts the one track
as voicing every scene. Not verified yet: the workflow on GitHub itself (it runs only after merge to main), the
Cloudflare R2 multipart calls live, the Quran path end to end.

Seen in the frames, to fix next: without a brain and without Pexels/Pixabay keys on GitHub, pictures come from the
keyless museum archives (old etchings and portraits) and do not match a modern story. No music under a narration
voiceover yet.

### First live 40-minute run (20 Nov 2026, production, film d7843edb)

A 39 min 46 s Zupona-narrator reading of `productions/ramesh-babu/USA` (barber to Rolls-Royce, 38 MB MP3) was
uploaded through the production landing page in a real browser, exactly as a creator does.

| Stage | Time |
|---|---|
| Upload (3 pieces of 16 MiB, R2 multipart) and start | 12 s |
| Waiting for the GitHub machine, installing | 10 s + 30 s |
| Speech-to-text (faster-whisper small.en, 6,108 words) | 13 min |
| Pause tightening + mastering (-15 LUFS, timing within 0 ms) | 2 min |
| Understanding + pictures (323 scenes, keyless archives) | 31 min |
| Render 1920x1080 | 1 h 55 min |
| Total until the final check | 2 h 43 min |

The MP4 itself measured 39 min 46 s, -14.8 LUFS, true peak -1.1 dBTP, 0 black frames, every scene voiced. The final
check **blocked** it, correctly: 200 of 322 pictures could not be downloaded (Wikimedia answered HTTP 429) and
became text cards. Also seen: every search was word salad ("little everything record", "particular described
something"), the film had no topic (the creator typed none), and the stop message quoted the wrong log.

Fixed after it (round 2):
- Downloads: a User-Agent that names the tool, one download at a time for throttling archives (Wikimedia, LOC,
  Smithsonian, Art Institute, archive.org), Retry-After honoured, up to 7 attempts (`render/render-film.mjs`).
- Searches (`wordsPlan`): things named after a determiner ("a pen", "the bundle") and place or firm names
  ("Brigade Road"); no adverbs, adjectives, reporting words, months or private persons' names; misheard names put
  back from the topic ("Rolls Rice" -> "Rolls-Royce"); the topic's subject is the fallback, never glued on; a shot
  about every 6 s. On the live transcript the most searched words became company, business, salon, shop, chair,
  cars, Rolls-Royce, money, mirror (before: three-word strings that no archive matches).
- A picture must name what was searched, as a whole word (`titleHasWords`; "car" no longer finds the Carina
  Nebula). On for voiceover films only, so the idea system is unchanged until it is tried there.
- Modern stock: the Worker relays Pixabay searches for the runner with its own key (`/api/voice/:id/stock`, ticket
  only); the key never leaves Cloudflare. Unverified live until the next run.
- Topic from the file name when none is typed; the stop message quotes the failing step (BLOCK lines first);
  `POST /api/voice/:id/retry` starts a stopped film again without a new upload (the landing's "Try again" uses it);
  `DELETE /api/voice/:id`.

Still weak, honestly: the keyless archives are museum and space collections, so plain words still find old or
off-topic pictures where Pixabay has nothing; no music under a narration voiceover; render takes about 2.9x the
film's length on a free runner.

### Round 3 (20 Nov 2026)

- Music under a narration voiceover: `voiceScore` writes a cue plan (opening, a steady cue about every 4 minutes,
  a closing cue) and a `MUS` field per scene; the free score (`render/score-synth.mjs`) composes it and the renderer
  lays it under the voice. Short real run: 2 of 2 cues played, film -14.9 LUFS, true peak -1.3 dBTP. Never for the
  Quran (no plan is written, and `musicPlanFor` refuses it too).
- A picture is chosen only if its file can really be fetched (`reachable`, a ranged GET with the tool's
  User-Agent; image or video answers only), else the next candidate. Found live: NASA's `~large` file answers 403
  for some items while `~orig` exists, and an archive.org IIIF link answered 403; each became a text card.
- The 40-minute re-run and a Quran-mode run (Ad-Duha, Qari Jawad Farogi, archive.org, uploader-marked CC0, test
  only, kept private) were started on production through the landing page; results follow.

### Live results of the round-2 code (20 Nov 2026, production)

- 40-minute re-run (film 993f09ea, uploaded through the landing page; topic taken from the file name): 6,094 words,
  312 scenes, **389 shots, 23 pictures failed (was 200 of 322)**; render 2 h 08 min. Still blocked by the gate,
  mostly NASA `~large` 403s, which round 3's fetchability check removes.
- Quran mode (film e1484358, Ad-Duha, Qari Jawad Farogi, 2 min 27 s): the whole path worked in 12 minutes; delivered
  privately, "awaiting review"; 1920x1080, -14.0 LUFS, peak -4.0 dBFS, 0 black frames, 6 nature shots, no living
  beings, no music, length equal to the voice. **The ayah text was not shown**: alignment to the Tanzil text placed
  0 of 10 ayah ends with certainty (8 not at all), so the engine kept every unsure time off the screen, as the rule
  says. Still open: a recitation aligner that works on this recording, or a person marking the ayah ends.
- Fixed: the progress showed "0 scenes" and "0 pictures" for a recitation (it read narration fields).

### Quran ayah times marked by the reviewer (20 Nov 2026)

Owner's choice (via the parent session): (c) a person marks the ayah ends first; (b) a Quran-tuned aligner is measured
on Ad-Duha next; (a) published timings (cpfair/quran-align, quranlab, CC BY 4.0, credit kept) only when the upload is
a known EveryAyah recording.
- In the landing's voice sheet, a recitation awaiting review shows the uploaded recording (a `listen` ticket, Quran
  only) and one button: tap when the first ayah begins, then at the end of each ayah (undo allowed), then the
  reviewer's name. `POST /api/voice/:id/marks` checks the count against the ayat the run located and restarts the film.
- `engine/src/quran-marks.mjs`: `checkMarks` (count, order, inside the recording, a name) and `applyMarks` (every
  ayah gets the marked start and end and becomes sure; an opening phrase ends where ayah 1 begins).
  `voice-film.mjs --marks` applies them right after locating, so cuts, scenes and the on-screen verbatim text follow
  the person's times; the run keeps every pause (`--tighten off`) so the taps on the uploaded file stay exact.
- Not verified live yet: a real reviewer pass on Ad-Duha (film e1484358 needs one retry first, so its delivery
  carries the ayah list).

### Speed, step 1 (20 Nov 2026; owner's target: a 40-minute voiceover to video in 10-20 minutes)

Measured before: speech-to-text 13 min, pictures 31 min, render 1 h 55 min (2 h 43 min in all).
- Speech-to-text: batched greedy decoding (`transcribe.py --batch`, faster-whisper `BatchedInferencePipeline`) with
  base.en. Same 5 minutes of the real narration: small.en beam 5 75.2 s, word error 12.6 %; small.en batched 31.7 s,
  12.6 %; **base.en batched 10.9 s, 12.9 %** (the error rate counts names and numbers written differently in the script,
  the same for all). The film machine sets `ZUPONA_STT_BATCH=8` and base.en.
- Pictures: shots are searched six at a time (`chapterMedia` `concurrency`, `runPool`), each provider's rate limiter
  still paces its host. Same 17 shots of the 1:42 run, live archives: 123.6 s one at a time, **41.1 s** six at a time,
  17 of 17 found both ways. Pictures cannot start before the words (the searches come from them).
- Render: the chunked parallel render (matrix jobs) is being built by another session; wired in when it lands.

## The studio's own female narrator: `zupona-narrator-f1` (15 Dec 2026)

Owner, 15 Dec 2026 (voice call): script-to-video needs a high-quality female narrator of the platform's
own, American English first, warm and natural like a modern assistant voice, but never a copy of any
real or company voice. Built inside the existing narrator (no second voice system, no new dependency):

| Item | Value |
|---|---|
| Identity | `ZUPONA_NARRATOR_F1` in `engine/src/narrator.mjs`, listed in `NARRATORS` beside `zupona-narrator-1` (still the default) |
| Design | a split style. Kokoro's 256-number style: dims 0-127 drive the decoder (timbre), 128-255 the prosody predictor (rhythm, pitch movement, durations). Timbre = af_heart 0.55 + af_bella 0.30 + af_sarah 0.15; prosody = af_heart 0.6 + bf_emma 0.4 (a calmer, measured read). `render/kokoro_tts.py` joins the halves |
| Distinct | mean-style distance to the nearest stock voice (af_heart) 0.73; stock female voices sit 1.0-2.4 from af_heart, so it is its own point, kept close to the best-graded stock colour |
| Licence | the same files and licence as the default narrator (Apache-2.0 weights and styles, kokoro-onnx MIT) |
| Choose it | `render/narrate.mjs --narrator zupona-narrator-f1`; `render/daily-voice.mjs --narrator ...`; `daily-film.yml` input `narrator`; repository variable `ZUPONA_NARRATOR` (house voice for daily and idea films); film.json `narrator`; light-studio card `narrator`. An unknown id is refused before any sound (`narrator.unknown`, en + bn) |
| Languages | en-US only, like the default narrator (Kokoro has no Bengali voice) |

Measured 15 Dec 2026 on this cloud box (4 CPUs, kokoro-onnx 0.6.1, the 145-word bench paragraph of
`docs/missions/proof/narrator/`, cinematic preset, documentary read and master): at rate 1.0 it read 161.6 wpm
(outside the band), so `speedScale` is 0.92 and it now reads **145 wpm** (default narrator 147.4), **-16.1 LUFS,
-1.5 dBTP** after the master, pitch median **191 Hz** (a low, warm female register; default narrator 126 Hz), spectral
centroid 3.3 kHz. Not measured here: words heard back by Whisper (its model host is blocked from this box), and
nobody has listened to it for a whole film yet. A truly trained voice
(fine-tuning on a recording the studio owns, with a signed voice release) needs a GPU and that recording: not built.

### The expressive read (16 Dec 2026)

The owner heard the first version as usable but asked for more emotion, emphasis and natural rise
and fall. Kokoro has no emotion control, so the female narrator gets contrast instead
(`expression` on `ZUPONA_NARRATOR_F1`, `expressiveRead()` in engine/src/narrator.mjs):

- A question or exclamation (where it lands), a clause with a figure or a name, and a punch line of
  six words or fewer take a livelier prosody blend (`lift`: af_heart 0.45, af_kore 0.25, af_bella 0.3).
  The timbre half stays the same, so it is the same voice.
- Pace moves with the sentence: a punch line at 0.94, a sentence of 22 words or more at 1.04, the
  first of several sentences in a scene at 0.97.
- Measured on the 100-word bench paragraph (cinematic, mastered): pitch movement 6.7 to 7.1
  semitones (10th to 90th percentile), median pitch 190 to 188 Hz, pace 145.9 to 149.5 wpm,
  -16.1 LUFS. The male narrator has no `expression` and reads exactly as before.
- Tried and dropped: pushing the prosody half further from the voice average (no added movement).

## The younger male narrator: `zupona-narrator-2` (18 Dec 2026)

Owner, 18 Dec 2026: the female voice is liked; the male one sounds too old and viewers would leave. He must stay an
adult male documentary voice (a confident, warm, clear narrator in his 30s), not boyish, not very deep ("very deep voices
are not what people listen to"), and not a copy of the female sound. Built the same way as `zupona-narrator-f1`
(split style, timbre dims 0-127 and prosody dims 128-255 joined in `render/kokoro_tts.py`). It is now the **default
male**; `zupona-narrator-1` stays selectable (delete nothing).

### Research (short, 18 Dec 2026; web pages are vendor marketing, no audience study found)
- ElevenLabs' documentary/YouTube library lists as most-used: warm, engaging male voices (Dan, "warm & engaging"),
  "soothing, engaging" documentary voices, a "warm and low voice with light roughness" for story work. The adjectives
  that repeat: warm, engaging, smooth, clear, conversational. Deep or "thick" is one niche among many, not the norm.
  (elevenlabs.io/voice-library/documentary-narrator; json2video.com/ai-voices/elevenlabs/male-voices)
- Pace guides: documentary 135-150 wpm, casual storytelling 150-165; below 120 viewers feel it drag, above 180 it tires
  (typecast.ai/learn/documentary-narration, words-per-minute guide; vendor claims). Calm, unhurried, leaves silence.
- No reliable source gave pitch numbers; the pitch target below is my judgement (an average adult male speaks near
  110-130 Hz; a narrator in his 30s sits mid-range, not at the bottom).
- Trait targets: median pitch 115-135 Hz (not below 110), pitch movement 9+ semitones (10th-90th percentile, the
  "storytelling" lift), 145-155 wpm with the documentary pauses, bright-warm timbre (spectral centroid not duller than
  the old voice), clear consonants, no imitation of a person or a company voice.

### Candidates (same 167-word, 64 s passage of docs/voices/v2/11-johnstown-flood-v2.txt, rate 0.92, 0.4 s gaps)
Pitch by librosa pyin on 16 kHz audio (a proxy: octave slips are possible). Mp3s in `docs/voices/samples/`.

| Id | Timbre / prosody | F0 median Hz | Pitch movement st | Centroid Hz | wpm |
|---|---|---|---|---|---|
| cur (narrator-1) | michael .6 fenrir .25 george .15 / none | 126 | 8.8 | 2321 | 157 |
| A | adam .4 puck .3 liam .3 / michael .6 lewis .4 | 106 | 8.5 | 2107 | 156 |
| B | liam .4 echo .3 adam .3 / michael .6 george .4 | 126 | 8.1 | 2015 | 152 |
| C | eric .4 liam .3 michael .3 / michael .7 lewis .3 | 109 | 8.4 | 1981 | 154 |
| D | puck .35 adam .35 michael .3 / michael .5 lewis .5 | 104 | 8.7 | 2229 | 157 |
| E | liam .5 michael .5 / michael .6 george .2 lewis .2 | 116 | 8.2 | 2168 | 154 |
| F | liam .5 echo .3 michael .2 / michael .6 george .4 | 126 | 8.2 | 2025 | 152 |
| G | puck .4 liam .3 michael .3 / michael .6 lewis .4 | 106 | 8.8 | 2140 | 155 |
| H | echo .4 liam .4 adam .2 / michael .5 george .3 lewis .2 | 120 | 9.0 | 1997 | 154 |
| I | michael .5 fenrir .2 puck .3 / puck .4 michael .6 | 111 | 10.0 | 2349 | 155 |
| J | echo .3 michael .4 liam .3 / liam .5 michael .5 | 121 | 9.7 | 2013 | 169 |
| K | michael .4 eric .3 puck .3 / michael .5 eric .25 lewis .25 | 119 | 9.6 | 2024 | 163 |
| **L (chosen)** | michael .4 echo .25 puck .2 liam .15 / liam .4 puck .2 michael .4, rate 0.85 | **117** | **10.3** | 2073 | 158 |

Chosen: L. Honest reading: every Kokoro stock male voice sits at 104-126 Hz, so no blend has a *higher* median pitch than the
old narrator (117 vs 126 Hz; it is not deeper than 110, so not "thick"). What it gains is the "younger" part that is
measurable: the most pitch movement of all candidates (10.3 vs 8.8 st, lively storytelling rather than a flat, tired read),
and a read near 150 wpm after speedScale 0.92. Its timbre is a little less bright than the old voice
(centroid 2073 vs 2321); I (brighter, 2349, 10.0 st, F0 111) is the alternative if listeners want brighter. Not measured: Whisper
word accuracy, loudness after the master, a whole film; nobody has yet listened to it for a full film. My listening
judgement from the numbers only (no ears on this box): L should read as an adult male, lighter and more animated than narrator-1.


## Premium cinematic narrators (18 Dec 2026)

Owner's brief (18 Dec): a mature, elegant, warm female narrator and a deep, rich, resonant male narrator,
premium documentary style: calm authority for explanation, subtle suspense when the story turns, meaningful
pauses, key-word emphasis, no robotic or theatrical delivery, no artificial sweetness, brightness or bass.
Same engine (Kokoro-82M, Apache-2.0), split styles, no copy of any real narrator.

| Voice | Change | Dam paragraph (mastered) |
|---|---|---|
| `zupona-narrator-f1` (female) | timbre af_heart .45, af_aoede .3, af_bella .25 (af_sarah out): less bright, warmer | 148.7 wpm, -16.1 LUFS, median 189 Hz, pitch movement 7.4 st, centroid 3001 Hz (was 3432) |
| `zupona-narrator-3` (male, cinematic, new) | timbre am_michael .45, am_onyx .3, am_fenrir .25; prosody am_michael .5, am_liam .3, bm_george .2 | 144.8 wpm, -16.1 LUFS, median 121 Hz, pitch movement 10.0 st, centroid 2507 Hz (narrator-2: 2673) |

- Tension read (both, `TENSION` in engine/src/narrator.mjs): a sentence that turns the story (but, nobody,
  never, failed, crack, warning, gone, truth...) is read at 0.97 and leaves 0.12 s more silence after it.
  Small on purpose ("without overacting").
- Titanic bench: f1 154.9 wpm, narrator-3 153.7 wpm, both in the 140-160 band.
- Text → Voice page: Male now plays `zupona-narrator-3`; previews in public/voices/.
- Default for films is unchanged (`zupona-narrator-2`); choose with `--narrator` or the `ZUPONA_NARRATOR` variable.
- Not possible in this engine: real breathing sounds and true emotion control. A breath would have to be a
  recorded, owned sample; synthetic noise breaths sound fake, so none are added.
- Honest score (my judgement from measurements, I cannot listen): clearer pacing, pauses and contrast than
  before, still a small 82M model; below a top human studio narrator.

## The voice library (Voice page, 18 Dec 2026)

**Cut and re-ranked on 24 Dec 2026:** `docs/voices/bench-2026-12-23/VOICE-RANKING.md`. The rest of this section is the history of 18 Dec.

Owner: the Voice page is a library like ElevenLabs: Female and Male tabs, four voices each, every one genuinely good (no
robotic, flat or odd voice), clearly different in character, ranked by measurement, the top one pre-selected.
Data: `engine/src/voice-library.mjs` (names, character lines in en + bn, rank, measured values); the voices are in
`narrator.mjs` NARRATORS (`zupona-narrator-f1..f4`, `zupona-narrator-1..4`; 3 is #491's cinematic male); the candidate pool is
`engine/src/voice-candidates.mjs` (nothing deleted). Previews: `public/voices/<id>.mp3` (11.5 s). The 60-second samples
and `results.json` are in `docs/voices/library/`.

### How it was measured (`render/voice-library-bench.mjs`, `render/voice-library-measure.py`)
Every candidate reads the same 167 words, 60-70 s (the opening of `docs/voices/v2/11-johnstown-flood-v2.txt`), through the
documentary read and the film master. Gates, then a score:
- (a) word error rate: faster-whisper small.en hears the sample back (`render/narrator-hear.py` rules). Gate at most 6 %.
  The passage holds years and names, so every voice carries about 4 % from the text itself (7 words of 169 for the best);
  a voice above 6 % would be misheard more than the text forces.
- (b) pitch movement: librosa pyin, 10th to 90th percentile in semitones. Flat is robotic. Gate at least 7 st.
- (c) pace: 140-160 wpm with the documentary pauses.
- (d) artifacts: peak at most -1 dBFS, loudness within 1.5 LUFS of -16, no sample at full scale (clipped = 0 for all).
- Score = pitch movement x 6 + up to 25 for word accuracy + up to 25 for pace nearness to 150. Ranking is within a gender.
- Character difference: mean MFCC distance between two samples (std-normalised within the four). A near-copy measured 1.6
  (narrator-2 vs male-J, dropped); the nearest pair kept is 3.5 (male: narrator-2 vs Atlas), the farthest 7.8. Female pairs 4.7-6.9.
- Pace is a knob, not the voice: male-D read at 133 wpm and was kept as `zupona-narrator-4` with speedScale 1.04 (153 wpm).

### All candidates (first round A-K from the male-voice worker, L = narrator-2, M/N/P and female A-G new)
| Candidate | WER % | Pitch movement st | Median Hz | wpm | Peak dBFS | LUFS | Score | Result |
|---|---|---|---|---|---|---|---|---|
| male-B | 4.1 | 8.1 | 126 | 130 | -1.9 | -16.5 | 56.4 | dropped: pace 130 wpm outside 140-160 |
| male-C | 4.1 | 8.1 | 107 | 133 | -1.9 | -16.5 | 56.4 | dropped: pace 133 wpm outside 140-160 |
| male-D | 4.1 | 8.3 | 105 | 133 | -1.9 | -16.6 | 57.6 | dropped: pace 133 wpm outside 140-160 |
| male-D2 | 4.1 | 8.2 | 106 | 154 | -1.5 | -16.6 | 73.2 | pass |
| male-E | 4.1 | 8.4 | 116 | 131 | -1.9 | -16.5 | 58.2 | dropped: pace 131 wpm outside 140-160 |
| male-F | 4.1 | 8.5 | 124 | 130 | -1.9 | -16.5 | 58.9 | dropped: pace 130 wpm outside 140-160 |
| male-G | 4.1 | 8.3 | 106 | 133 | -1.6 | -16.5 | 57.4 | dropped: pace 133 wpm outside 140-160 |
| male-H | 4.1 | 8.5 | 119 | 131 | -1.8 | -16.5 | 58.8 | dropped: pace 131 wpm outside 140-160 |
| male-I | 4.1 | 8.5 | 114 | 144 | -1.8 | -16.6 | 69.2 | pass |
| male-J | 4.1 | 9.8 | 118 | 146 | -1.9 | -16.5 | 80.5 | pass |
| male-K | 4.1 | 9.3 | 118 | 139 | -1.9 | -16.5 | 63.6 | dropped: pace 139 wpm outside 140-160 |
| male-M | 4.1 | 7.3 | 101 | 139 | -1.7 | -16.6 | 51.6 | dropped: pace 139 wpm outside 140-160 |
| male-N | 5.3 | 10.5 | 137 | 157 | -1.9 | -16.4 | 73.3 | pass |
| male-P | 4.1 | 8.4 | 128 | 129 | -1.6 | -16.5 | 58.2 | dropped: pace 129 wpm outside 140-160 |
| zupona-narrator-1 | 4.1 | 9.4 | 123 | 154 | -1.7 | -16.5 | 80.2 | pass |
| zupona-narrator-2 | 4.1 | 9.5 | 117 | 148 | -1.9 | -16.5 | 85.0 | pass |
| zupona-narrator-f1 | 4.1 | 7.5 | 186 | 152 | -1.8 | -16.6 | 72.8 | pass |
| female-A | 5.3 | 7.7 | 177 | 149 | -1.9 | -16.5 | 72.2 | pass |
| female-B | 4.1 | 7.7 | 185 | 152 | -1.9 | -16.5 | 73.4 | pass |
| female-C | 4.1 | 8.8 | 170 | 150 | -1.8 | -16.5 | 84.8 | pass |
| female-D | 4.1 | 5.8 | 188 | 150 | -1.9 | -16.5 | 67.3 | dropped: pitch movement 5.8 st < 7 |
| female-E | 5.3 | 8.3 | 181 | 154 | -1.9 | -16.5 | 68.6 | pass |
| female-F | 3.5 | 6.5 | 179 | 132 | -1.8 | -16.6 | 49.2 | dropped: pitch movement 6.5 st < 7; pace 132 wpm outside 140-160 |
| female-G | 4.1 | 6.7 | 180 | 153 | -1.9 | -16.5 | 65.7 | dropped: pitch movement 6.7 st < 7 |

(`male-D2` is male-D with speedScale 1.04. Rows dropped only for pace read slow at rate 0.92; they were not retuned
because the same character was already in the set.)

### The library, ranked (re-measured after PR #491 changed f1 and added narrator-3)
| Tab | Rank | Name | Id | Character | Score | WER % | Pitch mov. st | Median Hz | wpm |
|---|---|---|---|---|---|---|---|---|---|
| Female | Top 1 | Ember | zupona-narrator-f2 | Dramatic · rich and low | 84.8 | 4.1 | 8.8 | 170 | 150 |
| Female | Top 2 | Sage | zupona-narrator-f4 | Explainer · calm | 73.4 | 4.1 | 7.7 | 185 | 152 |
| Female | Top 3 | Wren | zupona-narrator-f3 | Storyteller · young | 72.2 | 5.3 | 7.7 | 177 | 149 |
| Female | Top 4 | Ivy | zupona-narrator-f1 | Documentary · warm (the liked narrator, as warmed by #491) | 58.1 | 4.1 | 7.6 | 186 | 158 |
| Male | Top 1 | Finn | zupona-narrator-2 | Storyteller · young | 85.0 | 4.1 | 9.5 | 117 | 148 |
| Male | Top 2 | Cedar | zupona-narrator-1 | Documentary · steady | 80.2 | 4.1 | 9.4 | 123 | 154 |
| Male | Top 3 | Atlas | zupona-narrator-3 | Cinematic · deep and rich (from #491) | 74.1 | 4.1 | 9.8 | 118 | 157 |
| Male | Top 4 | Jasper | zupona-narrator-4 | Explainer · bright (candidate male-N) | 73.3 | 5.3 | 10.5 | 137 | 157 |

Character distance (mean MFCC, std-normalised): female pairs 4.6-6.9; male pairs 3.1-7.6 (narrator-2 vs narrator-3 is the
nearest at 3.1; a near-copy measured 1.6). The earlier "Atlas" candidate (male-D, deep, rate 1.04) was replaced by #491's
narrator-3, which fills the same deep/cinematic slot and is the owner's own request; male-D stays in the candidate pool.

### Honest limits
- Measured by machine only; nobody has listened to the new voices for a whole film. The ranking says "clear, lively, on
  pace", not "the most beautiful": the owner's ear is the last judge, and the ranks can be re-made with
  `node render/voice-library-bench.mjs`. Ivy (f1, the voice the owner likes) ranks 4th: with the tension read and speedScale 0.95 of #491 it now reads
  158 wpm (top of the band) and moves the least of the female set; it stays in the set, and the page pre-selects the Top 1 as asked.
- All Kokoro female styles sit within 170-186 Hz, so female character differences are in timbre and rhythm more than in pitch.
- The Wren and Jasper reads carry 5.3 % word error (the voice swallows one more name than the others).
- No voice imitates a real person or a company voice; each is a designed blend of Kokoro's licensed styles.
