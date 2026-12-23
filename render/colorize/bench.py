#!/usr/bin/env python3
"""Colorize bench (runs on a GitHub runner; changes nothing in the platform).

1. Downloads the Teton topic-pack pictures and measures how grey each one is
   (Lab chroma, sepia counted as grey because its hue barely changes).
2. Colorizes the greyest ones with the official DDColor models (ICCV 2023,
   Apache-2.0, weights from the authors' Hugging Face pages) on CPU.
3. Exports the chosen model to ONNX and checks onnxruntime gives the same
   colours, and how long one picture takes, so render runners can colour
   without torch.
4. Writes side-by-sides (grey | each model) and prints a few as base64 jpg.

Usage: python bench.py DDCOLOR_DIR PACK_JSON OUT_DIR
"""
import base64, io, json, os, sys, time, urllib.request

import cv2
import numpy as np


def fetch(url, timeout=40):
    req = urllib.request.Request(url, headers={"User-Agent": "zupona-colorize-bench"})
    with urllib.request.urlopen(req, timeout=timeout) as r:
        return r.read()


def greyness(bgr):
    """(chroma, spread): mean Lab chroma and how much the colour varies around its mean.
    Black-and-white and sepia photos have a small spread."""
    small = cv2.resize(bgr, (256, int(256 * bgr.shape[0] / bgr.shape[1])))
    lab = cv2.cvtColor(small.astype(np.float32) / 255.0, cv2.COLOR_BGR2Lab)
    a, b = lab[:, :, 1], lab[:, :, 2]
    chroma = float(np.mean(np.hypot(a, b)))
    spread = float(np.mean(np.hypot(a - a.mean(), b - b.mean())))
    return chroma, spread


def colourfulness(bgr):
    """Hasler-Suesstrunk colourfulness (0 = grey, ~30 = moderately colourful, 60+ = vivid)."""
    B, G, R = [c.astype(np.float64) for c in cv2.split(bgr)]
    rg, yb = np.abs(R - G), np.abs(0.5 * (R + G) - B)
    return float(np.hypot(rg.std(), yb.std()) + 0.3 * np.hypot(rg.mean(), yb.mean()))


def main():
    ddc_dir, pack_json, out = sys.argv[1], sys.argv[2], sys.argv[3]
    os.makedirs(out, exist_ok=True)
    sys.path.insert(0, ddc_dir)
    import torch
    from huggingface_hub import PyTorchModelHubMixin
    from ddcolor import DDColor, ColorizationPipeline

    torch.set_num_threads(os.cpu_count() or 4)

    class DDColorHF(DDColor, PyTorchModelHubMixin):
        def __init__(self, config=None, **kwargs):
            if isinstance(config, dict):
                kwargs = {**config, **kwargs}
            super().__init__(**kwargs)

    pics = json.load(open(pack_json))["pictures"]
    rows = []
    for p in pics:
        try:
            buf = np.frombuffer(fetch(p["url"]), np.uint8)
            img = cv2.imdecode(buf, cv2.IMREAD_COLOR)
            if img is None:
                continue
            c, s = greyness(img)
            rows.append({"id": p["id"], "title": p.get("title", "")[:50], "w": img.shape[1], "h": img.shape[0],
                         "chroma": round(c, 2), "spread": round(s, 2), "img": img})
        except Exception as e:  # noqa: BLE001
            print("fetch failed", p.get("id"), e)
    rows.sort(key=lambda r: r["spread"])
    print(f"\n== greyness of {len(rows)} Teton pack pictures (spread = colour variation; grey/sepia is small)")
    for r in rows:
        print(f"  spread {r['spread']:6.2f}  chroma {r['chroma']:6.2f}  {r['w']}x{r['h']}  {r['id']}  {r['title']}")

    grey = [r for r in rows if r["spread"] < 4.0][:8]
    print(f"\n{len(grey)} picked as black-and-white (spread < 4)")
    if not grey:
        return

    models = {}
    for name in ("ddcolor_paper_tiny", "ddcolor_modelscope", "ddcolor_artistic"):
        t = time.time()
        try:
            m = DDColorHF.from_pretrained(f"piddnad/{name}")
            m.eval()
            models[name] = ColorizationPipeline(m, input_size=512, device=torch.device("cpu"))
            n = sum(x.numel() for x in m.parameters())
            print(f"loaded {name}: {n/1e6:.1f} M params in {time.time()-t:.1f}s")
        except Exception as e:  # noqa: BLE001
            print(f"load {name} failed: {e}")

    results = {}
    for r in grey:
        tiles = [cv2.resize(r["img"], (480, int(480 * r["h"] / r["w"])))]
        line = f"{r['id']} ({r['w']}x{r['h']}) in cf {colourfulness(r['img']):.1f}"
        for name, pipe in models.items():
            t = time.time()
            outimg = pipe.process(r["img"])
            dt = time.time() - t
            cf = colourfulness(outimg)
            results.setdefault(name, []).append((dt, cf))
            line += f" | {name} {dt:.1f}s cf {cf:.1f}"
            cv2.imwrite(os.path.join(out, f"{r['id']}-{name}.jpg"), outimg, [cv2.IMWRITE_JPEG_QUALITY, 90])
            tiles.append(cv2.resize(outimg, (480, int(480 * r["h"] / r["w"]))))
        print(line)
        side = cv2.hconcat(tiles)
        cv2.imwrite(os.path.join(out, f"{r['id']}-side.jpg"), side, [cv2.IMWRITE_JPEG_QUALITY, 82])
    print("\n== per model: mean seconds per picture (CPU), mean colourfulness")
    for name, v in results.items():
        print(f"  {name}: {np.mean([x[0] for x in v]):.2f}s  cf {np.mean([x[1] for x in v]):.1f}")

    # ONNX export of each loaded model, and onnxruntime check on the first grey picture
    import onnxruntime as ort
    for name, pipe in models.items():
        path = os.path.join(out, f"{name}.onnx")
        try:
            t = time.time()
            x = torch.rand(1, 3, 512, 512)
            kw = dict(opset_version=17, input_names=["input"], output_names=["output"])
            try:
                torch.onnx.export(pipe.model, x, path, dynamo=False, **kw)
            except TypeError:
                torch.onnx.export(pipe.model, x, path, **kw)
            size = os.path.getsize(path) / 1e6
            sess = ort.InferenceSession(path, providers=["CPUExecutionProvider"])
            img = grey[0]["img"]
            im = cv2.resize((img / 255.0).astype(np.float32), (512, 512))
            l = cv2.cvtColor(im, cv2.COLOR_BGR2Lab)[:, :, :1]
            g = cv2.cvtColor(np.concatenate([l, np.zeros_like(l), np.zeros_like(l)], -1), cv2.COLOR_LAB2RGB)
            inp = g.transpose(2, 0, 1)[None].astype(np.float32)
            t2 = time.time()
            ab = sess.run(None, {"input": inp})[0]
            dt = time.time() - t2
            with torch.inference_mode():
                ref = pipe.model(torch.from_numpy(inp)).numpy()
            print(f"onnx {name}: {size:.0f} MB, export {t2-t:.0f}s, run {dt:.2f}s, max ab diff vs torch {np.abs(ab-ref).max():.4f}")
        except Exception as e:  # noqa: BLE001
            print(f"onnx {name} failed: {e}")
        finally:
            if os.path.exists(path) and os.path.getsize(path) > 50e6:
                os.remove(path)  # too big to keep as an artifact

    print("\n== side-by-sides (grey | " + " | ".join(models) + ")")
    for r in grey[:5]:
        p = os.path.join(out, f"{r['id']}-side.jpg")
        img = cv2.imread(p)
        small = cv2.resize(img, (img.shape[1] // 2, img.shape[0] // 2))
        ok, enc = cv2.imencode(".jpg", small, [cv2.IMWRITE_JPEG_QUALITY, 75])
        print(f"SIDE {r['id']} " + base64.b64encode(enc.tobytes()).decode())


if __name__ == "__main__":
    main()
