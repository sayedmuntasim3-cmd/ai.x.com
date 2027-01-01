"""The eyes of the asset engine: OpenCLIP on the CPU, cached between runs.

  python rank.py score <request.json> <answer.json>
      request: {"texts": [str], "images": [{"id": str, "url": str}], "cache": dir,
                "fetch_workers", "fetch_budget_seconds", "embed_batch", "budget_seconds", "vectors"}
      answer:  {"model", "seconds", "timings": {"fetch", "embed"}, "images": {id: {"ok", "phash", "sharp"}}, "sim": {id: [cos per text]}}
               with "vectors": true in the request, also "vectors": {id: [floats]} and "textVectors": [[floats]]
  python rank.py sheet <sheet.json> <out.jpg>
      sheet: {"title": str, "cache": dir, "tiles": [{"url", "label", "mark"}]}  (a contact sheet for a person)
  python rank.py pending <request.json> <answer.json>
      request: {"urls": [str], "cache": dir}
      answer:  {"tag", "cached": [url], "pending": [url]}  (no model, no torch: a cache-hit check)

Only the seeing happens here; every rule (what is on topic, what is off, what is chosen) lives in
rerank.mjs, where it is tested. Thumbnails and their embeddings are cached under the cache folder
(keyed by the URL and the model), so a second run of the same film downloads and computes nothing.
"""
import hashlib
import io
import json
import math
import os
import re
import subprocess
import sys
import threading
import time
import urllib.error
import urllib.parse
import urllib.request
from concurrent.futures import ThreadPoolExecutor

# The same LAION model local/media/detect.py uses (one download in ~/.cache/huggingface serves both).
MODEL = "hf-hub:laion/CLIP-ViT-B-32-laion2B-s34B-b79K"
UA = "ZuponaStudio/1.0 (documentary asset ranking; https://github.com/sayedmuntasim3-cmd/ai.x.com)"
# Why a thumbnail could not be fetched, by URL (the HTTP code or the error's name): the log names it per host.
FETCH_ERRORS = {}


def key(url):
    return hashlib.sha1(url.encode("utf-8")).hexdigest()


DEADLINE = [None]
# Thumbnails have their own clock: a slow CDN must not eat the time the model needs to embed them.
FETCH_DEADLINE = [None]


def cached_embed(cache, url, tag):
    """The cached embedding and its picture facts for a URL, or None. Checked before any download."""
    path = os.path.join(cache, "emb", key(url) + "-" + tag + ".npy")
    meta = path[:-4] + ".json"
    if os.path.exists(path) and os.path.exists(meta):
        try:
            return path, meta
        except Exception:
            return None
    return None


def pending_urls(urls, cache, tag=None):
    """The URLs whose embedding is not cached yet, in order: only these need a thumbnail download."""
    tag = tag or key(MODEL)[:8]
    return [u for u in urls if not cached_embed(cache, u, tag)]


# A host that refuses a crowd (selftest=teton run 50648837399: thumb.wikimedia.org answered 429 to 148 thumbnails, and
# www.artic.edu 403 to 47) is asked a few at a time; a Commons 429 has a second way to the same picture.
# cdn.pixabay.com (run 51285631230): 24 at once brought 429s, every worker slept by itself, and the 600 s ran out with 943 of its
# thumbnails unseen (240 refused, 703 never asked).
HOST_SLOTS = {"thumb.wikimedia.org": 3, "upload.wikimedia.org": 3, "www.artic.edu": 4, "cdn.pixabay.com": 8}
# After a 429 the whole host rests until this time: one refusal is heard by every worker, not met again by each.
HOST_REST = {}
REST_TRIES = 6
_SLOTS = {}
_SLOTS_LOCK = threading.Lock()


def host_of(url):
    return urllib.parse.urlsplit(url).netloc.lower()


def slot(url):
    """The semaphore that caps how many thumbnails one crowded host is asked for at once (None: no cap)."""
    host = host_of(url)
    if host not in HOST_SLOTS:
        return None
    with _SLOTS_LOCK:
        if host not in _SLOTS:
            _SLOTS[host] = threading.BoundedSemaphore(HOST_SLOTS[host])
        return _SLOTS[host]


def rest(url):
    """Wait while the host rests; False when the download time ends first."""
    while True:
        with _SLOTS_LOCK:
            until = HOST_REST.get(host_of(url), 0)
        now = time.time()
        if until <= now:
            return True
        ends = [d for d in (FETCH_DEADLINE[0], DEADLINE[0]) if d]
        if ends and until >= min(ends):
            return False
        time.sleep(until - now)


def open_picture(path):
    """The picture in a downloaded file; of a clip, its frame one second in. A topic bank's footage has no thumbnail of its
    own, so its preview is the .mp4: unread, every bank clip was refused as "thumbnail not seen" (Deepwater 51534959760)."""
    from PIL import Image

    try:
        return Image.open(path).convert("RGB")
    except Exception:
        frame = subprocess.run([os.environ.get("FFMPEG_PATH") or "ffmpeg", "-v", "error", "-ss", "1", "-i", path, "-frames:v", "1",
                                "-f", "image2pipe", "-c:v", "png", "pipe:1"], capture_output=True, timeout=30).stdout
        return Image.open(io.BytesIO(frame)).convert("RGB")


def fetch_all(urls, folder, workers, opener=None):
    """{url: file or None}. A crowded host has its own small pool, so its waiting never holds up the other hosts."""
    lanes = {}
    for u in urls:
        host = host_of(u)
        lanes.setdefault(host if host in HOST_SLOTS else "", []).append(u)
    files = {}
    pools = []
    try:
        for host, row in lanes.items():
            pool = ThreadPoolExecutor(max_workers=min(workers, HOST_SLOTS.get(host, workers)))
            pools.append(pool)
            files.update({u: pool.submit(fetch, u, folder, opener) for u in (row if host else in_turn(row))})
        return {u: f.result() for u, f in files.items()}
    finally:
        for pool in pools:
            pool.shutdown()


def in_turn(urls):
    """The URLs taken one host after another, so when the time runs out every host has been heard, not only the first in the alphabet."""
    by = {}
    for u in urls:
        by.setdefault(host_of(u), []).append(u)
    out = []
    rows = list(by.values())
    for i in range(max((len(r) for r in rows), default=0)):
        out.extend(r[i] for r in rows if i < len(r))
    return out


def other_way(url, code):
    """The same picture by another address after a refusal, or None.
    Commons thumbnails: thumb.wikimedia.org answers 429 to a crowd; the same path on upload.wikimedia.org is the classic
    thumbnail address, at a width Commons lists (330 px). (A second width at the Art Institute's IIIF server was tried and
    measured: selftest=teton run 50670119660 got 403 twice on all 54, so a 403 there is final.)"""
    parts = urllib.parse.urlsplit(url)
    if code == 429 and parts.netloc.lower() == "thumb.wikimedia.org":
        path = re.sub(r"/(\d+)px-", "/330px-", parts.path)
        return urllib.parse.urlunsplit(("https", "upload.wikimedia.org", path, "", ""))
    return None


def wait_for(e, attempt, most=20.0):
    """Seconds to wait before the next try: the server's own Retry-After (at most `most`), else a growing pause."""
    try:
        after = float(e.headers.get("Retry-After", "")) if getattr(e, "headers", None) else 0.0
    except (TypeError, ValueError):
        after = 0.0
    return min(most, max(after, 1.5 * (attempt + 1) * (3 if getattr(e, "code", 0) == 429 else 1)))


def run_bank_file(url, run="run"):
    """A bank picture this run harvested itself (scripts/run-bank.mjs): its file in the run folder, or None."""
    m = re.search(r"/api/banks/([a-z0-9-]+)/(?:files/)?([A-Za-z0-9._-]+)$", url)
    path = os.path.join(run, "bank-seed", "banks", m.group(1), "files", m.group(2)) if m else None
    return path if path and os.path.isfile(path) else None


def fetch(url, folder, opener=None):
    path = os.path.join(folder, key(url) + ".img")
    if os.path.exists(path) and os.path.getsize(path) > 0:
        return path
    own = run_bank_file(url)
    if own:
        return own
    if FETCH_DEADLINE[0] and time.time() > FETCH_DEADLINE[0]:
        return None  # the download budget is spent: this picture keeps the plan's pick, and is not embedded
    if DEADLINE[0] and time.time() > DEADLINE[0]:
        return None  # the time budget is spent: a picture not fetched yet keeps the plan's pick
    get = opener or urllib.request.urlopen
    ask = url
    switched = False
    # Three tries: a cold run asks a CDN for ~2000 thumbnails and some answer late (film 993f09ea: 1536 of 2098 at one try).
    # A 429 is not a failed try of this picture but the host asking for a rest, so it may be asked a few times more.
    tries = refused = 0
    while tries < 3 and refused < REST_TRIES:
        pause = 1.5 * (tries + 1)
        if not rest(ask):
            return None
        gate = slot(ask)
        try:
            if gate:
                gate.acquire()
            try:
                req = urllib.request.Request(ask, headers={"User-Agent": UA})
                with get(req, timeout=20) as r:
                    data = r.read(8_000_000)
            finally:
                if gate:
                    gate.release()
            with open(path + ".part", "wb") as f:
                f.write(data)
            os.replace(path + ".part", path)
            FETCH_ERRORS.pop(url, None)
            return path
        except urllib.error.HTTPError as e:
            FETCH_ERRORS[url] = str(e.code) if not switched else "%s (then %s)" % (FETCH_ERRORS.get(url, "?").split(" ")[0], e.code)
            alt = None if switched else other_way(ask, e.code)
            if alt:
                ask, switched = alt, True
                continue  # the second way is asked at once: it is another address, not the crowd again
            if e.code in (400, 403, 404, 410):
                return None
            if e.code == 429:
                with _SLOTS_LOCK:
                    host = host_of(ask)
                    HOST_REST[host] = max(HOST_REST.get(host, 0), time.time() + wait_for(e, refused, 60.0))
                refused += 1
                continue
            pause = wait_for(e, tries)
        except Exception as e:
            FETCH_ERRORS[url] = type(e).__name__
        tries += 1
        time.sleep(pause)
    return None


def phash(img):
    """64-bit DCT perceptual hash (same idea as imagehash.phash), as 16 hex digits."""
    import numpy as np
    small = np.asarray(img.convert("L").resize((32, 32)), dtype=np.float32)
    n = 32
    k = np.arange(n)
    dct = np.cos(np.pi * (2 * k[None, :] + 1) * k[:, None] / (2 * n))
    low = (dct @ small @ dct.T)[:8, :8]
    bits = (low > np.median(low)).flatten()
    return "%016x" % int("".join("1" if b else "0" for b in bits), 2)


def sharp(img):
    """Box 12: Laplacian variance of the 256 px grayscale thumbnail (engine/src/sharpness.mjs scales it 0-1)."""
    import numpy as np
    g = img.convert("L")
    g.thumbnail((256, 256))
    a = np.asarray(g, dtype=np.float32)
    if a.shape[0] < 3 or a.shape[1] < 3:
        return 0.0
    lap = 4 * a[1:-1, 1:-1] - a[:-2, 1:-1] - a[2:, 1:-1] - a[1:-1, :-2] - a[1:-1, 2:]
    return round(float(lap.var()), 2)


def colour(img):
    """The picture's average hue (degrees), chroma and lightness: the cut's colour continuity."""
    small = img.convert("RGB").resize((24, 24))
    px = list(small.getdata())
    x = y = chroma = light = 0.0
    for r, g, b in px:
        r, g, b = r / 255.0, g / 255.0, b / 255.0
        mx, mn = max(r, g, b), min(r, g, b)
        light += (mx + mn) / 2
        ch = mx - mn
        chroma += ch
        if ch == 0:
            continue
        if mx == r:
            h = ((g - b) / ch) % 6
        elif mx == g:
            h = (b - r) / ch + 2
        else:
            h = (r - g) / ch + 4
        rad = math.radians(h * 60)
        x += ch * math.cos(rad)
        y += ch * math.sin(rad)
    n = float(len(px))
    hue = math.degrees(math.atan2(y, x)) % 360 if abs(x) + abs(y) > 1e-6 else 0.0
    return [round(hue, 1), round(chroma / n, 3), round(light / n, 3)]


def gray_tile(img):
    """The picture as a 64x36 gray tile (base64): the frame checks in rerank.mjs (black, unfilled) read it. Costs 2.3 KB a picture."""
    import base64
    return base64.b64encode(img.convert("L").resize((64, 36)).tobytes()).decode("ascii")


def score(req_path, out_path):
    import numpy as np
    import open_clip
    import torch
    from PIL import Image

    t0 = time.time()
    req = json.load(open(req_path))
    # A time budget: the ranking stops taking new pictures when it is spent; what it did not see keeps the plan's pick.
    DEADLINE[0] = t0 + float(req.get("budget_seconds") or 1500)
    FETCH_DEADLINE[0] = t0 + float(req.get("fetch_budget_seconds") or 240)
    cache = req.get("cache") or os.path.expanduser("~/.cache/zupona/asset-rank")
    thumbs = os.path.join(cache, "thumbs")
    embs = os.path.join(cache, "emb")
    os.makedirs(thumbs, exist_ok=True)
    os.makedirs(embs, exist_ok=True)
    workers = max(1, int(req.get("fetch_workers") or 24))
    batch_size = max(8, int(req.get("embed_batch") or 64))
    torch.set_num_threads(max(1, os.cpu_count() or 1))
    model, _, preprocess = open_clip.create_model_and_transforms(MODEL)
    tokenizer = open_clip.get_tokenizer(MODEL)
    model.eval()
    tag = key(MODEL)[:8]

    with torch.no_grad():
        t = model.encode_text(tokenizer(req["texts"]))
        t = (t / t.norm(dim=-1, keepdim=True)).numpy()

    images = req["images"]
    # In the order asked: every shot's first candidates come before any shot's last ones, so a spent time costs the least.
    urls = list(dict.fromkeys(im["url"] for im in images if im.get("url")))
    vec = {}
    info = {}
    todo = []
    # A URL embedded before (this shot or any earlier shot of any earlier film) is read from the cache and
    # its thumbnail is never downloaded again: on a repeat run the whole picture pass costs no network.
    missing = []
    for u in urls:
        hit = cached_embed(cache, u, tag)
        if hit:
            try:
                vec[u] = np.load(hit[0])
                info[u] = json.load(open(hit[1]))
                continue
            except Exception:
                pass
        missing.append(u)
    t_fetch = time.time()
    files = fetch_all(missing, thumbs, workers)
    fetch_seconds = round(time.time() - t_fetch, 1)
    for u in missing:
        f = files.get(u)
        if not f:
            continue
        cached = os.path.join(embs, key(u) + "-" + tag + ".npy")
        meta = cached[:-4] + ".json"
        try:
            img = open_picture(f)
        except Exception:
            continue
        # The identity of the downloaded bytes: the evidence record names the picture itself, not only its URL.
        with open(f, "rb") as raw:
            digest = hashlib.sha256(raw.read()).hexdigest()
        info[u] = {"phash": phash(img), "w": img.width, "h": img.height, "col": colour(img), "gray": gray_tile(img), "sharp": sharp(img), "sha256": digest}
        todo.append((u, img, cached, meta))
    def encode(batch):
        with torch.no_grad():
            e = model.encode_image(torch.stack([preprocess(b[1]) for b in batch]))
            return (e / e.norm(dim=-1, keepdim=True)).numpy()

    t_embed = time.time()
    for i in range(0, len(todo), batch_size):
        if time.time() > DEADLINE[0]:
            print("rank.py: the time budget is spent; %d picture(s) not looked at" % (len(todo) - i), file=sys.stderr)
            break
        batch = todo[i:i + batch_size]
        try:
            e = encode(batch)
        except Exception as ex:
            # One bad picture (a broken or odd-mode image) must not take the whole ranking down: retry one by one.
            print("rank.py: batch failed (%s); encoding one by one" % ex, file=sys.stderr)
            keep, rows = [], []
            for b in batch:
                try:
                    rows.append(encode([b])[0])
                    keep.append(b)
                except Exception:
                    info.pop(b[0], None)
            batch, e = keep, rows
        for (u, _, cached, meta), v in zip(batch, e):
            vec[u] = v
            np.save(cached, v)
            json.dump(info[u], open(meta, "w"))

    embed_seconds = round(time.time() - t_embed, 1)
    # Which hosts the unseen thumbnails came from: run 49851853365 lost 15 of 29 and nothing said where.
    from urllib.parse import urlparse
    unseen_hosts = {}
    for u in urls:
        if u not in vec:
            h = urlparse(u).netloc or "?"
            why = FETCH_ERRORS.get(u)
            k = "%s %s" % (h, why) if why else h
            unseen_hosts[k] = unseen_hosts.get(k, 0) + 1
    out = {"model": MODEL, "texts": len(req["texts"]), "images": {}, "sim": {}, "computed": len(todo), "cached": len(vec) - len(todo), "unseen": len(urls) - len(vec), "unseen_hosts": unseen_hosts,
           "timings": {"fetch": fetch_seconds, "embed": embed_seconds, "downloaded": len(missing), "fromCache": len(urls) - len(missing)}}
    # The vectors themselves, when the caller places media by its own similarity (render/own-place.mjs):
    # the same embeddings this answer was ranked from, never a second run of the model.
    # "told": texts compared by the caller only (what each archive says about its picture). Kept out of "sim": a film has thousands.
    if req.get("told"):
        with torch.no_grad():
            told = []
            for i in range(0, len(req["told"]), 256):
                m = model.encode_text(tokenizer(req["told"][i:i + 256]))
                told.extend((m / m.norm(dim=-1, keepdim=True)).cpu().numpy().tolist())
        out["toldVectors"] = [[round(float(x), 6) for x in row] for row in told]
    if req.get("vectors"):
        out["textVectors"] = [[round(float(x), 6) for x in row] for row in t]
        out["vectors"] = {im["id"]: [round(float(x), 6) for x in vec[im["url"]]] for im in images if im.get("url") in vec}
    for im in images:
        u = im.get("url")
        if u in vec:
            out["images"][im["id"]] = {"ok": True, "phash": info[u]["phash"], "col": info[u].get("col"), "gray": info[u].get("gray"), "sharp": info[u].get("sharp"), "sha256": info[u].get("sha256")}
            out["sim"][im["id"]] = [round(float(x), 4) for x in (t @ vec[u])]
        else:
            out["images"][im["id"]] = {"ok": False}
    out["seconds"] = round(time.time() - t0, 1)
    json.dump(out, open(out_path, "w"))


def sheet(req_path, out_path):
    from PIL import Image, ImageDraw, ImageFont

    req = json.load(open(req_path))
    cache = os.path.join(req.get("cache") or os.path.expanduser("~/.cache/zupona/asset-rank"), "thumbs")
    os.makedirs(cache, exist_ok=True)
    tiles = req["tiles"]
    tw, th, cols, pad, label = 320, 180, 6, 6, 34
    rows = (len(tiles) + cols - 1) // cols
    W = cols * (tw + pad) + pad
    H = 44 + rows * (th + label + pad) + pad
    canvas = Image.new("RGB", (W, H), (18, 18, 18))
    d = ImageDraw.Draw(canvas)
    try:
        font = ImageFont.truetype("DejaVuSans.ttf", 13)
        big = ImageFont.truetype("DejaVuSans-Bold.ttf", 20)
    except Exception:
        font = big = ImageFont.load_default()
    d.text((pad, 10), req.get("title", ""), fill=(240, 240, 240), font=big)
    with ThreadPoolExecutor(max_workers=16) as pool:
        files = list(pool.map(lambda x: fetch(x["url"], cache) if x.get("url") else None, tiles))
    for i, (tile, f) in enumerate(zip(tiles, files)):
        x = pad + (i % cols) * (tw + pad)
        y = 44 + (i // cols) * (th + label + pad)
        try:
            img = open_picture(f)
            s = max(tw / img.width, th / img.height)
            img = img.resize((max(tw, int(img.width * s)), max(th, int(img.height * s))))
            l, t = (img.width - tw) // 2, (img.height - th) // 2
            canvas.paste(img.crop((l, t, l + tw, t + th)), (x, y))
        except Exception:
            d.rectangle((x, y, x + tw, y + th), fill=(60, 20, 20))
            d.text((x + 8, y + 8), "no picture", fill=(255, 200, 200), font=font)
        if tile.get("mark"):
            d.rectangle((x, y, x + tw - 1, y + th - 1), outline=(230, 40, 40), width=5)
        for n, line in enumerate(str(tile.get("label", "")).split("\n")[:2]):
            d.text((x + 2, y + th + 2 + n * 16), line[:46], fill=(220, 220, 220), font=font)
    canvas.save(out_path, quality=82)


def pending(req_path, out_path):
    """Which of these URLs still need a download and an embedding (no model, no torch): a cache-hit check."""
    req = json.load(open(req_path))
    cache = req.get("cache") or os.path.expanduser("~/.cache/zupona/asset-rank")
    tag = req.get("tag") or key(MODEL)[:8]
    urls = sorted({u for u in req.get("urls", []) if u})
    todo = pending_urls(urls, cache, tag)
    json.dump({"cached": [u for u in urls if u not in set(todo)], "pending": todo, "tag": tag}, open(out_path, "w"))


if __name__ == "__main__":
    if len(sys.argv) != 4 or sys.argv[1] not in ("score", "sheet", "pending"):
        print(__doc__)
        sys.exit(2)
    ({"score": score, "sheet": sheet, "pending": pending}[sys.argv[1]])(sys.argv[2], sys.argv[3])
