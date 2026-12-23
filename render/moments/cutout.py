"""The outline of the one thing a picture is about, so a thumbnail can light it and quiet the rest (render/moments.mjs).

Model: IS-Net general use (DIS, Apache-2.0) with onnxruntime on the CPU, no key. A picture with no single thing in it (a
landscape) gets a vague or an empty outline: `sure` says how clear it is, and the thumbnail then lights by heat instead.

usage: python3 cutout.py MODEL.onnx PICTURE OUT.png [PICTURE OUT.png ...]   (prints one JSON line last)
  answer: [{"file", "share": of the picture 0-1, "sure": 0-1}]
"""
import json
import sys

import numpy as np
from PIL import Image

Image.MAX_IMAGE_PIXELS = 200_000_000


def main():
    import onnxruntime as ort
    o = ort.SessionOptions()
    o.intra_op_num_threads = 4
    net = ort.InferenceSession(sys.argv[1], o, providers=["CPUExecutionProvider"])
    name = net.get_inputs()[0].name
    out = []
    for pic, dst in zip(sys.argv[2::2], sys.argv[3::2]):
        im = Image.open(pic).convert("RGB")
        x = np.asarray(im.resize((1024, 1024), Image.BILINEAR)).astype(np.float32) / 255 - 0.5
        m = np.clip(net.run(None, {name: x.transpose(2, 0, 1)[None]})[0][0, 0], 0, 1)
        on = m > 0.5
        share = float(on.mean())
        # Clear: what is in is fully in, and little lies between in and out.
        sure = float(m[on].mean() * on.sum() / max(1.0, (m > 0.12).sum())) if on.any() else 0.0
        w = min(1280, im.width)
        Image.fromarray((m * 255).astype("uint8")).resize((w, max(1, round(w * im.height / im.width))), Image.BILINEAR).save(dst)
        out.append({"file": dst, "share": round(share, 3), "sure": round(sure, 3)})
    print(json.dumps(out))


if __name__ == "__main__":
    main()
