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
COLUMN = (0.32, 0.36, 0.40, 0.44, 0.48)  # how wide the words may be, narrowest first (short lines leave the failure more room)
BIG_COLUMN = (0.34, 0.38, 0.42, 0.45)    # the look of 31 Dec: the widest that helps, the words fill the side from top to bottom
BIG_TALL = 0.80
BIG_CAP = 0.40
BAR = 35
LARGE = 44                   # A1: the saliency box of the failure on the delivered picture, % of the frame
MIN_CAP = 0.152              # of the frame, the smallest line
MAX_CAP = 0.30
TALL = 0.66                  # the whole block of words, at most


def toned(im):
    """An old print is one ink on yellowed paper: read as colour, its brown turned purple (Johnstown, 1889). Such a picture is
    made grey first, and its light and cold come from the grading alone."""
    a = np.asarray(im.resize((160, 90), Image.LANCZOS)).astype(np.float32).reshape(-1, 3)
    y = a @ LUMA
    off = max(float(np.std(a[:, c] - np.polyval(np.polyfit(y, a[:, c], 3), y))) for c in (0, 2))
    # The mount of a stereo card is not the picture (7.3 with it, 4.2 inside it: the woodpile of Johnstown stood there in gold), and
    # paper only yellows: white smoke on a blue sky is one line too, and Challenger lost its sky (film b1ed, 30 Dec).
    a2 = a.reshape(90, 160, 3)[14:76, 24:136].reshape(-1, 3)
    y2 = a2 @ LUMA
    line = np.stack([y2, y2 * y2, np.ones_like(y2)], 1)
    c = np.stack([a2[:, 0] - a2[:, 1], (a2[:, 0] + a2[:, 1]) / 2 - a2[:, 2]], 1)
    hues = float(np.hypot(*(c - line @ np.linalg.lstsq(line, c, rcond=None)[0]).std(0)))
    paper = float(np.median(a2[:, 0] - a2[:, 2])) > -20      # a scan may lean a little blue; a sky leans far
    return im.convert("L").convert("RGB") if paper and (hues < 6 or (off < 7 and hues < 6.8)) else im   # muted slides of 1976 are colour (hues 7 to 11): the breach of Teton went grey


def porthole(im):
    """A picture taken through a round glass (binoculars on the burning Deepwater Horizon, 1 Jan 2027): four black corners, daylight in the
    middle and at the top of the middle (a night scene is dark there). The frame inside the circle is kept. (image, box)"""
    a = np.asarray(im.resize((200, 150), Image.BILINEAR)).astype(np.float32) @ LUMA
    dark = max(float(np.median(c)) for c in (a[:16, :20], a[:16, -20:], a[-16:, :20], a[-16:, -20:])) <= 22
    if not dark or float(np.median(a[50:100, 66:133])) < 90 or float(np.median(a[3:14, 85:115])) < 90:
        return im, (0, 0, im.width, im.height)
    box = (round(im.width * 0.16), round(im.height * 0.16), round(im.width * 0.84), round(im.height * 0.84))
    return im.crop(box), box


def labels(im):
    """Where a report has laid its own writing on the photograph ("Inside leg", "Fig. 5.6"): a row of small dark letters on bare white.
    A mask of the picture's size, or None. Needs OpenCV; without it nothing is looked for."""
    try:
        import cv2
    except ImportError:
        return None
    q = 1400 / max(im.size)
    a = np.asarray(im.resize((round(im.width * q), round(im.height * q)), Image.LANCZOS)).astype(np.float32)
    y, chroma = a @ LUMA, a.max(2) - a.min(2)
    if float((chroma > 40).mean()) > 0.4:          # a colour photograph: white things in it are things
        return None
    ink = (y < 125).astype(np.uint8)
    white = (y > 185).astype(np.float32)
    n, ids, stats, _ = cv2.connectedComponentsWithStats(ink, 8)
    glyphs = []
    for x0, y0, w, h, size in stats[1:n]:
        if not (8 <= h <= 34 and 1 <= w <= 2.2 * h and size >= 10):
            continue
        pad = max(3, h // 3)
        x1, y1 = max(0, x0 - pad), max(0, y0 - pad)
        around = white[y1:y0 + h + pad, x1:x0 + w + pad]
        rest = around.size - size
        if rest > 0 and float(around.sum()) / rest > 0.72:
            glyphs.append((x0, y0, w, h))
    out = np.zeros(y.shape, np.uint8)
    glyphs.sort()
    rows = []
    for g in glyphs:                               # letters of one line stand side by side, alike in height
        for row in rows:
            x, ty, w, h = row[-1]
            if -h * 0.5 <= g[0] - (x + w) <= h * 2.0 and abs((g[1] + g[3]) - (ty + h)) <= h * 0.4 and 0.55 <= g[3] / h <= 1.8:
                row.append(g)
                break
        else:
            rows.append([g])
    for row in rows:
        if len(row) >= 3:
            tall = max(g[3] for g in row)
            out[max(0, min(g[1] for g in row) - tall): max(g[1] + g[3] for g in row) + tall, max(0, row[0][0] - 2 * tall): max(g[0] + g[2] for g in row) + 3 * tall] = 1
    return Image.fromarray(out * 255).resize(im.size, Image.NEAREST) if out.any() else None


def lines_of(words, path, big=False):
    """The words on two or three lines, every line as wide as the column (the short word is the big one)."""
    w = words.split()
    top_cap, most = (BIG_CAP, BIG_TALL) if big else (MAX_CAP, TALL)
    probe = ImageFont.truetype(path, 200)
    cap = -probe.getbbox("H", anchor="ls")[1] / 200
    ways = [[" ".join(w[:i]), " ".join(w[i:])] for i in range(1, len(w))] + [[" ".join(w[:i]), " ".join(w[i:j]), " ".join(w[j:])] for i in range(1, len(w)) for j in range(i + 1, len(w))] or [[words]]
    best = None
    for share in BIG_COLUMN if big else COLUMN:
        wide = share * W
        for lines in ways:
            sizes = [min(wide / (probe.getlength(l) / 200), top_cap * H / cap) for l in lines]
            gap = 0.036 * H
            tall = sum(s * cap for s in sizes) + gap * (len(lines) - 1)
            if tall > most * H:
                k = (most * H - gap * (len(lines) - 1)) / (tall - gap * (len(lines) - 1))
                sizes = [s * k for s in sizes]
                tall = most * H
            least = min(sizes) * cap / H
            if least < MIN_CAP:
                continue
            # A line of one small word ("A", "THE") is a waste of the biggest letters.
            weak = sum(1 for l in lines if l in ("A", "THE", "OF", "IT", "IN", "ON", "TO", "WAS", "WERE", "FOR"))
            score = least * 2 + sum(sizes) * cap / H - 0.12 * (len(lines) - 2) - 0.3 * weak - share * 0.6
            if big:      # the side filled with letters; every line readable first, then the whole block
                score = least * 2.4 + 1.0 * tall / H - 0.04 * (len(lines) - 2) - 0.3 * weak - share * 0.9
            if best is None or score > best[0]:
                best = (score, lines, [int(s) for s in sizes], int(tall), int(gap))
        if best and not big:
            break
    return best and (*best[1:], cap)


def place(m, w, h, right, limit, vary=0, thing=None, bestN=1, keep=2.4, big=False, marks=None):
    """Where the photograph lies in the frame: its failure right of the words, large, the frame's right side full to the edges.
    (scale: frame pixels for one picture pixel, x and y of its top left corner, share of the failure that stays in the light)"""
    mh, mw = m.shape
    total = np.pad(m, ((1, 0), (1, 0))).cumsum(0).cumsum(1)
    # The one thing stands whole in the frame: the standing block of the St. Francis Dam had lost its head (26 Dec).
    whole = None
    if thing is not None:
        c = np.asarray(thing.resize((mw, mh), Image.BILINEAR)).astype(np.float32)
        whole = np.pad(c / max(1.0, float(c.sum())), ((1, 0), (1, 0))).cumsum(0).cumsum(1)

    written = None
    if marks is not None:
        c = np.asarray(marks.resize((mw, mh), Image.BILINEAR)).astype(np.float32) / 255
        written = np.pad(c / max(1.0, float(c.sum())), ((1, 0), (1, 0))).cumsum(0).cumsum(1)

    def inside(x0, y0, x1, y1, total=total):
        x0, x1 = (int(np.clip(round(v * mw), 0, mw)) for v in (x0, x1))
        y0, y1 = (int(np.clip(round(v * mh), 0, mh)) for v in (y0, y1))
        return float(total[y1, x1] - total[y0, x1] - total[y1, x0] + total[y0, x0])
    clear = right + 24
    best = None
    cands = []
    fit = max(H / h, (W - clear + 150) / w)
    # Every variation starts at a zoom the real pixels allow (source-sharp), so a second or third look at the same
    # picture still gets its panel; the sets differ by which closer crops they try first.
    zooms = (1, 1.12, 1.25, 1.4, 1.6, 1.8, 2.05, 2.3, 2.55)
    for zoom in zooms[(0, 2, 3)[min(vary, 2)]:]:
        s = fit * zoom
        if s > limit and (zoom > 1 or vary):
            break
        pw, ph = w * s, h * s
        for ax in np.linspace(0, 1, 13):
            x = (W - pw) + ax * max(0.0, min(clear - 150, W) - (W - pw))  # its right edge at or past the frame's, its left edge under the words' shade
            if x + pw < W - 0.5:
                continue
            for ay in np.linspace(0, 1, 9 if ph - H > 4 else 1):
                y = -ay * (ph - H)
                seen = inside((clear - x) / pw, -y / ph, (W - x) / pw, (H - y) / ph)
                cells = m[int(-y / ph * mh):int(np.ceil((H - y) / ph * mh)), int(max(0, clear - x) / pw * mw):int(np.ceil((W - x) / pw * mw))]
                if seen < 0.35 or cells.size < 20:
                    continue
                fx, fy, sx, sy = pop.spread(cells / max(1e-6, float(cells.sum())))
                size = min(0.6, 3.5 * sx) * min(0.6, 3.5 * sy)
                # How large the failure stands in the whole frame, measured like saliencyBox (engine/src/thumb-hero.mjs): the
                # visible failure mass on a 96x54 grid, its box trimmed 8 % of the mass on each side. This is the bar A1
                # (salientPct >= 44, measured on the delivered thumbnail); the layout aims at it directly.
                ch_, cw_ = cells.shape
                cy0, cx0 = int(max(0, -y) / ph * mh), int(max(0, clear - x) / pw * mw)
                mass = cells / max(1e-6, float(cells.sum()))
                gx = np.clip(((x + (cx0 + np.arange(cw_) + 0.5) * pw / mw) / W * 96).astype(int), 0, 95)
                gy = np.clip(((y + (cy0 + np.arange(ch_) + 0.5) * ph / mh) / H * 54).astype(int), 0, 53)
                colw, roww = np.zeros(96), np.zeros(54)
                np.add.at(colw, gx, mass.sum(0))
                np.add.at(roww, gy, mass.sum(1))
                def extent(a):
                    lo, hi, acc = 0, len(a) - 1, 0.0
                    while lo < hi and acc + a[lo] < 0.08: acc += a[lo]; lo += 1
                    acc = 0.0
                    while hi > lo and acc + a[hi] < 0.08: acc += a[hi]; hi -= 1
                    return (hi + 1 - lo) / len(a)
                share = extent(colw) * extent(roww)
                hidden = max(0.0, x - 0.30 * W) / W  # plain ground beside the words is good, a hard early edge is not
                # Owner rule words-off-failure (<= 30 %): keep the failure out of the words' left strip.
                under = inside(0.0, 0.0, float(np.clip((right - x) / pw, 0.0, 1.0)), 1.0)
                # The failure sits a little right of the panel's middle (owner look: words left, failure right), where its
                # saliency box runs to the frame's right edge.
                cost = (1 - seen) * keep - size * 1.2 - share * 9.0 + abs(fx - 0.62) * 0.25 + abs(fy - 0.50) * 0.35 + hidden * 0.8 + max(0.0, under - 0.10) * 9.0 + 0.02 * (zoom - 1)
                if big:      # the whole broken thing at a glance, as the niche's hits show it, before a larger piece of its rubble
                    cost = (1 - seen) * (keep + 1.6) - size * 1.2 - share * 2.4 + abs(fx - 0.60) * 0.5 + abs(fy - 0.50) * 0.4 + max(0.0, x / W) * 1.6 + max(0.0, under - 0.08) * 7.0 + 0.10 * (zoom - 1)
                if whole is not None:
                    cost += 10 * (1 - inside((clear - x) / pw, -y / ph, (W - x) / pw, (H - y) / ph, whole))
                if written is not None:      # the report's labels stay out of the frame where the failure allows it
                    inked = inside((clear - x) / pw, -y / ph, (W - x) / pw, (H - y) / ph, written)
                    cost += 7 * inked + 6 * (inked > 0.01)      # any label still read counts: a crop with none of them wins
                item = (cost, s, x, y, seen)
                if bestN == 1:
                    if best is None or cost < best[0]:
                        best = item
                elif not any(abs(s - b[1]) < 0.06 * s and abs(x - b[2]) < 0.06 * W and abs(y - b[3]) < 0.09 * H for b in cands):
                    cands.append(item)
                    cands.sort(key=lambda t: t[0])
                    del cands[bestN:]
    if bestN > 1:
        # In the look of 31 Dec a larger piece may win over the best placement only when it is nearly as good (Oroville lost its hole at the frame's edge).
        return [(c[1], c[2], c[3], c[4], c[0] <= cands[0][0] + 0.3) if big else (c[1], c[2], c[3], c[4], True) for c in cands if not big or c[0] <= cands[0][0] + 1.1]
    return best and best[1:]


def salient(im):
    """The saliency subject box (engine/src/thumb-hero.mjs saliencyBox), the same measure the niche baseline and the
    delivered thumbnail are read by. A1: pick the placement whose delivered picture reads largest by this measure."""
    w, h = 96, 54
    # Read the delivered JPEG the same way tools/research/thumb-drift.mjs measureThumb does: ffmpeg scale=area to
    # 96x54. (Pillow's BOX resize and ffmpeg's area filter differ by 2-3 points on the same picture.)
    import io
    import subprocess
    buf = io.BytesIO()
    im.convert("RGB").save(buf, format="JPEG", quality=94, subsampling=0)
    raw = subprocess.run(["ffmpeg", "-v", "error", "-i", "pipe:0", "-vf", "scale=96:54:flags=area,format=rgb24", "-frames:v", "1", "-f", "rawvideo", "pipe:1"], input=buf.getvalue(), stdout=subprocess.PIPE, check=True).stdout
    rgb = np.frombuffer(raw, np.uint8).reshape(h, w, 3).astype(np.float32)
    r, g, b = rgb[..., 0], rgb[..., 1], rgb[..., 2]
    L, A, B = 0.299 * r + 0.587 * g + 0.114 * b, r - g, (r + g) / 2 - b
    mL, mA, mB = float(L.mean()), float(A.mean()), float(B.mean())
    dc = np.sqrt((L - mL) ** 2 + ((A - mA) * 0.8) ** 2 + ((B - mB) * 0.8) ** 2)
    gx = np.zeros_like(L); gy = np.zeros_like(L)
    gx[:, 1:-1] = L[:, 2:] - L[:, :-2]; gy[1:-1, :] = L[2:, :] - L[:-2, :]
    s = dc + 0.9 * np.hypot(gx, gy)
    # 5x5 mean over the cells that exist (as saliencyBox smooths).
    sm = np.zeros_like(s)
    cnt = np.zeros_like(s)
    for dy in range(-2, 3):
        for dx in range(-2, 3):
            ys, yd = (slice(max(0, -dy), h - max(0, dy)), slice(max(0, dy), h - max(0, -dy)))
            xs, xd = (slice(max(0, -dx), w - max(0, dx)), slice(max(0, dx), w - max(0, -dx)))
            sm[yd, xd] += s[ys, xs]
            cnt[yd, xd] += 1
    sm /= cnt
    mean, sd = float(sm.mean()), float(sm.std())
    cut = mean + 0.35 * sd
    mass = np.maximum(0, sm - cut)
    col, row, total = mass.sum(0), mass.sum(1), float(mass.sum())
    if total <= 0:
        return 100.0
    def trim(a):
        lo, hi, acc = 0, len(a) - 1, 0.0
        while lo < hi and acc + a[lo] < total * 0.08: acc += a[lo]; lo += 1
        acc = 0.0
        while hi > lo and acc + a[hi] < total * 0.08: acc += a[hi]; hi -= 1
        return lo, hi + 1
    x0, x1 = trim(col); y0, y1 = trim(row)
    return round(100 * (x1 - x0) / w * (y1 - y0) / h, 1)


def wear(size, seed):
    """Small chips in the letters, as on a printed poster (1 = ink stays)."""
    rng = np.random.default_rng(seed)
    coarse = np.asarray(Image.fromarray((rng.random((size[1] // 60 + 2, size[0] // 60 + 2)) * 255).astype("uint8")).resize(size, Image.BICUBIC)).astype(np.float32) / 255
    fine = np.asarray(Image.fromarray((rng.random((size[1] // 3 + 1, size[0] // 3 + 1)) * 255).astype("uint8")).resize(size, Image.BICUBIC).filter(ImageFilter.GaussianBlur(1.1))).astype(np.float32) / 255
    return 1 - np.clip((fine - (0.90 - 0.19 * np.clip((coarse - 0.45) * 2.2, 0, 1))) * 18, 0, 1) * 0.9


def letters(im, block, path, big=False):
    lines, sizes, tall, gap, cap = block
    y = round((H - tall) / 2) - (0 if big else 8)
    top, shade, ink = y, Image.new("L", (W, H), 0), []
    for i, (l, s) in enumerate(zip(lines, sizes)):
        font = ImageFont.truetype(path, s)
        y += round(s * cap)
        off = font.getbbox(l, anchor="ls")[0]
        layer = Image.new("L", (W, H), 0)
        ImageDraw.Draw(layer).text((LEFT - off, y), l, font=font, fill=255, anchor="ls")
        ImageDraw.Draw(shade).text((LEFT - off + 5, y + 8), l, font=font, fill=255, anchor="ls", stroke_width=9 if big else 5)
        ink.append((layer, ORANGE if i == len(lines) - 1 and len(lines) > 1 else WHITE))
        y += gap
    a = np.asarray(im).astype(np.float32)
    dark = np.asarray(shade.filter(ImageFilter.GaussianBlur(16 if big else 11))).astype(np.float32)[..., None] / 255
    a = a * (1 - (0.8 if big else 0.85) * dark)
    right = max(np.nonzero(np.asarray(l).max(0))[0].max() for l, _ in ink)
    box = (LEFT, top, int(right), y - gap)
    behind = a[box[1]:box[3], box[0]:box[2]].copy()
    chips = np.ones((H, W), np.float32) if big else wear((W, H), 11)   # clean edges: the chips read as dirt at 168x94
    for l, colour in ink:
        k = (np.asarray(l).astype(np.float32) / 255 * chips)[..., None]
        a = a * (1 - k) + np.array(colour, np.float32) * k
    return Image.fromarray(np.clip(a, 0, 255).astype("uint8")), box, behind


def detail(im, path, f, right, subject=None, pointer=True, large=False):
    """The broken part, drawn close, in a round window by the words; two thin lines run to the place on the photograph (owner, 25 Dec).
    `subject` (0..1 over the frame) is the failed thing: the window never hides it. `pointer` False: the photograph shows the harm and
    not the place of the part (a town, not the dam), so no line claims a place."""
    px, py = f["x"] * W, f["y"] * H
    # Low or high beside the words, a little smaller when that keeps the failure's own middle open.
    spots = [(right + r + 22, cy, r) for r in ((250, 225, 200) if large else (200, 176, 150, 132)) for cy in (H - r - 22, r + 22) if np.hypot(px - right - r - 22, py - cy) > r + 26]
    # The standing block of the St. Francis Dam went behind its own window (26 Dec): at most a tenth of the thing may be hidden.
    def hidden(c):
        if subject is None:
            return 0.0
        yy, xx = np.mgrid[0:H, 0:W]
        return float(subject[(xx - c[0]) ** 2 + (yy - c[1]) ** 2 <= c[2] ** 2].sum() / max(1.0, float(subject.sum())))
    spots = [c for c in spots if hidden(c) <= (0.35 if large else 0.1)]
    if not spots:
        return im, None
    # The calm part of the photograph gives way (the sea, the night sky), never the fire or the wreck: light and strong colour count.
    a = np.asarray(im.filter(ImageFilter.GaussianBlur(2))).astype(np.float32)
    busy = a @ LUMA * 0.4 + (a.max(2) - a.min(2))
    cx, cy, r = min(spots, key=lambda c: float((busy[max(0, c[1] - c[2]):c[1] + c[2], round(c[0] - c[2]):round(c[0] + c[2])]).mean()) * {250: 0.9, 225: 1, 200: 0.95, 176: 1, 150: 1.15}.get(c[2], 1.4))
    look = Image.open(path).convert("RGB")
    edge = look.width * 0.05
    look = look.crop((edge, edge, look.width - edge, look.height - edge)).resize((2 * r, 2 * r), Image.LANCZOS).filter(ImageFilter.UnsharpMask(2, 60, 2))
    # The lines end on the thing itself, not on the ground between its two halves.
    if subject is not None:
        yy, xx = np.mgrid[0:H, 0:W]
        far = np.where((subject > 0.7) & ((xx - cx) ** 2 + (yy - cy) ** 2 > (r + 40) ** 2), np.hypot(xx - px, yy - py), np.inf)
        if np.isfinite(far).any():
            v, u = np.unravel_index(int(far.argmin()), far.shape)
            # A little inside its edge, so that the tip does not float.
            # But never to another thing: on the Deepwater Horizon the lines ran to a fire boat (31 Dec).
            if far[v, u] < 90:
                near = np.clip(subject, 0, 1) * (np.hypot(xx - u, yy - v) < 60)
                px, py = float((near * xx).sum() / near.sum()), float((near * yy).sum() / near.sum())
    ang = np.arctan2(py - cy, px - cx)
    big = Image.new("RGBA", (2 * W, 2 * H), (0, 0, 0, 0))
    d = ImageDraw.Draw(big)
    for side in (1, -1) if pointer else ():
        t = ang + side * 1.2
        d.line([(2 * (cx + r * np.cos(t)), 2 * (cy + r * np.sin(t))), (2 * px, 2 * py)], fill=(*ORANGE, 255), width=9)
    d.ellipse([2 * (cx - r), 2 * (cy - r), 2 * (cx + r), 2 * (cy + r)], outline=(*ORANGE, 255), width=18)
    lines = big.resize((W, H), Image.LANCZOS)
    shade = Image.new("L", (W, H), 0)
    ImageDraw.Draw(shade).ellipse([cx - r - 12, cy - r - 12, cx + r + 12, cy + r + 12], fill=190)
    out = Image.composite(Image.new("RGB", (W, H), (2, 5, 9)), im, shade.filter(ImageFilter.GaussianBlur(16))).convert("RGBA")
    out = Image.alpha_composite(Image.alpha_composite(out, lines.filter(ImageFilter.GaussianBlur(12))), lines)
    mask = Image.new("L", (4 * r, 4 * r), 0)
    ImageDraw.Draw(mask).ellipse([10, 10, 4 * r - 11, 4 * r - 11], fill=255)
    out.paste(look, (round(cx - r), round(cy - r)), mask.resize((2 * r, 2 * r), Image.LANCZOS))
    rim = Image.new("RGBA", (2 * W, 2 * H), (0, 0, 0, 0))
    ImageDraw.Draw(rim).ellipse([2 * (cx - r), 2 * (cy - r), 2 * (cx + r), 2 * (cy + r)], outline=(*ORANGE, 255), width=16)
    return Image.alpha_composite(out, rim.resize((W, H), Image.LANCZOS)).convert("RGB"), [round(cx - r), round(cy - r), round(cx + r), round(cy + r)]


def ring(im, px, py, r, right):
    """One glowing ring on the place that broke (owner, 31 Dec: "a glowing ring ON THE FAILURE POINT"). The caller is sure of the place
    (render/moments/point.py); a ring that would touch the words or leave the frame is not drawn. The picture inside is a touch brighter."""
    r = float(np.clip(r, 74, 128))
    if px - r < right + 18 or px + r > W - 14 or py - r < 14 or py + r > H - 14 or (px + r > W - 210 and py + r > H - 74):
        return im, None
    yy, xx = np.mgrid[0:H, 0:W]
    d = np.hypot(xx - px, yy - py)
    a = np.asarray(im).astype(np.float32)
    if float((a[d < r * 0.9] @ LUMA > 232).mean()) > 0.3:         # a ring round burnt-out white shows nothing (Teton's slide 0012)
        return im, None
    inside, about = np.clip((r - d) / 10, 0, 1)[..., None], np.exp(-(((d - r) / 60).clip(0)) ** 2)[..., None]
    a = np.clip(a * (1 + 0.16 * inside) * (1 - 0.38 * about * (1 - inside)), 0, 255)
    big = Image.new("RGBA", (2 * W, 2 * H), (0, 0, 0, 0))
    ImageDraw.Draw(big).ellipse([2 * (px - r), 2 * (py - r), 2 * (px + r), 2 * (py + r)], outline=(255, 120, 32, 255), width=22)
    line = big.resize((W, H), Image.LANCZOS)
    out = Image.fromarray(a.astype("uint8")).convert("RGBA")
    for soft in (26, 10):
        out = Image.alpha_composite(out, line.filter(ImageFilter.GaussianBlur(soft)))
    return Image.alpha_composite(out, line).convert("RGB"), {"kind": "ring", "x": round(px), "y": round(py), "r": round(r), "pct": round(100 * np.pi * r * r / (W * H), 1)}


def zoomed(im, src, px, py, u, v, half, right, sharp):
    """The spot itself, closer, in one large round window beside the words, tied to its place by two lines (Memphis I-40, 3.0 million views,
    shows its crack so). `half`: half the width of what the window shows, in `src` pixels; `sharp`: `src` pixels for one frame pixel."""
    r = 196
    q = half / sharp                                    # what the window shows, as it lies in the frame
    spots = [(cx, cy) for cy in (H - r - 22, r + 22, H / 2) for cx in (W - r - 22, right + r + 26, (right + W) / 2)
             if np.hypot(px - cx, py - cy) > r + q + 26 and cx - r > right + 14 and cx + r < W - 12]
    if not spots or px - q < right + 10 or px + q > W - 8 or half < 60:
        return im, None
    # The window covers what matters least; low on the right lies the player's time stamp.
    a = np.asarray(im.filter(ImageFilter.GaussianBlur(3))).astype(np.float32)
    busy = np.abs(a @ LUMA - np.asarray(im.filter(ImageFilter.GaussianBlur(24))).astype(np.float32) @ LUMA)
    cost = lambda c: float(busy[int(max(0, c[1] - r)):int(c[1] + r), int(c[0] - r):int(c[0] + r)].mean()) + (6 if c[0] > W - r - 60 and c[1] > H - r - 60 else 0) + 0.01 * np.hypot(px - c[0], py - c[1])
    cx, cy = min(spots, key=cost)
    look = src.crop((round(u - half), round(v - half), round(u + half), round(v + half))).resize((2 * r, 2 * r), Image.LANCZOS)
    b = np.asarray(look).astype(np.float32)
    lo, hi = np.percentile(b, 1), np.percentile(b, 99)
    look = Image.fromarray(np.clip((b - lo) / max(60, hi - lo) * 238 + 6, 0, 255).astype("uint8")).filter(ImageFilter.UnsharpMask(2, 45, 2))
    big = Image.new("RGBA", (2 * W, 2 * H), (0, 0, 0, 0))
    d = ImageDraw.Draw(big)
    ang = np.arctan2(py - cy, px - cx)
    for side in (1, -1):
        d.line([(2 * (cx + r * np.cos(ang + side * 1.35)), 2 * (cy + r * np.sin(ang + side * 1.35))), (2 * (px + q * np.cos(ang + side * 1.5)), 2 * (py + q * np.sin(ang + side * 1.5)))], fill=(255, 120, 32, 255), width=11)
    d.ellipse([2 * (px - q), 2 * (py - q), 2 * (px + q), 2 * (py + q)], outline=(255, 120, 32, 255), width=14)
    lines = big.resize((W, H), Image.LANCZOS)
    shade = Image.new("L", (W, H), 0)
    ImageDraw.Draw(shade).ellipse([cx - r - 10, cy - r - 10, cx + r + 10, cy + r + 10], fill=170)
    out = Image.composite(Image.new("RGB", (W, H), (2, 5, 9)), im, shade.filter(ImageFilter.GaussianBlur(18))).convert("RGBA")
    out = Image.alpha_composite(Image.alpha_composite(out, lines.filter(ImageFilter.GaussianBlur(9))), lines)
    mask = Image.new("L", (4 * r, 4 * r), 0)
    ImageDraw.Draw(mask).ellipse([4, 4, 4 * r - 5, 4 * r - 5], fill=255)
    out.paste(look, (round(cx - r), round(cy - r)), mask.resize((2 * r, 2 * r), Image.LANCZOS))
    rim = Image.new("RGBA", (2 * W, 2 * H), (0, 0, 0, 0))
    ImageDraw.Draw(rim).ellipse([2 * (cx - r), 2 * (cy - r), 2 * (cx + r), 2 * (cy + r)], outline=(255, 120, 32, 255), width=20)
    rim = rim.resize((W, H), Image.LANCZOS)
    out = Image.alpha_composite(Image.alpha_composite(out, rim.filter(ImageFilter.GaussianBlur(12))), rim)
    return out.convert("RGB"), {"kind": "zoom", "x": round(cx), "y": round(cy), "r": r, "pct": round(100 * np.pi * r * r / (W * H), 1)}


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
    if r.get("look") != "storm":
        for _ in range(2):
            im, (x0, y0, x1, y1) = rims(im)
            bx0, by0, bx1, by1 = bx0 + x0, by0 + y0, bx0 + x1, by0 + y1
        im, (x0, y0, x1, y1) = porthole(im)
        bx0, by0, bx1, by1 = bx0 + x0, by0 + y0, bx0 + x1, by0 + y1
    marks = labels(im)
    im = toned(im)
    if r.get("colourFrom") and os.path.exists(r["colourFrom"]):
        im = coloured(im, Image.open(r["colourFrom"]).convert("RGB").resize(full, Image.BILINEAR).crop((bx0, by0, bx1, by1)))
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
    big = r.get("look") != "storm"
    block = lines_of(str(r["words"]).upper(), r["panelFont"], big)
    if not block:
        print(json.dumps({"ok": False, "why": "the words are too long for the dark side"}))
        return
    probe = [ImageFont.truetype(r["panelFont"], s).getlength(l) for l, s in zip(block[0], block[1])]
    right = LEFT + max(probe)
    # An old black-and-white print lives by the shape of the whole wreck (the house with the tree through it, Johnstown), a colour one by its fire or water.
    c = np.asarray(im.resize((64, 36))).astype(np.float32)
    grey = float((c.max(2) - c.min(2)).mean()) < 6
    # Without the platform's own upscaler the picture is never enlarged past 1:1 (source-sharp: >= 1280 real px across
    # the frame), so the search may zoom as far as the real pixels allow and no further.
    ats = place(m, w, h, right, 2.6 if model else 1.0, int(r.get("vary") or 0), thing, bestN=10 if big else 6, keep=5 if grey else 2.4, big=big, marks=marks)
    if not ats or (not model and ats[0][0] > 1.0):
        print(json.dumps({"ok": False, "why": "this picture cannot stand beside the words" if not ats else "the picture is too small for the frame"}))
        return
    if big and r.get("whole"):    # the eyes see the broken thing whole here: it stays whole, for a few points of saliency (section 13, 31 Dec)
        ats = [t for t in ats if t[4]][:5]
    elif big and ats:            # last of all the larger pieces that the look before this one took, tried only while the bar is not kept
        ats = [t for t in ats if t[4]][:4] + [t for t in ats if not t[4]][:2] + [(*t[:4], False) for t in place(m, w, h, right, 2.6 if model else 1.0, int(r.get("vary") or 0), thing, bestN=3, keep=5 if grey else 2.4, marks=marks)]
    best = None
    larger = None
    clear = right + 24
    mh, mw = m.shape
    for s, x, y, seen, near in ats:
        if big and best is not None and not near and best[0] >= BAR:
            break
        if not model and s > 1.0:
            continue
        crop = (max(0, -x / s), max(0, -y / s), min(w, (W - x) / s), min(h, (H - y) / s))
        up = False
        if s > 1.0 and model:
            # The whole picture is redrawn larger once and kept beside the request: every placement tried ran the upscaler again (minutes, 31 Dec).
            if larger is None:
                larger = enlarged(im, model, r["image"], os.path.dirname(r["out"]))
            up, q = larger[1], larger[0].width / w
            piece = larger[0].crop(tuple(round(v * q) for v in crop))
        else:
            piece = im.crop(tuple(round(v) for v in crop))
        large = piece
        x0 = max(0, x)
        pic = large.resize((round(W - x0), H), Image.LANCZOS)
        field = Image.new("RGB", (W, H), tuple(int(v) for v in GROUND))
        field.paste(pic, (W - pic.width, 0))
        lay = None
        if thing is not None:
            t = thing.crop((round(crop[0] / w * thing.width), round(crop[1] / h * thing.height), round(crop[2] / w * thing.width), round(crop[3] / h * thing.height))).resize(pic.size, Image.BILINEAR)
            lay = Image.new("L", (W, H), 0)
            lay.paste(t, (W - pic.width, 0))
        ix, iy = int(max(0, clear - x) / (w * s) * mw), int(max(0, -y) / (h * s) * mh)
        cells = m[iy:int(np.ceil((H - y) / (h * s) * mh)), ix:int(np.ceil((W - x) / (w * s) * mw))]
        fx, fy, sx, sy = pop.spread(cells / max(1e-6, float(cells.sum())))
        cw, chh = cells.shape[1] / mw * w * s, cells.shape[0] / mh * h * s
        g = {"x": (max(clear, x) + fx * cw) / W, "y": fy * chh / H, "rx": float(np.clip(1.9 * sx * cw / W, 0.24, 0.42)), "ry": float(np.clip(1.9 * sy * chh / H, 0.34, 0.56))}
        # Graded without the plain ground, which would be read as the picture's own shadow.
        a = (natural if big else storm)(field if x0 == 0 else carried_on(field, W - pic.width) if big else spreadout(field, W - pic.width), g, lay)
        # The dark side: solid under the words, gone before the failure begins.
        xx = np.arange(W, dtype=np.float32)
        # A1 (31 Dec): the dark side ends sooner and the top and bottom corners keep more of the picture, so the failure
        # stands larger in the frame (the saliency subject box, engine/src/thumb-hero.mjs saliencyBox). The words still sit
        # on solid dark and the gradient still hides the picture's edge.
        start = max(LEFT - 10, right - 110)
        end = min(W * 0.60, right + 80)
        k = np.clip((end - xx) / max(1, end - start), 0, 1)
        k = (k * k * (3 - 2 * k)) ** 0.85 * 0.965
        if x0 > 0:
            k = np.maximum(k, np.clip((x0 + 150 - xx) / 150, 0, 1) ** 0.9)
        yy = np.abs(np.arange(H, dtype=np.float32) / H - 0.5)[:, None]
        k = np.clip(k[None, :] + np.clip(yy - 0.46, 0, 1) * 0.12, 0, 1)[..., None]
        tint = GROUND * (1 + 0.5 * (1 - yy[..., None] * 2))
        out = Image.fromarray(np.clip(quiet_side(a, right, min(W * 0.66, max(right + 130, x0 + 60))) if big else a * (1 - k) + tint * k, 0, 255).astype("uint8"))
        closer = marked = None
        if r.get("detail") and os.path.exists(r["detail"]):
            seen_thing = None
            if lay is not None:
                # A faint part of the outline is still the thing (the tower beside its fallen block).
                seen_thing = np.sqrt(np.asarray(lay).astype(np.float32) / 255)
                seen_thing[:, :round(clear)] = 0
            at = g
            if r.get("place"):           # the eyes are sure of the place: the lines run there and the window leaves it open
                at = {**g, "x": ((r["place"]["x"] * full[0] - bx0) * s + x) / W, "y": ((r["place"]["y"] * full[1] - by0) * s + y) / H}
                if not (right + 20 < at["x"] * W < W - 20 and 20 < at["y"] * H < H - 20):
                    continue
            out, closer = detail(out, r["detail"], at, right, None if r.get("place") else seen_thing if seen_thing is not None and seen_thing.sum() > 0.01 * W * H else None, r.get("pointer") is not False, bool(r.get("detailLarge")))
            if closer is None:
                continue
        elif big and r.get("mark") and r.get("point"):
            pt = r["point"]
            u, v = pt["x"] * full[0] - bx0, pt["y"] * full[1] - by0
            px, py = u * s + x, v * s + y
            source, q = (larger[0], larger[0].width / w) if larger else (im, 1.0)
            if r["mark"] == "zoom":
                half = float(np.clip(pt["r"] * full[0] * 0.8, 46 / s, 84 / s))
                out, ring_ = zoomed(out, source, px, py, u * q, v * q, half * q, right, q / s)
            else:
                out, ring_ = ring(out, px, py, pt["r"] * full[0] * s, right)
            marked = ring_
            if marked is None:
                continue
        elif r.get("callout"):
            out, closer = circle(out, im, s, x, y, g, right)
            if closer is None:
                continue
        out, box, behind = letters(out, block, r["panelFont"], big)
        # Never choose a placement whose words hide too much of the failure (owner rule: WORDS_OFF 30 %).
        lx = float(m[:, : max(1, int((box[2] - x) / (w * s) * mw))].sum()) if box[2] > x else 0.0
        if 100 * max(0.0, min(1.0, lx * (block[2] / H))) > 30:
            continue
        if big:
            # The placements come best first; the first whose failure also stands as large as the bar of 31 Dec asks (A1, salientPct) is taken, else the largest.
            # Further from the best only when nothing near it keeps the bar of #821 (35 % for every thumbnail).
            sp = salient(out)
            if best is None or sp > best[0]:
                best = (sp, out, closer or marked, box, behind, seen, s, x, y, up, crop)
            if sp >= (LARGE if near else BAR):
                break
            continue
        sp = salient(out)
        # Large is not enough for an old print: the crop that keeps more of the wreck wins over a few points of saliency.
        worth = sp - (90 * (1 - seen) if grey else 0)
        if best is None or worth > best[0]:
            best = (worth, out, closer or marked, box, behind, seen, s, x, y, up, crop)
    if best is None:
        print(json.dumps({"ok": False, "why": "no room beside the failure for the drawn part" if r.get("detail") else "no room for the mark on this place" if r.get("mark") else "no room or too few pixels for a closer look"}))
        return
    _, out, closer, box, behind, seen, s, x, y, up, crop = best
    x0 = max(0, x)               # of the chosen placement, not of the last one tried: a sharp picture was refused as too small (31 Dec)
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
        "subjectPct": round(100 * (sub[2] - sub[0]) / W, 1), "salientPct": salient(out), "coversPct": round(100 * covers, 1), "capHeightPct": round(100 * least / H, 1), "bigCapPct": round(100 * max(block[1]) * block[4] / H, 1),
        "contrast": round((inkl + 0.05) / (ground + 0.05), 1), "phonePx": round(least * 94 / H, 1), "sourcePx": round((crop[2] - crop[0]) * W / (W - x0)), "upscaled": up, "outlined": thing is not None,
        "zoom": round(s, 2), "failureSeen": round(seen, 2), "callout": closer,
        "labelsPct": 0 if marks is None else round(100 * float((np.asarray(marks.crop(tuple(int(v) for v in crop))) > 0).mean()), 2),
        "colour": round(float(np.hypot(rg.std(), yb.std()) + 0.3 * np.hypot(rg.mean(), yb.mean())), 1), "luma": round(float(lum.mean()), 1), "spread": round(float(lum.std()), 1),
    }))


def storm(im, f, lay):
    """The light of the owner's two reference thumbnails: the photograph stays natural and crisp, its world goes dark, cool and a little
    grey as under a storm, and the failure keeps its own colour in one warm light. Nothing is painted in.

    It replaces the full-frame look's grade here (25 Dec): that one was made to shout from a white page and burnt the colours, purple
    on night scenes and orange on earth, which is what made ours look cheap beside the references."""
    a = np.asarray(im).astype(np.float32) / 255
    seen = a.max(2) > 0.06
    m = np.median(a[seen], 0) if seen.any() else np.full(3, 0.4, np.float32)
    # Half of a mild cast is taken out; a scene lit by lamps or by fire keeps its light.
    cast = float((m.max() - m.min()) / max(float(m.max()), 0.01))
    a = a * np.clip(1 + (m.mean() / np.maximum(m, 0.08) - 1) * 0.5 * float(np.clip((0.6 - cast) / 0.3, 0, 1)), 0.8, 1.25)
    y = a @ LUMA
    lo, hi = np.percentile(y[seen], 1), np.percentile(y[seen], 99.3)
    a = np.clip((a - lo * 0.85) / max(hi - lo * 0.85, 0.12), 0, 1.2)
    yy, xx = np.mgrid[0:H, 0:W]
    d = np.sqrt(((xx - f["x"] * W) / (f["rx"] * 1.05 * W)) ** 2 + ((yy - f["y"] * H) / (f["ry"] * 1.05 * H)) ** 2)
    k = np.clip(1.5 - d, 0, 1)
    k = k * k * (3 - 2 * k)
    if lay is not None:
        near = np.asarray(lay.filter(ImageFilter.GaussianBlur(22))).astype(np.float32) / 255
        k = np.clip(np.maximum(k * 0.75, near), 0, 1)
    # Exposed for the failure.
    y = np.clip(a @ LUMA, 0, 1)
    middle = float((y * k).sum() / max(1e-6, float(k.sum())))
    g = float(np.clip(np.log(0.47) / np.log(np.clip(middle, 0.06, 0.9)), 0.6, 1.7))
    t = np.clip(y, 1e-4, 1) ** g
    # An old black-and-white scan: its paper grain was sharpened into salt and its light concrete burnt to bare paper (St. Francis,
    # 26 Dec). The grain is calmed where nothing stands, edges stay, and the lightest greys keep their steps.
    flat = np.asarray(im).astype(np.float32)
    old = float(np.clip((16 - float((flat.max(2) - flat.min(2)).mean())) / 6, 0, 1))
    if old > 0:
        g8 = Image.fromarray((np.clip(t, 0, 1) * 255).astype("uint8"))
        calm = np.asarray(g8.filter(ImageFilter.MedianFilter(5)).filter(ImageFilter.GaussianBlur(0.8))).astype(np.float32) / 255
        edge = np.clip(np.abs(calm - np.asarray(g8.filter(ImageFilter.GaussianBlur(6))).astype(np.float32) / 255) / 0.1, 0, 1)
        t = t + (calm - t) * old * (0.85 - 0.5 * edge)
        t = np.where(t > 0.55, t + (0.55 + 0.33 * (1 - np.exp(-(t - 0.55) / 0.33)) - t) * old, t)
    # Surface: concrete, wreckage and smoke keep their grain at phone size.
    wide = np.asarray(Image.fromarray((t * 255).astype("uint8")).filter(ImageFilter.GaussianBlur(30))).astype(np.float32) / 255
    fine = np.asarray(Image.fromarray((t * 255).astype("uint8")).filter(ImageFilter.GaussianBlur(5))).astype(np.float32) / 255
    mid = np.asarray(Image.fromarray((t * 255).astype("uint8")).filter(ImageFilter.GaussianBlur(14))).astype(np.float32) / 255
    # An old scan gets far less of it: sharpened as hard as a colour picture (31 Dec), its paper grain came back as salt.
    # A bare sky beside a bright thing is not driven to black: the smoke of Challenger stood in a black ring.
    bare = 1 - np.clip(np.asarray(Image.fromarray((np.clip(np.abs(t - fine) * 8, 0, 1) * 255).astype("uint8")).filter(ImageFilter.GaussianBlur(6))).astype(np.float32) / 255 / 0.25, 0, 1)
    down = lambda v: np.where(v < 0, v * (1 - 0.75 * bare), v)
    t = np.clip(t + down(t - wide) * (0.6 - 0.18 * old) + down(t - mid) * (0.36 - 0.22 * old) + (t - fine) * (0.42 - 0.3 * old), 0, 1)
    a = np.clip(a, 0, None) * (t / np.maximum(y, 0.03))[..., None]
    k, t = k[..., None], t[..., None]
    c = a - t
    most = a.max(2, keepdims=True)
    strong = np.where(most > 0.02, (most - a.min(2, keepdims=True)) / np.maximum(most, 0.02), 0)
    # Fire is the colour of the picture; every other loud colour comes down to the calm of a news photograph.
    fire = np.clip((strong - 0.55) / 0.2, 0, 1) * np.clip((a[..., :1] - a[..., 2:] - 0.35) / 0.2, 0, 1) * np.clip((a[..., :1] - a[..., 1:2] - 0.08) / 0.15, 0, 1)
    # The hottest heart of a flame is nearly white, so by its colour alone it is no fire: it went grey-green inside a hard yellow edge
    # (film 728, 25 Dec). What is bright, not blue, and has flame around it belongs to the flame.
    around = np.asarray(Image.fromarray((fire[..., 0] * 255).astype("uint8")).filter(ImageFilter.GaussianBlur(22))).astype(np.float32)[..., None] / 255
    heart = np.clip((most - 0.6) / 0.2, 0, 1) * np.clip(around * 4 - 0.25, 0, 1) * np.clip((a[..., :1] - a[..., 2:]) / 0.12, 0, 1)
    fire = np.maximum(fire, heart)
    fire = np.maximum(fire, np.asarray(Image.fromarray((fire[..., 0] * 255).astype("uint8")).filter(ImageFilter.GaussianBlur(4))).astype(np.float32)[..., None] / 255)
    # A1 (31 Dec): the picture keeps more of its colour and light outside the failure, so it wins saliency next to the
    # huge letters (the subject box, engine/src/thumb-hero.mjs saliencyBox, was reading the words alone). It is still
    # clearly the colder, quieter world beside the lit failure.
    keep = np.maximum(1.0 - 0.06 * np.clip((strong - 0.45) / 0.4, 0, 1), fire)
    o = t + c * keep
    # Bright sky comes down most; the shadows lean blue-green, the failure a little warm.
    dim = 1 - (1 - k) * (0.10 + 0.16 * np.clip((t - 0.4) / 0.5, 0, 1)) * (1 - 0.8 * fire)
    o = o * dim * (np.array([0.86, 1.0, 1.08], np.float32) * (1 - k) + np.array([1.1, 1.0, 0.85], np.float32) * k)
    o = np.maximum(o, 0)
    o = o / np.maximum(o.max(2, keepdims=True), 1)
    return np.clip(o * 255, 0, 255)


def rims(im):
    """What `pop.clean` leaves of a photographed print: a white mat inside the scanner's black, with writing on it (the streets of Rexburg, 31 Dec).
    A side is cut only where nearly a whole line is paper or black and that ends at once, as one straight line does. (image, box)"""
    q = 700 / max(im.size)
    a = np.asarray(im.resize((max(1, round(im.width * q)), max(1, round(im.height * q))), Image.BILINEAR)).astype(np.float32)
    y, chroma = a @ LUMA, a.max(2) - a.min(2)
    flat = ((y > 188) & (chroma < 44)) | ((y < 58) & (chroma < 26))
    def side(lines, deep=0.15):
        part = lines.mean(1)
        n = len(part)
        most = int(n * deep)
        for k in range(most, 1, -1):
            if part[k - 2:k].min() > 0.8 and part[k + 2:k + 2 + max(3, n // 60)].mean() < 0.5:
                return k + max(2, n // 120)
        return 0
    # A typed caption under the print goes deeper, but pale water under a bridge is no paper: only where the print's side has its mat too.
    t, b = side(flat), side(flat[::-1], 0.24)
    held = flat[t:len(flat) - b]
    l, r_ = side(held.T), side(held.T[::-1])
    if b > len(flat) * 0.15 and not (l or r_):
        b = side(flat[::-1])
    box = (round(l / q), round(t / q), im.width - round(r_ / q), im.height - round(b / q))
    return im.crop(box), box


def coloured(im, tint):
    """An old print in quiet colour: its own light, the hues of the free colouriser (render/colorize) smoothed and held back. At full strength the
    floods of Johnstown went purple and the print's white edge a rainbow (31 Dec). The upload kit says "colourised"."""
    a = np.asarray(im).astype(np.float32)
    y = (a @ LUMA)[..., None]
    c = np.asarray(tint.resize(im.size, Image.BILINEAR).filter(ImageFilter.GaussianBlur(max(3, im.width / 260)))).astype(np.float32)
    c = c - (c @ LUMA)[..., None]
    c = c - np.median(c.reshape(-1, 3), 0) * 0.45                    # half of the tint that lies over everything
    size = np.abs(c).max(2, keepdims=True)
    c = c * 0.62 * np.minimum(1, 46 / np.maximum(size, 1))
    c = c * np.clip(y / 60, 0, 1) * np.clip((262 - y) / 50, 0, 1)     # none in the deepest shadow or on bare paper
    return Image.fromarray(np.clip(y + c, 0, 255).astype("uint8"))


def enlarged(im, model, src, folder):
    """`pop.enlarge` for a whole picture, kept in the output folder for the next thumbnail of the same picture. (image, was it enlarged)"""
    if im.width >= 1400:
        return im, False
    import hashlib
    st = os.stat(src)
    kept = os.path.join(folder, ".thumb-larger-" + hashlib.sha1(f"{os.path.abspath(src)}{st.st_size}{im.size}{list(im.resize((6, 4)).getdata())}".encode()).hexdigest()[:16] + ".jpg")
    if os.path.exists(kept):
        return Image.open(kept).convert("RGB"), True
    out, up = pop.enlarge(im, model)
    if up:
        out.save(kept, quality=95, subsampling=0)
    return out, up


def natural(im, f, lay, look=None):
    """The look of 31 Dec 2026 (lane T): the photograph as a news photographer would hand it in. `storm` above pushed the local contrast so far that
    ours had halos, salt and burnt gold (15 thumbnails of films of 30-31 Dec; the niche's 24 hits are plain, clean photographs: clipped 2.6 % of
    the frame, ours 9.3 %; dead black 0.2 %, ours 17 %). Here: levels, half of a cast, a touch of colour and of clearness, and the light a little
    lower away from the failure. Nothing more."""
    a = np.asarray(im).astype(np.float32) / 255
    seen = a.max(2) > 0.04
    y = np.clip(a @ LUMA, 0, 1)
    if not seen.any():
        return a * 255
    lo, hi = np.percentile(y[seen], 0.6), np.percentile(y[seen], 99.4)
    lo = min(lo, 0.16)
    a = np.clip((a - lo * 0.9) / max(hi - lo * 0.9, 0.45), 0, 1.15)
    grey = float((a.max(2) - a.min(2)).mean()) < 0.035
    m = np.median(a[seen], 0)
    share = float((m.max() - m.min()) / max(float(m.max()), 0.02))
    if not grey and share < 0.55:       # a scene lit by fire or lamps keeps its light
        a = a * np.clip(1 + (m.mean() / np.maximum(m, 0.08) - 1) * 0.4, 0.86, 1.16)
    y = np.clip(a @ LUMA, 1e-4, 1)
    yy, xx = np.mgrid[0:H, 0:W]
    d = np.sqrt(((xx - f["x"] * W) / (f["rx"] * 1.5 * W)) ** 2 + ((yy - f["y"] * H) / (f["ry"] * 1.5 * H)) ** 2)
    k = np.clip(1.6 - d, 0, 1)
    k = k * k * (3 - 2 * k)
    if lay is not None:
        k = np.maximum(k, np.asarray(lay.filter(ImageFilter.GaussianBlur(40))).astype(np.float32) / 255)
    middle = float((y * k).sum() / max(1e-6, float(k.sum())))
    t = y ** float(np.clip(np.log(0.46) / np.log(np.clip(middle, 0.08, 0.88)), 0.72, 1.35))
    soft = lambda v, r: np.asarray(Image.fromarray((np.clip(v, 0, 1) * 255).astype("uint8")).filter(ImageFilter.GaussianBlur(r))).astype(np.float32) / 255
    if grey:                            # paper grain is calmed where nothing stands
        calm = np.asarray(Image.fromarray((np.clip(t, 0, 1) * 255).astype("uint8")).filter(ImageFilter.MedianFilter(3))).astype(np.float32) / 255
        edge = np.clip(np.abs(calm - soft(t, 5)) / 0.08, 0, 1)
        t = t + (calm - t) * (1 - 0.6 * edge)
    # Clearness, never a halo: the push is small and capped.
    t = np.clip(t + np.clip((t - soft(t, 36)) * 0.22, -0.07, 0.07) + np.clip((t - soft(t, 4)) * (0.14 if grey else 0.24), -0.05, 0.05), 0, 1)
    a = np.clip(a * (t / np.maximum(y, 0.03))[..., None], 0, None)
    c = a - t[..., None]
    strong = float(((a.max(2) - a.min(2)) / np.maximum(a.max(2), 0.05))[seen].mean())
    a = t[..., None] + c * (1.0 if grey else float(np.clip(1.32 - 0.6 * strong, 0.9, 1.22)))
    a = np.maximum(a * (1 - 0.24 * (1 - k))[..., None], 0)
    over = np.maximum(a.max(2, keepdims=True), 1)
    return np.clip(a / over * 255, 0, 255)


def carried_on(field, x0):
    """Where the photograph ends beside the words, its own blurred reflection goes on, instead of dead black: no new content, only its light."""
    a = np.asarray(field).copy()
    n = min(x0, W - x0)
    a[:, x0 - n:x0] = a[:, x0:x0 + n][:, ::-1]
    a[:, :x0 - n] = a[:, x0 - n:x0 - n + 1]
    far = np.asarray(Image.fromarray(a).filter(ImageFilter.GaussianBlur(30))).astype(np.float32)
    xx = np.clip((np.arange(W, dtype=np.float32) - (x0 - 10)) / 70, 0, 1)[None, :, None]
    return Image.fromarray(np.clip(a * xx + far * (1 - xx), 0, 255).astype("uint8"))


def quiet_side(a, right, ends):
    """The side of the words is dark enough for white and orange, and still the same photograph: only as dark as the words need."""
    xx = np.arange(W, dtype=np.float32)
    k = np.clip((ends - xx) / max(1.0, ends - (right - 80)), 0, 1)
    k = (k * k * (3 - 2 * k))[None, :, None]
    calm = np.asarray(Image.fromarray(np.clip(a, 0, 255).astype("uint8")).filter(ImageFilter.GaussianBlur(4))).astype(np.float32)
    a = a + (calm - a) * k * 0.7
    # Each place only as much as it needs: a pale sky comes far down, a dark sea keeps what it has. One factor for the whole side turned
    # the smoke of the Deepwater Horizon and the hills of Oroville into dead black (31 Dec).
    wide = np.asarray(Image.fromarray(np.clip(a, 0, 255).astype("uint8")).filter(ImageFilter.GaussianBlur(26))).astype(np.float32)
    keep = np.clip((0.0185 / np.maximum(pop.luminance(wide), 1e-4)) ** (1 / 2.2), 0.12, 0.86)[..., None]
    tint = np.array([0.84, 0.97, 1.10], np.float32)
    low = a * keep * tint
    low = low + np.array([13, 25, 34], np.float32) * np.clip(1 - (low @ LUMA)[..., None] / 40, 0, 1)
    side = pop.luminance(low[int(H * 0.08):int(H * 0.92), LEFT:int(right)])
    low = low * float(np.clip((0.027 / max(float(np.percentile(side, 92)), 1e-4)) ** (1 / 2.2), 0.3, 1))
    return a * (1 - k) + low * k


def spreadout(field, x0):
    """The strip the picture does not reach, filled with its own edge for the grading only (the dark side covers it)."""
    a = np.asarray(field).copy()
    a[:, :x0] = a[:, x0 : x0 + 1]
    return Image.fromarray(a)


if __name__ == "__main__":
    main()
