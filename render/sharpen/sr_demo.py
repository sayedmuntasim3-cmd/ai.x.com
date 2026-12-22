"""Stage 3 check on real pictures: the upscaler against plain lanczos on the softest stills of an audited film.
usage: python -I sr_demo.py MODEL.onnx AUDIT.json CACHE_DIR [N]
Prints, per picture: detail before, after lanczos, after the upscaler, seconds; then one side-by-side JPEG
(left lanczos, right upscaler, a 480x270 crop at screen scale) as base64 between BEGIN/END lines."""
import base64, hashlib, io, json, os, sys, time
from PIL import Image
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import upscale as u  # noqa: E402

def main(model, audit, cache, n=6):
    rows = [r for r in json.load(open(audit)) if not r.get("video") and r.get("eff") and r.get("enlarge", 9) <= 3]
    rows.sort(key=lambda r: r["eff"])
    seen, picks = set(), []
    for r in rows:
        if r["url"] in seen: continue
        seen.add(r["url"]); picks.append(r)
        if len(picks) >= n: break
    sess = u._session(model)
    for r in picks:
        key = hashlib.sha1(f"{r['url']}|".encode()).hexdigest()[:20]
        img = Image.open(os.path.join(cache, key + ".png")).convert("RGB")
        t0 = time.time()
        rep = u.sharpen_to(model, os.path.join(cache, key + ".png"), "/tmp/sr.png", 2400, 1350)
        sr = Image.open("/tmp/sr.png").convert("RGB") if rep.get("done") else img
        lz, _ = u.cover(img, 1920, 1080)
        sf, _ = u.cover(sr, 1920, 1080)
        print(json.dumps({"id": r["id"], "size": [r["w"], r["h"]], "eff_before": r["eff"], "eff_lanczos": u.eff_of(lz), "eff_upscaler": u.eff_of(sf), "seconds": round(time.time() - t0, 1), "report": rep}))
        box = (720, 405, 1200, 675)
        pair = Image.new("RGB", (960, 270)); pair.paste(lz.crop(box), (0, 0)); pair.paste(sf.crop(box), (480, 0))
        b = io.BytesIO(); pair.save(b, "JPEG", quality=85)
        print(f"BEGIN {r['id']}"); print(base64.b64encode(b.getvalue()).decode()); print(f"END {r['id']}")

if __name__ == "__main__":
    main(sys.argv[1], sys.argv[2], sys.argv[3], int(sys.argv[4]) if len(sys.argv) > 4 else 6)
