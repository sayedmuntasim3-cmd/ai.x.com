#!/usr/bin/env python3
"""
Local eyes: a small open vision-language model (SmolVLM) that runs on the runner's own CPU.

No key, no quota, no network after the model is cached. For every item it fetches the picture and answers TWO
tiny questions (2 and 8 tokens), so the decision (render/asset-rank/eyes.mjs) can be made in code:

  yn     "Yes." / "No.": does it show the subject the narration is about?
  kind   "burning oil rig": what the main thing in the picture is, in at most four words

Usage: python local-eyes.py --req req.json --out out.json
  req.json: { "model": "HuggingFaceTB/SmolVLM-500M-Instruct", "batch": 4, "size": 384,
              "items": [ { "id": "...", "url": "https://... | path", "subject": "Deepwater Horizon burning" } ] }
  out.json: { "model": ..., "seconds": ..., "perImage": ..., "items": [ { "id", "yn", "kind", "ok": true|false, "error"? } ] }
"""
import io
import json
import os
import sys
import time
import urllib.request
from concurrent.futures import ThreadPoolExecutor

UA = "Mozilla/5.0 (compatible; ZuponaFilm/1.0; +https://github.com/sayedmuntasim3-cmd/ai.x.com)"


def load_image(url, size):
    from PIL import Image
    if os.path.exists(url):
        raw = open(url, "rb").read()
    else:
        req = urllib.request.Request(url, headers={"User-Agent": UA})
        with urllib.request.urlopen(req, timeout=40) as r:
            raw = r.read(12 * 1024 * 1024)
    img = Image.open(io.BytesIO(raw))
    img.load()
    img = img.convert("RGB")
    img.thumbnail((size, size))
    return img


def match_prompt(subject):
    subject = " ".join(str(subject or "").split())[:240]
    return f"Does this image show: {subject}? Answer with one word, Yes or No."


KIND_PROMPT = "What is the main thing in this picture? Answer in at most four words (for example: burning oil rig, american flag, sunset over sea, portrait of a politician, book page, company logo, text slide, city street)."


def run(req_path, out_path):
    import torch
    from transformers import AutoModelForVision2Seq, AutoProcessor
    spec = json.load(open(req_path))
    name = spec.get("model") or "HuggingFaceTB/SmolVLM-500M-Instruct"
    size = int(spec.get("size") or 384)
    batch = max(1, int(spec.get("batch") or 4))
    items = spec.get("items") or []
    t0 = time.time()
    torch.set_num_threads(max(1, int(os.environ.get("ZUPONA_EYES_THREADS") or os.cpu_count() or 2)))
    processor = AutoProcessor.from_pretrained(name, size={"longest_edge": size})
    processor.tokenizer.padding_side = "left"
    model = AutoModelForVision2Seq.from_pretrained(name, torch_dtype=torch.float32).eval()
    t_load = time.time() - t0

    # Fetch every picture in parallel (the model is the slow part, not the network).
    def get(item):
        try:
            return load_image(item["url"], size)
        except Exception as e:  # a picture that cannot be fetched is "unknown", never a guess
            return str(e)[:160]
    with ThreadPoolExecutor(max_workers=16) as pool:
        images = list(pool.map(get, items))

    out = [{"id": it["id"], "yn": "", "kind": "", "ok": False} for it in items]
    good = [i for i, im in enumerate(images) if not isinstance(im, str)]
    for i, im in enumerate(images):
        if isinstance(im, str):
            out[i]["error"] = im

    def ask(idx, make_prompt, max_new):
        texts, imgs = [], []
        for i in idx:
            msg = [{"role": "user", "content": [{"type": "image"}, {"type": "text", "text": make_prompt(items[i])}]}]
            texts.append(processor.apply_chat_template(msg, add_generation_prompt=True))
            imgs.append([images[i]])
        inputs = processor(text=texts, images=imgs, return_tensors="pt", padding=True)
        with torch.inference_mode():
            gen = model.generate(**inputs, max_new_tokens=max_new, do_sample=False)
        dec = processor.batch_decode(gen[:, inputs["input_ids"].shape[1]:], skip_special_tokens=True)
        return [d.strip() for d in dec]

    for start in range(0, len(good), batch):
        idx = good[start:start + batch]
        try:
            yns = ask(idx, lambda it: match_prompt(it.get("subject")), 2)
            kinds = ask(idx, lambda it: KIND_PROMPT, 8)
            for k, i in enumerate(idx):
                out[i].update({"yn": yns[k], "kind": kinds[k], "ok": True})
        except Exception:
            for i in idx:  # one by one, so a single bad picture cannot sink its neighbours
                try:
                    out[i].update({"yn": ask([i], lambda it: match_prompt(it.get("subject")), 2)[0], "kind": ask([i], lambda it: KIND_PROMPT, 8)[0], "ok": True})
                except Exception as e2:
                    out[i]["error"] = str(e2)[:160]
        print(f"local-eyes: {min(start + batch, len(good))}/{len(good)} looked at ({time.time() - t0:.0f}s)", file=sys.stderr, flush=True)

    total = time.time() - t0
    json.dump({"model": name, "loadSeconds": round(t_load, 1), "seconds": round(total, 1), "perImage": round((total - t_load) / max(1, len(good)), 2), "items": out}, open(out_path, "w"))


if __name__ == "__main__":
    a = sys.argv[1:]
    req = a[a.index("--req") + 1]
    outp = a[a.index("--out") + 1]
    run(req, outp)
