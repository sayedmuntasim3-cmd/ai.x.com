# Voice contest: where the work stands (read this first when the owner writes "continue")

**The owner's order, 24 Dec 2026:** find the number 1 man and the number 1 woman for documentaries: a voice people want to hear again, better than
what he would pay ElevenLabs for, free. He called the Claude app's female voice the feeling to reach for talking; we want that feeling
for documentaries. New sessions and tokens are allowed; when a limit stops the work, **continue from here, never start again**.

**Rules:** the four voices he kept stay as they sound. Every new voice is designed from a text description: no real person's and no other product's voice is
copied (not Claude's, not a YouTuber's). Free machines and licences only. He hears the result before it joins the platform.

## Plan
1. [x] Pilot (run 51612305889, works; about 40 s a voice): round 0, two personas x two seeds, proves the machine (`.github/workflows/voice-hero.yml`; a push that changes `round.json` starts it).
2. [x] Round 1: 24 personas (12 women, 12 men) x 12 seeds (200-211) = 288 new voices, started 15:20Z, same text, scored by `score.py`.
3. [x] Round 2 (started 16:10Z): the 8 best men and 8 best women of round 1 read `passage.txt` with the live engine (`read-<voice>`), and 11 new personas built
   on the description that made New Documentary x 24 seeds = 264 voices; the approved New Documentary reference is the bar (same text, same marks).
3b. [x] Round 3 (started 17:00Z): the best new voices read `passage.txt`; the best nine also from a reference slowed to 86 %, because every voice reads too fast.
4. [x] Round 4 (started 20:15Z): three women, two men and New Documentary read `passage-long.txt` (Silver Bridge opening). Was: the best 4 women and 4 men each read a longer unseen script with the production engine (`render/documentary-voice.mjs`): words, pace, same voice to the end.
5. [ ] SENT 24 Dec ~20:35Z, waiting for his ear: `docs/voices/hero-2026-12-24/finalist-woman-f04-200.mp3` and `finalist-man-m03-203.mp3`. His yes -> platform (Text -> Voice), then a speed plan for long scripts.

6. [ ] Round 5 (25 Dec, the owner's new order: an honest ranking of ALL the platform's voices, which can become world-class, and make them so; "if you cannot do it
   properly, no ranking"). `site-*` jobs: every voice reads `passage-long.txt` as the platform reads it. `cast-*` jobs: the director's method, six readings of every
   line at a slower pace, the best kept (`cast.mjs`, then a pick locally), for m03-203, f04-200, f10-201 and New Documentary.
   Targets from human narrators in our niche: 121-149 words a minute, 9-17 pauses a minute of about 0.6-0.7 s, pitch movement about 9 st.

## Numbers to beat (same text, `score.py`)
| Clip | ce | pq | mos | wpm | pitch | Hz |
|---|---|---|---|---|---|---|
| New Documentary, reference | 6.571 | 8.06 | 4.17 | 160 | 9.8 st | 80 |

Marks are a sieve. ce/pq put New Documentary above Jisan, as he does, but Cedar (robotic to him) above Emon and Rim, so his ear decides.

## Log
- 25 Dec, **float32 proven on a real EPYC 7763**: New Documentary's 700 words passed there (0.6 % wrong, same voice 0.995-0.996), 39 minutes for 4.3 minutes of voice; the others take 14 to 24. So the longest text the page
  takes (6,000 words, about 36 minutes of voice) needs about 5 hours on that machine, just inside the 330-minute limit. Eight takes at once run out of memory. Next for speed, if he wants it: several machines, each a part of the text.
- 25 Dec, second fault the check caught: the paragraph "The Atchafalaya." is two words, the recogniser cannot spell the name, so 1 wrong word of 2 stopped Clara's whole voice. One wrong word no longer stops a voice
  (`unreadable` in `render/documentary-voice.mjs`); two wrong words above 30 %, or an impossible length, still do. Miles passed: 0.4 % wrong, same voice 0.996-0.998, 175 words a minute, 16 minutes.
  Clara's takes on a machine in float32 took 24 minutes for 4 minutes of voice.
- 25 Dec, **the slow machine explained** (PR #727's own check caught it): GitHub's EPYC 7763 has no built-in bfloat16; four takes took 90 minutes there. The first fix (time a matrix product, take the faster)
  did not work, because the product is equally fast in both; the sound codec is what crawls (copied here with AVX2 only: reading the reference 42 s in bfloat16, 2.7 s in float32). `fast_dtype` now asks the
  processor's flags and uses float32 there. Clara's 700-word read passed: 0.1 % words wrong, the same voice 0.995-0.998 to the end, 165 words a minute, made in 14 minutes on a fast machine.
- 25 Dec, round 12 (`round12.jsonl`; three readings each, every word right but number spelling): **Clara = f22-705-0**: 214-225 Hz, 7.6-9.4 st in a phrase, 1.8-2.6 phrase to phrase, pauses 0.59-0.68, mos 3.50-3.60.
  f20-500-0 was second (236-241 Hz, 6.2-7.9, mos 3.13-3.38), f24-703-1 lower and flatter (192-217 Hz, 5.7-6.8, mos 3.57-3.99). Man m18-705-3 is as lively as Miles (7.8-10.2, 123-138 Hz) but rougher
  (mos 3.77-3.91): the reserve. All four machines were fast this time (EPYC 9V45 / 9V74, native bfloat16), so the slow-machine fix is not yet proven on a slow one.
- 25 Dec, round 11 (three readings each, every word right): **man = m18-701-3**, 107-116 Hz, 8.4-9.2 st in a phrase, 2.6-3.0 phrase to phrase, mos 3.94-4.01: he is Miles now (m02-209, 172 Hz, was light for a man).
  m18-700-0 (126-142 Hz) 7.5-7.9 / 2.2-3.1, mos 3.73-3.95. Women f22-700-0 (280 Hz) 7.8-9.3, mos 3.2-3.5; f24-703-0 (285 Hz) 7.1-7.5, mos 3.2. f20-500-0 (257 Hz, 8.3 / 2.16 / 1.36 / 0.61).
  Four of the eight jobs were still reading after 90 minutes, the others took 4 to 16: `documentary-voice-make.py` now measures which arithmetic the machine is fast at. Round 12 (run 51835485650) proves it
  or not, with f20-500-0, f22-705-0, f24-703-1 and m18-705-3. 
- 25 Dec, round 10 (120 designs by the C engine at int8, `round10*.jsonl`) and 96 by Qwen's own package at full precision on the session's machine (`design-full.py`, same personas):
  **the full-precision designs are far livelier** (best 12 women 7-10 st and 2.2-3.0 phrase to phrase; the int8 ones 4.8-9.0 and 0.9-1.9). So int8 flattens a voice when it is designed too.
  Women above 300 Hz (f23) are a child's pitch: left out. Miles on the corrected site engine: 10.7 / 2.22 / 1.46, no wrong word. Round 11 reads the 5 best women (216-282 Hz) and 3 medium men (106-148 Hz).
- 25 Dec, the owner sent 19 s of an animated explainer he expects to go viral ("not thick", then "thick also works; do not pick by pitch, I want world class"). Measured, for its traits only, never
  to copy the voice: speech mostly 160-230 Hz, 152 words a minute, 8.9 st inside a phrase, 2.16 phrase to phrase, 0.5-1.0 s after a sentence, short dry funny sentences. Music lies under it and there are
  few phrases, so rough. Its phrases are almost equally loud (0.26): **levelled loudness alone is not what makes a voice robotic**, so judge first by melody, pauses and script, loudness last. Miles (172 Hz, 10.3 st) is near it.
- 25 Dec, **the owner's taste, plainly:** the woman light, soft and cute ("cute is best") for a US audience; the man not thick, medium. No drama: explain beautifully, a voice people remember
  and come back for. Then put it on the landing page and merge, take out what does not fit, no more questions. Round 9 stopped before it began; round 10 designs to this (f22-f24, m18, m19).
- 25 Dec, site engine: the C engine at int8 read the man flatter (pauses 0.27, loudness 1.04) than Qwen's own package (0.45-0.51, 1.4-1.7), which is also faster on GitHub's machine (about 2 s a
  second of voice, C engine 3.8). `render/documentary-voice-make.py` now reads every studio voice that way. PR not opened yet: the woman and the medium man come first.
- 25 Dec, round 7 complete (`round7.jsonl`, all words right in the best readings): **man = m02-209, seed 6** (`pure-m02-209.mp3`: 10.3 st inside a phrase, 2.58 phrase to phrase, loudness 1.68, pauses 0.51,
  172 Hz, mos 3.91: the first clip inside the human range on all four). New Documentary untouched 6.8-7.5 / 1.5-2.2 / 1.5-1.8, mos 3.96-4.25: stays strong. Women f18-320, f02-209, f18-310 only
  4.6-7.4, mos 3.6-3.8: not good enough yet. Kokoro voices (Jisan, Rim, Maya, Cedar, Finn, Wren) all have loudness 0.4-0.6 and pauses 0.2-0.3: same force every phrase, the likely "robot" in a long film. Emon 6.0 / 2.12 / 1.11 / 0.29.
  Next: the woman (round 9, and 96 designs made on the session's machine), then one PR: new voices are only a reference file + its row, `render/documentary-voice.mjs` already reads this way.
- 25 Dec, round 7 so far: **man m02-203 is alive on every reading** (4 seeds: 8.4-10.0 st inside a phrase, 1.6-2.1 from phrase to phrase, loudness 1.1-1.7, pauses varied 0.5; two human
  narrators 5.9-11.1 / 2.5-2.7 / 1.5-1.6), 160 Hz, so light, mos 3.81-3.89. m02-209 (same persona, a public radio storyteller) is alike. So round 9 designs women on that persona.
  Women so far: f18-320 6.6 / 1.9 / 2.1; the voice-audit session's design f1 is also lively (7.6). The owner wants men AND women AND the old favourites decided together.
- 25 Dec, **the owner's new order (full trust, no more questions):** I choose which voices stay, by what works on YouTube; the chosen ones go on the landing page, the rest leave the
  landing page and the whole platform. Not "thick" voices: he asks how many YouTubers have one (our 943 comments agree: praise for "calm" 53, "deep" 5; human narrators of the niche
  sit at 137 Hz, New Documentary at 88). He says I ruined New Documentary: my directed clip did, the live voice was never changed. Round 8 reads `spoken.txt` with every live voice.
- 25 Dec, **the owner heard the three directed clips: "in your hands every voice turns robotic".** He is right, and `life.py` shows why. Approved sample -> my directed clips:
  pitch movement inside a phrase 8.0 st -> 4.9-6.4 (every voice he likes has 7.7 or more); phrase-to-phrase loudness 1.6 dB -> 0.9-1.0 because `pick.py` levelled every line
  (humans 1.5); the new man and woman start every phrase at the same pitch (0.8-1.0 st, humans 2.5-2.7, approved sample 2.45). Also mine: slowed references, cut "s" sounds,
  joined lines from different readings, and choosing by naturalness marks, which reward smoothness. **Do not use pick.py's levelling or the master chain again.**
- Round 7: `pure-*` jobs, the exact way the approved sample was made, a script written to be spoken (`spoken.txt`), and references chosen by liveliness (`life-references.jsonl`).
- 25 Dec: he asked for three clips and got `docs/voices/hero-2026-12-24/directed-*.mp3` (New Documentary, new man m03-203, new woman f04-200). Waiting for his ear.
- 25 Dec, round 5b done (`round5b.jsonl`, 35 rows). His warm woman A: mos 3.99, ce 6.53, 177 wpm, only 3.6 st of pitch movement: the strongest woman not on any picker.
  No unused Kokoro blend (best male-K 3.75) and no other Phonon voice (best Trevor 3.72) comes near the Qwen voices (3.9-4.1). Round 6: the director's method on warm A.
- 25 Dec, the director's method measured (`round5-directed.jsonl`), whole passage, every word right: New Documentary 172 -> 152 wpm, emphasis 9.9 -> 11.7 dB, pitch 9.0 -> 9.3 st,
  mos 4.10 -> 4.07 (same). Man m03-203 162 -> 153 wpm, emphasis 9.7 -> 10.8, mos 3.96 -> 3.97. Woman f04-200 159 -> 150, 10.7 -> 11.2, 3.91 -> 3.87. f10-201 fell to 3.67: out.
  Human narrators: 121-149 wpm, emphasis median 10.5 dB. So the method moves a voice toward them at no loss in the naturalness mark.
- Kokoro blend male-A can never be made: its recipe names a voice that is not in the model file. B, C, D of its batch are repeated as round 5c.
- 25 Dec, round 5 done: `round5-site.jsonl` (12 voices, whole passage), `round5-takes.jsonl` (456 single lines of four voices). `pick.py` joins the best reading of each line.
  Round 5b = run 51730418857. PR 706 (Ember back as "Maya") is merged, so the platform now offers five voices.
- 25 Dec, round 5 = run 51726443115 (12 voices on `passage-long.txt` plus the director's takes). The owner: "there are many more voices on my platform, look for them all".
  Found and queued as round 5b: the warm voice A (`render/warm-voice`, his own pick of 22 Dec, on no picker), Jasper, Atlas, Sage, Ivy, the 22 unused Kokoro blends
  (`engine/src/voice-candidates.mjs`), and all American voices of the licensed Phonon catalogue (Emon and Zoey come from it).
  Another session is designing six female voices on `claude/female-voice-design` and PR 706 brings Ember back as "Maya": add their voices to the ranking, touch neither branch.
- He does not want many clips: ONE ranking, then at most the top man and woman to hear.
- 25 Dec: the owner heard about the two finalists and has not yet said yes or no to either. I cannot listen; every ranking must say it is measured, not heard.
- 24 Dec, round 4 (run 51658280621) done, marks in `round4.jsonl`, choice and reasons in `docs/voices/hero-2026-12-24/README.md`: woman f04-200, man m03-203, both from
  the slowed reference. If he says no to one: next woman f10-201, then f13-323; next man m13-319; or new personas from what he says about the sound.
- 24 Dec, round 3 (run 51628713427) done, marks in `round3.jsonl` (m13-322 was not scored: the scorer failed silently, now it fails the job).
  A reference slowed to 86 % makes the voice itself read 7-15 % slower and costs about 0.1 mos, inside the noise. Leaders: woman f13-323 (4.15, but only 4.6 st of pitch
  movement) and f04-200 (slow: 4.04, ce 6.67, 163 wpm, 6.5 st); man m13-319 (4.16, 159 Hz) and m03-203 (4.14, 129 Hz).
- 24 Dec, round 2 done, marks in `round2.jsonl`. One-minute reads: **New Documentary still leads the men** (mos 4.17, ce 6.73, 89 Hz); next m03-203 (4.14, 6.58, 129 Hz, so much
  lighter, which is what he asked for), m07-207 (4.08). **Women: f04-200 4.09, f10-201 4.01, f12-208 3.99 against Rim 3.51.** Every read is 172-197 words a minute; real
  narrators in our niche do 121-149. The best references are kept in `docs/voices/hero-2026-12-24/`.
- 24 Dec, round 2 is run 51620692191. Marks of today's voices on `passage.txt` (one minute, `score.py`; wer 0.089 is only how the recogniser writes numbers):
  Jisan ce 6.569 pq 8.15 mos 3.77; Rim ce 6.407 pq 7.89 mos 3.51; New Documentary comes from job `read-doc`. A woman must beat Rim, a man New Documentary.
- 24 Dec, round 1 done: 288 voices, all marks in `local/research/voice-hero/round1.jsonl`. **None beats New Documentary's reference** (best men mos 4.02, women 4.00;
  ce at most 6.55 against 6.57). Pitch figures above about 14 st are tracking slips of the pitch meter, ignore them.
- 24 Dec, MOSS pilot (run 51612475775): six voices, mos 2.3-3.1, pq 4.8-7.3, and five of six are muffled (energy above 6 kHz about 20 dB under Qwen's, `noise.py`).
  Its pitch moves more than Qwen's. Not in round 1; worth one more try only with a different recording description.
- 24 Dec, round 1 is run 51613374679.
- 24 Dec, pilot marks (Qwen): f05 mos 3.27/3.11, m02 mos 3.65 and one broken take (1.91). Single takes vary a lot, so many seeds are needed.
- Results: `gh api repos/<repo>/actions/runs/<run>/artifacts`, one `hero-<job>` each (flac + jsonl, kept 30 days).
- 24 Dec: pilot of the second designer, MOSS-VoiceGenerator (Apache-2.0), is round "0b"; `round.json` jobs are `qwen-<persona>` or `moss-<persona>`.
- 24 Dec: contest built. Best open models checked (licence): Qwen3-TTS VoiceDesign (Apache-2.0, in use), MOSS-VoiceGenerator (Apache-2.0, second designer),
  Maya1 (Apache-2.0, not tried). Breeze TTS 2 and Fish S2 rank higher in blind tests but their licences are reported non-commercial or research only: not used.
