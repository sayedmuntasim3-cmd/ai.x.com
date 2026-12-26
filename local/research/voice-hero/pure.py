#!/usr/bin/env python3
"""The way the sample the owner loved was made (docs/voices/documentary-2026-12-24/read.py), and nothing more: the official package at full precision, one generation a
paragraph, no slowed reference, no levelled lines, no filters. python3 pure.py <reference.flac> <text> <seeds, e.g. 5_6_7> <out prefix>"""
import importlib.util, re, sys, time, numpy as np, soundfile as sf, torch
from qwen_tts import Qwen3TTSModel

torch.set_num_threads(4)
ref, text, seeds, out = sys.argv[1:5]
said = "At four in the morning, the water reached the top of the wall. The night watchman saw it first. He picked up the telephone, and then... he waited. Because nobody had ever told him who to call."
paras = [" ".join(p.split()) for p in re.split(r"\n\s*\n", open(text).read()) if p.strip()]
spec = importlib.util.spec_from_file_location("make", "render/documentary-voice-make.py"); make = importlib.util.module_from_spec(spec); spec.loader.exec_module(make)
m = Qwen3TTSModel.from_pretrained("models/qbase", device_map="cpu", dtype=make.fast_dtype())
prompt = m.create_voice_clone_prompt(ref_audio=ref, ref_text=said)
for seed in seeds.split("_"):
    torch.manual_seed(int(seed)); t = time.time()
    w, sr = m.generate_voice_clone(text=paras, language=["English"] * len(paras), voice_clone_prompt=prompt, max_new_tokens=300)
    x = np.concatenate([y for a in w for y in (a, np.zeros(int(sr * .7), np.float32))][:-1])
    sf.write(f"{out}-{seed}.wav", x, sr); print(out, seed, round(len(x) / sr, 1), "s, made in", round(time.time() - t), flush=True)
