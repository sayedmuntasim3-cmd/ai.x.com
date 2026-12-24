#!/usr/bin/env python3
"""Proof of a finished documentary read: words, pace, peak, and that every part of it is still the approved voice.

The voice is compared with the engine's own speaker embedding, 20-second pieces against the approved preview. That embedding puts all
voices close together (measured: this voice 0.993-0.996, Jisan 0.969, Rim 0.948), so the limit is high and the studio's two other voices are
measured too: if they ever pass as this one, the check itself is broken. It says "the same speaker", not "sounds human": that is the owner's ear.
  DOC_VOICE_BIN=... DOC_VOICE_MODEL=... python3 render/documentary-voice-proof.py text.txt voice.mp3 approved.mp3
"""
import importlib.util
import json
import os
import subprocess
import sys
import tempfile
from pathlib import Path

import numpy as np

spec = importlib.util.spec_from_file_location("takes", Path(__file__).with_name("documentary-voice-hear.py"))
takes = importlib.util.module_from_spec(spec)
spec.loader.exec_module(takes)
MIN_SAME, MAX_WER = 0.985, 0.05
OTHERS = [Path(__file__).parents[1] / "public/voices" / f"zupona-narrator-{n}.mp3" for n in ("jisan", "rim")]


def embedding(audio, start, seconds, work):
    wav, out = f"{work}/e.wav", f"{work}/e.bin"
    subprocess.run(["ffmpeg", "-v", "error", "-y", "-ss", str(start), "-t", str(seconds), "-i", audio, "-ar", "24000", "-ac", "1", "-c:a", "pcm_s16le", wav], check=True)
    subprocess.run([os.environ["DOC_VOICE_BIN"], "-d", os.environ["DOC_VOICE_MODEL"], "-l", "English", "--ref-audio", wav, "--xvector-only", "--save-voice", out, "--int8", "-j", "4"], check=True, capture_output=True)
    e = np.fromfile(out, dtype="<f4")
    return e / np.linalg.norm(e)


def main(text, voice, approved):
    from faster_whisper import WhisperModel
    written = open(text, encoding="utf-8").read()
    y = takes.hear.samples(voice)
    seconds = len(y) / 16000
    said = " ".join(s.text.strip() for s in WhisperModel("small.en", device="cpu", compute_type="int8", cpu_threads=4).transcribe(y, language="en", beam_size=5)[0])
    with tempfile.TemporaryDirectory() as work:
        ref = embedding(approved, 0, 13, work)
        step = max(20, seconds / 8)
        same = [round(float(ref @ embedding(voice, a, 20, work)), 3) for a in np.arange(0, max(1, seconds - 10), step)]
        others = [round(float(ref @ embedding(str(o), 0, 13, work)), 3) for o in OTHERS]
    r = dict(seconds=round(seconds), wpm=round(len(written.split()) * 60 / seconds), wer=takes.rate(said, written), peak=round(float(np.max(np.abs(y))), 3), sameVoice=same, otherVoices=others, heard=said)
    print(json.dumps(r))
    if r["wer"] > MAX_WER or not 130 <= r["wpm"] <= 185 or min(same) < MIN_SAME or not 0.01 < r["peak"] < 1:
        raise SystemExit("Documentary voice proof failed: words, pace, level or voice identity")
    if max(others) >= MIN_SAME:
        raise SystemExit("The voice identity check is broken: another voice passes as the documentary voice")


if __name__ == "__main__":
    main(*sys.argv[1:4])
