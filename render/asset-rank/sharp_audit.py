"""Stage 3 (pictures sharp and clear): how sharp is every picture a film puts on screen?

For each shot of a film's timeline it fetches the real source (the picture, or a frame of the clip at the shot's
in-point) and measures what the viewer sees at 1920x1080:

  w x h      the source's own size
  enlarge    how much the render enlarges it to cover the frame (1.0 = no enlargement; a still's slow move adds ~1.1)
  eff        the picture's real detail, in pixels across the frame: 1920 for a truly sharp 1080p picture, ~960 for a
             picture blown up 2x or a soft scan, whatever its file size says. Measured, not read from metadata:
             the frame is shrunk to a smaller width and enlarged back; the smallest width that keeps TAU of the
             frame's edge energy is the detail it really has (a blown-up picture loses nothing until its true width).

Classes (eff): sharp >= 1440, soft 1080-1439, blurry < 1080. Cards and designed graphics are skipped.

usage:
  python -I sharp_audit.py --shots shots.json --cache DIR --out audit.json [--workers 8]
  python -I sharp_audit.py --log join-job.log --cache DIR --out audit.json
  python -I sharp_audit.py --calibrate PICTURE        (prints eff for the picture and for copies blown up from known widths)
  python -I sharp_audit.py --file PICTURE             (eff of one local picture)
"""
import argparse, hashlib, io, json, os, subprocess, sys, urllib.request
from concurrent.futures import ThreadPoolExecutor

import numpy as np
from PIL import Image

Image.MAX_IMAGE_PIXELS = None
W, H = 1920, 1080
STEPS = (1.0, 0.9, 0.8, 0.75, 0.7, 0.65, 0.6, 0.55, 0.5, 0.45, 0.4, 0.35, 0.3, 0.25, 0.2)
TAU = 0.9
SHARP, SOFT = 1440, 1080
VIDEO_EXT = (".mp4", ".webm", ".mov", ".m4v", ".mkv", ".ogv")


def cover(img, w=W, h=H):
    """The frame the render shows: scale to cover w x h, centre crop (render-film.mjs force_original_aspect_ratio=increase)."""
    sw, sh = img.size
    s = max(w / sw, h / sh)
    nw, nh = max(w, round(sw * s)), max(h, round(sh * s))
    r = img.resize((nw, nh), Image.LANCZOS) if (nw, nh) != img.size else img
    l, t = (nw - w) // 2, (nh - h) // 2
    return r.crop((l, t, l + w, t + h)), s


def edge_energy(g):
    """Mean squared gradient (Sobel-like, central differences) of a grayscale array, borders excluded."""
    gx = g[1:-1, 2:] - g[1:-1, :-2]
    gy = g[2:, 1:-1] - g[:-2, 1:-1]
    return float((gx * gx + gy * gy).mean())


def eff_width(frame):
    """Real detail across the frame, in pixels (see the module note). frame: an L image of W x H."""
    g = np.asarray(frame, dtype=np.float32)
    e0 = edge_energy(g)
    if e0 < 1.0:  # a flat frame (fog, sky, a dark shot) has no detail to judge
        return None, e0
    best = 1.0
    for f in STEPS[1:]:
        w2, h2 = max(16, round(W * f)), max(16, round(H * f))
        back = frame.resize((w2, h2), Image.LANCZOS).resize((W, H), Image.LANCZOS)
        if edge_energy(np.asarray(back, dtype=np.float32)) / e0 >= TAU:
            best = f
        else:
            break
    return round(W * best), e0


def measure_image(img):
    frame, s = cover(img.convert("L"))
    eff, energy = eff_width(frame)
    return {"w": img.size[0], "h": img.size[1], "enlarge": round(s, 3), "eff": eff, "energy": round(energy, 1)}


def klass(eff):
    if eff is None:
        return "flat"
    return "sharp" if eff >= SHARP else "soft" if eff >= SOFT else "blurry"


def fetch(url, cache, video, at):
    key = hashlib.sha1(f"{url}|{at if video else ''}".encode()).hexdigest()[:20]
    p = os.path.join(cache, key + ".png")
    if os.path.exists(p):
        return p
    if video:
        subprocess.run(["ffmpeg", "-nostdin", "-v", "error", "-y", "-ss", str(at), "-i", url, "-frames:v", "1", p], timeout=240, check=True)
    else:
        req = urllib.request.Request(url, headers={"User-Agent": "ZuponaStudio/1.0 (sharpness audit)"})
        with urllib.request.urlopen(req, timeout=120) as r:
            raw = r.read()
        Image.open(io.BytesIO(raw)).convert("RGB").save(p)
    return p


def is_video(s):
    url = str(s.get("url", "")).lower().split("?")[0]
    return not s.get("still") and url.endswith(VIDEO_EXT)


SR_MODEL = None
SR_SOFT = 1200


def after_sr(p, m):
    """What the render shows for a still it upscales (render/sharpen: detail under SR_SOFT px)."""
    if not SR_MODEL or m["eff"] is None or m["eff"] >= SR_SOFT:
        return m
    sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "sharpen"))
    import upscale  # noqa: E402
    out = p + ".sr.png"
    if not os.path.exists(out):
        rep = upscale.sharpen_to(SR_MODEL, p, out, 2400, 1350)
        if not rep.get("done"):
            return m
    m2 = measure_image(Image.open(out))
    return {**m, "eff_raw": m["eff"], "eff": m2["eff"], "upscaled": True}


def one(args):
    s, cache = args
    url = str(s.get("url"))
    video = is_video(s)
    at = float(s.get("in", s.get("seek", 3)) or 3) + max(0.0, (float(s["end"]) - float(s["start"])) / 2)
    base = {"id": s["id"], "url": url, "video": video, "secs": round(float(s["end"]) - float(s["start"]), 2)}
    try:
        p = fetch(url, cache, video, round(at, 2))
        m = measure_image(Image.open(p))
        if not video:
            m = after_sr(p, m)
        return {**base, **m, "class": klass(m["eff"])}
    except Exception as e:  # unreadable source: reported, never guessed
        return {**base, "error": str(e)[:160], "class": "unread"}


def host(u):
    return u.split("/")[2] if "://" in u else "?"


def summary(res):
    from collections import Counter, defaultdict
    pics = [r for r in res if r["class"] != "unread"]
    secs = sum(r["secs"] for r in pics) or 1.0
    by = Counter(r["class"] for r in res)
    t = defaultdict(float)
    for r in pics:
        t[r["class"]] += r["secs"]
    lines = [f"Sharpness audit: {len(res)} picture shots, {by.get('unread', 0)} unread, {sum(1 for r in res if r.get('upscaled'))} measured after the upscaler."]
    for k in ("sharp", "soft", "blurry", "flat"):
        lines.append(f"  {k:7s} {by.get(k, 0):4d} shots  {100 * t[k] / secs:5.1f}% of picture time")
    enl = [r for r in pics if r.get("enlarge", 1) > 1.34]
    lines.append(f"  enlarged more than 1.33x to fill the frame: {len(enl)} shots")
    effs = sorted(r["eff"] for r in pics if r.get("eff"))
    if effs:
        lines.append(f"  real detail across the frame: median {effs[len(effs) // 2]} px, worst 10% under {effs[len(effs) // 10]} px")
    hosts = defaultdict(Counter)
    for r in res:
        hosts[host(r["url"])][r["class"]] += 1
    lines.append("  by source: " + "; ".join(f"{h} " + ",".join(f"{k} {v}" for k, v in c.most_common()) for h, c in sorted(hosts.items(), key=lambda x: -sum(x[1].values()))))
    worst = sorted((r for r in pics if r.get("eff")), key=lambda r: r["eff"])[:15]
    for r in worst:
        lines.append(f"  worst: {r['id']} eff {r['eff']} px, {r['w']}x{r['h']}, enlarge {r['enlarge']}, {'clip' if r['video'] else 'still'} {r['url'][:110]}")
    return "\n".join(lines)


def calibrate(path):
    src = Image.open(path).convert("L")
    ref, _ = cover(src)
    print(f"reference {os.path.basename(path)} {src.size}: eff {eff_width(ref)[0]}")
    for w0 in (1600, 1440, 1280, 1080, 960, 800, 640, 480):
        small = ref.resize((w0, round(w0 * H / W)), Image.LANCZOS)
        up = small.resize((W, H), Image.LANCZOS)
        print(f"  blown up from {w0:4d} px: eff {eff_width(up)[0]}")
    from PIL import ImageFilter
    for r in (1, 2, 3):
        print(f"  gaussian blur {r} px: eff {eff_width(ref.filter(ImageFilter.GaussianBlur(r)))[0]}")


def shots_from_log(path):
    """The timeline's shots (id, scene, start, end, url, still...) as the join job prints them in its log."""
    import re
    shots, cur = {}, None
    for raw in open(path, encoding="utf-8", errors="replace"):
        line = raw.rstrip("\n")
        if re.match(r"^\d{4}-\d\d-\d\dT[\d:.]+Z ", line):
            line = line.split(" ", 1)[1]
        t = line.strip()
        if t == "{":
            cur = {}
        elif cur is not None:
            m = re.match(r'"(\w+)":\s*(.*?),?$', t)
            if m:
                try:
                    cur[m.group(1)] = json.loads(m.group(2))
                except ValueError:
                    cur[m.group(1)] = m.group(2)
            if t.startswith("}"):
                if "url" in cur and "start" in cur and "scene" in cur:
                    shots.setdefault(cur["id"], cur)
                cur = None
    return list(shots.values())


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--shots")
    ap.add_argument("--cache", default="sharp-cache")
    ap.add_argument("--out")
    ap.add_argument("--workers", type=int, default=8)
    ap.add_argument("--calibrate")
    ap.add_argument("--file")
    ap.add_argument("--log", help="a join job's log: read the shots from it")
    ap.add_argument("--sr", help="the upscaler's ONNX model: measure soft stills as the render shows them after it")
    a = ap.parse_args()
    if a.calibrate:
        return calibrate(a.calibrate)
    if a.file:
        m = measure_image(Image.open(a.file))
        print(json.dumps({**m, "class": klass(m["eff"])}))
        return
    os.makedirs(a.cache, exist_ok=True)
    global SR_MODEL
    SR_MODEL = a.sr
    shots = shots_from_log(a.log) if a.log else json.load(open(a.shots))
    shots = [s for s in shots if s.get("type") != "card" and str(s.get("url", "")).startswith("http")]
    with ThreadPoolExecutor(a.workers) as ex:
        res = list(ex.map(one, [(s, a.cache) for s in shots]))
    if a.out:
        json.dump(res, open(a.out, "w"), indent=0)
    print(summary(res))


if __name__ == "__main__":
    sys.exit(main())
