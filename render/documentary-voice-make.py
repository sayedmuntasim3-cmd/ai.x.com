#!/usr/bin/env python3
"""Reads the takes of a studio voice with Qwen's own package at full precision, the way the sample the owner approved was made
(docs/voices/documentary-2026-12-24/read.py). Measured 25 Dec 2026 on GitHub's free machine: about 2 seconds of work for a second of voice.
  python3 render/documentary-voice-make.py jobs.json    {"model", "ref", "refText", "seed", "takes": [{"text", "seconds", "wav"}]}
"""
import json
import sys
import time

import soundfile as sf
import torch
from qwen_tts import Qwen3TTSModel

BATCH = 4          # paragraphs read together: more would not fit the free machine's memory
TOKENS = 12.5      # sound tokens a second


def fast_dtype():
    """bfloat16 only where this processor multiplies it natively. GitHub hands out several processors: on those without it the same 45 seconds of voice
    took over 90 minutes instead of 80 seconds (25 Dec 2026). float32 is at least as exact, so the voice loses nothing."""
    took = {}
    for kind in (torch.bfloat16, torch.float32):
        layer, x = torch.nn.Linear(2048, 6144, bias=False).to(kind), torch.randn(4, 1, 2048).to(kind)
        with torch.inference_mode():
            layer(x)
            t = time.perf_counter()
            for _ in range(10):
                layer(x)
            took[kind] = time.perf_counter() - t
    best = min(took, key=took.get)
    print("arithmetic:", best, {str(k): round(v * 1000, 1) for k, v in took.items()}, flush=True)
    return best


def main(path):
    job = json.load(open(path, encoding="utf-8"))
    torch.set_num_threads(4)
    model = Qwen3TTSModel.from_pretrained(job["model"], device_map="cpu", dtype=fast_dtype())
    prompt = model.create_voice_clone_prompt(ref_audio=job["ref"], ref_text=job["refText"])
    takes, t0 = job["takes"], time.time()
    for i in range(0, len(takes), BATCH):
        part = takes[i:i + BATCH]
        torch.manual_seed(job["seed"] + i)
        waves, rate = model.generate_voice_clone(text=[t["text"] for t in part], language=["English"] * len(part), voice_clone_prompt=prompt, max_new_tokens=int(max(t["seconds"] for t in part) * TOKENS))
        for t, wave in zip(part, waves):
            sf.write(t["wav"], wave, rate, subtype="PCM_16")
        print(f"takes {i + 1}-{i + len(part)} of {len(takes)}, {time.time() - t0:.0f} s", flush=True)


if __name__ == "__main__":
    main(sys.argv[1])
