#!/usr/bin/env python3
"""
Library topics: for every file of the owner's Drive library index (engine/data/owner-library-index.json + .bin, OpenCLIP vectors),
the subject it most likely shows (the library's own vocabulary, engine/data/owner-library.json), the three films it fits best
(engine/data/niche-topic-seeds.json and the reel manifests), and a look score (how much nearer its vector is to a fine cinematic
photograph than to a poor one, CLIP-IQA style; about 3 to 8). No key, no network after the model is cached.

Usage: python library-topics.py --out topics.json
"""
import json
import sys

import numpy as np

MODEL = "hf-hub:laion/CLIP-ViT-B-32-laion2B-s34B-b79K"
GOOD = ["a stunning, sharp, high quality cinematic documentary photograph", "a beautiful professional photo with dramatic light", "a crisp detailed realistic image"]
BAD = ["a blurry, low quality, ugly image", "a badly made distorted AI picture with artifacts", "a dull, flat, noisy photo"]


def main(out_path):
    import open_clip
    import torch
    meta = json.load(open("engine/data/owner-library-index.json"))
    raw = np.fromfile("engine/data/owner-library-index.bin", dtype=np.int8).astype(np.float32).reshape(len(meta["files"]), meta["dim"])
    vec = raw / (np.linalg.norm(raw, axis=1, keepdims=True) + 1e-9)
    model, _, _ = open_clip.create_model_and_transforms(MODEL)
    tok = open_clip.get_tokenizer(MODEL)
    model.eval()

    def enc(texts):
        with torch.inference_mode():
            t = model.encode_text(tok(texts)).float().numpy()
        return t / np.linalg.norm(t, axis=1, keepdims=True)

    lib = json.load(open("engine/data/owner-library.json"))
    vocab = lib["vocabulary"]
    seeds = json.load(open("engine/data/niche-topic-seeds.json"))["seeds"]
    films = [(s["id"], s["title"]) for s in seeds]
    sv = enc([f"a photo of {v}" for v in vocab])
    fv = enc([f"a documentary picture about the {t}" for _, t in films])
    gv, bv = enc(GOOD).mean(0), enc(BAD).mean(0)
    s_sub, s_film = vec @ sv.T, vec @ fv.T
    look = vec @ gv - vec @ bv
    lo, hi = np.percentile(look, 2), np.percentile(look, 98)
    items = {}
    for i, f in enumerate(meta["files"]):
        # A film only when the picture leans clearly to it: most of the library is general engineering, true for many films.
        z = 100 * s_film[i]
        prob = np.exp(z - z.max())
        prob /= prob.sum()
        top = [k for k in np.argsort(-prob)[:3] if prob[k] >= 0.25]
        items[f[0]] = {
            "subject": vocab[int(np.argmax(s_sub[i]))],
            "films": [{"id": films[k][0], "p": round(float(prob[k]), 2)} for k in top],
            "aesthetic": round(float(3 + 5 * np.clip((look[i] - lo) / (hi - lo + 1e-9), 0, 1)), 2),
        }
    json.dump({"model": MODEL, "items": items}, open(out_path, "w"))
    print(f"library-topics: {len(items)} files", file=sys.stderr)


if __name__ == "__main__":
    a = sys.argv[1:]
    main(a[a.index("--out") + 1])
