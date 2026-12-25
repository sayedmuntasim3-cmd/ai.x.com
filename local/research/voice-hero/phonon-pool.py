#!/usr/bin/env python3
"""Every American voice of the licensed Phonon catalogue (Apache-2.0) reads one text, through the platform's own render/phonon-text.py.
  python3 phonon-pool.py <part 0-1> <text> <out folder>   (part: even or odd voices)"""
import importlib.util, json, re, sys, urllib.request, wave
from pathlib import Path

part, text, out = int(sys.argv[1]), sys.argv[2], Path(sys.argv[3])
spec = importlib.util.spec_from_file_location("phonon", "render/phonon-text.py"); ph = importlib.util.module_from_spec(spec); spec.loader.exec_module(ph)
api = f"https://huggingface.co/api/models/gradium/phonon-voices/tree/{ph.CATALOG_REV}/"
tree = lambda p: json.load(urllib.request.urlopen(api + p))
sums = {Path(x["path"]).stem: x["lfs"]["oid"] for x in tree("voices?limit=1000") if x["path"].endswith(".safetensors")}
found = [m for g in ("female", "male") for x in tree(f"samples/31m/en/en-us/{g}") if (m := re.search(r"/(female|male)/\d+_([a-z]+)_(.+)$", x["path"]))]
out.mkdir(parents=True, exist_ok=True)
for m in found[part::2]:
    g, name, vid = m.groups()
    ph.VOICES["pool"] = (name.title(), f"voices/{vid}.safetensors", sums[vid])
    sys.argv = ["phonon-text.py", "--narrator", "pool", "--in", text, "--out", str(out / f"phonon-{g[0]}-{name}.wav"), "--models", str(Path.home() / ".cache/zupona/phonon-pool")]
    try: ph.main()
    except SystemExit as e: print(name, "exit", e.code)
    except Exception as e: print(name, "FAILED", repr(e)[:200])
