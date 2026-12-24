# Voice ranking and cut, 24 Dec 2026

**Machine scores only. Nobody has done a blind listening test yet**, and no score here proves a voice is "YouTube grade".

Method: every voice read the same two passages (Johnstown, 167 words; Teton Dam, 137 words) through the production path. Each clip was
levelled to -16 LUFS and scored by UTMOSv2 (naturalness, 1-5) on five 10 s windows. Noise is about 0.1-0.2, so closer scores are a tie.
Jisan (original) and Rim were read in the "story" style. Raw rows: `scores-kokoro.jsonl`, `scores-phrase-and-qwen.jsonl`, `scores-passage2.jsonl`.

| Male | Passage 1 | Passage 2 | Mean | Pitch st | wpm | Result |
|---|---|---|---|---|---|---|
| Jisan (original) | 3.92 | 3.90 | **3.91** | 9.7 | 163 | kept |
| Cedar | 3.73 | 3.90 | **3.81** | 9.3 | 152 | kept |
| Finn | 3.70 | 3.81 | **3.76** | 9.4 | 145 | kept |
| Jisan (signature, Qwen 0.6B) | 3.65 | 3.68 | **3.67** | 9.0 | 173 | kept and first: the owner chose it by ear on 24 Dec; its score is under the cut-off |
| Jasper | 3.62 | 3.53 | **3.58** | 10.8 | 151 | out |
| Atlas | 3.49 | 3.65 | **3.57** | 9.6 | 152 | out |

| Female | Passage 1 | Passage 2 | Mean | Pitch st | wpm | Result |
|---|---|---|---|---|---|---|
| Rim | 3.72 | 3.71 | **3.71** | 8.8 | 165 | kept, first |
| Ember | 3.51 | 3.82 | **3.67** | 8.6 | 148 | kept |
| Wren | 3.71 | 3.61 | **3.66** | 7.9 | 146 | kept |
| Sage | 3.53 | 3.65 | **3.59** | 7.7 | 149 | out by judgement (below) |
| Ivy | 3.35 | 3.63 | **3.49** | 7.1 | 154 | out |

## The cut
The written rule (`NARRATION-BAR.md`): within 0.20 of the best mean of the gender, and at least 7 semitones of pitch movement on both passages.
- Male line 3.71: Jasper and Atlas fall out. The signature Jisan is also under it and stays only as the owner's pick.
- Female line 3.51: Ivy falls out, and it also read passage 2 flat (6.8 st).
- **Sage passed the rule (3.59) and was still taken out.** The owner asked on 24 Dec for a stricter cut with no flat or robotic voice; Sage has the
  least movement of the voices that passed and the lowest female score among them. This is a judgement, not a measurement.
- The owner said on 18 Dec that he liked the female narrator, which was Ivy then. Ivy can come back by moving one row.
- The pace rule is about reach: Jisan (original) and Rim read faster than 160 in "story" and slower in "explain".
- **The word-error gate was not used on passage 2.** Every voice shows 5-7 % there because the recogniser writes "June fifth, nineteen
  seventy-six" in digits. Cedar showed 15 % once and about 5 % on a second hearing, with no wrong word found.

## The Voice page
The visible male list is Jisan, **Emon**, Jisan (original), Cedar. The owner chose Emon (Phonon "Easton") by ear on 24 Dec to take Finn's place (PR #671);
Finn stays for old jobs and films. Emon was not scored on passage 2; the same engine's Easton scored 3.68 on passage 1 at 187 wpm.

## Also tested
- Whole sentences in one breath instead of a pause at each comma, at about 150 wpm: +0.03 to +0.29 for seven of eight voices, -0.02 for Ember.
  Mostly inside the noise and on one passage, so the reading style was not changed. Atlas gained most (3.49 to 3.79) and could come back that way.
- The signature Jisan slowed to 152 wpm scored lower (3.51), so its pace was left alone.
- No other free engine scored above the original Jisan (Qwen3 1.7B 3.93 on passage 1 is a tie, and at 2.8-6 s of CPU for each second of speech it is much slower).
