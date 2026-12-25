"""The skies and scanned surfaces a spec uses, from Poly Haven (CC0: free for any use, no credit owed)."""
import json, os, sys
from concurrent.futures import ThreadPoolExecutor
from terrain import fetch

SURFACES = ("gravel_ground_01", "rock_face_03", "dry_riverbed_rock", "coast_sand_rocks_02")
BASE = "https://dl.polyhaven.org/file/ph-assets"

if __name__ == "__main__":
    spec, out = json.load(open(sys.argv[1])), sys.argv[2]
    skies = {l["hdri"] for l in spec["looks"].values()}
    todo = [(f"{BASE}/HDRIs/exr/4k/{h[:-4]}_4k.exr", h) for h in skies] + [(f"{BASE}/Textures/jpg/2k/{t}/{t}_diff_2k.jpg", f"tx_{t}.jpg") for t in SURFACES]

    def one(t):
        if not os.path.exists(f"{out}/{t[1]}"):
            open(f"{out}/{t[1]}", "wb").write(fetch(t[0], timeout=180))
        return t[1]
    with ThreadPoolExecutor(6) as p:
        print("library:", ", ".join(p.map(one, todo)))
