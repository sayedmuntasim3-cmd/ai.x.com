"""Measure the niche's reference thumbnails again (31 Dec 2026, lane T): the ids stand in engine/data/thumb-references.json, the pictures are fetched
into a folder you name and never committed (copyright). Prints, for every number, the hits' range and how often a hit measures above a weak film.

usage: python3 tools/research/thumb-refs.py FOLDER            needs numpy and pillow
The words' numbers (wordsPct, wordsContrast, nwords, cap) were read with RapidOCR boxes and stay as they are in the file.
"""
import json
import os
import subprocess
import sys
import urllib.request

import numpy as np

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.join(HERE, "..", "..")


def main():
    folder = sys.argv[1]
    os.makedirs(folder, exist_ok=True)
    rows = json.load(open(os.path.join(ROOT, "engine/data/thumb-references.json")))["rows"]
    for r in rows:
        r["file"] = os.path.join(folder, r["id"] + ".jpg")
        for size in ("maxresdefault", "hqdefault"):
            if os.path.exists(r["file"]):
                break
            try:
                urllib.request.urlretrieve(f"https://i.ytimg.com/vi/{r['id']}/{size}.jpg", r["file"])
            except OSError:
                pass
    rows = [r for r in rows if os.path.exists(r["file"])]
    req = os.path.join(folder, "request.json")
    json.dump({"files": [{"file": r["file"]} for r in rows]}, open(req, "w"))
    got = json.loads(subprocess.run([sys.executable, os.path.join(ROOT, "render/thumb-measure.py"), req], capture_output=True, text=True, check=True).stdout.splitlines()[-1])
    hit, weak = ([g for g, r in zip(got, rows) if (r["side"] == "hit") == side and "error" not in g] for side in (True, False))
    print(f"{len(hit)} hits, {len(weak)} weak films of the same channels")
    for k in [k for k, v in hit[0].items() if isinstance(v, (int, float))]:
        a, b = np.array([x[k] for x in hit]), np.array([x[k] for x in weak])
        above = (a[:, None] > b[None]).mean() + 0.5 * (a[:, None] == b[None]).mean()
        print(k.ljust(12), "hits p10 p50 p90", *(round(float(np.percentile(a, p)), 3) for p in (10, 50, 90)), "| weak p50", round(float(np.median(b)), 3), "| hit above weak", round(float(above), 2))


if __name__ == "__main__":
    main()
