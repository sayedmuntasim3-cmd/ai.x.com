"""What a finished thumbnail measures, at full size and as a phone shows it (168x94); numbers only, no opinion (engine/src/thumb-score.mjs judges).

The same reading for ours and for the niche's: `tools/research/thumb-refs.mjs` read the reference thumbnails with it (31 Dec 2026).

usage: python3 thumb-measure.py REQUEST.json   {"files": [{"file": "a.jpg", "words": [x0, y0, x1, y1] | [[...], ...] | null}]}
  boxes in a 1280x720 frame; prints one JSON line last: [{"file", ...numbers}]
"""
import json
import sys

import numpy as np
from PIL import Image, ImageFilter

W, H = 1280, 720
LUMA = np.array([0.299, 0.587, 0.114], np.float32)


def frame(im):
    """Any thumbnail as 1280x720; a 4:3 file loses its bars."""
    im = im.convert("RGB")
    if im.width / im.height < 1.5:
        im = im.crop((0, round(im.height * 0.125), im.width, round(im.height * 0.875)))
    return im.resize((W, H), Image.LANCZOS)


def blur(a, r):
    return np.asarray(Image.fromarray(np.clip(a, 0, 255).astype("uint8")).filter(ImageFilter.GaussianBlur(r))).astype(np.float32)


def lin(a):
    a = a / 255
    a = np.where(a <= 0.03928, a / 12.92, ((a + 0.055) / 1.055) ** 2.4)
    return a @ np.array([0.2126, 0.7152, 0.0722], np.float32)


def saliency(rgb):
    """What stands out by light, colour and edge on a 48x27 grid (the model of engine/src/thumb-hero.mjs saliencyBox)."""
    a = np.asarray(Image.fromarray(rgb.astype("uint8")).resize((48, 27), Image.BOX)).astype(np.float32)
    l, rg, yb = a @ LUMA, a[..., 0] - a[..., 1], (a[..., 0] + a[..., 1]) / 2 - a[..., 2]
    s = np.sqrt((l - l.mean()) ** 2 + (0.8 * (rg - rg.mean())) ** 2 + (0.8 * (yb - yb.mean())) ** 2)
    gy, gx = np.gradient(l)
    s = s + 0.9 * np.hypot(gx, gy)
    p = np.pad(s, 1, mode="edge")
    return sum(p[i:i + 27, j:j + 48] for i in range(3) for j in range(3)) / 9


def points(s):
    """How many separate places pull the eye: peaks at least 60 % as strong as the first and a quarter of the frame's width away from a stronger one."""
    s = (s - np.median(s)).clip(0)
    top, out = float(s.max()), []
    for k in np.argsort(-s, axis=None)[:400]:
        y, x = divmod(int(k), s.shape[1])
        if s[y, x] < 0.6 * top:
            break
        if all(np.hypot(x - u, (y - v) * 1.2) > 12 for u, v in out):
            out.append((x, y))
    return out


def measure(im, words=None):
    im = frame(im)
    a = np.asarray(im).astype(np.float32)
    y = a @ LUMA
    boxes = [words] if words and not isinstance(words[0], (list, tuple)) else list(words or [])
    text = np.zeros((H, W), bool)
    for b in boxes:
        x0, y0, x1, y1 = (int(round(v)) for v in b)
        text[max(0, y0 - 6):y1 + 6, max(0, x0 - 6):x1 + 6] = True
    pic = ~text
    rg, yb = a[..., 0] - a[..., 1], (a[..., 0] + a[..., 1]) / 2 - a[..., 2]
    # Dead: dark, flat ground that carries nothing. Night in a photograph still has grain and shape.
    fine = np.abs(y - blur(y, 8))
    dead = (y < 34) & (blur(np.clip(fine * 8, 0, 255), 10) < 14)
    # Over-processed: local contrast pushed far beyond the picture's own large light and dark, and light or shadow clipped flat.
    small = np.asarray(im.resize((640, 360), Image.LANCZOS).convert("L")).astype(np.float32)
    sp = pic[::2, ::2]
    near, wide = small - blur(small, 2), small - blur(small, 12)
    big = blur(small, 12)
    punch = float(near[sp].std() / max(12.0, big[sp].std()))
    crunch = float(wide[sp].std() / max(12.0, big[sp].std()))
    clip = float(((y < 6) | (y > 250))[pic].mean())
    # Halo: a dark line beside a bright one, both past the ground around them.
    sat = (a.max(2) - a.min(2)) / np.maximum(a.max(2), 1)
    # The light of one tint over the whole picture (burnt gold, purple): how far the mean colour of the mid tones is from grey.
    mid = (y > 50) & (y < 210) & pic
    cast = float(np.hypot(rg[mid].mean(), yb[mid].mean())) if mid.any() else 0.0
    tones = np.stack([rg, yb], -1)[mid]
    hues = float(np.hypot(*tones.std(0))) if len(tones) else 0.0
    s = saliency(np.where(text[..., None], a[pic].mean(0), a) if text.any() else a)
    m = np.sort(s, axis=None)[::-1]
    at = points(s)
    phone = np.asarray(im.resize((168, 94), Image.LANCZOS)).astype(np.float32)
    # Empty: dark tiles with nothing in them (the owner: "no empty space"), the words' own place not counted.
    t = np.asarray(im.resize((640, 360), Image.LANCZOS).convert("L")).astype(np.float32).reshape(18, 20, 32, 20).transpose(0, 2, 1, 3).reshape(18, 32, -1)
    empty = (t.std(2) < 5) & (t.mean(2) < 60)
    out = {
        "empty": round(float(empty.mean()), 3), "luma": round(float(y[pic].mean()), 1), "spread": round(float(y[pic].std()), 1), "colour": round(float(np.hypot(rg[pic].std(), yb[pic].std()) + 0.3 * np.hypot(rg[pic].mean(), yb[pic].mean())), 1),
        "sat": round(float(sat[pic & (y > 20)].mean()) if (pic & (y > 20)).any() else 0.0, 3), "dead": round(float(dead[pic].mean()), 3), "clip": round(clip, 3), "punch": round(punch, 3), "crunch": round(crunch, 3),
        "cast": round(cast, 1), "hues": round(hues, 1), "focus": round(float(m[:len(m) // 10].sum() / max(1e-6, m.sum())), 3), "points": len(at), "at": [[round((x + 0.5) / 48, 2), round((v + 0.5) / 27, 2)] for x, v in at],
        "phoneSpread": round(float((phone @ LUMA).std()), 1),
    }
    if boxes:
        out["wordsPct"] = round(100 * float(text.mean()), 1)
        k = 168 / W
        got = []
        for b in boxes:
            x0, y0, x1, y1 = (int(round(v * k)) for v in b)
            c = lin(phone[max(0, y0):y1 + 1, max(0, x0):x1 + 1])
            if c.size > 8:
                hi, lo = np.percentile(c, 92), np.percentile(c, 12)
                got.append((hi + 0.05) / (lo + 0.05))
        if got:
            out["wordsContrast"] = round(float(max(got)), 1)
    return out


def main():
    req = json.load(open(sys.argv[1]))
    out = []
    for f in req["files"]:
        try:
            out.append({"file": f["file"], **measure(Image.open(f["file"]), f.get("words"))})
        except Exception as e:
            out.append({"file": f["file"], "error": str(e)[:120]})
    print(json.dumps(out))


if __name__ == "__main__":
    main()
