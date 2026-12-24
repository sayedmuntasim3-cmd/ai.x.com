"""The words burned into pictures, by a free local reader (RapidOCR, ONNX on the CPU, no key).

  python read-text.py <request.json> <answer.json>
      request: {"files": [path]}   answer: {path: [{"text", "x", "y", "score"}]}, x and y the middle of the text, 0..1
"""
import json
import sys


def main(req_path, out_path):
    import numpy as np
    from PIL import Image
    from rapidocr_onnxruntime import RapidOCR

    reader = RapidOCR()
    out = {}
    for path in json.load(open(req_path))["files"]:
        image = Image.open(path).convert("RGB")
        width, height = image.size
        found, _ = reader(np.array(image))
        out[path] = [{"text": text, "score": float(score), "x": float(sum(p[0] for p in box)) / 4 / width, "y": float(sum(p[1] for p in box)) / 4 / height}
                     for box, text, score in (found or [])]
    json.dump(out, open(out_path, "w"))


if __name__ == "__main__":
    main(sys.argv[1], sys.argv[2])
