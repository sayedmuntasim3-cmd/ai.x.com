#!/usr/bin/env python3
"""Measure one voice-library sample (render/voice-library-bench.mjs): Whisper word error rate, pitch movement
(librosa pyin, 10th-90th percentile in semitones), median pitch, pace, peak and loudness.

  python3 render/voice-library-measure.py <sample.mp3> <script.txt> <paragraphs>
prints one JSON line. The script is cut to its first <paragraphs> paragraphs (the passage that was read).
"""
import importlib.util
import json
import math
import re
import subprocess
import sys
from pathlib import Path

here = Path(__file__).parent
spec = importlib.util.spec_from_file_location("hear", here / "narrator-hear.py")
hear = importlib.util.module_from_spec(spec)
spec.loader.exec_module(hear)


def main():
    audio, script_path, n = sys.argv[1], sys.argv[2], int(sys.argv[3])
    paras = [p.strip() for p in re.split(r"\n\s*\n", open(script_path, encoding="utf-8").read()) if p.strip()][:n]
    script = "\n\n".join(paras)
    import numpy as np
    import librosa
    from faster_whisper import WhisperModel
    y = hear.samples(audio)
    sr = 16000
    seconds = len(y) / sr
    heard = hear.words(" ".join(s.text for s in WhisperModel("small.en", device="cpu", compute_type="int8").transcribe(y, language="en", beam_size=5)[0]))
    written = hear.words(script)
    errors = hear.edit_distance(heard, written)
    f0, voiced, _ = librosa.pyin(y, fmin=65, fmax=400, sr=sr, frame_length=1024)
    f = f0[voiced & ~np.isnan(f0)]
    p10, p50, p90 = np.percentile(f, [10, 50, 90])
    move = 12 * math.log2(p90 / p10)
    r = subprocess.run(["ffmpeg", "-hide_banner", "-nostats", "-i", audio, "-af", "ebur128=peak=true", "-f", "null", "-"], capture_output=True, text=True)
    lufs = float(re.findall(r"I:\s+(-?[\d.]+) LUFS", r.stderr)[-1])
    peak = float(re.findall(r"Peak:\s+(-?[\d.]+) dBFS", r.stderr)[-1])
    # clipping: samples at full scale
    clipped = int((np.abs(y) > 0.999).sum())
    print(json.dumps({"wer": round(errors / max(1, len(written)), 4), "words": len(written), "seconds": round(seconds, 1), "wpm": round(len(written) / seconds * 60, 1), "pitchMovement": round(move, 2), "medianHz": round(float(p50), 0), "peakDb": peak, "lufs": lufs, "clipped": clipped}))


main()
