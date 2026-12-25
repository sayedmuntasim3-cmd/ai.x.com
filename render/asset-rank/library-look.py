#!/usr/bin/env python3
"""
Library look: measured numbers and OCR (and, if a model is named, a SmolVLM caption; CPU, no key) for every file of the owner's Drive library once and say in plain words
what it shows, so the catalog (scripts/library-catalog.mjs) can list, sort and match each file by what is really in it.

For each item it reads one to three local frames (a still: its thumbnail; a clip: frames at 15%, 50% and 85%) and writes:
  caption   one plain sentence on what the picture shows (the middle frame for a clip)
  text      written text found by OCR (RapidOCR, local): {"boxes", "area" share of the picture, "corner" true when text sits in a
            corner like a watermark or credit line, "words" up to 60 characters}
  sharp     Laplacian variance of the grey picture at 512 px wide (higher = sharper)
  bright, contrast, colour   mean, spread and colourfulness (Hasler-Suesstrunk) at 512 px
  motion    clips only: mean absolute change between the frames, 0-255 (0 = a still picture)

Usage: python library-look.py --req req.json --out out.json
  req.json: { "model": "HuggingFaceTB/SmolVLM-500M-Instruct", "batch": 4, "size": 384, "deadline": <epoch s>,
              "items": [ { "id": "...", "frames": ["path", ...] } ] }
out.json is written after every batch, so a stopped shard keeps what it saw.
"""
import json
import os
import re
import sys
import time

CAPTION_PROMPT = "Describe what this picture shows in one short plain sentence."


# A credit or a mark, not text that belongs to the scene: a library's or agency's name, a copyright, a web address, an AI maker's tag.
MARK_WORDS = re.compile(r"wikimedia|wikipedia|commons|getty|shutterstock|alamy|istock|dreamstime|depositphotos|adobe ?stock|pexels|pixabay|unsplash|flickr|"
                        r"©|\(c\)|copyright|www\.|\.com\b|\.org\b|\.net\b|photo ?by|credit|courtesy|imagined with|meta ?ai|made with ai|"
                        r"reuters|associated press|afp\b|watermark|cc[- ]by|licen[cs]e", re.I)


def ocr_text(engine, img):
    import numpy as np
    if engine is None:
        return None
    small = img.copy()
    small.thumbnail((768, 768))
    res, _ = engine(np.asarray(small)[:, :, ::-1])
    w, h = small.size
    boxes, area, edge, words = 0, 0.0, False, []
    for box, word, conf in res or []:
        if float(conf) < 0.6 or len(str(word).strip()) < 2:
            continue
        xs, ys = [p[0] for p in box], [p[1] for p in box]
        x0, x1, y0, y1 = min(xs) / w, max(xs) / w, min(ys) / h, max(ys) / h
        boxes += 1
        area += (x1 - x0) * (y1 - y0)
        # A mark hugs the frame: wholly inside its outer 8 %, and small (scene signs sit inside the picture).
        if (y1 - y0) < 0.06 and (x0 < 0.08 or x1 > 0.92 or y0 < 0.08 or y1 > 0.92) and ((y1 < 0.1 or y0 > 0.9) or (x1 < 0.1 or x0 > 0.9) or (x1 - x0) < 0.35):
            edge = True
        words.append(str(word))
    said = " ".join(words)
    mark = bool(MARK_WORDS.search(said)) or (edge and boxes <= 2)
    return {"boxes": boxes, "area": round(area, 4), "edge": edge, "mark": mark, "words": said[:80]}


def stats(img):
    import numpy as np
    small = img.copy()
    small.thumbnail((512, 512))
    a = np.asarray(small, dtype=np.float32)
    grey = a @ np.array([0.299, 0.587, 0.114], dtype=np.float32)
    lap = grey[1:-1, 1:-1] * -4 + grey[:-2, 1:-1] + grey[2:, 1:-1] + grey[1:-1, :-2] + grey[1:-1, 2:]
    rg = a[..., 0] - a[..., 1]
    yb = 0.5 * (a[..., 0] + a[..., 1]) - a[..., 2]
    colour = float(np.hypot(rg.std(), yb.std()) + 0.3 * np.hypot(rg.mean(), yb.mean()))
    return {"sharp": round(float(lap.var()), 1), "bright": round(float(grey.mean()), 1), "contrast": round(float(grey.std()), 1), "colour": round(colour, 1)}


def motion(frames):
    import numpy as np
    if len(frames) < 2:
        return None
    arr = []
    for f in frames:
        g = f.convert("L").resize((160, 90))
        arr.append(np.asarray(g, dtype=np.float32))
    return round(float(np.mean([np.abs(arr[i + 1] - arr[i]).mean() for i in range(len(arr) - 1)])), 2)


def run(req_path, out_path):
    from PIL import Image
    spec = json.load(open(req_path))
    # "none": only the measured numbers and OCR here; the description comes from our own eyes (scripts/library-catalog.mjs look).
    name = spec.get("model") or "none"
    size = int(spec.get("size") or 384)
    batch = max(1, int(spec.get("batch") or 4))
    deadline = float(spec.get("deadline") or 0)
    items = spec.get("items") or []
    t0 = time.time()
    if name != "none":
        import torch
        from transformers import AutoModelForVision2Seq, AutoProcessor
        torch.set_num_threads(max(1, os.cpu_count() or 2))
        processor = AutoProcessor.from_pretrained(name, size={"longest_edge": size})
        processor.tokenizer.padding_side = "left"
        model = AutoModelForVision2Seq.from_pretrained(name, torch_dtype=torch.float32).eval()
    try:
        from rapidocr_onnxruntime import RapidOCR
        ocr = RapidOCR()
    except Exception as e:  # without OCR the text field stays empty, never guessed
        print(f"library-look: no OCR ({e})", file=sys.stderr)
        ocr = None

    out, todo = {}, []
    if os.path.exists(out_path):  # a shard started again goes on from where it stopped
        out = {r["id"]: r for r in json.load(open(out_path)).get("items", [])}
    for it in items:
        if it["id"] in out and out[it["id"]].get("ok"):
            continue
        try:
            frames = [Image.open(p).convert("RGB") for p in it.get("frames") or []]
            if not frames:
                raise ValueError("no frame")
            row = {"id": it["id"], "ok": False, **stats(frames[len(frames) // 2])}
            try:
                row["text"] = ocr_text(ocr, frames[len(frames) // 2])
            except Exception as e:
                row["textError"] = str(e)[:80]
            m = motion(frames)
            if m is not None:
                row["motion"] = m
            out[it["id"]] = row
            mid = frames[len(frames) // 2]
            mid.thumbnail((size, size))
            if name != "none":
                todo.append((it["id"], mid))
            else:
                row["ok"] = True
        except Exception as e:  # a file that cannot be read is listed as unreadable, never guessed
            out[it["id"]] = {"id": it["id"], "ok": False, "error": str(e)[:160]}

    def save():
        tmp = out_path + ".tmp"
        json.dump({"model": name, "seconds": round(time.time() - t0, 1), "items": list(out.values())}, open(tmp, "w"))
        os.replace(tmp, out_path)

    def ask(imgs, prompt, max_new):
        texts = [processor.apply_chat_template([{"role": "user", "content": [{"type": "image"}, {"type": "text", "text": prompt}]}], add_generation_prompt=True) for _ in imgs]
        inputs = processor(text=texts, images=[[im] for im in imgs], return_tensors="pt", padding=True)
        with torch.inference_mode():
            gen = model.generate(**inputs, max_new_tokens=max_new, do_sample=False)
        return [d.strip() for d in processor.batch_decode(gen[:, inputs["input_ids"].shape[1]:], skip_special_tokens=True)]

    for start in range(0, len(todo), batch):
        if deadline and time.time() > deadline:
            print(f"library-look: deadline after {start}/{len(todo)}", file=sys.stderr, flush=True)
            break
        part = todo[start:start + batch]
        ids, imgs = [p[0] for p in part], [p[1] for p in part]
        try:
            caps, errs = ask(imgs, CAPTION_PROMPT, 40), [None] * len(imgs)
        except Exception:
            caps, errs = [], []
            for im in imgs:
                try:
                    caps.append(ask([im], CAPTION_PROMPT, 40)[0])
                    errs.append(None)
                except Exception as e:
                    caps.append(None)
                    errs.append(str(e)[:120])
        for k, i in enumerate(ids):
            if caps[k] is None:
                out[i]["error"] = errs[k]
            else:
                out[i].update({"caption": caps[k], "ok": True})
        save()
        if start % (batch * 25) == 0:
            print(f"library-look: {min(start + batch, len(todo))}/{len(todo)} ({time.time() - t0:.0f}s)", file=sys.stderr, flush=True)
    save()


if __name__ == "__main__":
    a = sys.argv[1:]
    run(a[a.index("--req") + 1], a[a.index("--out") + 1])
