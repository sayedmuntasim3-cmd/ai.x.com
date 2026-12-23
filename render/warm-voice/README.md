# The warm narrator (voice A)

A warm, mature American female narrator for long documentary voices. The owner chose it on 22 Dec 2026; the first full
narration is Oroville (21 min 35 s). It is not wired into the Voice page or any workflow: it runs by hand.

`./narrate.sh script.txt out.mp3` does everything. Paragraphs in the script are separated by an empty line.

| File | What it does |
|---|---|
| `reference.wav` | 23 s of the voice. Every take is cloned from it, so do not lose it. Made by `design.py` from a written description; no real person's voice was used. |
| `takes.py` | One take per paragraph. Each is heard back, compared with the script and the voice, and redone if it fails. A stopped run goes on where it was. |
| `join.py` | Trims, slows fast lines a little, lengthens pauses, sets each paragraph to one loudness. |
| `hear.py` | Hears the finished file back against the script; prints the differences and the voice's pitch movement. |

- **Cost:** none. Qwen3-TTS 1.7B (Apache-2.0), Whisper small.en (MIT), WeSpeaker (CC BY 4.0).
- **Speed:** CPU only, several times slower than the finished length.
- **Limit:** the machine checks words, pace and voice. It cannot judge how real it sounds: a person must listen.
