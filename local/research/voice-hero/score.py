#!/usr/bin/env python3
"""Machine marks for a folder of clips: a first sieve, not a verdict. JSON lines.
ce/pq: Meta audiobox-aesthetics (enjoyment, production quality); on 24 Dec 2026 they put the owner's two best male voices in his order,
but also rated Cedar, which he calls robotic, above Emon and Rim. mos: UTMOSv2. wer, wpm, pitch (semitones, 10-90 %), hz: measured from the sound.
  python3 score.py <text file> <clip>..."""
import json, math, re, subprocess, sys, warnings
warnings.filterwarnings("ignore")
import numpy as np, torch, librosa, utmosv2
from faster_whisper import WhisperModel
from audiobox_aesthetics.infer import initialize_predictor

torch.set_num_threads(4)
words = lambda t: re.findall(r"[a-z0-9']+", t.lower().replace("-", " "))
def wer(a, b):
    d = list(range(len(b) + 1))
    for i, x in enumerate(a, 1):
        p, d[0] = d[0], i
        for j, y in enumerate(b, 1): p, d[j] = d[j], min(d[j] + 1, d[j - 1] + 1, p + (x != y))
    return d[-1] / max(1, len(a))
text = words(open(sys.argv[1]).read())
stt, abx, mos = WhisperModel("small.en", device="cpu", compute_type="int8"), initialize_predictor(), utmosv2.create_model(pretrained=True, device="cpu")
for f in sys.argv[2:]:
    try:
        raw = subprocess.run(["ffmpeg", "-nostdin", "-v", "error", "-i", f, "-af", "loudnorm=I=-16:TP=-1.5", "-ac", "1", "-ar", "16000", "-f", "f32le", "-"], capture_output=True, check=True).stdout
        y = np.frombuffer(raw, np.float32).copy(); s = len(y) / 16000
        heard = words(" ".join(x.text for x in stt.transcribe(y, language="en", beam_size=5)[0]))
        f0, v, _ = librosa.pyin(y[:16000 * 40], fmin=60, fmax=400, sr=16000, frame_length=1024); g = f0[v & ~np.isnan(f0)]; p = np.percentile(g, [10, 50, 90])
        a = abx.forward([{"path": torch.from_numpy(y[:16000 * 60])[None], "sample_rate": 16000}])[0]
        n, starts = 160000, np.linspace(0, max(0, len(y) - 160000), 3 if s < 25 else 6).astype(int)
        m = [float(np.ravel(mos.predict(data=y[k:k + n], sr=16000, num_repetitions=2, verbose=False, num_workers=0, device="cpu"))[0]) for k in starts]
        print(json.dumps(dict(id=f.split("/")[-1].rsplit(".", 1)[0], ce=round(a["CE"], 3), pq=round(a["PQ"], 3), mos=round(float(np.mean(m)), 2), wer=round(wer(text, heard), 3), wpm=round(len(text) * 60 / s), pitch=round(12 * math.log2(p[2] / p[0]), 1), hz=round(float(p[1])), sec=round(s, 1))), flush=True)
    except Exception as e:
        print(json.dumps(dict(id=f.split("/")[-1], error=str(e)[:200])), flush=True)
