#!/usr/bin/env python3
"""The Zupona narrator's voice worker: Kokoro-82M v1.0 (Apache-2.0) through kokoro-onnx, on a CPU.

Driven by render/narrate.mjs. The model loads once; then one JSON job per stdin line:
  {"out": "SC0001.wav", "voice": [["am_michael", 0.6], ...], "prosody": [["af_heart", 0.6], ...] (optional),
   "speed": 0.9, "lang": "en-us",
   "sentences": [{"text": "said text", "pauseAfter": 0.55,
                  "clauses": [{"text": "a clause,", "speed": 0.846, "pauseAfter": 0.24}, ...]}, ...]}
Each clause is spoken on its own (its own speed, so a number or a name is read slower), its leading
and trailing silence trimmed to 40 ms, 5 ms cosine fades put on every edge so two pieces never meet
in a click, and the pause the read asks for is put after it. That is the documentary read: the rhythm
is the plan's, not chance. A job without `clauses` is spoken one sentence at a time (an older caller).
A job with `prosody` gets a split style: the timbre half (style dims 0-127, the decoder: the colour of
the voice) from the `voice` blend, the prosody half (128-255: rhythm, pitch movement, durations) from
the `prosody` blend. A clause may carry its own `prosody` (the expressive read's lift), which
replaces the job's prosody half for that clause only. That is how the studio's own narrators are designed (engine/src/narrator.mjs).
Writes a 24 kHz mono 16-bit WAV and prints one JSON line per job:
  {"out", "seconds", "peak", "cpu", "sentences": [{"start", "end"}]}   or   {"out", "error"}

Setup (once): pip install kokoro-onnx soundfile; the model files from
github.com/thewh1teagle/kokoro-onnx/releases/tag/model-files-v1.0 (checked by narrate.mjs).
This worker never speaks Arabic or Quran text: narrate.mjs refuses those lines before they get here.
"""
import json
import os
import sys
import time

import numpy as np
import soundfile as sf
from kokoro_onnx import Kokoro

RATE = 24000
EDGE = int(0.04 * RATE)  # silence kept at each edge of a clause
FLOOR = 10 ** (-50 / 20)  # -50 dBFS: quieter than this counts as silence
GAIN = 0.75  # one fixed gain for every take, so scenes keep the same loudness (blends can peak above 1.0)
CEILING = 0.97  # a take that still peaks above this is turned down to it, never clipped
HALF = 128  # a Kokoro style is 256 numbers: 0-127 timbre (decoder), 128-255 prosody (predictor)
FADE = max(1, int(0.005 * RATE))  # 5 ms, under the shortest consonant, over any click


def trim(a):
    loud = np.flatnonzero(np.abs(a) > FLOOR)
    if loud.size == 0:
        return a[:0]
    return a[max(0, loud[0] - EDGE): min(a.size, loud[-1] + EDGE)]


def faded(a):
    """5 ms cosine ramps at both edges: a join is silent-to-silent, never a step (no click)."""
    if a.size < 2 * FADE:
        return a
    ramp = 0.5 - 0.5 * np.cos(np.linspace(0.0, np.pi, FADE))
    a = a.copy()
    a[:FADE] *= ramp
    a[-FADE:] *= ramp[::-1]
    return a


def pieces(sentence, job_speed):
    """The clauses of one sentence, each with its own speed and pause; one piece if the job has none."""
    got = sentence.get("clauses")
    if got:
        return [{"text": c["text"], "speed": float(c.get("speed", job_speed)), "pauseAfter": float(c.get("pauseAfter", 0)), "prosody": c.get("prosody")} for c in got]
    return [{"text": sentence["text"], "speed": float(job_speed), "pauseAfter": float(sentence.get("pauseAfter", 0))}]


def main():
    model, voices = sys.argv[1], sys.argv[2]
    kokoro = Kokoro(model, voices)
    styles = {}

    def blend(parts):
        total = sum(w for _, w in parts)
        return sum((w / total) * kokoro.get_voice_style(v) for v, w in parts)

    def voice(parts, prosody=None):
        key = json.dumps([parts, prosody])
        if key not in styles:
            style = blend(parts)
            if prosody:
                style = np.concatenate([style[..., :HALF], blend(prosody)[..., HALF:]], axis=-1)
            styles[key] = style
        return styles[key]

    for raw in sys.stdin:
        if not raw.strip():
            continue
        job = json.loads(raw)
        started = time.process_time()
        try:
            style = voice(job["voice"], job.get("prosody"))
            whole, marks, at = [], [], 0
            for sentence in job["sentences"]:
                first = at
                for piece in pieces(sentence, job["speed"]):
                    said = voice(job["voice"], piece["prosody"]) if piece.get("prosody") else style
                    audio, rate = kokoro.create(piece["text"], voice=said, speed=piece["speed"], lang=job.get("lang", "en-us"))
                    if rate != RATE:
                        raise ValueError(f"unexpected sample rate {rate}")
                    audio = faded(trim(np.asarray(audio, dtype=np.float32)))
                    if audio.size == 0:
                        raise ValueError(f"no sound for: {piece['text'][:60]}")
                    whole.append(audio)
                    at += audio.size
                    gap = np.zeros(int(round(piece["pauseAfter"] * RATE)), dtype=np.float32)
                    whole.append(gap)
                    at += gap.size
                marks.append({"start": round(first / RATE, 3), "end": round((at - gap.size) / RATE, 3)})
            audio_out = np.concatenate(whole) * GAIN
            top = float(np.max(np.abs(audio_out)))
            if top > CEILING:
                audio_out *= CEILING / top
            sf.write(job["out"] + ".part.wav", audio_out, RATE, subtype="PCM_16")
            os.replace(job["out"] + ".part.wav", job["out"])
            print(json.dumps({"out": job["out"], "seconds": round(audio_out.size / RATE, 3), "peak": round(float(np.max(np.abs(audio_out))), 4), "cpu": round(time.process_time() - started, 3), "sentences": marks}), flush=True)
        except Exception as error:  # one bad line never stops the others
            print(json.dumps({"out": job.get("out"), "error": str(error)[:300], "cpu": round(time.process_time() - started, 3)}), flush=True)


if __name__ == "__main__":
    main()
