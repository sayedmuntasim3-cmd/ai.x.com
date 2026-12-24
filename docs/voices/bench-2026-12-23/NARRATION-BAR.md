# Narration bar: what the measured human narrators do, and our cut-off (24 Dec 2026)

**All numbers here are machine-measured. Nobody has listened yet.** They can show that a voice is worse than another voice;
they cannot show that a voice is "YouTube grade".

## The clips
Ten windows of 45-60 s from US Chemical Safety Board films (public domain, archive.org copies; nothing was downloaded from
YouTube, owner's rule). This is the closest open match to our niche, not a sample of the top commercial channels.
Views read from the YouTube Data API on 24 Dec 2026, matched by title:

| Film | Views |
|---|---|
| Blowout in Oklahoma | 4,391,116 |
| Inferno: Dust Explosion at Imperial Sugar | 2,046,930 |
| Deepwater Horizon Blowout Animation | 2,016,464 |
| Anatomy of a Disaster | 1,963,133 |
| Filling Blind | 1,156,859 |
| No Way Down (Wacker) | 740,946 |
| Designed to Fail (LyondellBasell) | 721,145 |
| Dangerously Close (West, Texas) | 669,724 |
| No Detection (Watson Grinding) | 627,110 |
| Fire From the Storm (Bio-Lab) | 409,078 (below the 500K asked for) |

## What the narration does
| | Ten film clips | Our gate |
|---|---|---|
| Pace, words a minute, pauses included | 121-149, median 142 | 140-160 |
| Pitch movement, 10th-90th percentile | 8.9-18.8 semitones (music inflates the top; five book readings without music: 4.9-8.9) | at least 7 |
| Pauses of 0.25 s or more | 9-17 a minute, median length 0.58-0.74 s | not gated |
| Emphasis (loudness spread of speech, dB) | 7.4-11.9, median 10.5 | not gated |
| Naturalness, UTMOSv2 | 2.62-3.39 | see below |

Not measured: warmth and breath. No free tool here measures them, so no claim is made; they need ears.

## Why "within X of the human score" is not the cut-off
UTMOSv2 scores these professional narrators **below** nearly all of our synthetic voices. The film clips carry music, effects and video
compression, and the model was trained on clean TTS. A cut-off built on that figure would pass everything.

## The cut-off (written before the second passage was measured)
A voice stays in the picker when all of these hold:
1. Word error rate at most 6 % on both passages.
2. Pitch movement at least 7 semitones on both passages.
3. It can be read at 140-160 words a minute.
4. UTMOSv2, averaged over the two passages, is within **0.20** of the best voice of its gender in the picker's own engine
   (Kokoro). 0.20 is about the size of the noise, so a voice that fails this is measurably worse, not just unlucky.
At least one voice a gender always stays. Order: the UTMOSv2 average, best first; the owner's own choice of a voice outranks a machine score.
