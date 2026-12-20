"""Stage 3: the platform's own picture upscaler (no outside AI, no key, CPU only).

Model: Real-ESRGAN "realesr-general-x4v3" (SRVGGNetCompact, 1.2 M weights, BSD-3-Clause, xinntao/Real-ESRGAN).
The weights file is read WITHOUT torch (a .pth is a zip of raw tensors and a pickle) and the network is written as an
ONNX graph with the `onnx` package, then run with onnxruntime, which the render parts already have for the depth
camera. So a render runner needs only: numpy, pillow, onnx, onnxruntime.

What it does to one picture (sharpen_to): the picture is first shrunk to the detail it really holds (a soft scan of
1920 px that holds 900 px of detail is treated as 900 px), then enlarged x4 by the network, then shrunk (lanczos) to
the size the frame needs. A picture that already holds the detail the frame needs is returned untouched.

usage:
  python3 upscale.py build  WEIGHTS.pth OUT.onnx
  python3 upscale.py run    MODEL.onnx IN OUT NEED_W NEED_H      (prints one JSON line)
  python3 upscale.py eff    IN                                   (prints the detail the picture holds, in px across 1920)
"""
import io, json, os, pickle, sys, time, zipfile

import numpy as np
from PIL import Image

Image.MAX_IMAGE_PIXELS = None
SCALE = 4
FEAT = 64
CONVS = 32
TILE = 192          # input tile (px); the network's receptive field is ~35 px, so PAD of 16 hides the seams
PAD = 16
SOFT_EFF = 1200      # px of real detail across 1920 under which a still is upscaled
MAX_INPUT = 900_000  # px fed to the network at most (~10-20 s on a 4-core runner)
W, H = 1920, 1080
STEPS = (1.0, 0.9, 0.8, 0.75, 0.7, 0.65, 0.6, 0.55, 0.5, 0.45, 0.4, 0.35, 0.3, 0.25, 0.2)
TAU = 0.9


# ---------- read a torch .pth without torch ----------

class _Storage:
    def __init__(self, dtype):
        self.dtype = dtype


_DT = {"FloatStorage": np.float32, "HalfStorage": np.float16, "DoubleStorage": np.float64, "LongStorage": np.int64, "IntStorage": np.int32}


def read_pth(path):
    """The state dict of a torch zip checkpoint as numpy arrays (float32)."""
    zf = zipfile.ZipFile(path)
    names = zf.namelist()
    root = names[0].split("/")[0]
    pkl = next(n for n in names if n.endswith("data.pkl"))

    def rebuild(storage, offset, size, stride, *_):
        arr, = storage
        n = int(np.prod(size)) if size else 1
        flat = arr[offset:offset + max(n, 1) if size else offset + 1]
        if not size:
            return flat.reshape(())
        return np.lib.stride_tricks.as_strided(flat, shape=tuple(size), strides=tuple(s * arr.itemsize for s in stride)).copy()

    class U(pickle.Unpickler):
        def find_class(self, mod, name):
            if mod == "torch._utils" and name == "_rebuild_tensor_v2":
                return rebuild
            if mod == "torch" and name in _DT:
                return _Storage(_DT[name])
            if mod == "collections" and name == "OrderedDict":
                import collections
                return collections.OrderedDict
            if mod == "torch._utils" and name == "_rebuild_parameter":
                return lambda data, *a: data
            raise pickle.UnpicklingError(f"refused {mod}.{name}")

        def persistent_load(self, pid):
            _, typ, key, _loc, _n = pid
            if not isinstance(typ, _Storage):
                raise pickle.UnpicklingError(f"unknown storage {typ!r}")
            dtype = typ.dtype
            raw = zf.read(f"{root}/data/{key}")
            return (np.frombuffer(raw, dtype=dtype),)

    obj = U(io.BytesIO(zf.read(pkl))).load()
    sd = obj.get("params_ema") or obj.get("params") or obj
    return {k: np.asarray(v, dtype=np.float32) for k, v in sd.items()}


# ---------- the network as an ONNX graph ----------

def build_onnx(weights, out):
    import onnx
    from onnx import TensorProto, helper, numpy_helper
    sd = read_pth(weights)
    nodes, inits = [], []
    x = "input"

    def conv(i, src):
        w, b = f"body.{i}.weight", f"body.{i}.bias"
        inits.append(numpy_helper.from_array(sd[w], w))
        inits.append(numpy_helper.from_array(sd[b], b))
        o = f"c{i}"
        nodes.append(helper.make_node("Conv", [src, w, b], [o], pads=[1, 1, 1, 1], kernel_shape=[3, 3]))
        return o

    def prelu(i, src):
        w = f"body.{i}.weight"
        inits.append(numpy_helper.from_array(sd[w].reshape(-1, 1, 1), w))
        o = f"p{i}"
        nodes.append(helper.make_node("PRelu", [src, w], [o]))
        return o

    idx = 0
    h = conv(idx, x); idx += 1
    h = prelu(idx, h); idx += 1
    for _ in range(CONVS):
        h = conv(idx, h); idx += 1
        h = prelu(idx, h); idx += 1
    h = conv(idx, h)
    nodes.append(helper.make_node("DepthToSpace", [h], ["shuf"], blocksize=SCALE, mode="CRD"))
    nodes.append(helper.make_node("Resize", ["input", "", "scales"], ["base"], mode="nearest"))
    inits.append(numpy_helper.from_array(np.array([1, 1, SCALE, SCALE], dtype=np.float32), "scales"))
    nodes.append(helper.make_node("Add", ["shuf", "base"], ["output"]))
    g = helper.make_graph(nodes, "realesr_general_x4v3",
                          [helper.make_tensor_value_info("input", TensorProto.FLOAT, [1, 3, None, None])],
                          [helper.make_tensor_value_info("output", TensorProto.FLOAT, [1, 3, None, None])], inits)
    m = helper.make_model(g, opset_imports=[helper.make_opsetid("", 13)])
    m.ir_version = 8
    onnx.checker.check_model(m)
    onnx.save(m, out)
    return out


# ---------- detail measure (same as render/asset-rank/sharp_audit.py) ----------

def _energy(g):
    gx = g[1:-1, 2:] - g[1:-1, :-2]
    gy = g[2:, 1:-1] - g[:-2, 1:-1]
    return float((gx * gx + gy * gy).mean())


def cover(img, w=W, h=H):
    sw, sh = img.size
    s = max(w / sw, h / sh)
    nw, nh = max(w, round(sw * s)), max(h, round(sh * s))
    r = img.resize((nw, nh), Image.LANCZOS) if (nw, nh) != img.size else img
    l, t = (nw - w) // 2, (nh - h) // 2
    return r.crop((l, t, l + w, t + h)), s


def eff_of(img):
    """The detail the picture shows across a 1920 frame (px), or None for a flat picture."""
    frame, _ = cover(img.convert("L"))
    g = np.asarray(frame, dtype=np.float32)
    e0 = _energy(g)
    if e0 < 1.0:
        return None
    best = 1.0
    for f in STEPS[1:]:
        back = frame.resize((max(16, round(W * f)), max(16, round(H * f))), Image.LANCZOS).resize((W, H), Image.LANCZOS)
        if _energy(np.asarray(back, dtype=np.float32)) / e0 >= TAU:
            best = f
        else:
            break
    return round(W * best)


# ---------- run ----------

def _session(model):
    import onnxruntime as ort
    so = ort.SessionOptions()
    so.intra_op_num_threads = max(1, (os.cpu_count() or 2))
    return ort.InferenceSession(model, so, providers=["CPUExecutionProvider"])


def sr_x4(sess, img):
    """x4 of an RGB picture, tile by tile."""
    a = np.asarray(img.convert("RGB"), dtype=np.float32) / 255.0
    hh, ww, _ = a.shape
    out = np.zeros((hh * SCALE, ww * SCALE, 3), dtype=np.float32)
    for y in range(0, hh, TILE):
        for x in range(0, ww, TILE):
            y0, x0 = max(0, y - PAD), max(0, x - PAD)
            y1, x1 = min(hh, y + TILE + PAD), min(ww, x + TILE + PAD)
            t = a[y0:y1, x0:x1].transpose(2, 0, 1)[None]
            r = sess.run(["output"], {"input": t})[0][0].transpose(1, 2, 0)
            ty, tx = (y - y0) * SCALE, (x - x0) * SCALE
            th, tw = min(TILE, hh - y) * SCALE, min(TILE, ww - x) * SCALE
            out[y * SCALE:y * SCALE + th, x * SCALE:x * SCALE + tw] = r[ty:ty + th, tx:tx + tw]
    return Image.fromarray((np.clip(out, 0, 1) * 255 + 0.5).astype(np.uint8))


def sharpen_to(model, src, dst, need_w, need_h):
    """Make dst big and sharp enough to cover need_w x need_h. Returns a report (never raises on a picture it skips)."""
    t0 = time.time()
    img = Image.open(src)
    img.load()
    w, h = img.size
    enlarge = max(need_w / w, need_h / h)
    eff = eff_of(img)
    # The detail the picture really holds, as its own width: a soft 1920 scan that shows 900 px of detail across the
    # 1920 frame is a 900 px picture. (eff is read on the 1920 frame, where the picture is enlarged by s0.)
    s0 = max(W / w, H / h)
    held_w = w if eff is None else min(w, round(w * eff * s0 / W))
    rep = {"w": w, "h": h, "enlarge": round(enlarge, 3), "eff": eff, "held": held_w, "done": False}
    # Only a picture a viewer sees as soft on a 1080p screen is worth the time: under SOFT_EFF px of real detail across
    # the 1920 frame. A 1344 px picture gains ~100 px for ~40 s (Teton run 50648141946, part 1); a 864 px one gains ~400.
    if eff is None or eff >= SOFT_EFF:
        rep["why"] = "sharp enough"
        return rep
    base = img.convert("RGB")
    if held_w < w * 0.9:
        base = base.resize((held_w, max(1, round(h * held_w / w))), Image.LANCZOS)
    # Time guard: the network costs ~2.4 MFLOP a pixel; a picture this big already holds most of what the frame needs.
    if base.size[0] * base.size[1] > MAX_INPUT:
        f = (MAX_INPUT / (base.size[0] * base.size[1])) ** 0.5
        base = base.resize((round(base.size[0] * f), round(base.size[1] * f)), Image.LANCZOS)
    sess = _session(model)
    up = sr_x4(sess, base)
    s = max(need_w / up.size[0], need_h / up.size[1])
    if s < 1:  # keep the picture's own shape; only as big as the frame needs (plus a little for the move)
        up = up.resize((max(need_w, round(up.size[0] * s)), max(need_h, round(up.size[1] * s))), Image.LANCZOS)
    up.save(dst, quality=95) if dst.lower().endswith((".jpg", ".jpeg")) else up.save(dst)
    rep.update({"done": True, "fed": list(base.size), "out": list(up.size), "eff_after": eff_of(up), "seconds": round(time.time() - t0, 1)})
    return rep


def main(argv):
    if len(argv) >= 3 and argv[0] == "build":
        print(build_onnx(argv[1], argv[2]))
    elif len(argv) >= 5 and argv[0] == "run":
        print(json.dumps(sharpen_to(argv[1], argv[2], argv[3], int(argv[4]), int(argv[5]))))
    elif len(argv) >= 2 and argv[0] == "eff":
        print(json.dumps({"eff": eff_of(Image.open(argv[1]))}))
    else:
        print(__doc__)
        return 2
    return 0


if __name__ == "__main__":
    sys.exit(main(sys.argv[1:]))
