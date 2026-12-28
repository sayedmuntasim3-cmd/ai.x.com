"""The skies and scanned surfaces a spec uses, from Poly Haven (CC0: free for any use, no credit owed)."""
import json, os, sys
from concurrent.futures import ThreadPoolExecutor
from terrain import fetch

SURFACES = ("gravel_ground_01", "rock_face_03", "dry_riverbed_rock", "coast_sand_rocks_02")
BASE = "https://dl.polyhaven.org/file/ph-assets"


def prop(name, out, res="2k"):
    """A scanned thing with its textures, for the rooms (rooms.py)."""
    if os.path.exists(f"{out}/{name}/done"): return name
    f = json.loads(fetch(f"https://api.polyhaven.com/files/{name}", timeout=60))["gltf"][res]["gltf"]
    for path, url in [(f"{name}.gltf", f["url"])] + [(k, v["url"]) for k, v in f["include"].items()]:
        to = os.path.normpath(f"{out}/{name}/{path}")
        if not to.startswith(os.path.normpath(f"{out}/{name}") + os.sep): raise RuntimeError(f"{name}: a file outside its own folder: {path}")
        os.makedirs(os.path.dirname(to), exist_ok=True); open(to, "wb").write(fetch(url, timeout=180))
    open(f"{out}/{name}/done", "w").write("ok")
    return name


if __name__ == "__main__":
    spec, out = json.load(open(sys.argv[1])), sys.argv[2]
    if spec.get("rooms"):
        os.makedirs(out, exist_ok=True)
        with ThreadPoolExecutor(6) as p: print("props:", ", ".join(p.map(lambda n: prop(n, out), spec["props"])))
        sys.exit()
    if spec.get("sea"):  # at sea: skies only (sea.py builds everything else)
        os.makedirs(out, exist_ok=True)
        for h in spec["skies"]:
            if not os.path.exists(f"{out}/{h}.hdr"): open(f"{out}/{h}.hdr", "wb").write(fetch(f"{BASE}/HDRIs/hdr/2k/{h}_2k.hdr", timeout=180))
        print("skies:", ", ".join(spec["skies"]))
        sys.exit()
    skies = {l["hdri"] for l in spec["looks"].values()}
    todo = [(f"{BASE}/HDRIs/exr/4k/{h[:-4]}_4k.exr", h) for h in skies] + [(f"{BASE}/Textures/jpg/2k/{t}/{t}_diff_2k.jpg", f"tx_{t}.jpg") for t in SURFACES]

    def one(t):
        if not os.path.exists(f"{out}/{t[1]}"):
            open(f"{out}/{t[1]}", "wb").write(fetch(t[0], timeout=180))
        return t[1]
    with ThreadPoolExecutor(6) as p:
        print("library:", ", ".join(p.map(one, todo)))
