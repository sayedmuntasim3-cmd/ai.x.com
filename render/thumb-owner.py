#!/usr/bin/env python3
"""The owner's look (1 Jan 2027, docs/research/thumbnails/owner-look), made by the platform: the first thumbnail of a film.

Two or three very large worn words, white then orange, upper left; the event's real photograph with the WHOLE subject on the
right, its dark sky and quiet teal, the left side falling into the picture's own dark; and one helper: a photo-real object
under the words, or an orange lens on the broken part with a line from the failed spot.

  python3 render/thumb-owner.py request.json
  request: {image, out, words, cutout?, focus?, spot?: {x, y}, part?: png (our render, clear ground) | photo, mode?: "lens"|"object",
            colourFrom?, model?, font?}
"""
import importlib.util
import json
import os
import sys

import numpy as np
from PIL import Image, ImageChops, ImageDraw, ImageEnhance, ImageFilter, ImageFont

HERE = os.path.dirname(os.path.abspath(__file__))
W, H = 1920, 1080
ORANGE, WHITE = (255, 100, 14), (250, 250, 247)
FONT = os.path.join(HERE, "assets", "fonts", "Anton-Regular.ttf")
LUMA = np.array([0.299, 0.587, 0.114], np.float32)


def module(name):
    spec = importlib.util.spec_from_file_location(name.replace("-", "_"), os.path.join(HERE, name + ".py"))
    m = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(m)
    return m


def blur(a, r):
    """A soft blur of a float plane or picture, by way of a smaller copy."""
    im = Image.fromarray(a.astype(np.float32), "F") if a.ndim == 2 else None
    if im is None:
        return np.dstack([blur(a[..., i], r) for i in range(a.shape[2])])
    k = max(1, int(r // 4))
    small = im.resize((max(1, a.shape[1] // k), max(1, a.shape[0] // k)), Image.BOX)
    v = np.asarray(small)
    for axis in (0, 1):
        n = max(1, int(r / k))
        pad = [(0, 0), (0, 0)]
        pad[axis] = (n + 1, n)
        c = np.cumsum(np.pad(v, pad, mode="edge").astype(np.float64), axis=axis)
        L = v.shape[axis]
        v = (np.take(c, np.arange(2 * n + 1, 2 * n + 1 + L), axis=axis) - np.take(c, np.arange(L), axis=axis)) / (2 * n + 1)
    return np.asarray(Image.fromarray(v.astype(np.float32), "F").resize((a.shape[1], a.shape[0]), Image.BILINEAR))


def smooth(k):
    k = np.clip(k, 0, 1)
    return k * k * (3 - 2 * k)


def subject(r, size):
    """The whole thing in the photograph (x0, y0, x1, y1, 0..1), with the wreck under it, and the spot where it failed."""
    box = None
    if r.get("cutout") and os.path.exists(r["cutout"]):
        m = np.asarray(Image.open(r["cutout"]).convert("L").resize((320, 240))) > 110
        if 0.015 <= m.mean() <= 0.7:
            # Columns and rows that carry a real share of the thing, so that a stray speck does not widen it.
            xs, ys = np.nonzero(m.sum(0) > 0.06 * m.sum(0).max())[0], np.nonzero(m.sum(1) > 0.06 * m.sum(1).max())[0]
            box = [xs.min() / 320, ys.min() / 240, (xs.max() + 1) / 320, (ys.max() + 1) / 240]
    if box is None:
        f = r.get("focus") or {"x": 0.5, "y": 0.5, "rx": 0.35, "ry": 0.35}
        box = [max(0, f["x"] - f["rx"]), max(0, f["y"] - f["ry"]), min(1, f["x"] + f["rx"]), min(1, f["y"] + f["ry"])]
        spot = (f["x"], f["y"])
    else:
        spot = ((box[0] + box[2]) / 2, box[3])
    if r.get("spot"):
        spot = (r["spot"]["x"], r["spot"]["y"])
    return box, spot


def frame(im, box):
    """Where the photograph lies on the frame: the whole subject large on the right. (scale, x, y)"""
    w, h = im.size
    x0, y0, x1, y1 = box
    deep = min(1.0, y1 + 0.45 * (y1 - y0))
    bw, bh = (x1 - x0) * w, (deep - y0) * h
    s = min(0.86 * H / bh, 0.55 * W / bw)
    s = float(np.clip(s, H / h, max(H / h, 2.3 * W / w)))
    # the photograph must reach the right edge; on the left it may stop short, where the dark falls anyway
    s = max(s, 0.62 * W / w)
    pw, ph = w * s, h * s
    ox = float(np.clip(0.725 * W - (x0 + x1) / 2 * pw, W - pw, 0.36 * W))
    oy = float(np.clip(0.07 * H - y0 * ph, H - ph, 0))
    return s, round(ox), round(oy)


def grade(im):
    """The recipe's grade: local contrast pulls steel and concrete out of smoke and dusk, cold parts quiet, warm parts glow."""
    a = np.asarray(im).astype(np.float32) / 255
    L = a @ LUMA
    warm = blur(np.clip((a[..., 0] - a[..., 2] - 0.12) * 4, 0, 1), 5)[..., None]
    base = blur(L, 40)
    # A grey, flat print gets its full range; a picture that has it is left.
    lo, hi = np.percentile(L, 0.7), np.percentile(L, 99.3)
    stretch = 1 / max(0.55, hi - lo)
    det = L - base
    L2 = np.clip(((np.clip(base - lo, 0, 1) * stretch) ** 1.06 + det * stretch * 1.35 + (L - blur(L, 4)) * 0.5), 0, 1)[..., None]
    cold = L2 * (0.42 + 0.58 * a / np.maximum(L[..., None], 0.05))
    cold = cold * np.array([0.93, 1.0, 1.07], np.float32)
    hot = np.clip((a - 0.5) * 1.14 + 0.53, 0, 1)
    mean = hot.mean(2, keepdims=True)
    hot = np.clip(mean + (hot - mean) * 1.3, 0, 1)
    out = np.clip(cold, 0, 1) * (1 - warm) + hot * warm
    glow = blur(out * warm, 45)
    return Image.fromarray((np.clip(1 - (1 - out) * (1 - np.clip(glow * 0.34, 0, 1)), 0, 1) * 255).astype("uint8"))


def canvas(pic, ox, oy):
    """The photograph on the frame, its left going into the picture's own dark: its mirrored self, blurred and sunk."""
    a = np.asarray(pic).astype(np.float32)
    dark = np.percentile(a.reshape(-1, 3), 8, axis=0) * 0.45 + np.array([4, 8, 13])
    cv = Image.new("RGB", (W, H), tuple(int(v) for v in dark))
    if ox > 0:
        m = pic.transpose(Image.FLIP_LEFT_RIGHT)
        cv.paste(m.crop((m.width - ox, -oy, m.width, -oy + H)).filter(ImageFilter.GaussianBlur(9)), (0, 0))
    edge = None
    if ox > 0:      # no seam where the photograph begins
        edge = Image.fromarray(np.tile((smooth(np.arange(pic.width) / 170) * 255).astype("uint8"), (pic.height, 1)))
    cv.paste(pic, (ox, oy), edge)
    b = np.asarray(cv).astype(np.float32)
    x = np.linspace(0, 1, W, dtype=np.float32)
    start = max(ox / W, 0) - 0.02
    k = smooth((x - max(0.22, start - 0.04)) / 0.36)[None, :, None]
    y = np.linspace(0, 1, H, dtype=np.float32)[:, None, None]
    keep = 0.34 + 0.66 * k
    b = b * keep + dark * (1 - keep)
    # a heavier sky: the top goes down a little, and the corners
    b *= 0.74 + 0.26 * smooth(y / 0.42)
    xx = np.abs(x - 0.6)[None, :, None] / 0.6
    yy = np.abs(y - 0.5) * 2
    b *= 1 - 0.22 * np.clip(xx ** 3 + yy ** 4 - 0.25, 0, 1)
    return Image.fromarray(np.clip(b, 0, 255).astype("uint8")).convert("RGBA")


def shadow(cv, mask, at, dark=230, soft=14, off=(8, 10)):
    s = Image.new("RGBA", cv.size, (0, 0, 0, 0))
    s.paste((0, 0, 0, dark), (at[0] + off[0], at[1] + off[1]), mask)
    cv.alpha_composite(s.filter(ImageFilter.GaussianBlur(soft)))


def worn(size, colour, seed):
    """The letters' surface: paint that has stood outside (specks gone, faint patches and scratches), seen close and not at a glance."""
    w, h = size
    rng = np.random.default_rng(seed)
    coarse = np.asarray(Image.fromarray(rng.integers(0, 255, (h // 26 + 2, w // 26 + 2), dtype=np.uint8)).resize((w, h), Image.BICUBIC)).astype(np.float32) / 255
    fine = np.asarray(Image.fromarray(rng.integers(0, 255, (h // 3 + 2, w // 3 + 2), dtype=np.uint8)).resize((w, h), Image.BILINEAR)).astype(np.float32) / 255
    shade = 1 - 0.13 * np.clip((coarse - 0.45) * 2.4, 0, 1) - 0.08 * np.clip((fine - 0.55) * 4, 0, 1)
    shade -= 0.34 * np.clip((fine * 0.55 + coarse * 0.45 - 0.69) * 14, 0, 1)
    scratch = Image.new("L", (w, h), 0)
    d = ImageDraw.Draw(scratch)
    for _ in range(max(6, w // 40)):
        x, y = rng.integers(0, w), rng.integers(0, h)
        d.line([(x, y), (x + rng.integers(-46, 46), y + rng.integers(-16, 16))], fill=int(rng.integers(60, 150)), width=1)
    shade -= np.asarray(scratch).astype(np.float32) / 255 * 0.5
    top = np.linspace(1.04, 0.9, h, dtype=np.float32)[:, None]
    rgb = np.array(colour, np.float32)[None, None, :] * (shade * top)[..., None]
    return Image.fromarray(np.clip(rgb, 0, 255).astype("uint8"))


def lines_of(words):
    """Two lines, or three for three long words; the last one orange."""
    if isinstance(words, list):
        return [str(x).upper() for x in words]
    p = str(words).upper().split()
    if len(p) < 3:
        return p
    # "1 FATAL FLAW": the number stays with what it counts
    cut = min(range(1, len(p)), key=lambda i: max(len(" ".join(p[:i])), len(" ".join(p[i:]))) + (3 if i == 1 and p[0].isdigit() else 0))
    return [" ".join(p[:cut]), " ".join(p[cut:])]


def letters(cv, words, font):
    lines = lines_of(words)
    probe = ImageFont.truetype(font, 400)
    boxes = [probe.getbbox(l) for l in lines]
    wide = 0.43 * W
    # Each line fills the same width where it can (the owner's sample); no line higher than a fifth of the frame.
    y, out = 56, []
    most = min(236, int(0.56 * H / len(lines)))
    for i, (l, b) in enumerate(zip(lines, boxes)):
        w0, h0 = b[2] - b[0], b[3] - b[1]
        q = min(wide / w0, most / h0)
        mask = Image.new("L", (w0, h0), 0)
        ImageDraw.Draw(mask).text((-b[0], -b[1]), l, font=probe, fill=255)
        mask = mask.resize((int(w0 * q), int(h0 * q)), Image.LANCZOS)
        at = (80, y)
        shadow(cv, mask, at, 235, 13)
        shadow(cv, mask, at, 150, 44, (0, 0))
        cv.paste(worn(mask.size, ORANGE if i == len(lines) - 1 and len(lines) > 1 else WHITE, 4 + i), at, mask)
        out.append((at[0], at[1], at[0] + mask.width, at[1] + mask.height))
        y += mask.height + 22
    return lines, (80, 56, max(b[2] for b in out), out[-1][3])


def part_picture(path, d):
    """What the lens holds: our render, whole inside the circle on a dark ground with a warm light behind it; or a photograph, cut square."""
    im = Image.open(path)
    n = d
    if im.mode == "RGBA" and np.asarray(im)[..., 3].min() < 40:
        yy, xx = np.mgrid[0:n, 0:n].astype(np.float32) / n - 0.5
        g = np.clip(1 - np.hypot(xx * 1.1, yy - 0.06) * 1.75, 0, 1)[..., None]
        ground = np.array([9, 15, 22], np.float32) + g ** 1.3 * np.array([150, 82, 34], np.float32)
        out = Image.fromarray(np.clip(ground, 0, 255).astype("uint8")).convert("RGBA")
        a = np.asarray(im)[..., 3]
        ys, xs = np.nonzero(a > 20)
        im = im.crop((xs.min(), ys.min(), xs.max() + 1, ys.max() + 1))
        # the corners of the object stay inside the circle
        ys, xs = np.nonzero(np.asarray(im)[..., 3] > 20)
        cx, cy = im.width / 2, im.height / 2
        reach = float(np.percentile(np.hypot(xs - cx, ys - cy), 99.7))
        q = 0.505 * n / reach
        im = im.resize((int(im.width * q), int(im.height * q)), Image.LANCZOS)
        out.alpha_composite(im, ((n - im.width) // 2, (n - im.height) // 2))
        return out.convert("RGB")
    im = im.convert("RGB")
    s = min(im.size)
    im = im.crop(((im.width - s) // 2, (im.height - s) // 2, (im.width + s) // 2, (im.height + s) // 2)).resize((n, n), Image.LANCZOS)
    return ImageEnhance.Contrast(grade(im)).enhance(1.05)


def disc(d, scale=3):
    m = Image.new("L", (d * scale, d * scale), 0)
    ImageDraw.Draw(m).ellipse((0, 0, d * scale - 1, d * scale - 1), fill=255)
    return m.resize((d, d), Image.LANCZOS)


def lens(cv, path, spot, top):
    """An orange ring with the broken part large in it, and one line from the exact failed spot."""
    d = int(min(590, H - top - 74))
    cx, cy = int(100 + d / 2), int(H - 34 - d / 2)
    sx, sy = spot
    layer = Image.new("RGBA", (W * 2, H * 2), (0, 0, 0, 0))
    g = ImageDraw.Draw(layer)
    v = np.array([sx - cx, sy - cy], np.float32)
    v /= np.linalg.norm(v) or 1
    a = (cx + v[0] * d / 2, cy + v[1] * d / 2)
    small = 44
    b = (sx - v[0] * small, sy - v[1] * small)
    g.line([(a[0] * 2, a[1] * 2), (b[0] * 2, b[1] * 2)], fill=ORANGE + (255,), width=18)
    g.ellipse([(sx - small) * 2, (sy - small) * 2, (sx + small) * 2, (sy + small) * 2], outline=ORANGE + (255,), width=18)
    ring = d // 2 + 11
    g.ellipse([(cx - ring) * 2, (cy - ring) * 2, (cx + ring) * 2, (cy + ring) * 2], fill=ORANGE + (255,))
    layer = layer.resize((W, H), Image.LANCZOS)
    glow = layer.filter(ImageFilter.GaussianBlur(16))
    sh = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    sh.paste((0, 0, 0, 200), (10, 14), layer.split()[3])
    cv.alpha_composite(sh.filter(ImageFilter.GaussianBlur(18)))
    cv.alpha_composite(glow)
    cv.alpha_composite(layer)
    cv.paste(part_picture(path, d), (cx - d // 2, cy - d // 2), disc(d))
    rim = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    ImageDraw.Draw(rim).ellipse([cx - d // 2, cy - d // 2, cx + d // 2, cy + d // 2], outline=(20, 10, 4, 170), width=5)
    cv.alpha_composite(rim)
    return (cx - ring, cy - ring, cx + ring, cy + ring)


def stand(cv, path, top):
    """A photo-real object standing free under the words (the gauge of the owner's look): lower left, whole but for its stem."""
    im = Image.open(path).convert("RGBA")
    a = np.asarray(im)[..., 3]
    ys, xs = np.nonzero(a > 20)
    im = im.crop((xs.min(), ys.min(), xs.max() + 1, ys.max() + 1))
    q = min((H - top - 30) / im.height, 0.40 * W / im.width)
    im = im.resize((int(im.width * q), int(im.height * q)), Image.LANCZOS)
    x, y = 110, H - im.height
    shadow(cv, im.split()[3], (x, y), 220, 30, (14, 18))
    cv.alpha_composite(im, (x, y))
    return (x, y, x + im.width, H)


def main():
    r = json.load(open(sys.argv[1]))
    pop = module("thumb-pop")
    src = Image.open(r["image"]).convert("RGB")
    full = src.size
    box, spot = subject(r, full)
    # Print mats, a round glass, paper's yellow and a report's writing come off an old print first; then the platform's colour.
    im, (bx0, by0, bx1, by1), marks = pop.scanned(src)
    if r.get("colourFrom") and os.path.exists(r["colourFrom"]):
        im = pop.panel_module().coloured(im, Image.open(r["colourFrom"]).convert("RGB").resize(full, Image.BILINEAR).crop((bx0, by0, bx1, by1)))
    w, h = im.size
    inx = lambda v: float(np.clip((v * full[0] - bx0) / w, 0, 1))
    iny = lambda v: float(np.clip((v * full[1] - by0) / h, 0, 1))
    box = [inx(box[0]), iny(box[1]), inx(box[2]), iny(box[3])]
    spot = (inx(spot[0]), iny(spot[1]))
    s, ox, oy = frame(im, box)
    own = w
    big, up = pop.enlarge(im, r.get("model")) if s > 1.15 else (im, False)
    pic = big.resize((int(w * s), int(h * s)), Image.LANCZOS)
    if not up and s > 1.15:
        pic = pic.filter(ImageFilter.UnsharpMask(2, 60, 2))
    cv = canvas(grade(pic), ox, oy)
    lines, wbox = letters(cv, r["words"], r.get("font") or FONT)
    helper = None
    at = (ox + spot[0] * pic.width, oy + spot[1] * pic.height)
    if r.get("part") and os.path.exists(r["part"]):
        helper = stand(cv, r["part"], wbox[3] + 40) if r.get("mode") == "object" else lens(cv, r["part"], at, wbox[3] + 40)
    out = cv.convert("RGB").resize((1280, 720), Image.LANCZOS)
    out.save(r["out"], quality=94, subsampling=0)
    k = 2 / 3
    sub = [round(max(0, ox + box[0] * pic.width) * k), round(max(0, oy + box[1] * pic.height) * k), round(min(W, ox + box[2] * pic.width) * k), round(min(H, oy + box[3] * pic.height) * k)]
    print(json.dumps({"ok": True, "words": " ".join(lines), "lines": lines, "side": "left", "wordsBox": [round(v * k) for v in wbox], "subjectBox": sub,
                      "subjectPct": round(100 * (sub[2] - sub[0]) * (sub[3] - sub[1]) / (1280 * 720), 1), "helperBox": None if helper is None else [round(v * k) for v in helper],
                      "sourcePx": round(min(own, own * W / pic.width)), "upscaled": up, "zoom": round(pic.width / W, 2), "salientPct": pop.panel_module().salient(out),
                      "capHeightPct": round(100 * (wbox[3] - wbox[1]) / len(lines) / H, 1)}))


if __name__ == "__main__":
    main()
