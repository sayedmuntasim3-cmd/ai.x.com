# How the finished film looks, shot by shot (T12 grey, T13 sharpness, T15 cast, bars), from the film file itself.
# usage: python3 -I look.py <film.mp4> <film.timeline.json> <outdir>
# Two frames a shot (at 35 % and 70 %), weighted by the shot's length. Sharpness uses sharp_audit.py's own measure
# on the middle of the frame (the source line at the bottom would read as sharp detail).
import json, os, subprocess, sys
from concurrent.futures import ThreadPoolExecutor
import numpy as np
from PIL import Image

here = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, os.path.join(here, "..", "..", "..", "..", "render", "asset-rank"))
import sharp_audit as sa  # noqa: E402

film, tl, out = sys.argv[1:4]
t = json.load(open(tl))
os.makedirs(out + "/fr", exist_ok=True)


def lab_ab(rgb):
    a = np.asarray(rgb.resize((192, 108)), dtype=np.float32) / 255
    a = np.where(a > 0.04045, ((a + 0.055) / 1.055) ** 2.4, a / 12.92)
    xyz = a @ np.array([[0.4124, 0.2126, 0.0193], [0.3576, 0.7152, 0.1192], [0.1805, 0.0722, 0.9505]], np.float32)
    xyz /= np.array([0.95047, 1.0, 1.08883], np.float32)
    f = np.where(xyz > 0.008856, np.cbrt(xyz), 7.787 * xyz + 16 / 116)
    return 500 * (f[..., 0] - f[..., 1]), 200 * (f[..., 1] - f[..., 2]), 116 * f[..., 1] - 16


def bars(rgb):
    g = np.asarray(rgb.convert("L").resize((384, 216)), dtype=np.float32)
    def run(lines):
        n = 0
        for x in lines:
            if x.mean() < 14 and x.std() < 6:
                n += 1
            else:
                break
        return n
    side = run(g.T) + run(g.T[::-1])
    top = run(g) + run(g[::-1])
    if g.mean() < 25:
        return 0.0
    return max(side / 384, top / 216)


def eff_native(img):
    # sharp_audit.eff_width without its fixed 1920x1080 size: the crop is measured as it is, never enlarged first.
    e0 = sa.edge_energy(np.asarray(img, dtype=np.float32))
    if e0 < 1.0:
        return None
    w, h = img.size
    best = 1.0
    for f in sa.STEPS[1:]:
        back = img.resize((round(w * f), round(h * f)), Image.LANCZOS).resize((w, h), Image.LANCZOS)
        if sa.edge_energy(np.asarray(back, dtype=np.float32)) / e0 < sa.TAU:
            break
        best = f
    return round(1920 * best)


def measure(job):
    i, k, at = job
    p = f"{out}/fr/{i}-{k}.jpg"
    if not os.path.exists(p):
        subprocess.run(["ffmpeg", "-nostdin", "-v", "error", "-y", "-ss", f"{at:.2f}", "-i", film, "-frames:v", "1", "-q:v", "2", "-threads", "1", p])
    if not os.path.exists(p):
        return None
    im = Image.open(p).convert("RGB")
    a, b, L = lab_ab(im)
    spread = float(np.mean(np.hypot(a - a.mean(), b - b.mean())))
    mid = im.crop((int(im.width * .08), int(im.height * .14), int(im.width * .92), int(im.height * .82)))
    eff = eff_native(mid.convert("L"))
    return {"i": i, "f": p, "spread": round(spread, 2), "cast": round(float(np.hypot(a.mean(), b.mean())), 1),
            "a": round(float(a.mean()), 1), "b": round(float(b.mean()), 1), "eff": eff, "p95": round(float(np.percentile(np.hypot(a, b), 95)), 1), "bars": round(bars(im), 3), "L": round(float(L.mean()), 1)}


v = t["video"]
jobs = [(i, k, s["start"] + (s["end"] - s["start"]) * q) for i, s in enumerate(v) for k, q in enumerate((0.35, 0.7))]
with ThreadPoolExecutor(os.cpu_count()) as ex:
    res = [r for r in ex.map(measure, jobs) if r]
for r in res:
    s = v[r["i"]]
    r.update(id=s.get("id"), type=s.get("type"), secs=(s["end"] - s["start"]) / 2, still=bool(s.get("still")), url=s.get("url", ""),
             colourised=bool(s.get("colourised")), clip=s.get("type") == "clip" and bool(s.get("url")), title=(s.get("sourceTitle") or "")[:70])
pic = [r for r in res if r["clip"]]
T = sum(r["secs"] for r in pic)


def share(f):
    return 100 * sum(r["secs"] for r in pic if f(r)) / T


# Grey: little colour, or one faint tint. A blue sea is one tint too, but strong.
grey = lambda r: r["spread"] < 3 and (r["p95"] < 11 or (r["b"] > 0 and r["a"] >= 0 and r["cast"] < 25))
S = {
    "pictureSeconds": round(T), "grey%": round(share(grey), 1), "greyClip%": round(share(lambda r: grey(r) and not r["still"]), 1),
    "blurry%": round(share(lambda r: r["eff"] is not None and r["eff"] < sa.SOFT), 1),
    "soft%": round(share(lambda r: r["eff"] is not None and sa.SOFT <= r["eff"] < sa.SHARP), 1),
    "bars%": round(share(lambda r: r["bars"] > 0.03), 1), "castFrames%": round(share(lambda r: not grey(r) and r["cast"] > 14), 1),
}
print(json.dumps(S))
json.dump({"summary": S, "frames": res}, open(out + "/look.json", "w"))
