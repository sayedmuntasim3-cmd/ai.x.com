#!/usr/bin/env python3
"""How much of a film's moving footage is black and white (bench only).
Usage: python3 clip-grey.py TIMELINE.json  (needs ffmpeg, numpy, opencv)"""
import json, subprocess, sys, tempfile, os, hashlib, urllib.request
import numpy as np, cv2
sys.path.insert(0, os.path.dirname(__file__))
from colourise import greyness, GREY_SPREAD

t = json.load(open(sys.argv[1])); fps = float(t.get("fps") or 30)
clips = [v for v in t["video"] if v.get("type") == "clip" and v.get("url") and not v.get("still")]
tmp = tempfile.mkdtemp(); cache = {}; rows = []
for v in clips:
    url = v["url"]; dur = (v.get("frames") or 0) / fps
    if url not in cache:
        f = os.path.join(tmp, hashlib.sha1(url.encode()).hexdigest()[:12] + ".mp4")
        try:
            urllib.request.urlretrieve(url, f) if url.startswith("http") else None
            cache[url] = f if os.path.exists(f) else None
        except Exception as e:
            cache[url] = None
    f = cache[url]
    if not f: rows.append((v["id"], dur, None, url)); continue
    at = float(v.get("sourceIn") or 0) + dur / 2
    png = f + f"-{at:.1f}.png"
    subprocess.run(["ffmpeg", "-v", "error", "-y", "-ss", f"{at:.2f}", "-i", f, "-frames:v", "1", png])
    img = cv2.imread(png)
    rows.append((v["id"], dur, None if img is None else greyness(img)[0], url))
tot = sum(r[1] for r in rows); grey = sum(r[1] for r in rows if r[2] is not None and r[2] < GREY_SPREAD)
unread = sum(r[1] for r in rows if r[2] is None)
print(json.dumps({"clipShots": len(rows), "clipSeconds": round(tot), "greySeconds": round(grey), "unreadSeconds": round(unread), "greyShare": round(grey / max(1, tot), 3)}))
for r in sorted(rows, key=lambda r: (r[2] is None, r[2] or 0))[:40]:
    print(f"  {r[0]}  {r[1]:5.1f}s  spread {r[2] if r[2] is None else round(r[2], 2)}  {r[3][:90]}")
