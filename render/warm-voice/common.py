"""Shared by the warm narrator's scripts: the paragraphs of a script and the speaker check (WeSpeaker ResNet34, CC BY 4.0)."""
import os, re
import librosa, numpy as np, onnxruntime as ort, torch
import torchaudio.compliance.kaldi as K

HERE = os.path.dirname(os.path.abspath(__file__))
MODELS = os.environ.get("WARM_VOICE_MODELS", os.path.expanduser("~/.cache/zupona/warm-voice"))
REFERENCE = os.path.join(HERE, "reference.wav")

def paragraphs(path):
    return [" ".join(p.split()) for p in re.split(r"\n\s*\n", open(path, encoding="utf-8").read()) if p.strip()]

_s = None
def emb(y):  # 16 kHz float
    global _s
    _s = _s or ort.InferenceSession(os.path.join(MODELS, "spk.onnx"), providers=["CPUExecutionProvider"])
    f = K.fbank(torch.from_numpy(y * 32768.0).float()[None], num_mel_bins=80, frame_length=25, frame_shift=10, sample_frequency=16000, window_type="hamming", dither=0).numpy()
    f = f - f.mean(0)
    v = _s.run(None, {_s.get_inputs()[0].name: f[None].astype(np.float32)})[0].flatten()
    return v / np.linalg.norm(v)

def load(path):
    return librosa.load(path, sr=16000)[0]
