#!/usr/bin/env python3
"""Reads the takes of a studio voice with Qwen's own package at full precision, the way the sample the owner approved was made
(docs/voices/documentary-2026-12-24/read.py). Measured 25 Dec 2026 on GitHub's free machine: 2 to 4 seconds of work for a second of voice, 8 to 9 on the slowest (EPYC 7763).
  python3 render/documentary-voice-make.py jobs.json    {"model", "ref", "refText", "seed", "takes": [{"text", "seconds", "wav"}]}
"""
import json
import sys
import time

import soundfile as sf
import torch
from qwen_tts import Qwen3TTSModel

BATCH = 4          # paragraphs read together: 8 run out of the free machine's 16 GB in float32 (tried 25 Dec 2026)
TOKENS = 12.5      # sound tokens a second


def fast_dtype(cpu="/proc/cpuinfo"):
    """bfloat16 only on a processor that has it built in, else float32, which is at least as exact. GitHub hands out both kinds: on an EPYC 7763
    (without) four takes took 90 minutes in bfloat16; the others need 70-120 seconds (25 Dec 2026). Timing a matrix product does not tell them
    apart, it is equally fast there; the rest of the model is not."""
    flags = open(cpu, encoding="utf-8").read()
    native = "avx512_bf16" in flags or "amx_bf16" in flags
    print("arithmetic:", "bfloat16" if native else "float32", flush=True)
    return torch.bfloat16 if native else torch.float32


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
