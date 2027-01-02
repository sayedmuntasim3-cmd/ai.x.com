"""WHERE on a picture the thing broke, closely enough for a ring or a zoom window, or an honest "not sure" (31 Dec 2026, lane T).

The eyes of look.py (the same free OpenCLIP model on the CPU) look at three sizes of small windows and compare "the break" with "the whole,
the sky, the trees". A place is sure only when the sizes agree on it and it stands out from the rest of the picture; otherwise the thumbnail
gets no ring (the owner's rule of 25 Dec: no ring that circles nothing).

usage: python3 point.py REQUEST.json   {"items": [{"file", "where": [str], "ground": [str], "within": [x0, y0, x1, y1] (0-1, optional)}]}
  prints one JSON line last: [{"file", "x", "y", "r" (of the picture's width), "sure" 0-1, "why"}]
"""
import json
import sys

import numpy as np
from PIL import Image

Image.MAX_IMAGE_PIXELS = 200_000_000
MODEL = "hf-hub:laion/CLIP-ViT-B-32-laion2B-s34B-b79K"
SIZES = (0.17, 0.24, 0.34)      # of the longer side, square windows
GRID = 48


def main():
    req = json.load(open(sys.argv[1]))
    import open_clip
    import torch
    torch.set_num_threads(int(req.get("threads") or 4))
    model, _, pre = open_clip.create_model_and_transforms(MODEL)
    model.eval()
    tok = open_clip.get_tokenizer(MODEL)
    out = []
    with torch.no_grad():
        for it in req["items"]:
            try:
                im = Image.open(it["file"]).convert("RGB")
                im = im.resize((900, max(1, round(900 * im.height / im.width))) if im.width >= im.height else (max(1, round(900 * im.width / im.height)), 900), Image.LANCZOS)
                w, h = im.size
                t = model.encode_text(tok(list(it["where"]) + list(it["ground"])))
                t = t / t.norm(dim=-1, keepdim=True)
                n = len(it["where"])
                rows = max(4, round(GRID * h / w))
                maps = []
                for size in SIZES:
                    b = min(size * max(w, h), w, h)
                    xs, ys = (np.linspace(0, e - b, max(1, int(np.ceil((e - b) / (b * 0.5))) + 1)) for e in (w, h))
                    boxes = [(x, y, x + b, y + b) for y in ys for x in xs]
                    v = torch.cat([model.encode_image(torch.stack([pre(im.crop(tuple(round(q) for q in c))) for c in boxes[i:i + 48]])) for i in range(0, len(boxes), 48)])
                    v = v / v.norm(dim=-1, keepdim=True)
                    sim = (v @ t.T).numpy()
                    s = sim[:, :n].max(1) - sim[:, n:].max(1)
                    acc, cnt = np.zeros((rows, GRID)), np.zeros((rows, GRID)) + 1e-6
                    yy, xx = np.mgrid[0:rows, 0:GRID]
                    for k, (x0, y0, x1, y1) in enumerate(boxes):
                        g = np.exp(-(((xx + 0.5) / GRID * w - (x0 + x1) / 2) ** 2 + ((yy + 0.5) / rows * h - (y0 + y1) / 2) ** 2) / (2 * (b * 0.3) ** 2))
                        acc += g * s[k]
                        cnt += g
                    maps.append(acc / cnt)
                if it.get("within"):
                    x0, y0, x1, y1 = it["within"]
                    yy, xx = np.mgrid[0:rows, 0:GRID]
                    away = ((xx + 0.5) / GRID < x0) | ((xx + 0.5) / GRID > x1) | ((yy + 0.5) / rows < y0) | ((yy + 0.5) / rows > y1)
                else:
                    away = np.zeros((rows, GRID), bool)
                z = [np.where(away, -9, (m - m[~away].mean()) / (m[~away].std() + 1e-4)) for m in maps]
                peaks = [divmod(int(m.argmax()), GRID) for m in z]
                both = sum(z) / len(z)
                py, px = divmod(int(both.argmax()), GRID)
                hot = both > 0.72 * both.max()
                # The hot place around the peak, and how much of the picture is as hot: a field of rubble is hot everywhere.
                share = float(hot[~away].mean())
                apart = max(float(np.hypot((a - c) / GRID, (b - d) / GRID)) for i, (b, a) in enumerate(peaks) for d, c in peaks[i + 1:])
                top = max(float(m[~away].max()) for m in maps)
                yy, xx = np.mgrid[0:rows, 0:GRID]
                near = hot & (np.hypot(xx - px, yy - py) < GRID * 0.2)
                fx, fy = float((xx[near] + 0.5).mean() / GRID), float((yy[near] + 0.5).mean() / rows)
                r = float(np.clip(np.sqrt(near.sum() / np.pi) / GRID, 0.06, 0.16))
                sure = float(np.clip((both.max() - 1.2) / 1.0, 0, 1) * np.clip((0.34 - apart) / 0.2, 0, 1) * np.clip((0.2 - share) / 0.12, 0, 1) * np.clip((top + 0.01) / 0.03, 0, 1))
                out.append({"file": it["file"], "x": round(fx, 3), "y": round(fy, 3), "r": round(r, 3), "sure": round(sure, 2), "why": f"peak {both.max():.1f}, sizes apart {apart:.2f}, hot share {share:.2f}, over the whole {top:.3f}"})
            except Exception as e:
                out.append({"file": it["file"], "sure": 0, "why": str(e)[:120]})
    print(json.dumps(out))


if __name__ == "__main__":
    main()
