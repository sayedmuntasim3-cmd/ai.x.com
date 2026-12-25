# Contact sheets of a PLAN (no film needed): the picture of each sampled shot, the words heard under it, the sentence.
# usage: python3 -I plan-sheet.py <prep dir> <out prefix> [n=80] [--ids SC0001-2,...]
# <prep dir> is bench.mjs --replan's <cache>/<run>/prep (run/words.json, plan/timeline.json). Takes n picture shots spread
# evenly over the film (cards and drawings are not pictures). Writes <out>-1.jpg ... (20 a sheet) and <out>.json.
import io, json, os, subprocess, sys, textwrap, time, urllib.request
from concurrent.futures import ThreadPoolExecutor
from PIL import Image, ImageDraw, ImageFont

prep, out = sys.argv[1], sys.argv[2]
rest = sys.argv[3:]
ids = rest[rest.index("--ids") + 1].split(",") if "--ids" in rest else None
n = int(rest[0]) if rest and rest[0].isdigit() else 80
t = json.load(open(f"{prep}/plan/timeline.json"))["video"]
w = json.load(open(f"{prep}/run/words.json"))
w = w if isinstance(w, list) else w["words"]

sentences, cur = [], []
for x in w:
    cur.append(x)
    if x["text"].rstrip('"”').endswith((".", "?", "!")):
        sentences.append(cur)
        cur = []
if cur:
    sentences.append(cur)

pics = [s for s in t if s.get("type") != "card" and s.get("url")]
if ids:
    pick = [s for s in pics if s["id"] in ids]
else:
    pick = [pics[int((k + 0.5) * len(pics) / n)] for k in range(min(n, len(pics)))]
cache = f"{out}-files"
os.makedirs(cache, exist_ok=True)


def picture(s):
    u = s["url"]
    f = u if not u.startswith("http") else f"{cache}/{s['id']}{os.path.splitext(u.split('?')[0])[1].lower() or '.jpg'}"
    if not u.startswith("http"):
        f = os.path.join(prep, u)
    elif not os.path.exists(f):
        for i in range(4):
            try:
                req = urllib.request.Request(u, headers={"User-Agent": "plan-sheet/1.0 (documentary picture check)"})
                open(f, "wb").write(urllib.request.urlopen(req, timeout=90).read())
                break
            except Exception as e:
                print(s["id"], e, file=sys.stderr)
                time.sleep(5 * (i + 1))
    if f.lower().endswith((".mp4", ".webm", ".mov", ".ogv")):
        at = float(s.get("sourceIn") or 0) + (s["end"] - s["start"]) / 2
        r = subprocess.run(["ffmpeg", "-v", "error", "-ss", str(at), "-i", f, "-frames:v", "1", "-f", "image2pipe", "-vcodec", "png", "-"], capture_output=True)
        return Image.open(io.BytesIO(r.stdout)).convert("RGB")
    return Image.open(f).convert("RGB")


def safe(s):
    try:
        im = picture(s)
        im.thumbnail((476, 268))
        return im
    except Exception as e:
        print(s["id"], "no picture:", e, file=sys.stderr)
        return None


with ThreadPoolExecutor(3) as ex:
    ims = list(ex.map(safe, pick))

rows = []
F = ImageFont.truetype("/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf", 13)
cw, ch = 480, 270 + 128
for k, (s, im) in enumerate(zip(pick, ims)):
    heard = " ".join(x["text"] for x in w if s["start"] - 0.1 <= x["start"] < s["end"])
    mid = (s["start"] + s["end"]) / 2
    sen = next((" ".join(x["text"] for x in q) for q in sentences if q[-1]["end"] >= mid), "")
    flags = " ".join(f for f in ("bankLine", "held", "varied", "moment", "contiguous") if s.get(f))
    rows.append({"n": k + 1, "id": s["id"], "start": round(s["start"], 1), "heard": heard, "sentence": sen,
                 "title": s.get("sourceTitle"), "relevance": s.get("relevance"), "flags": flags, "url": s["url"],
                 "page": s.get("sourcePageUrl"), "brief": s.get("brief")})
    if k % 20 == 0:
        S = Image.new("RGB", (4 * cw, 5 * ch), "white")
        D = ImageDraw.Draw(S)
    x, y = (k % 20 % 4) * cw, (k % 20 // 4) * ch
    if im:
        S.paste(im, (x + 2 + (476 - im.width) // 2, y + 2 + (268 - im.height) // 2))
    lines = [f"{k + 1}. {s['id']} {s['start']:.0f}s rel={s.get('relevance')} {flags}", f"PIC: {(s.get('sourceTitle') or '')[:62]}"]
    lines += textwrap.wrap("LINE: " + sen, 64)[:4] + textwrap.wrap("HEARD: " + heard, 64)[:2]
    D.multiline_text((x + 4, y + 274), "\n".join(lines), fill="black", font=F)
    if k % 20 == 19 or k == len(pick) - 1:
        S.save(f"{out}-{k // 20 + 1}.jpg", quality=82)
json.dump(rows, open(f"{out}.json", "w"), indent=1)
print(len(pick), "of", len(pics), "picture shots;", len(t), "shots")
