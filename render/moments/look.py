"""The eyes that find a film's moments: which pictures and film seconds show the thing failing (render/moments.mjs).

The same free OpenCLIP model on the CPU as render/asset-rank/rank.py (one download serves both). It never invents
anything: it only sorts real pictures by how much more they look like the failure than like a dull archive picture,
drops near-copies, and says WHERE in the picture the failure is (so the cold open and the thumbnail can frame it).

usage: python3 look.py REQUEST.json   (prints one JSON line last)
  request: {"yes": [str], "no": [str], "where": [str], "ground": [str], "files": [str], "keep": 14, "threads": 4}
  answer:  {"seen": n, "top": [{"file", "score": 0-1, "match", "rank", "focus": {x, y, rx, ry}, "heat": 4x7 grid 0-1, "people": share of the picture that is people,
            "drawn": 0-1, a drawing or a printed page rather than a photograph,
            "luma", "contrast", "colour", "sharp", "w", "h"}]}
"""
import json
import sys
from concurrent.futures import ThreadPoolExecutor

import numpy as np
from PIL import Image

Image.MAX_IMAGE_PIXELS = 200_000_000
MODEL = "hf-hub:laion/CLIP-ViT-B-32-laion2B-s34B-b79K"
# Is it a photograph, or something drawn or printed? (a labelled diagram of the clean-up wore "BURNED 2 DAYS", run 51779704511)
DRAWN = ["a labelled diagram", "an infographic with text labels", "a technical drawing", "a map", "a chart", "a page of text", "a newspaper page", "a cartoon", "a computer rendering"]
PHOTO = ["a photograph", "an aerial photograph", "an old black and white photograph", "a frame of a news film", "a photograph of a disaster", "a photograph of a structure"]
SAME = 0.93          # two pictures this alike are one moment
GRID = (4, 7)        # rows, columns of the heat map
WINDOWS = (0.5, 0.34)


def measure(im):
    """The colour, light and sharpness of a picture, the way the thumbnail study measured them."""
    a = np.asarray(im.convert("RGB").resize((320, 180))).astype(np.float32)
    y = a @ np.array([0.299, 0.587, 0.114], np.float32)
    rg, yb = a[..., 0] - a[..., 1], (a[..., 0] + a[..., 1]) / 2 - a[..., 2]
    colour = float(np.hypot(rg.std(), yb.std()) + 0.3 * np.hypot(rg.mean(), yb.mean()))
    g = np.asarray(im.convert("L").resize((640, 360))).astype(np.float32)
    lap = g[1:-1, 1:-1] * 4 - g[:-2, 1:-1] - g[2:, 1:-1] - g[1:-1, :-2] - g[1:-1, 2:]
    return {"luma": round(float(y.mean()), 1), "contrast": round(float(y.std()), 1), "colour": round(colour, 1), "sharp": round(float(lap.std()), 1)}


def windows(w, h):
    """Overlapping boxes over a picture (x0, y0, x1, y1), two sizes."""
    out = []
    for s in WINDOWS:
        bw, bh = w * s, h * s
        nx, ny = (5, 4) if s > 0.4 else (6, 5)
        for j in range(ny):
            for i in range(nx):
                x, y = (w - bw) * i / (nx - 1), (h - bh) * j / (ny - 1)
                out.append((int(x), int(y), int(x + bw), int(y + bh)))
    return out


def heat_of(scores, boxes, w, h):
    """The window scores spread back over a small grid, 0-1, and the ellipse that holds the hot part."""
    rows, cols = GRID
    acc, n = np.zeros(GRID), np.zeros(GRID)
    for s, (x0, y0, x1, y1) in zip(scores, boxes):
        for r in range(rows):
            for c in range(cols):
                cx, cy = (c + 0.5) * w / cols, (r + 0.5) * h / rows
                if x0 <= cx <= x1 and y0 <= cy <= y1:
                    acc[r, c] += s
                    n[r, c] += 1
    g = acc / np.maximum(n, 1)
    g = (g - g.min()) / max(1e-6, g.max() - g.min())
    m = np.where(g >= 0.6, g, 0) ** 3
    t = m.sum() or 1
    xs, ys = (np.arange(cols) + 0.5) / cols, (np.arange(rows) + 0.5) / rows
    fx, fy = float((m.sum(0) * xs).sum() / t), float((m.sum(1) * ys).sum() / t)
    rx = float(np.sqrt((m.sum(0) * (xs - fx) ** 2).sum() / t)) * 1.6 + 0.07
    ry = float(np.sqrt((m.sum(1) * (ys - fy) ** 2).sum() / t)) * 1.6 + 0.12
    r3 = lambda v: round(v, 3)
    return {"x": r3(fx), "y": r3(fy), "rx": r3(min(0.5, max(0.2, rx))), "ry": r3(min(0.5, max(0.25, ry)))}, [[round(float(v), 2) for v in row] for row in g]


def main():
    req = json.load(open(sys.argv[1]))
    import open_clip
    import torch
    torch.set_num_threads(int(req.get("threads") or 4))
    model, _, pre = open_clip.create_model_and_transforms(MODEL)
    model.eval()
    tok = open_clip.get_tokenizer(MODEL)
    yes, no = req["yes"], req["no"]

    def load(f):
        try:
            im = Image.open(f)
            im.draft("RGB", (640, 640))
            return f, pre(im.convert("RGB"))
        except Exception:
            return f, None

    def embed(batch):
        v = model.encode_image(torch.stack(batch))
        return v / v.norm(dim=-1, keepdim=True)

    with torch.no_grad():
        text = model.encode_text(tok(yes + no))
        text = text / text.norm(dim=-1, keepdim=True)
        place = model.encode_text(tok((req.get("where") or yes) + (req.get("ground") or no)))
        place = place / place.norm(dim=-1, keepdim=True)
        folk = model.encode_text(tok(["a person", "people standing", "workers in helmets", "rescuers in uniform", "a man's face"]))
        folk = folk / folk.norm(dim=-1, keepdim=True)
        made = model.encode_text(tok(DRAWN + PHOTO))
        made = made / made.norm(dim=-1, keepdim=True)
        things = len(req.get("where") or yes)
        files, vecs = [], []
        with ThreadPoolExecutor(4) as ex:
            for i in range(0, len(req["files"]), 64):
                got = [(f, x) for f, x in ex.map(load, req["files"][i:i + 64]) if x is not None]
                if got:
                    vecs.append(embed([x for _, x in got]))
                    files += [f for f, _ in got]
        if not files:
            print(json.dumps({"seen": 0, "top": []}))
            return
        v = torch.cat(vecs)
        sim = v @ text.T
        score = (100 * sim).softmax(-1)[:, :len(yes)].sum(-1).numpy()
        match = sim[:, :len(yes)].max(-1).values.numpy()
        rank = score * 0.5 + match
        kept = []
        for i in np.argsort(-rank):
            if len(kept) >= int(req.get("keep") or 14):
                break
            if any(float(v[i] @ v[j]) > SAME for j in kept):
                continue
            kept.append(int(i))
        top = []
        for i in kept:
            im = Image.open(files[i]).convert("RGB")
            size = (im.width, im.height)
            shot, im = im, im.resize((768, max(1, round(768 * im.height / im.width))))  # the eyes read 224 px a window
            boxes = windows(*im.size)
            wv = embed([pre(im.crop(b)) for b in boxes])
            near = wv @ place.T
            focus, heat = heat_of((near[:, :things].max(-1).values - near[:, things:].max(-1).values).numpy(), boxes, *im.size)
            # Real people as the subject: a claim beside a rescuer's face would accuse them (thumb-pop.mjs passes such a picture over).
            people = round(float(((wv @ folk.T).max(-1).values > near.max(-1).values).float().mean()), 3)
            drawn = round(float((100 * v[i] @ made.T).softmax(-1)[:len(DRAWN)].sum()), 3)
            top.append({"drawn": drawn, "people": people, "file": files[i], "score": round(float(score[i]), 3), "match": round(float(match[i]), 4), "rank": round(float(rank[i]), 4), "focus": focus, "heat": heat, "w": size[0], "h": size[1], **measure(shot)})
    print(json.dumps({"seen": len(files), "top": top}))


if __name__ == "__main__":
    main()
