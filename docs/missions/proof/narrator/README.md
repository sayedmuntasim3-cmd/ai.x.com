# Free narrator blind test (task A4)

One 60-second documentary paragraph (`paragraph.txt`), the same read by every candidate, on this
cloud container (2 CPUs, no GPU). Samples are named by letter so the owner can listen blind; this
page is the key. Measured 1 Dec 2026 with `render/narrator-bench.mjs`; the full numbers are in
`results.json`.

| Sample | Voice | Read | Audio s | CPU s / min | Pace (wpm) | LUFS | True peak | Misheard words |
|---|---|---|---|---|---|---|---|---|
| A | am_michael | A4 chain | 60.5 | 67.6 | 144 | -16.13 | -1.5 | 0.6 % |
| B | am_fenrir | A4 chain | 54.2 | 52.4 | 161 | -16.17 | -1.5 | 5.8 % |
| C | am_onyx | A4 chain | 61.1 | 63.0 | 142 | -16.08 | -1.5 | 0.6 % |
| D | bm_george | A4 chain | 66.1 | 54.2 | 132 | -16.18 | -1.5 | 0.6 % |
| E | bm_fable | A4 chain | 66.3 | 82.9 | 131 | -16.11 | -1.5 | 0.0 % |
| F | zupona-narrator-1 | A4 chain | 59.0 | 59.5 | 147 | -16.14 | -1.5 | 0.6 % |
| G | zupona-narrator-1 | before A4 | 58.6 | 60.3 | 148 | **-27.17** | **-8.67** | 0.0 % |

Samples: [A](A.mp3) · [B](B.mp3) · [C](C.mp3) · [D](D.mp3) · [E](E.mp3) · [F](F.mp3) · [G](G.mp3)

## What the numbers say

- **Every voice is allowed on a monetized channel.** Kokoro-82M's weights and voice styles are
  Apache-2.0, kokoro-onnx is MIT. No candidate here has a non-commercial licence (XTTS-v2, F5-TTS
  weights were excluded for that reason, as the task asks).
- **The documentary read and the master are audible in the numbers.** G is the same voice as F with
  the old chain (sentence pauses only, no master): it lands at **-27.2 LUFS with a -8.7 dBTP peak**,
  which is a take a film's mix has to rescue; F lands at **-16.14 LUFS / -1.5 dBTP** by construction
  and keeps exactly the same words (0.6 % misheard).
- **Intelligibility is equal for six of seven candidates** (0.0–0.6 %, and the 0.6 % is one plural,
  "reports" heard as "report"). B (`am_fenrir`) is the exception at 5.8 % at this speed, so it is not
  a candidate for the default.
- **Pace rules two voices out as the default.** B reads 161 words a minute and D/E read 131–132; the
  film's own check (en-US band 140–160) would refuse them, so they cannot be the house narrator
  without a different speed.
- **CPU cost is a wash between candidates** on this machine: 52–83 CPU seconds per minute of speech.
  The number is machine-specific and was taken while the container was shared; the 4-CPU GitHub
  runner measured **0.27 CPU s per second of speech** for this model (docs/VOICE_SYSTEM.md), which is
  about 16 CPU seconds per minute.
- **Decision until the owner answers:** F, the Zupona blend, stays the default — it is the only
  candidate that is inside the pace band, intelligible, and not a stock voice. One word from the
  owner and the default changes to whichever of A–E he picks.

## How it was measured

- Speech: `render/kokoro_tts.py` through `render/narrate.mjs`'s worker, clause by clause
  (`DOCUMENTARY_READ` in `engine/src/narrator.mjs`), each clause at its own speed.
- Master: `render/narration-master.mjs` — low cut, de-esser, +1 dB at 220 Hz, +2 dB at 3.2 kHz, one
  2.5:1 compressor, then a measured linear loudness to -16 LUFS and a final trim so the true peak
  never exceeds -1.5 dBTP. Loudness and peak are measured on the written file.
- Words: `render/narrator-hear.py`, faster-whisper small.en, digits and clock times normalised to
  words on both sides, so a score counts mishearing, not formatting.
- CPU: the worker's own `process_time` for the job (`cpu` in its report), not wall time.

## What this test cannot say

- Whether a voice is pleasant for 18 minutes. Nobody listened here; that is the owner's ear, and it
  is the reason these samples exist.
- Whether Chatterbox (MIT) with its exaggeration control wins on warmth. The previous round measured
  it at 4.5–5.2 CPU s per second of speech (15–20× Kokoro) with 5–8 % misheard words; it was not
  re-run here because this container has no torch build and the task's time budget is a CPU runner.
- CPU parity across machines: two runs of the same candidate on this shared container differed by up
  to 40 %. Treat the column as a range, not a precise figure.
