"""Draw one thumbnail in the 22 Dec 2026 style, "hot failure on a cold world" (docs/research/THUMBNAIL-STYLE.md section 9).

One real picture of the event fills the frame. The place where it fails keeps its full, warm colour; the rest of the
world goes darker and colder, so the eye lands on the failure at the size of a phone. 2-4 huge words stand beside it with
no box behind them. Only colour, light, crop and sharpness change: nothing is ever added to, or removed from, the picture.

usage: python3 thumb-pop.py REQUEST.json   (prints one JSON line last)
  request: {"image", "out", "words", "font", "focus": {x, y, rx, ry}, "heat": the eyes' grid or null, "cutout": outline png or null, "model": ONNX path or null}
  answer:  {"ok", "words", "lines", "wordsBox", "subjectBox", "subjectPct", "coversPct", "capHeightPct", "contrast",
            "phonePx", "sourcePx", "upscaled", "colour", "luma"} (boxes in 1280x720 pixels)
"""
import importlib.util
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
        same = lambda i: float((np.abs(lines[i] - edge).max(1) < 48).mean())
        while k < n * 0.16 and same(k) > 0.55:
            k += 1
        # A mat ends at one straight line. A pale sky runs on, or thins out over the hills: cutting it took the head off the standing
        # block of the St. Francis Dam and off half of our old photographs (26 Dec).
        step = max(2, int(n * 0.012))
        if k <= ring or k >= int(n * 0.16) or same(max(0, k - step)) < 0.8 or same(k + step) > 0.5:
            return 0
        return k + int(n * 0.012)
    top, bottom = side(a), side(a[::-1])
    cols = a.transpose(1, 0, 2)
    left, right = side(cols), side(cols[::-1])
    return im.crop((left, top, w - right, h - bottom)), (left, top, w - right, h - bottom)


def stereo(im):
    """A stereo card holds the same view twice on a coloured mount (Johnstown, 1889): keep one of the two. (image, box)"""
    w, h = im.size
    if not 1.5 < w / h < 2.4:
        return im, (0, 0, w, h)
    g = np.asarray(im.convert("L").resize((400, 200), Image.LANCZOS).filter(ImageFilter.GaussianBlur(1))).astype(np.float32)
    a = g[30:170, 60:180]
    a = (a - a.mean()) / (a.std() + 1e-3)
    best = max((float((a * ((b := g[30:170, 60 + d:180 + d]) - b.mean()) / (b.std() + 1e-3)).mean()), d) for d in range(140, 200, 2))
    if best[0] < 0.62:
        return im, (0, 0, w, h)
    d = best[1] / 400 * w
    mid = w / 2
    box = (round(mid - d + w * 0.02), round(h * 0.1), round(mid - w * 0.012), round(h * 0.9))
    return im.crop(box), box


def inset(im):
    """What the first trim leaves of a print's mat: a border strip whose colour is flat along its length, however it was scanned. (image, box)"""
    a = np.asarray(im).astype(np.float32)
    h, w = a.shape[:2]

    def side(lines):
        n, k = len(lines), 0
        flat = lambda line: float((np.abs(line - np.median(line, 0)).max(1) < 26).mean()) if float(np.median(line, 0) @ LUMA) > 150 else 0.0
        for i in range(int(n * 0.09)):
            if flat(lines[i]) > 0.8:
                k = i + 1
        # Still flat behind the last line: a sky, not a mat.
        if k and max(flat(lines[k + int(n * q)]) for q in (0.012, 0.02, 0.03)) > 0.6:
            k = 0
        return k + int(n * 0.012)
    cols = a.transpose(1, 0, 2)
    box = (side(cols), side(a), w - side(cols[::-1]), h - side(a[::-1]))
    return im.crop(box), box


def clean(im):
    """The picture alone: one view of a stereo card, without its mount, a scan's mat or a film's black edge. (image, box)"""
    one, a = stereo(im)
    two, b = trim(one)
    three, c = inset(two)
    x, y = a[0] + b[0] + c[0], a[1] + b[1] + c[1]
    return three, (x, y, x + three.width, y + three.height)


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


def failure(im, f, heat, cut, box, full):
    """Where the failure is on the whole picture: what the eyes said (a coarse grid) times what stands out from its
    surroundings (a broken edge, not flat sky or water), and the outline of the one thing when it is clear.
    (a 320-wide map that sums to 1, the outline on the same picture or None)"""
    mw, mh = 320, max(1, round(320 * im.height / im.width))
    small = im.resize((mw, mh), Image.LANCZOS)
    near, far = (np.asarray(small.filter(ImageFilter.GaussianBlur(r))).astype(np.float32) for r in (3, 26))
    stands = np.sqrt(((near - far) ** 2).sum(2))
    stands = np.clip(stands / max(1.0, float(np.percentile(stands, 97))), 0, 1)
    yy, xx = np.mgrid[0:mh, 0:mw]
    if heat:
        g = Image.fromarray((np.asarray(heat, np.float32) * 255).astype("uint8")).resize((640, 640), Image.BICUBIC)
        g = g.crop([round(v * 640) for v in (box[0] / full[0], box[1] / full[1], box[2] / full[0], box[3] / full[1])]).resize((mw, mh), Image.BICUBIC)
        hot = np.asarray(g).astype(np.float32) / 255
        hot = np.clip((hot - hot.min()) / max(1e-3, hot.max() - hot.min()), 0, 1)
    else:
        hot = np.exp(-(((xx / mw - f["x"]) / f["rx"]) ** 2 + ((yy / mh - f["y"]) / f["ry"]) ** 2))
    middle = np.exp(-(((xx / mw - 0.5) / 0.55) ** 2 + ((yy / mh - 0.5) / 0.6) ** 2))
    m = hot ** 2 * (0.12 + stands) * (0.4 + 0.6 * middle)
    m = m / max(1e-6, m.sum())
    thing = None
    if cut is not None:
        c = np.asarray(cut.resize((mw, mh), Image.BILINEAR)).astype(np.float32) / 255
        # The outline is trusted only where the eyes also see the failure (never the lorry beside the fallen bridge).
        if c.mean() > 0.01 and float((c * hot).sum() / c.sum()) >= 0.45:
            m = 0.45 * m + 0.55 * c * hot / max(1e-6, (c * hot).sum())
            thing = cut
    return m, thing


def spread(m):
    h, w = m.shape
    fx, fy = float((m.sum(0) * (np.arange(w) + 0.5)).sum() / w), float((m.sum(1) * (np.arange(h) + 0.5)).sum() / h)
    sx = float(np.sqrt((m.sum(0) * ((np.arange(w) + 0.5) / w - fx) ** 2).sum()))
    sy = float(np.sqrt((m.sum(1) * ((np.arange(h) + 0.5) / h - fy) ** 2).sum()))
    return fx, fy, sx, sy


def split(words):
    """The words on two lines, the longer line as short as it can be."""
    w = words.split()
    if len(w) < 2:
        return [words]
    return min(([" ".join(w[:i]), " ".join(w[i:])] for i in range(1, len(w))), key=lambda p: max(map(len, p)))


def compose(im, m, words, path, own, model, vary=0, headline=False):
    """Choose the crop and the words' place TOGETHER: the failure large on one side, the words big on the other.
    (crop as shares of the picture, ellipse of the failure in the frame, spot for the words)"""
    probe = ImageFont.truetype(path, 100)
    # The headline look (1 Jan 2027): most new channels' million-view films set one short white line across the natural picture.
    lines = [words] if headline and probe.getlength(words) / 100 * MIN_CAP * H / CAP <= 0.9 * W else split(words)
    wide = max(probe.getlength(l) for l in lines) / 100
    least = int(np.ceil(MIN_CAP * H / CAP))
    mh, mw = m.shape
    total = np.pad(m, ((1, 0), (1, 0))).cumsum(0).cumsum(1)
    small = np.asarray(im.convert("L").resize((mw, mh), Image.LANCZOS)).astype(np.float32)
    busy = np.abs(np.diff(small, axis=1, prepend=small[:, :1])) + np.abs(np.diff(small, axis=0, prepend=small[:1]))
    noise = np.pad(busy, ((1, 0), (1, 0))).cumsum(0).cumsum(1)

    def inside(t, x0, y0, x1, y1):
        x0, x1 = (int(np.clip(round(v), 0, mw)) for v in (x0, x1))
        y0, y1 = (int(np.clip(round(v), 0, mh)) for v in (y0, y1))
        return float(t[y1, x1] - t[y0, x1] - t[y1, x0] + t[y0, x0]), max(1, (x1 - x0) * (y1 - y0))
    cw0, ch0 = (mw, mw * H / W) if mw / mh < W / H else (mh * W / H, mh)
    limit = (1.9 if vary < 2 else 2.1) if model else max(1.0, own * cw0 / mw / 1290)  # without the upscaler, never fewer real pixels than the frame has
    best = None
    # A picture shown again is shown differently: closer, then closer still with the words at the top.
    for zoom in ((1, 1.15, 1.3, 1.5, 1.7, 1.9), (1.4, 1.55, 1.7), (1.7, 1.9, 2.1))[vary]:
        if zoom > limit + 1e-6 or own * cw0 / mw / zoom < 300:
            continue
        cw, ch = cw0 / zoom, ch0 / zoom
        for ax in np.linspace(0, 1, 9 if mw - cw > 4 else 1):
            for ay in np.linspace(0, 1, 7 if mh - ch > 4 else 1):
                x, y = ax * (mw - cw), ay * (mh - ch)
                keep, _ = inside(total, x, y, x + cw, y + ch)
                if keep < 0.6:
                    continue
                fx, fy, sx, sy = spread(m[int(y):int(y + ch), int(x):int(x + cw)] / max(1e-6, keep))
                size_of = min(1.0, 3.5 * sx) * min(1.0, 3.5 * sy)
                small_by = max(0.0, 0.42 - 4 * float(np.clip(1.75 * sx, 0.24, 0.5)) * float(np.clip(1.75 * sy, 0.32, 0.5)))  # the style wants 40 % of the frame
                for share in ((0.72, 0.84, 0.92) if headline else (0.5, 0.6, 0.72, 0.84, 0.94)):
                    size = int(min(share * W / wide, 190 if headline else 235))
                    if size < least:
                        continue
                    step = int(size * 0.90)
                    tall, ww = int(step * (len(lines) - 1) + size * CAP), int(wide * size)
                    for v in (("bottom", "top") if vary == 0 else ("top",) if vary == 2 else ("bottom",)):
                        for s in (("center",) if headline else ("left", "right")):
                            x0 = (W - ww) // 2 if s == "center" else MARGIN if s == "left" else W - MARGIN - ww
                            y0 = MARGIN if v == "top" else H - MARGIN - tall - (64 if s == "right" else 0)  # the time stamp's corner
                            if y0 < 20:
                                continue
                            k = cw / W
                            r = (x + x0 * k, y + y0 * k, x + (x0 + ww) * k, y + (y0 + tall) * k)
                            covers = inside(total, *r)[0] / keep
                            n, a = inside(noise, *r)
                            cost = small_by * 20 + covers * 5 + (1 - keep) * 2.2 - min(size_of, 0.5) * 1.6 + n / a / 90 - size / 420 + (0.05 if v == "top" else 0)
                            if best is None or cost < best[0]:
                                best = (cost, (x / mw, y / mh, (x + cw) / mw, (y + ch) / mh), (fx, fy, sx, sy), (cost, lines, size, step, s, (x0, y0, x0 + ww, y0 + tall), covers))
    if best is None:
        return None
    _, crop, (fx, fy, sx, sy), spot = best
    return crop, {"x": fx, "y": fy, "rx": float(np.clip(1.75 * sx, 0.24, 0.5)), "ry": float(np.clip(1.75 * sy, 0.32, 0.5))}, spot


def grade(im, f, cut):
    """Take the cast out, open the light, then light the failure and quiet the world: darker, colder, a little softer."""
    a = np.asarray(im).astype(np.float32) / 255
    m = np.median(a.reshape(-1, 3), 0)
    # The median tells a cast only where there is light, and only a mild one: in a frame full of fire, or of night around it, the
    # median is the fire's own orange, and taking that out made the flame green and cyan (Deepwater film, 24 Dec). The same for rubble
    # under amber or red rescue lamps, which turned purple (Surfside, 25 Dec).
    lit = float(np.clip((m.mean() - 0.06) / 0.08, 0, 1) * np.clip((0.6 - (m.max() - m.min()) / max(float(m.max()), 0.01)) / 0.25, 0, 1))
    a = a * np.clip(1 + (m.mean() / np.maximum(m, 0.08) - 1) * 0.6 * lit, 0.75, 1.4)
    lo, hi = np.percentile(a.mean(2), 0.6), np.percentile(a.max(2), 99.6)
    a = np.clip((a - lo) / max(hi - lo, 0.05), 0, 1.15)
    yy, xx = np.mgrid[0:H, 0:W]
    d = np.sqrt(((xx - f["x"] * W) / (max(0.27, min(f["rx"], 0.44)) * W)) ** 2 + ((yy - f["y"] * H) / (max(0.38, min(f["ry"], 0.56)) * H)) ** 2)
    k = np.clip(1.5 - d, 0, 1)
    k = k * k * (3 - 2 * k)
    if cut is not None:
        c = np.asarray(cut.filter(ImageFilter.GaussianBlur(3))).astype(np.float32) / 255
        near = np.asarray(cut.filter(ImageFilter.GaussianBlur(46))).astype(np.float32) / 255
        # A small thing in a great scene (the last wall of a dam in its own flood): the scene around it is the story too.
        alone = float(np.clip((c.mean() - 0.03) / 0.12, 0, 1))
        k = np.clip(np.maximum(c, k * (1 - alone * (1 - 0.75 * np.clip(near * 2.2, 0.25, 1)))), 0, 1)
    k = k[..., None]
    soft = np.asarray(Image.fromarray((np.clip(a, 0, 1) * 255).astype("uint8")).filter(ImageFilter.GaussianBlur(1.8))).astype(np.float32) / 255
    a = a * k + soft * (1 - k)
    y = (a @ LUMA)[..., None]
    w = k / max(1e-6, float(k.sum()))
    middle = float((y * w).sum())  # exposed for the failure, not for the sky
    gamma = float(np.clip(np.log(0.58) / np.log(np.clip(middle, 0.05, 0.9)), 0.62, 1.7))
    t = np.clip(y, 1e-4, 1) ** gamma
    t = t * 0.62 + t * t * (3 - 2 * t) * 0.38
    c = a - y
    strong = np.abs(c).max(2, keepdims=True)
    c = c * (1.35 + 0.7 * np.clip(1 - strong / 0.22, 0, 1)) * (0.35 + 0.65 * np.clip(t / np.maximum(y, 0.05), 0.5, 1.6))
    warm, cold = np.array([0.05, 0.01, -0.055], np.float32), np.array([-0.055, 0, 0.065], np.float32)
    # An old print is brown from edge to edge: warming it again made mud, and its world has no blue of its own to go cold with
    # (Teton film 600). `mud` 0-1 is how brown the whole picture is; then the failure gets no extra warmth and the world is tinted.
    mud = float(np.clip((float((a[..., 0] - a[..., 2]).mean()) - 0.05) / 0.12, 0, 1))
    o = (t * 1.1 + c * 1.18 + warm * t * 1.6 * (1 - mud)) * k + (t * 0.6 + c * (0.68 - 0.5 * mud) + cold * (0.35 + t) * (1 + 1.1 * mud)) * (1 - k)
    # The niche's top films sit near 39 % mean saturation; past the mid forties an old brown photograph looks burnt. The world gives way first.
    for _ in range(4):
        q = np.clip(o, 0, 1)
        most = q.max(2)
        if float(np.where(most > 0, (most - q.min(2)) / np.maximum(most, 1e-3), 0).mean()) <= 0.41:
            break
        grey = (o @ LUMA)[..., None]
        o = grey + (o - grey) * (0.96 * k + 0.86 * (1 - k))
    # Too bright is brought down whole, all three channels together: cutting only the red turned an orange flame lemon green.
    o = np.maximum(o, 0)
    o = o / np.maximum(o.max(2, keepdims=True), 1)
    return Image.fromarray((np.clip(o, 0, 1) * 255).astype("uint8")).filter(ImageFilter.UnsharpMask(2, 45, 3))


def plain(im):
    """The photograph as it is, for the full-frame candidate of 1 Jan 2027: levels, a little light, a little colour, a little sharpness."""
    a = np.asarray(im).astype(np.float32) / 255
    y = a @ LUMA
    lo, hi = min(float(np.percentile(y, 0.6)), 0.16), float(np.percentile(y, 99.4))
    a = np.clip((a - lo * 0.9) / max(hi - lo * 0.9, 0.45), 0, 1)
    y = np.clip(a @ LUMA, 1e-4, 1)
    t = y ** float(np.clip(np.log(0.48) / np.log(np.clip(float(y.mean()), 0.08, 0.88)), 0.75, 1.2))
    strong = float(((a.max(2) - a.min(2)) / np.maximum(a.max(2), 0.05)).mean())
    a = a * (t / y)[..., None]
    a = t[..., None] + (a - t[..., None]) * float(np.clip(1.25 - 0.6 * strong, 0.88, 1.12))
    a = a / np.maximum(a.max(2, keepdims=True), 1)
    return Image.fromarray((np.clip(a, 0, 1) * 255).astype("uint8")).filter(ImageFilter.UnsharpMask(2, 55, 2))


def panel_module():
    """render/thumb-panel.py, whose name holds a hyphen."""
    spec = importlib.util.spec_from_file_location("thumb_panel", os.path.join(os.path.dirname(os.path.abspath(__file__)), "thumb-panel.py"))
    panel = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(panel)
    return panel


def scanned(im):
    """What the panel look takes off a scan before it draws (render/thumb-panel.py): print mats, a round glass, paper's yellow; and where
    a report has written on the photograph. (image, box inside `im`, mask of the writing or None)"""
    panel = panel_module()
    bx0 = by0 = 0
    bx1, by1 = im.size
    for step in (panel.rims, panel.rims, panel.porthole):
        im, (x0, y0, x1, y1) = step(im)
        bx0, by0, bx1, by1 = bx0 + x0, by0 + y0, bx0 + x1, by0 + y1
    return panel.toned(im), (bx0, by0, bx1, by1), panel.labels(im)


def draw(im, spot, path, need=2.6, veils=(0.36, 0.48, 0.6, 0.72, 0.82), reach=300):
    """The words over a veil just dark enough that they read against the brightest ground behind them (`need`:1 or more, on top of the letters' own dark edge)."""
    for dark in veils:
        out, behind = letter(im, spot, path, dark, reach)
        ground = float(np.percentile(luminance(behind), 90))
        if (float(luminance(np.array(ORANGE))) + 0.05) / (ground + 0.05) >= need:
            break
    return out, behind


def letter(im, spot, path, dark, reach=300):
    """The words: white, the last line orange, a dark soft shadow and nothing else behind them."""
    _, lines, size, step, side, (x0, y0, x1, y1), _ = spot
    font = ImageFont.truetype(path, size)
    base = y0 + int(size * CAP)
    at = [(x0 if side == "left" else x1 - font.getlength(l) if side == "right" else (x0 + x1 - font.getlength(l)) / 2, base + i * step, l) for i, l in enumerate(lines)]
    yy, xx = np.mgrid[0:H, 0:W]
    # Round and smooth at both ends: a straight falloff showed as a grey box on white water (Teton film, 22 Dec).
    away = np.hypot(np.maximum(np.maximum(x0 - xx, xx - x1), 0), np.maximum(np.maximum(y0 - yy, yy - y1), 0))
    veil = np.clip(1 - away / reach, 0, 1)[..., None]
    veil = veil * veil * (3 - 2 * veil) * dark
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
        d.text((x, y), l, font=font, fill=ORANGE if i == len(at) - 1 and len(at) > 1 and side != "center" else WHITE, stroke_width=max(4, size // 34), stroke_fill=INK, anchor="ls")
    return im.convert("RGB"), behind


def luminance(rgb):
    v = np.asarray(rgb, np.float32) / 255
    v = np.where(v <= 0.03928, v / 12.92, ((v + 0.055) / 1.055) ** 2.4)
    return v @ np.array([0.2126, 0.7152, 0.0722], np.float32)


def closer_fire(im, x0, y0, cw, ch, least):
    """A fire that reads small in a wide frame is brought closer, until the fire and what burns under it fill about half the height
    (Deepwater Horizon, 1 Jan 2027: the rig was small in the sea). At most 1.45 times, so that what stands beside it stays. No fire: unchanged."""
    a = np.asarray(im.crop((round(x0), round(y0), round(x0 + cw), round(y0 + ch))).resize((320, 180), Image.BILINEAR)).astype(np.int16)
    hot = (a[..., 0] > 190) & (a[..., 0] - a[..., 2] > 90) & (a[..., 1] > 60)
    if not 0.004 <= hot.mean() <= 0.2:
        return x0, y0, cw, ch
    ys, xs = np.nonzero(hot)
    top, low, mid = np.percentile(ys, 3) / 180, np.percentile(ys, 97) / 180, np.median(xs) / 320
    nw = float(np.clip(cw * (low - top) * 2.0, max(cw / 1.5, min(least, cw)), cw))
    nh = nw * ch / cw
    # The fire in the upper middle, the burning thing under it; the frame stays inside the one it was cut from.
    x = float(np.clip(x0 + mid * cw - nw * (0.5 * mid + 0.25), x0, x0 + cw - nw))
    y = float(np.clip(y0 + low * ch - 0.6 * nh, y0, y0 + ch - nh))
    return x, y, nw, nh


def bare(r, im, m, f, own, marks):
    """No words at all, the third kind of the niche's hits (1 Jan 2027): the photograph fills the frame, cut to 16:9 round the failure."""
    w, h = im.size
    ys, xs = np.nonzero(m > 0.55 * m.max()) if m.max() > 0 else (np.array([]), np.array([]))
    box = (xs.min() / m.shape[1], ys.min() / m.shape[0], (xs.max() + 1) / m.shape[1], (ys.max() + 1) / m.shape[0]) if len(xs) else (f["x"] - f["rx"], f["y"] - f["ry"], f["x"] + f["rx"], f["y"] + f["ry"])
    bx, by = (box[0] + box[2]) / 2 * w, (box[1] + box[3]) / 2 * h
    # The failure about half the frame (1 Jan 2027: the rig was a speck in the sea), never cut into, and never fewer real pixels than the upscaler can carry.
    bw, bh = (box[2] - box[0]) * w, (box[3] - box[1]) * h
    most = min(w, h * W / H)
    model = r.get("model") if r.get("model") and os.path.exists(r["model"]) else None
    cw = float(np.clip(max(1.08 * bw, np.sqrt(bw * bh * W / H / 0.5)), min(most, 640 if model else 1290), most))
    ch = cw * H / W
    x0, y0 = float(np.clip(bx - cw / 2, 0, w - cw)), float(np.clip(max(by - ch / 2, box[3] * h + 0.08 * ch - ch), 0, h - ch))
    x0, y0, cw, ch = closer_fire(im, x0, y0, cw, ch, 640 if model else 1290)
    crop = (round(x0), round(y0), round(x0 + cw), round(y0 + ch))
    pic, up = enlarge(im.crop(crop), model)
    out = plain(pic.resize((W, H), Image.LANCZOS))
    out.save(r["out"], quality=93, subsampling=0)
    sub = [round(max(0, (box[0] * w - x0) / cw) * W), round(max(0, (box[1] * h - y0) / ch) * H), round(min(1, (box[2] * w - x0) / cw) * W), round(min(1, (box[3] * h - y0) / ch) * H)]
    share = round(100 * (sub[2] - sub[0]) * (sub[3] - sub[1]) / (W * H), 1)
    print(json.dumps({"ok": True, "salientPct": panel_module().salient(out), "labelsPct": 0 if marks is None else round(100 * float((np.asarray(marks.crop(crop)) > 0).mean()), 2),
                      "words": "", "lines": [], "size": 0, "side": "none", "wordsBox": [0, 0, 0, 0], "subjectBox": sub, "subjectPct": share, "coversPct": 0, "capHeightPct": 0, "contrast": 0, "phonePx": 0,
                      "sourcePx": round(own * cw / w), "upscaled": up}))


def diagram(r):
    """The labelled drawing of the part that failed (1 Jan 2027): the drawing large on the right, one label on the left, and it says that it is a drawing."""
    art = Image.open(r["diagram"]).convert("RGB")
    edge = art.width * 0.03
    # The drawing fills the frame (1 Jan 2027: beside an empty grey panel it looked cheap): larger than the frame is high, its middle right of
    # the words, its left edge going into the ground they stand on.
    big = int(H * 1.5)
    art = art.crop((edge, edge, art.width - edge, art.height - edge)).resize((big, big), Image.LANCZOS).filter(ImageFilter.UnsharpMask(2, 60, 2))
    ground = tuple(int(v) for v in np.asarray(art)[:, :6].reshape(-1, 3).mean(0))
    out = Image.new("RGB", (W, H), ground)
    fade = Image.fromarray(np.tile(np.clip((np.arange(big) - 60) / 300 * 255, 0, 255).astype("uint8"), (big, 1)))
    out.paste(art, (int(W * 0.69) - big // 2, (H - big) // 2), fade)
    lines = split(str(r["words"]).upper())
    probe = ImageFont.truetype(r["font"], 100)
    size = int(min(230, 0.47 * W / (max(probe.getlength(l) for l in lines) / 100)))
    font = ImageFont.truetype(r["font"], size)
    step = int(size * 0.9)
    tall, wide = int(step * (len(lines) - 1) + size * CAP), int(max(font.getlength(l) for l in lines))
    x, y = MARGIN, (H - tall) // 2
    d = ImageDraw.Draw(out)
    for i, l in enumerate(lines):
        d.text((x, y + int(size * CAP) + i * step), l, font=font, fill=ORANGE if i == len(lines) - 1 else WHITE, stroke_width=max(4, size // 34), stroke_fill=INK, anchor="ls")
    d.text((x, H - MARGIN), "DRAWING", font=ImageFont.truetype(r["font"], 40), fill=(170, 178, 190), anchor="ls")
    out.save(r["out"], quality=93, subsampling=0)
    print(json.dumps({"ok": True, "salientPct": panel_module().salient(out), "labelsPct": 0, "words": " ".join(lines), "lines": lines, "size": size, "side": "left", "wordsBox": [x, y, x + wide, y + tall],
                      "subjectBox": [int(W * 0.44), 20, W - 20, H - 20], "subjectPct": round(100 * (W * 0.56 - 20) * (H - 40) / (W * H), 1), "coversPct": 0, "capHeightPct": round(100 * size * CAP / H, 1),
                      "contrast": round(1.05 / (float(luminance(np.array(ground, np.float32))) + 0.05), 1), "phonePx": round(size * CAP * 94 / H, 1), "sourcePx": W, "upscaled": False}))


def main():
    r = json.load(open(sys.argv[1]))
    if r.get("diagram"):
        return diagram(r)
    im, (bx0, by0, bx1, by1) = clean(Image.open(r["image"]).convert("RGB"))
    full = Image.open(r["image"]).size
    marks = None
    if r.get("natural"):
        im, (x0, y0, x1, y1), marks = scanned(im)
        bx0, by0, bx1, by1 = bx0 + x0, by0 + y0, bx0 + x1, by0 + y1
        # An old print wears the same quiet colour on the full frame as under the panel (the platform's own colouriser).
        if r.get("colourFrom") and os.path.exists(r["colourFrom"]):
            im = panel_module().coloured(im, Image.open(r["colourFrom"]).convert("RGB").resize(full, Image.BILINEAR).crop((bx0, by0, bx1, by1)))
    f = dict(r.get("focus") or {"x": 0.5, "y": 0.5, "rx": 0.4, "ry": 0.4})
    w, h = im.size
    f = {"x": float(np.clip((f["x"] * full[0] - bx0) / w, 0.1, 0.9)), "y": float(np.clip((f["y"] * full[1] - by0) / h, 0.1, 0.9)), "rx": min(0.5, f["rx"] * full[0] / w), "ry": min(0.5, f["ry"] * full[1] / h)}
    own = w
    cut = None
    if r.get("cutout") and os.path.exists(r["cutout"]):
        whole = Image.open(r["cutout"]).convert("L").resize(full if full[0] <= 2000 else (2000, round(2000 * full[1] / full[0])), Image.BILINEAR)
        q = whole.width / full[0]
        cut = whole.crop((round(bx0 * q), round(by0 * q), round(bx1 * q), round(by1 * q)))
    m, thing = failure(im, f, r.get("heat"), cut, (bx0, by0, bx1, by1), full)
    model = r.get("model") if r.get("model") and os.path.exists(r["model"]) else None
    if not str(r["words"]).strip():
        return bare(r, im, m, f, own, marks)
    got = compose(im, m, str(r["words"]).upper(), r["font"], own, model, int(r.get("vary") or 0), bool(r.get("headline")))
    if not got:
        print(json.dumps({"ok": False, "why": "no crop of this picture holds the failure and the words"}))
        return
    (cx0, cy0, cx1, cy1), g, spot = got
    pic, up = enlarge(im.crop((round(cx0 * w), round(cy0 * h), round(cx1 * w), round(cy1 * h))), model)
    pic = pic.resize((W, H), Image.LANCZOS)
    if thing is not None:
        thing = thing.crop((round(cx0 * thing.width), round(cy0 * thing.height), round(cx1 * thing.width), round(cy1 * thing.height))).resize((W, H), Image.BILINEAR)
    pic = plain(pic) if r.get("natural") else grade(pic, g, thing)
    # The full frame stays bright (1 Jan 2027): a short, faint ground close round the letters, as deep as reading needs; the panel's wide veil greyed the rig.
    out, behind = draw(pic, spot, r["font"], 4.6, (0.12, 0.24, 0.36, 0.5, 0.64), 110) if r.get("natural") else draw(pic, spot, r["font"])
    out.save(r["out"], quality=93, subsampling=0)
    size, box = spot[2], spot[5]
    ground = float(np.percentile(luminance(behind), 90))
    ink = float(luminance(np.array(ORANGE if len(spot[1]) > 1 and spot[4] != "center" else WHITE)))
    sub = [round(max(0, (g["x"] - g["rx"]) * W)), round(max(0, (g["y"] - g["ry"]) * H)), round(min(W, (g["x"] + g["rx"]) * W)), round(min(H, (g["y"] + g["ry"]) * H))]
    a = np.asarray(out.resize((320, 180))).astype(np.float32)
    rg, yb = a[..., 0] - a[..., 1], (a[..., 0] + a[..., 1]) / 2 - a[..., 2]
    y = a @ LUMA
    print(json.dumps({
        "ok": True, **({"salientPct": panel_module().salient(out)} if r.get("natural") else {}), "labelsPct": 0 if marks is None else round(100 * float((np.asarray(marks.crop((int(cx0 * w), int(cy0 * h), int(cx1 * w), int(cy1 * h)))) > 0).mean()), 2), "words": " ".join(spot[1]), "lines": spot[1], "size": size, "side": spot[4], "wordsBox": list(box), "subjectBox": sub,
        "subjectPct": round(100 * (sub[2] - sub[0]) * (sub[3] - sub[1]) / (W * H), 1), "coversPct": round(100 * spot[6], 1),
        "capHeightPct": round(100 * size * CAP / H, 1), "contrast": round((ink + 0.05) / (ground + 0.05), 1),
        "phonePx": round(size * CAP * 94 / H, 1), "sourcePx": round(own * (cx1 - cx0)), "upscaled": up, "outlined": thing is not None, "zoom": round(1 / max(cx1 - cx0, cy1 - cy0), 2),
        "colour": round(float(np.hypot(rg.std(), yb.std()) + 0.3 * np.hypot(rg.mean(), yb.mean())), 1), "luma": round(float(y.mean()), 1), "spread": round(float(y.std()), 1),
    }))


if __name__ == "__main__":
    main()
