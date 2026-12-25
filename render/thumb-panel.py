"""Draw one thumbnail in the 25 Dec 2026 style, "words on the dark, the failure in the light" (THUMBNAIL-STYLE.md section 13).

The owner's two reference thumbnails (from YouTube's Ask Studio) put huge condensed words on a dark, empty left side and one
large broken structure on the right. Here the right side is always a real picture of the event, never a made one: the photograph
is placed so that its failure stands right of the words, and where it ends the ground is plain dark. Only colour, light, crop and
sharpness of the picture change; nothing is added to it. `callout` also shows a closer look at the SAME photograph in one circle.

usage: python3 thumb-panel.py REQUEST.json   (the request and the answer of thumb-pop.py, plus "callout": true | false)
"""
import importlib.util
import json
import os
import sys

import numpy as np
from PIL import Image, ImageDraw, ImageFilter, ImageFont

spec = importlib.util.spec_from_file_location("thumb_pop", os.path.join(os.path.dirname(os.path.abspath(__file__)), "thumb-pop.py"))
pop = importlib.util.module_from_spec(spec)
spec.loader.exec_module(pop)
W, H, LUMA, ORANGE, WHITE = pop.W, pop.H, pop.LUMA, pop.ORANGE, (250, 250, 248)
GROUND = np.array([5, 15, 21], np.float32)
LEFT = 62                    # the words' left edge
COLUMN = (0.40, 0.44, 0.48)  # how wide the words may be, narrowest first
MIN_CAP = 0.152              # of the frame, the smallest line
MAX_CAP = 0.30
TALL = 0.66                  # the whole block of words, at most


def toned(im):
    """An old print is one ink on yellowed paper: read as colour, its brown turned purple (Johnstown, 1889). Such a picture is
    made grey first, and its light and cold come from the grading alone."""
    a = np.asarray(im.resize((160, 90), Image.LANCZOS)).astype(np.float32).reshape(-1, 3)
    y = a @ LUMA
    off = max(float(np.std(a[:, c] - np.polyval(np.polyfit(y, a[:, c], 3), y))) for c in (0, 2))
    return im.convert("L").convert("RGB") if off < 7 else im


def lines_of(words, path):
    """The words on two or three lines, every line as wide as the column (the short word is the big one)."""
    w = words.split()
    probe = ImageFont.truetype(path, 200)
    cap = -probe.getbbox("H", anchor="ls")[1] / 200
    ways = [[" ".join(w[:i]), " ".join(w[i:])] for i in range(1, len(w))] + [[" ".join(w[:i]), " ".join(w[i:j]), " ".join(w[j:])] for i in range(1, len(w)) for j in range(i + 1, len(w))] or [[words]]
    best = None
    for share in COLUMN:
        wide = share * W
        for lines in ways:
            sizes = [min(wide / (probe.getlength(l) / 200), MAX_CAP * H / cap) for l in lines]
            gap = 0.036 * H
            tall = sum(s * cap for s in sizes) + gap * (len(lines) - 1)
            if tall > TALL * H:
                k = (TALL * H - gap * (len(lines) - 1)) / (tall - gap * (len(lines) - 1))
                sizes = [s * k for s in sizes]
                tall = TALL * H
            least = min(sizes) * cap / H
            if least < MIN_CAP:
                continue
            # A line of one small word ("A", "THE") is a waste of the biggest letters.
            weak = sum(1 for l in lines if l in ("A", "THE", "OF", "IT", "IN", "ON", "TO", "WAS", "WERE", "FOR"))
            score = least * 2 + sum(sizes) * cap / H - 0.12 * (len(lines) - 2) - 0.3 * weak - share * 0.6
            if best is None or score > best[0]:
                best = (score, lines, [int(s) for s in sizes], int(tall), int(gap))
        if best:
            break
    return best and (*best[1:], cap)


def place(m, w, h, right, limit, vary=0):
    """Where the photograph lies in the frame: its failure right of the words, large, the frame's right side full to the edges.
    (scale: frame pixels for one picture pixel, x and y of its top left corner, share of the failure that stays in the light)"""
    mh, mw = m.shape
    total = np.pad(m, ((1, 0), (1, 0))).cumsum(0).cumsum(1)

    def inside(x0, y0, x1, y1):
        x0, x1 = (int(np.clip(round(v * mw), 0, mw)) for v in (x0, x1))
        y0, y1 = (int(np.clip(round(v * mh), 0, mh)) for v in (y0, y1))
        return float(total[y1, x1] - total[y0, x1] - total[y1, x0] + total[y0, x0])
    clear = right + 24
    best = None
    fit = max(H / h, (W - clear + 150) / w)
    for zoom in ((1, 1.12, 1.25, 1.4, 1.6, 1.8, 2.05), (1.5, 1.7, 1.9), (2.1, 2.3, 2.6))[vary]:
        s = fit * zoom
        if s > limit and (zoom > 1 or vary):
            break
        pw, ph = w * s, h * s
        for ax in np.linspace(0, 1, 13):
            x = (W - pw) + ax * max(0.0, min(clear - 150, W) - (W - pw))  # its right edge at or past the frame's, its left edge under the words' shade
            if x + pw < W - 0.5:
                continue
            for ay in np.linspace(0, 1, 7 if ph - H > 4 else 1):
                y = -ay * (ph - H)
                seen = inside((clear - x) / pw, -y / ph, (W - x) / pw, (H - y) / ph)
                cells = m[int(-y / ph * mh):int(np.ceil((H - y) / ph * mh)), int(max(0, clear - x) / pw * mw):int(np.ceil((W - x) / pw * mw))]
                if seen < 0.35 or cells.size < 20:
                    continue
                fx, fy, sx, sy = pop.spread(cells / max(1e-6, float(cells.sum())))
                size = min(0.6, 3.5 * sx) * min(0.6, 3.5 * sy)
                hidden = max(0.0, x - 0.30 * W) / W  # plain ground beside the words is good, a hard early edge is not
                cost = (1 - seen) * 2.4 - size * 1.5 + abs(fx - 0.5) * 0.6 + abs(fy - 0.52) * 0.5 + hidden * 1.5 + 0.12 * (zoom - 1)
                if best is None or cost < best[0]:
                    best = (cost, s, x, y, seen)
    return best and best[1:]


def wear(size, seed):
    """Small chips in the letters, as on a printed poster (1 = ink stays)."""
    rng = np.random.default_rng(seed)
    coarse = np.asarray(Image.fromarray((rng.random((size[1] // 60 + 2, size[0] // 60 + 2)) * 255).astype("uint8")).resize(size, Image.BICUBIC)).astype(np.float32) / 255
    fine = np.asarray(Image.fromarray((rng.random((size[1] // 3 + 1, size[0] // 3 + 1)) * 255).astype("uint8")).resize(size, Image.BICUBIC).filter(ImageFilter.GaussianBlur(1.1))).astype(np.float32) / 255
    return 1 - np.clip((fine - (0.90 - 0.19 * np.clip((coarse - 0.45) * 2.2, 0, 1))) * 18, 0, 1) * 0.9


def letters(im, block, path):
    lines, sizes, tall, gap, cap = block
    y = round((H - tall) / 2) - 8
    top, shade, ink = y, Image.new("L", (W, H), 0), []
    for i, (l, s) in enumerate(zip(lines, sizes)):
        font = ImageFont.truetype(path, s)
        y += round(s * cap)
        off = font.getbbox(l, anchor="ls")[0]
        layer = Image.new("L", (W, H), 0)
        ImageDraw.Draw(layer).text((LEFT - off, y), l, font=font, fill=255, anchor="ls")
        ImageDraw.Draw(shade).text((LEFT - off + 5, y + 8), l, font=font, fill=255, anchor="ls", stroke_width=5)
        ink.append((layer, ORANGE if i == len(lines) - 1 and len(lines) > 1 else WHITE))
        y += gap
    a = np.asarray(im).astype(np.float32)
    dark = np.asarray(shade.filter(ImageFilter.GaussianBlur(11))).astype(np.float32)[..., None] / 255
    a = a * (1 - 0.85 * dark)
    right = max(np.nonzero(np.asarray(l).max(0))[0].max() for l, _ in ink)
    box = (LEFT, top, int(right), y - gap)
    behind = a[box[1]:box[3], box[0]:box[2]].copy()
    chips = wear((W, H), 11)
    for l, colour in ink:
        k = (np.asarray(l).astype(np.float32) / 255 * chips)[..., None]
        a = a * (1 - k) + np.array(colour, np.float32) * k
    return Image.fromarray(np.clip(a, 0, 255).astype("uint8")), box, behind


def circle(im, src, s, x, y, f, right):
    """One closer look at the picture's own failure: a round window with an orange edge and two thin lines to the place."""
    r = 172
    px, py = f["x"] * W, f["y"] * H
    # Never over the words, never over the failure itself, never under YouTube's time stamp.
    spots = [(cx, cy) for cy in (H - r - 34, r + 34) for cx in (right + r + 18, right + r + 80) if np.hypot(px - cx, py - cy) > r + 95 and cx + r < W - 20]
    if not spots:
        return im, None
    cx, cy = max(spots, key=lambda c: np.hypot(px - c[0], py - c[1]))
    half = min(r / (2.3 * s), min(src.size) / 2 - 1)      # 2.3 times closer than the picture around it
    if half * 2 < 150:
        return im, None
    u, v = (px - x) / s, (py - y) / s
    u, v = float(np.clip(u, half, src.width - half)), float(np.clip(v, half, src.height - half))
    # A closer look must show something the eye missed: a small thing unlike what lies around it, not more of the same mud.
    whole = np.asarray(src.resize((160, round(160 * src.height / src.width)), Image.LANCZOS)).astype(np.float32)
    q = 160 / src.width
    part = whole[int((v - half * 0.6) * q):int((v + half * 0.6) * q) + 1, int((u - half * 0.6) * q):int((u + half * 0.6) * q) + 1]
    if float(np.abs(part.mean((0, 1)) - whole.mean((0, 1))).max()) < 34 or part.std() < 38:
        return im, None
    look = src.crop((round(u - half), round(v - half), round(u + half), round(v + half))).resize((2 * r, 2 * r), Image.LANCZOS)
    a = np.asarray(look).astype(np.float32)
    lo, hi = np.percentile(a, 1), np.percentile(a, 99)
    look = Image.fromarray(np.clip((a - lo) / max(30, hi - lo) * 245 + 4, 0, 255).astype("uint8")).filter(ImageFilter.UnsharpMask(2, 80, 2))
    big = Image.new("RGBA", (2 * W, 2 * H), (0, 0, 0, 0))
    d = ImageDraw.Draw(big)
    q = half * s                                       # what the window shows, in the frame
    ang = np.arctan2(py - cy, px - cx)
    for side in (1, -1):
        t = ang + side * 1.25
        d.line([(2 * (cx + r * np.cos(t)), 2 * (cy + r * np.sin(t))), (2 * (px + q * np.cos(ang + side * 1.57)), 2 * (py + q * np.sin(ang + side * 1.57)))], fill=(*ORANGE, 235), width=7)
    d.ellipse([2 * (px - q), 2 * (py - q), 2 * (px + q), 2 * (py + q)], outline=(*ORANGE, 255), width=9)
    lines = big.resize((W, H), Image.LANCZOS)
    glow = lines.filter(ImageFilter.GaussianBlur(7))
    out = Image.alpha_composite(Image.alpha_composite(im.convert("RGBA"), glow), lines)
    mask = Image.new("L", (4 * r, 4 * r), 0)
    ImageDraw.Draw(mask).ellipse([0, 0, 4 * r - 1, 4 * r - 1], fill=255)
    out.paste(look, (round(cx - r), round(cy - r)), mask.resize((2 * r, 2 * r), Image.LANCZOS))
    rim = Image.new("RGBA", (2 * W, 2 * H), (0, 0, 0, 0))
    ImageDraw.Draw(rim).ellipse([2 * (cx - r), 2 * (cy - r), 2 * (cx + r), 2 * (cy + r)], outline=(*ORANGE, 255), width=15)
    rim = rim.resize((W, H), Image.LANCZOS)
    out = Image.alpha_composite(Image.alpha_composite(out, rim.filter(ImageFilter.GaussianBlur(9))), rim)
    return out.convert("RGB"), {"x": round(cx), "y": round(cy), "r": r, "pct": round(100 * np.pi * r * r / (W * H), 1)}


def main():
    r = json.load(open(sys.argv[1]))
    im0 = Image.open(r["image"]).convert("RGB")
    full = im0.size
    im, (bx0, by0, bx1, by1) = pop.clean(im0)
    im = toned(im)
    w, h = im.size
    f = dict(r.get("focus") or {"x": 0.5, "y": 0.5, "rx": 0.4, "ry": 0.4})
    f = {"x": float(np.clip((f["x"] * full[0] - bx0) / w, 0.1, 0.9)), "y": float(np.clip((f["y"] * full[1] - by0) / h, 0.1, 0.9)), "rx": min(0.5, f["rx"] * full[0] / w), "ry": min(0.5, f["ry"] * full[1] / h)}
    cut = None
    if r.get("cutout") and os.path.exists(r["cutout"]):
        whole = Image.open(r["cutout"]).convert("L").resize(full if full[0] <= 2000 else (2000, round(2000 * full[1] / full[0])), Image.BILINEAR)
        q = whole.width / full[0]
        cut = whole.crop((round(bx0 * q), round(by0 * q), round(bx1 * q), round(by1 * q)))
    m, thing = pop.failure(im, f, r.get("heat"), cut, (bx0, by0, bx1, by1), full)
    model = r.get("model") if r.get("model") and os.path.exists(r["model"]) else None
    block = lines_of(str(r["words"]).upper(), r["panelFont"])
    if not block:
        print(json.dumps({"ok": False, "why": "the words are too long for the dark side"}))
        return
    probe = [ImageFont.truetype(r["panelFont"], s).getlength(l) for l, s in zip(block[0], block[1])]
    right = LEFT + max(probe)
    at = place(m, w, h, right, 2.6 if model else 1.45, int(r.get("vary") or 0))
    if not at or (not model and at[0] > 1.45):
        print(json.dumps({"ok": False, "why": "this picture cannot stand beside the words" if not at else "the picture is too small for the frame"}))
        return
    s, x, y, seen = at
    crop = (max(0, -x / s), max(0, -y / s), min(w, (W - x) / s), min(h, (H - y) / s))
    piece = im.crop(tuple(round(v) for v in crop))
    big, up = pop.enlarge(piece, model) if s > 1.0 else (piece, False)
    x0 = max(0, x)
    pic = big.resize((round(W - x0), H), Image.LANCZOS)
    field = Image.new("RGB", (W, H), tuple(int(v) for v in GROUND))
    field.paste(pic, (W - pic.width, 0))
    lay = None
    if thing is not None:
        t = thing.crop((round(crop[0] / w * thing.width), round(crop[1] / h * thing.height), round(crop[2] / w * thing.width), round(crop[3] / h * thing.height))).resize(pic.size, Image.BILINEAR)
        lay = Image.new("L", (W, H), 0)
        lay.paste(t, (W - pic.width, 0))
    mh, mw = m.shape
    clear = right + 24
    ix, iy = int(max(0, clear - x) / (w * s) * mw), int(max(0, -y) / (h * s) * mh)
    cells = m[iy:int(np.ceil((H - y) / (h * s) * mh)), ix:int(np.ceil((W - x) / (w * s) * mw))]
    fx, fy, sx, sy = pop.spread(cells / max(1e-6, float(cells.sum())))
    cw, chh = cells.shape[1] / mw * w * s, cells.shape[0] / mh * h * s
    g = {"x": (max(clear, x) + fx * cw) / W, "y": fy * chh / H, "rx": float(np.clip(1.75 * sx * cw / W, 0.2, 0.34)), "ry": float(np.clip(1.75 * sy * chh / H, 0.32, 0.5))}
    # Graded without the plain ground, which would be read as the picture's own shadow.
    graded = pop.grade(Image.composite(field, field.resize((W, H)), Image.new("L", (W, H), 255)) if x0 == 0 else spreadout(field, W - pic.width), g, lay)
    a = storm(graded, g, lay)
    # The dark side: solid under the words, gone before the failure begins.
    xx = np.arange(W, dtype=np.float32)
    end = min(W * 0.72, right + 210)
    k = np.clip((end - xx) / max(1, end - LEFT - 40), 0, 1)
    k = (k * k * (3 - 2 * k)) ** 0.55 * 0.965
    if x0 > 0:
        k = np.maximum(k, np.clip((x0 + 190 - xx) / 190, 0, 1) ** 0.9)
    yy = np.abs(np.arange(H, dtype=np.float32) / H - 0.5)[:, None]
    k = np.clip(k[None, :] + np.clip(yy - 0.36, 0, 1) * 0.9, 0, 1)[..., None]
    tint = GROUND * (1 + 0.5 * (1 - yy[..., None] * 2))
    out = Image.fromarray(np.clip(a * (1 - k) + tint * k, 0, 255).astype("uint8"))
    ring = None
    if r.get("callout"):
        out, ring = circle(out, im, s, x, y, g, right)
        if ring is None:
            print(json.dumps({"ok": False, "why": "no room or too few pixels for a closer look"}))
            return
    out, box, behind = letters(out, block, r["panelFont"])
    out.save(r["out"], quality=94, subsampling=0)
    ground = float(np.percentile(pop.luminance(behind), 90))
    inkl = float(pop.luminance(np.array(ORANGE)))
    sub = [round(max(clear, max(0, x) + 40)), 0, W, H]
    lx = float(m[:, : max(1, int((box[2] - x) / (w * s) * mw))].sum()) if box[2] > x else 0.0
    covers = max(0.0, min(1.0, lx * (block[2] / H)))
    c = np.asarray(out.resize((320, 180))).astype(np.float32)
    rg, yb = c[..., 0] - c[..., 1], (c[..., 0] + c[..., 1]) / 2 - c[..., 2]
    lum = c @ LUMA
    least = min(block[1]) * block[4]
    print(json.dumps({
        "ok": True, "words": " ".join(block[0]), "lines": block[0], "size": round(least / pop.CAP), "side": "left", "wordsBox": [int(v) for v in box], "subjectBox": sub,
        "subjectPct": round(100 * (sub[2] - sub[0]) / W, 1), "coversPct": round(100 * covers, 1), "capHeightPct": round(100 * least / H, 1), "bigCapPct": round(100 * max(block[1]) * block[4] / H, 1),
        "contrast": round((inkl + 0.05) / (ground + 0.05), 1), "phonePx": round(least * 94 / H, 1), "sourcePx": round((crop[2] - crop[0]) * W / (W - x0)), "upscaled": up, "outlined": thing is not None,
        "zoom": round(s, 2), "failureSeen": round(seen, 2), "callout": ring,
        "colour": round(float(np.hypot(rg.std(), yb.std()) + 0.3 * np.hypot(rg.mean(), yb.mean())), 1), "luma": round(float(lum.mean()), 1), "spread": round(float(lum.std()), 1),
    }))


def storm(im, f, lay):
    """The mood of the owner's two reference thumbnails, by light alone: every edge crisp, the world as dark and cold as under a
    storm, one warm light on the failure. Nothing is painted in; a grey photograph gets the same warm light and stays a photograph."""
    a = np.asarray(im).astype(np.float32) / 255
    y = a @ LUMA
    # Local contrast: concrete, wreckage and smoke show their surface at phone size.
    wide = np.asarray(Image.fromarray((y * 255).astype("uint8")).filter(ImageFilter.GaussianBlur(26))).astype(np.float32) / 255
    y2 = np.clip(y + (y - wide) * 0.55, 0, 1)
    a = a * (y2 / np.maximum(y, 0.02))[..., None]
    yy, xx = np.mgrid[0:H, 0:W]
    d = np.sqrt(((xx - f["x"] * W) / (f["rx"] * 0.95 * W)) ** 2 + ((yy - f["y"] * H) / (f["ry"] * 0.95 * H)) ** 2)
    k = np.clip(1.45 - d, 0, 1)
    k = k * k * (3 - 2 * k)
    if lay is not None:
        near = np.asarray(lay.filter(ImageFilter.GaussianBlur(20))).astype(np.float32) / 255
        k = np.clip(np.maximum(k * 0.7, near), 0, 1)
    k = k[..., None]
    grey = (a @ LUMA)[..., None]
    colour = float(np.abs(a - grey).mean())
    # A bright pale sky is what made the old ones look like a holiday picture: the brighter the world, the more it comes down.
    world = (grey + (a - grey) * 0.8) * (0.74 - 0.3 * np.clip(grey - 0.45, 0, 0.5)) * np.array([0.86, 1.0, 1.1], np.float32)
    # Fire has its own light; earth, steel and grey prints get a warm one.
    warm = 1 - np.clip((colour - 0.09) / 0.06, 0, 1)
    lit = a * (1 + warm * np.array([0.2, -0.02, -0.26], np.float32) * (0.35 + 0.65 * (1 - np.abs(2 * grey - 0.9))))
    o = np.maximum(lit * 1.06 * k + world * (1 - k), 0)
    o = o / np.maximum(o.max(2, keepdims=True), 1)
    return np.clip(o * 255, 0, 255)


def spreadout(field, x0):
    """The strip the picture does not reach, filled with its own edge for the grading only (the dark side covers it)."""
    a = np.asarray(field).copy()
    a[:, :x0] = a[:, x0 : x0 + 1]
    return Image.fromarray(a)


if __name__ == "__main__":
    main()
