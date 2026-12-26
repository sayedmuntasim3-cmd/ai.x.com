#!/usr/bin/env python3
"""One persona of the voice contest: N original voices designed from its text description. No recording of anyone is used.
  python3 design.py <engine> <model> <persona> <seeds, e.g. 100-109> <out folder>"""
import json, subprocess, sys, time
from pathlib import Path

engine, model, persona, seeds, out = sys.argv[1:6]
spec = json.loads(Path(__file__).with_name("personas.json").read_text())
a, b = map(int, seeds.split("-"))
Path(out).mkdir(parents=True, exist_ok=True)
for seed in range(a, b + 1):
    wav, t = f"{out}/{persona}-{seed}.wav", time.time()
    r = subprocess.run([engine, "-d", model, "-l", "English", "--voice-design", "-I", spec["personas"][persona] + ("" if persona in spec["whole"] else spec["tail"]), "-t", spec["text"], "-o", wav, "--seed", str(seed), "--max-duration", "30", "--int8", "-j", "4"], capture_output=True, text=True, timeout=600)
    print(persona, seed, "ok" if r.returncode == 0 and Path(wav).exists() else "FAILED " + r.stderr[-200:], round(time.time() - t), "s", flush=True)
