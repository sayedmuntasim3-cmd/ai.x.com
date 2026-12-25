# The voice contest's finalists, 24 Dec 2026
Original voices, designed from text descriptions with Qwen3-TTS VoiceDesign (Apache-2.0); no recording of anyone was used. Descriptions: `local/research/voice-hero/personas.json`
(the part before the dash), seed: the number after it. All references say the same words as `render/voices/documentary-reference.flac`.

| | Woman f04-200 | Man m03-203 | New Documentary | 
|---|---|---|---|
| 486 words of an unseen script, UTMOSv2 | 4.00 | 4.17 | 4.10 |
| ce / pq | 6.61 / 8.17 | 6.54 / 8.23 | 6.73 / 8.22 |
| words a minute | 159 | 162 | 172 |
| median pitch, movement | 166 Hz, 7.3 st | 132 Hz, 7.4 st | 88 Hz, 8.7 st |
| words read wrong (heard back by Whisper) | none, spellings only | none, spellings only | not listed |

`finalist-*.mp3`: read by `render/documentary-voice.mjs` from the `-slow-reference.flac`, then mastered with
`highpass=f=60,deesser=i=0.5:m=0.6:f=0.5,equalizer=f=220:t=q:w=0.9:g=1.2,highshelf=f=6000:g=-2,loudnorm=I=-16:TP=-1.5:LRA=11` (softer "s" sounds, same marks).
Why not f13-323, the woman with the best marks (4.03, ce 6.78): her pitch moves only 3.6 semitones, and "monotone" is a complaint viewers make.
Differences under about 0.2 UTMOSv2 mean nothing, and no mark proves that a voice sounds human: the owner's ear decides.
