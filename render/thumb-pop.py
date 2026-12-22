"""Draw one thumbnail in the 22 Dec 2026 style, "hot failure on a cold world" (docs/research/THUMBNAIL-STYLE.md section 9).

One real picture of the event fills the frame. The place where it fails keeps its full, warm colour; the rest of the
world goes darker and colder, so the eye lands on the failure at the size of a phone. 2-4 huge words stand beside it with
no box behind them. Only colour, light, crop and sharpness change: nothing is ever added to, or removed from, the picture.

usage: python3 thumb-pop.py REQUEST.json   (prints one JSON line last)
  request: {"image", "out", "words", "font", "focus": {x, y, rx, ry}, "heat": the eyes' grid or null, "model": ONNX path or null, "side": null}
  answer:  {"ok", "words", "lines", "wordsBox", "subjectBox", "subjectPct", "coversPct", "capHeightPct", "contrast",
            "phonePx", "sourcePx", "upscaled", "colour", "luma"} (boxes in 1280x720 pixels)
"""
import json
import os
import sys

import numpy as np
from PIL import Image, ImageDraw, ImageFilter, ImageFont

Image.MAX_IMAGE_PIXELS = 200_000_000
W, H = 1280, 720
ORANGE, WHITE, INK = (255, 106, 26), (255, 255, 255), (8, 12, 20)
MARGIN = 40
CAP = 0.727          # Inter Display's cap height, in em
MIN_CAP = 0.155      # of the frame
LUMA = np.array([0.299, 0.587, 0.114], np.float32)


def trim(im):
    """Cut a scan's mat or a film's black edge: whole lines of one flat, very light or very dark colour. (image, box)"""
    a = np.asarray(im).astype(np.float32)
    h, w = a.shape[:2]

    def side(lines):
        n, ring = len(lines), max(2, len(lines) // 160)
        first = np.concatenate([lines[i] for i in range(ring)])
        edge = np.median(first, 0)
        y = float(edge @ LUMA)
        if 45 < y < 185:
            return 0
        k = 0
        while k < n * 0.16 and (np.abs(lines[k] - edge).max(1) < 48).mean() > 0.55:
            k += 1
        return k + int(n * 0.012) if k > ring else 0
    top, bottom = side(a), side(a[::-1])
    cols = a.transpose(1, 0, 2)
    left, right = side(cols), side(cols[::-1])
    return im.crop((left, top, w - right, h - bottom)), (left, top, w - right, h - bottom)


def enlarge(im, model):
    """A small picture is redrawn larger by the platform's own upscaler, mixed with the plain enlargement (no plastic look)."""
    if im.width >= 1400 or not model or not os.path.exists(model):
        return im, False
    try:
        sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), "sharpen"))
        import upscale
        small = im if im.width <= 900 else im.resize((900, round(900 * im.height / im.width)), Image.LANCZOS)
        big = upscale.sr_x4(upscale._session(model), small)
        big = big if isinstance(big, Image.Image) else Image.fromarray(np.clip(np.asarray(big), 0, 255).astype("uint8"))
        size = (min(big.width, 2560), round(min(big.width, 2560) * big.height / big.width))
        out = Image.blend(im.resize(size, Image.LANCZOS), big.convert("RGB").resize(size, Image.LANCZOS), 0.72)
        grain = np.random.default_rng(7).normal(0, 3.2, (size[1], size[0], 1))
        return Image.fromarray(np.clip(np.asarray(out) + grain, 0, 255).astype("uint8")), True
    except Exception as e:  # the picture is still real, only softer
        print(f"upscale skipped: {e}", file=sys.stderr)
        return im, False


def frame(im, f, up):
    """The 16:9 crop that holds the failure large. (frame, focus in the frame, the crop as shares of the picture)"""
    w, h = im.size
    cw, ch = (w, w * H / W) if w / h < W / H else (h * W / H, h)
    share = (2 * f["rx"] * w) * (2 * f["ry"] * h) / (cw * ch)
    zoom = float(np.clip(np.sqrt(0.55 / max(share, 0.05)), 1, 1.45))
    if not up:
        zoom = min(zoom, max(1.0, cw / 1290))  # never fewer real pixels than the frame has
    cw, ch = cw / zoom, ch / zoom
    x, y = float(np.clip(f["x"] * w - cw / 2, 0, w - cw)), float(np.clip(f["y"] * h - ch * 0.5, 0, h - ch))
    got = {"x": (f["x"] * w - x) / cw, "y": (f["y"] * h - y) / ch, "rx": f["rx"] * w / cw, "ry": f["ry"] * h / ch}
    return im.crop((round(x), round(y), round(x + cw), round(y + ch))).resize((W, H), Image.LANCZOS), got, (x / w, y / h, (x + cw) / w, (y + ch) / h)


def failure(im, f, heat, crop):
    """Where the failure is, to the pixel: what the eyes said (a coarse grid over the whole picture) times what stands
    out from its surroundings (a broken edge, not flat sky or water). (map that sums to 1, the ellipse holding it)"""
    small = im.resize((320, 180), Image.LANCZOS)
    near, far = (np.asarray(small.filter(ImageFilter.GaussianBlur(r))).astype(np.float32) for r in (3, 26))
    stands = np.sqrt(((near - far) ** 2).sum(2))
    stands = np.clip(stands / max(1.0, float(np.percentile(stands, 97))), 0, 1)
    yy, xx = np.mgrid[0:180, 0:320]
    if heat:
        x0, y0, x1, y1 = crop
        grid = Image.fromarray((np.asarray(heat, np.float32) * 255).astype("uint8")).resize((640, 360), Image.BICUBIC)
        hot = np.asarray(grid.crop((round(x0 * 640), round(y0 * 360), round(x1 * 640), round(y1 * 360))).resize((320, 180), Image.BICUBIC)).astype(np.float32) / 255
        hot = np.clip((hot - hot.min()) / max(1e-3, hot.max() - hot.min()), 0, 1)
    else:
        hot = np.exp(-(((xx / 320 - f["x"]) / f["rx"]) ** 2 + ((yy / 180 - f["y"]) / f["ry"]) ** 2))
    middle = np.exp(-(((xx / 320 - 0.5) / 0.55) ** 2 + ((yy / 180 - 0.5) / 0.6) ** 2))
    m = hot ** 2 * (0.12 + stands) * (0.4 + 0.6 * middle)
    m = m / max(1e-6, m.sum())
    fx, fy = float((m.sum(0) * np.arange(320)).sum()) / 320, float((m.sum(1) * np.arange(180)).sum()) / 180
    sx, sy = float(np.sqrt((m * (xx / 320 - fx) ** 2).sum())), float(np.sqrt((m * (yy / 180 - fy) ** 2).sum()))
    return m, {"x": fx, "y": fy, "rx": float(np.clip(1.75 * sx, 0.3, 0.5)), "ry": float(np.clip(1.75 * sy, 0.34, 0.5))}


def grade(im, f):
    """Take the cast out, open the light, then warm the failure and cool the world."""
    a = np.asarray(im).astype(np.float32) / 255
    m = np.median(a.reshape(-1, 3), 0)
    a = a * (1 + (m.mean() / np.maximum(m, 0.08) - 1) * 0.6)
    lo, hi = np.percentile(a.mean(2), 0.6), np.percentile(a.max(2), 99.6)
    a = np.clip((a - lo) / max(hi - lo, 0.05), 0, 1.15)
    y = (a @ LUMA)[..., None]
    gamma = float(np.clip(np.log(0.47) / np.log(np.clip(np.median(y), 0.05, 0.9)), 0.7, 1.6))
    t = np.clip(y, 1e-4, 1) ** gamma
    t = t * 0.7 + t * t * (3 - 2 * t) * 0.3
    c = a - y
    strong = np.abs(c).max(2, keepdims=True)
    c = c * (1.3 + 0.7 * np.clip(1 - strong / 0.22, 0, 1)) * (0.35 + 0.65 * np.clip(t / np.maximum(y, 0.05), 0.5, 1.6))
    yy, xx = np.mgrid[0:H, 0:W]
    d = np.sqrt(((xx - f["x"] * W) / (max(0.3, min(f["rx"], 0.46)) * W)) ** 2 + ((yy - f["y"] * H) / (max(0.4, min(f["ry"], 0.6)) * H)) ** 2)
    k = np.clip(1.5 - d, 0, 1)[..., None]
    k = k * k * (3 - 2 * k)
    warm, cold = np.array([0.045, 0.008, -0.05], np.float32), np.array([-0.05, 0, 0.06], np.float32)
    o = (t * 1.06 + c * 1.12 + warm * t * 1.6) * k + (t * 0.74 + c * 0.8 + cold * (0.4 + t)) * (1 - k)
    return Image.fromarray((np.clip(o, 0, 1) * 255).astype("uint8")).filter(ImageFilter.UnsharpMask(2, 35, 3))


def split(words):
    """The words on two lines, the longer line as short as it can be."""
    w = words.split()
    if len(w) < 2:
        return [words]
    return min(([" ".join(w[:i]), " ".join(w[i:])] for i in range(1, len(w))), key=lambda p: max(map(len, p)))


def place(im, core, words, path, side=None):
    """The biggest words on the quietest side, away from the failure. (lines, size, x, y, box, covered share)"""
    lines = split(words)
    probe = ImageFont.truetype(path, 100)
    wide = max(probe.getlength(l) for l in lines) / 100
    y = np.asarray(im.convert("L")).astype(np.float32)
    detail = np.abs(np.diff(y, axis=1, prepend=y[:, :1])) + np.abs(np.diff(y, axis=0, prepend=y[:1]))
    best = None
    least = int(np.ceil(MIN_CAP * H / CAP))
    for share in (0.52, 0.62, 0.74, 0.86, 0.94):
        size = int(min(share * W / wide, 235))
        if size < least:
            continue
        step = int(size * 0.90)
        tall = int(step * (len(lines) - 1) + size * CAP)
        ww = int(wide * size)
        for v in ("bottom", "top"):
            for s in ("left", "right"):
                if side and side != f"{v}-{s}":
                    continue
                x0 = MARGIN if s == "left" else W - MARGIN - ww
                # YouTube's time stamp covers the bottom right corner.
                y0 = MARGIN if v == "top" else H - MARGIN - tall - (64 if s == "right" else 0)
                if y0 < 20:
                    continue
                box = (x0, y0, x0 + ww, y0 + tall)
                part = np.s_[y0:y0 + tall, x0:x0 + ww]
                covers = float(core[y0 // 4:(y0 + tall) // 4, x0 // 4:(x0 + ww) // 4].sum())
                cost = covers * 4.5 + float(detail[part].mean()) / 160 + float(y[part].mean()) / 600 - size / 420 + (0.06 if v == "top" else 0)
                if best is None or cost < best[0]:
                    best = (cost, lines, size, step, s, box, covers)
    return best


def draw(im, spot, path):
    """The words over a veil just dark enough that they read against the brightest ground behind them (2.6:1 or more, on top of the letters' own dark edge)."""
    for dark in (0.36, 0.48, 0.6, 0.72, 0.82):
        out, behind = letter(im, spot, path, dark)
        ground = float(np.percentile(luminance(behind), 90))
        if (float(luminance(np.array(ORANGE))) + 0.05) / (ground + 0.05) >= 2.6:
            break
    return out, behind


def letter(im, spot, path, dark):
    """The words: white, the last line orange, a dark soft shadow and nothing else behind them."""
    _, lines, size, step, side, (x0, y0, x1, y1), _ = spot
    font = ImageFont.truetype(path, size)
    base = y0 + int(size * CAP)
    at = [(x0 if side == "left" else x1 - font.getlength(l), base + i * step, l) for i, l in enumerate(lines)]
    yy, xx = np.mgrid[0:H, 0:W]
    out = np.maximum(np.maximum(x0 - xx, xx - x1), np.maximum(y0 - yy, yy - y1))
    veil = np.clip(1 - np.maximum(out, 0) / 170, 0, 1)[..., None] ** 1.6 * dark
    a = np.asarray(im).astype(np.float32)
    im = Image.fromarray((a * (1 - veil) + np.array(INK, np.float32) * veil).astype("uint8")).convert("RGBA")
    shade = Image.new("RGBA", im.size, (0, 0, 0, 0))
    d = ImageDraw.Draw(shade)
    for x, y, l in at:
        d.text((x + 4, y + 7), l, font=font, fill=(0, 0, 0, 240), stroke_width=11, stroke_fill=(0, 0, 0, 240), anchor="ls")
    im = Image.alpha_composite(im, shade.filter(ImageFilter.GaussianBlur(12)))
    behind = np.asarray(im.convert("RGB")).astype(np.float32)[y0:y1, x0:x1]
    d = ImageDraw.Draw(im)
    for i, (x, y, l) in enumerate(at):
        d.text((x, y), l, font=font, fill=ORANGE if i == len(at) - 1 and len(at) > 1 else WHITE, stroke_width=max(4, size // 34), stroke_fill=INK, anchor="ls")
    return im.convert("RGB"), behind


def luminance(rgb):
    v = np.asarray(rgb, np.float32) / 255
    v = np.where(v <= 0.03928, v / 12.92, ((v + 0.055) / 1.055) ** 2.4)
    return v @ np.array([0.2126, 0.7152, 0.0722], np.float32)


def main():
    r = json.load(open(sys.argv[1]))
    im, (bx0, by0, bx1, by1) = trim(Image.open(r["image"]).convert("RGB"))
    full = Image.open(r["image"]).size
    f = dict(r.get("focus") or {"x": 0.5, "y": 0.5, "rx": 0.4, "ry": 0.4})
    w, h = im.size
    f = {"x": float(np.clip((f["x"] * full[0] - bx0) / w, 0.1, 0.9)), "y": float(np.clip((f["y"] * full[1] - by0) / h, 0.1, 0.9)), "rx": min(0.5, f["rx"] * full[0] / w), "ry": min(0.5, f["ry"] * full[1] / h)}
    own = w
    im, up = enlarge(im, r.get("model"))
    pic, g, (cx0, cy0, cx1, cy1) = frame(im, f, up)
    seen = ((bx0 + cx0 * w) / full[0], (by0 + cy0 * h) / full[1], (bx0 + cx1 * w) / full[0], (by0 + cy1 * h) / full[1])
    core, g = failure(pic, g, r.get("heat"), seen)
    pic = grade(pic, g)
    spot = place(pic, core, str(r["words"]).upper(), r["font"], r.get("side"))
    if not spot:
        print(json.dumps({"ok": False, "why": "the words do not fit at their smallest size"}))
        return
    out, behind = draw(pic, spot, r["font"])
    out.save(r["out"], quality=93, subsampling=0)
    size, box = spot[2], spot[5]
    ground = float(np.percentile(luminance(behind), 90))
    ink = float(luminance(np.array(ORANGE if len(spot[1]) > 1 else WHITE)))
    sub = [round(max(0, (g["x"] - g["rx"]) * W)), round(max(0, (g["y"] - g["ry"]) * H)), round(min(W, (g["x"] + g["rx"]) * W)), round(min(H, (g["y"] + g["ry"]) * H))]
    a = np.asarray(out.resize((320, 180))).astype(np.float32)
    rg, yb = a[..., 0] - a[..., 1], (a[..., 0] + a[..., 1]) / 2 - a[..., 2]
    y = a @ LUMA
    print(json.dumps({
        "ok": True, "words": " ".join(spot[1]), "lines": spot[1], "size": size, "side": spot[4], "wordsBox": list(box), "subjectBox": sub,
        "subjectPct": round(100 * (sub[2] - sub[0]) * (sub[3] - sub[1]) / (W * H), 1), "coversPct": round(100 * spot[6], 1),
        "capHeightPct": round(100 * size * CAP / H, 1), "contrast": round((ink + 0.05) / (ground + 0.05), 1),
        "phonePx": round(size * CAP * 94 / H, 1), "sourcePx": round(own * (cx1 - cx0)), "upscaled": up,
        "colour": round(float(np.hypot(rg.std(), yb.std()) + 0.3 * np.hypot(rg.mean(), yb.mean())), 1), "luma": round(float(y.mean()), 1), "spread": round(float(y.std()), 1),
    }))


if __name__ == "__main__":
    main()
