# The New Documentary voice, 24 Dec 2026

The owner listened to Cedar, both Jisans, Rim and Ember and called all of them robotic. This is the replacement candidate.

## What viewers praise (measured: 943 public comments about the voice, 64 top videos of 16 narrated channels)
`local/research/voice-comments.mjs`, counts in `comment-counts.txt`. Keyword counts, so a word can also be used negatively.
- Praise: calm/soothing 53, clear 25, storytelling 16, warm 15, deep only 5. The top comment (12,546 likes, LEMMiNO): "very simple and clear and calming".
- Complaints: AI/robot 61, annoying 52, monotone 17.
- Reading (opinion): calm, clear, like one person telling a true story; not an announcer. Comments show taste, not watch time.

## The voice
Designed from a text description with Qwen3-TTS 1.7B VoiceDesign (Apache-2.0), seed 21, take 2 of `design.py`; no real person was recorded
or imitated. `reference.flac` is that take. `read.py` reads any text in it with Qwen3-TTS 1.7B Base. The scripts expect the two models in `models/`.

| Clip | UTMOSv2 (1-5, noise 0.1-0.2) | Pitch movement | Median | wpm |
|---|---|---|---|---|
| **New voice, 38 s read (`sample.mp3`)** | **4.01** | 10.5 st | 88 Hz | 156 |
| New voice, reference | 4.05 | 9.8 st | 80 Hz | 160 |
| Jisan (original) | 3.87 | 10.2 st | 120 Hz | 158 |
| Cedar | 3.79 | 9.3 st | 126 Hz | 146 |
| Chatterbox, three settings, first design take | 3.35-3.48 | 5.3-23.6 st | 100-106 Hz | 145-167 |

Every word of the sample was heard correctly; speaker similarity of its three parts to the reference is 0.91-0.95 (Cedar: 0.72).

## In the platform
The owner approved it on 24 Dec 2026 and keeps only four voices (New Documentary, Jisan (original), Emon, Rim). Text -> Voice id `zupona-documentary`:
`render/documentary-voice-setup.sh` (pinned engine and model), `render/documentary-voice.mjs` (takes of at most 40 words, each heard back and made again if
a word is wrong), `.github/workflows/narrate-text.yml`. The C engine with int8 weights gives the same speaker as the approved sample
(similarity 0.96) and scored 4.23 on one 13 s take. `.github/workflows/documentary-voice-check.yml` proves it on GitHub's machine.
Direct film narration (daily and Idea films) uses Jisan: this engine gives no sentence timings.

Pace depends on the script: the approved sample is 156 words a minute, a script with fewer pauses came out at 175. The voice itself speaks at
4.5 to 5.0 syllables a second in both, and nothing speeds it up or slows it down.

Proven on GitHub's free machine (746 words, 4.5 minutes of voice, twice): ready in 18 to 20 minutes, word error 0.6 and 0.8%, 167 to 171 words a
minute. A separate speaker measure gives 0.96 to 0.98 against the approved sample from start to end (Jisan 0.79, Rim 0.69). One take came out
garbled in the second run; it was heard, thrown away and read again. A 40-minute script should take about two and a half hours: not run yet.

## Limits
Machine scores on different texts; the lead is about the size of the noise, so the owner's ear decides. Speed: 76 s for 38 s of audio on 4 cores with AMX;
GitHub's runner is not measured. Not tested: a 20-40 minute read. Caramel-2 (Apache-2.0) was found but not run.
