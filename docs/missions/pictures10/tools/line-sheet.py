# One row a changed shot: before | after, with the line and the two titles. python -I line-sheet.py <dir with replay.json> <out.jpg>
import json, sys, os, textwrap
from PIL import Image, ImageDraw
d, out = sys.argv[1], sys.argv[2]
rows = json.load(open(os.path.join(d, "replay.json")))["pairs"]
W, H, T = 420, 236, 62
sheet = Image.new("RGB", (W * 2 + 10, max(1, len(rows)) * (H + T)), "white")
draw = ImageDraw.Draw(sheet)
for i, r in enumerate(rows):
    y = i * (H + T)
    draw.text((4, y + 2), "\n".join(textwrap.wrap(f'{r["id"]}: {r["line"]}', 140)[:2]), fill="black")
    for j, k in enumerate(("before", "after")):
        draw.text((4 + j * (W + 10), y + 32), f'{k}: {str(r.get(k))[:68]}', fill="black")
        p = os.path.join(d, f'{r["id"]}-{k}.jpg')
        if os.path.exists(p):
            im = Image.open(p).convert("RGB")
            im.thumbnail((W, H))
            sheet.paste(im, (j * (W + 10), y + T - 14))
sheet.save(out, quality=80)
