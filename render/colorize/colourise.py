#!/usr/bin/env python3
"""Colour black-and-white archive photographs with our own copy of an open model.

The model is DDColor (ICCV 2023, Apache-2.0, DAMO Academy), weights "ddcolor_modelscope" from the authors'
own Hugging Face page, run on the CPU with torch: no outside AI service, nothing paid. The bench
(.github/workflows/colorize-bench.yml, run 50855715476) chose it on 8 black-and-white Teton pack pictures:
mean colourfulness 46 (tiny model 37, artistic 34), about 3.8 s a picture on a 4-core runner.

Only the colour is predicted (at 512x512); the picture's own brightness is kept at full size, so the
detail of the scan is untouched. Colour photographs, and pages that are mostly white paper, are left alone.

Usage: python3 colourise.py --jobs jobs.json --out result.json [--home ~/.cache/zupona/colourise] [--budget 1200]
  jobs.json: [{"src": "a.jpg", "dst": "b.jpg"}, ...]
  result.json: {"model": ..., "results": [{"src", "dst", "grey", "spread", "coloured", "why", "seconds"}], ...}
Also: python3 colourise.py --grey a.jpg (prints the greyness only; numpy and opencv only).
"""
import argparse, json, os, subprocess, sys, time

import cv2
import numpy as np

# The official code, pinned (github.com/piddnad/DDColor, Apache-2.0) and the official weights, pinned.
DDCOLOR_REPO = "https://github.com/piddnad/DDColor"
DDCOLOR_COMMIT = "2adb63f2656ac41cbdf7b894cddd94121a3faf13"
MODEL = "piddnad/ddcolor_modelscope"
MODEL_REVISION = "060f67494e31883a4b13cb27f889f3154847ada4"
WEIGHTS = "pytorch_model.bin"
WEIGHTS_SHA256 = "d81711971ec59200da26d5e8a1afae8dd3778d495ea8ad7a7dadc769f403f7e7"
INPUT_SIZE = 512

# Greyness: how much the colour varies around its own mean (Lab a/b, 0-128 scale). Measured on the 80 Teton pack
# pictures (bench run 50855715476): the 68 black-and-white scans 0.0-2.5, the colour photographs 5.5 and up.
# Sepia counts as grey (one hue everywhere, so a small spread).
GREY_SPREAD = 4.0
# A page: mostly bright paper (a report, a newspaper cutting). Colouring it only tints the paper.
PAGE_SHARE = 0.6
# A print's colour is weak (95 % of its pixels under this) or warm like sepia (engine/src/clip-black.mjs printTint).
# Measured 24 Dec 2026: the Teton scans up to 9.8; 14 blue and green colour photographs of the Deepwater film, which
# the spread alone called grey and the model then repainted, 10 and up.
PRINT_CHROMA = 10.0


def print_tint(bgr):
    small = cv2.resize(bgr, (64, 64), interpolation=cv2.INTER_AREA).astype(np.float32)
    b, g, r = small[:, :, 0], small[:, :, 1], small[:, :, 2]
    y = 0.299 * r + 0.587 * g + 0.114 * b
    cb, cr = (b - y) * 0.564, (r - y) * 0.713
    faint = float(np.percentile(np.hypot(cb, cr), 95)) < PRINT_CHROMA
    return faint or (float(cr.mean()) > 0 and float(cb.mean()) < 0)


def greyness(bgr):
    h, w = bgr.shape[:2]
    small = cv2.resize(bgr, (256, max(1, int(256 * h / w))), interpolation=cv2.INTER_AREA)
    lab = cv2.cvtColor(small.astype(np.float32) / 255.0, cv2.COLOR_BGR2Lab)
    L, a, b = lab[:, :, 0], lab[:, :, 1], lab[:, :, 2]
    spread = float(np.mean(np.hypot(a - a.mean(), b - b.mean())))
    page = float(np.mean(L > 88))
    return spread, page


# The model paints bare rock pink and purple. Measured 26 Dec 2026 on the 90 coloured pictures of the Teton film (voice 752): pink or
# purple over 11 to 80 % of the frame in the 12 spoiled ones, all rock; 8 % at most in the 78 good ones.
PINK_SHARE = 0.10
PINK_CHROMA = 22.0


def _pinkness(lab):
    """1 where a colour's hue is purple to pink, falling to 0 over 25 degrees at both ends."""
    hue = np.degrees(np.arctan2(lab[:, :, 2], lab[:, :, 1])) % 360
    off = np.maximum(np.maximum(285 - hue, 0) * (hue > 180), np.maximum(hue - 25, 0) * (hue <= 180))
    return np.clip(1 - off / 25.0, 0, 1)


def pink_share(bgr):
    """How much of the picture is strongly pink or purple."""
    h, w = bgr.shape[:2]
    small = cv2.resize(bgr, (256, max(1, int(256 * h / w))), interpolation=cv2.INTER_AREA)
    lab = cv2.cvtColor(small.astype(np.float32) / 255.0, cv2.COLOR_BGR2Lab)
    chroma, hue = np.hypot(lab[:, :, 1], lab[:, :, 2]), np.degrees(np.arctan2(lab[:, :, 2], lab[:, :, 1])) % 360
    return float(np.mean((chroma > PINK_CHROMA) & ((hue > 290) | (hue < 20))))


def calm_pink(bgr):
    """Pink and purple become the faint warm grey of stone. What is left of the other colours is held back, or the orange
    patches between the pink ones glow like fire. All brightness stays."""
    lab = cv2.cvtColor(bgr.astype(np.float32) / 255.0, cv2.COLOR_BGR2Lab)
    k = cv2.GaussianBlur(_pinkness(lab).astype(np.float32), (0, 0), max(bgr.shape[:2]) / 400.0)
    lab[:, :, 1] = lab[:, :, 1] * (1 - k) + k * 1.5
    lab[:, :, 2] = lab[:, :, 2] * (1 - k) + k * 6.0
    chroma = np.hypot(lab[:, :, 1], lab[:, :, 2])
    held = np.where(chroma > 16, 16 + (chroma - 16) * 0.45, chroma) / np.maximum(chroma, 1e-3)
    lab[:, :, 1:] *= held[:, :, None]
    return (np.clip(cv2.cvtColor(lab, cv2.COLOR_Lab2BGR), 0, 1) * 255 + 0.5).astype(np.uint8)


def ensure_code(home):
    code = os.path.join(home, f"ddcolor-{DDCOLOR_COMMIT[:12]}")
    if not os.path.isdir(os.path.join(code, "ddcolor")):
        tmp = code + ".tmp"
        subprocess.run(["rm", "-rf", tmp], check=False)
        subprocess.run(["git", "clone", "-q", DDCOLOR_REPO, tmp], check=True, timeout=300)
        subprocess.run(["git", "-C", tmp, "checkout", "-q", DDCOLOR_COMMIT], check=True, timeout=60)
        os.replace(tmp, code)
    return code


def sha256_of(path):
    import hashlib
    h = hashlib.sha256()
    with open(path, "rb") as f:
        for chunk in iter(lambda: f.read(1 << 20), b""):
            h.update(chunk)
    return h.hexdigest()


def load_model(home):
    """The pinned code and the pinned weights; the weights file is checked by its SHA-256 and read as plain tensors only."""
    code = ensure_code(home)
    sys.path.insert(0, code)
    import torch
    from huggingface_hub import hf_hub_download
    from ddcolor import DDColor, ColorizationPipeline

    torch.set_num_threads(os.cpu_count() or 4)
    config = json.load(open(hf_hub_download(MODEL, "config.json", revision=MODEL_REVISION)))
    weights = hf_hub_download(MODEL, WEIGHTS, revision=MODEL_REVISION)
    if sha256_of(weights) != WEIGHTS_SHA256:
        raise RuntimeError("the DDColor weights file does not match its pinned SHA-256")
    model = DDColor(**config)
    state = torch.load(weights, map_location="cpu", weights_only=True)
    if isinstance(state, dict) and "params" in state:
        state = state["params"]
    missing, unexpected = model.load_state_dict(state, strict=False)
    if len(missing) > 5:
        raise RuntimeError(f"the DDColor weights do not fit the model ({len(missing)} missing)")
    model.eval()
    return ColorizationPipeline(model, input_size=INPUT_SIZE, device=torch.device("cpu"))


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--jobs")
    ap.add_argument("--out")
    ap.add_argument("--grey")
    ap.add_argument("--pink", help="print a coloured picture's pink share; with --out, write the calmed picture there")
    ap.add_argument("--home", default=os.path.expanduser("~/.cache/zupona/colourise"))
    ap.add_argument("--budget", type=float, default=1200.0, help="seconds for all pictures")
    args = ap.parse_args()

    if args.grey:
        img = cv2.imread(args.grey, cv2.IMREAD_COLOR)
        s, p = greyness(img)
        print(json.dumps({"spread": round(s, 2), "page": round(p, 2), "grey": s < GREY_SPREAD and print_tint(img)}))
        return

    if args.pink:
        img = cv2.imread(args.pink, cv2.IMREAD_COLOR)
        share = pink_share(img)
        if args.out:
            cv2.imwrite(args.out, calm_pink(img) if share > PINK_SHARE else img, [cv2.IMWRITE_JPEG_QUALITY, 93])
        print(json.dumps({"pink": round(share, 3), "calmed": share > PINK_SHARE}))
        return

    jobs = json.load(open(args.jobs))
    os.makedirs(args.home, exist_ok=True)
    t0 = time.time()
    results, pipe, load_error = [], None, None
    for j in jobs:
        r = {"src": j["src"], "dst": j["dst"], "grey": False, "coloured": False, "why": "", "seconds": 0.0}
        results.append(r)
        # One bad file (cv2 raises on a huge one) must not stop the colouring of all the others.
        try:
            img = cv2.imread(j["src"], cv2.IMREAD_COLOR)
            if img is None or min(img.shape[:2]) < 16:
                r["why"] = "unreadable"
                continue
            spread, page = greyness(img)
            r["spread"] = round(spread, 2)
            if spread >= GREY_SPREAD or not print_tint(img):
                r["why"] = "already in colour"
                continue
        except Exception as e:  # noqa: BLE001
            r["why"] = f"unreadable: {e}"[:200]
            continue
        r["grey"] = True
        if page > PAGE_SHARE:
            r["why"] = "a page of paper, not a photograph"
            continue
        if time.time() - t0 > args.budget:
            r["why"] = "time budget used"
            continue
        if pipe is None and load_error is None:
            try:
                tl = time.time()
                pipe = load_model(args.home)
                print(f"colourise: model {MODEL} loaded in {time.time() - tl:.0f}s", file=sys.stderr)
            except Exception as e:  # noqa: BLE001
                load_error = f"model not loaded: {e}"[:200]
        if pipe is None:
            r["why"] = load_error
            continue
        ts = time.time()
        try:
            out = pipe.process(img)
            pink = pink_share(out)
            if pink > PINK_SHARE:
                out = calm_pink(out)
                r["pink"] = round(pink, 2)
            os.makedirs(os.path.dirname(os.path.abspath(j["dst"])), exist_ok=True)
            tmp = j["dst"] + ".tmp.jpg"
            cv2.imwrite(tmp, out, [cv2.IMWRITE_JPEG_QUALITY, 93])
            os.replace(tmp, j["dst"])
            r["coloured"] = True
        except Exception as e:  # noqa: BLE001
            r["why"] = f"failed: {e}"[:200]
        r["seconds"] = round(time.time() - ts, 2)

    summary = {"model": MODEL, "code": DDCOLOR_COMMIT, "seconds": round(time.time() - t0, 1),
               "pictures": len(results), "grey": sum(r["grey"] for r in results),
               "coloured": sum(r["coloured"] for r in results), "results": results}
    with open(args.out, "w") as f:
        json.dump(summary, f)


if __name__ == "__main__":
    main()
