# Numbered contact sheets of the people probe's thumbnails: python3 people-sheet.py <out dir>
import glob, os, sys
from PIL import Image, ImageDraw
out = sys.argv[1]
files = sorted(glob.glob(f"{out}/thumbs/*.jpg"))
for s in range(0, len(files), 36):
    sheet = Image.new("RGB", (1920, 1620), "black")
    for i, f in enumerate(files[s:s + 36]):
        im = Image.open(f).convert("RGB"); im.thumbnail((320, 250))
        x, y = (i % 6) * 320, (i // 6) * 270
        sheet.paste(im, (x, y))
        d = ImageDraw.Draw(sheet); d.rectangle([x, y, x + 40, y + 16], fill="black"); d.text((x + 4, y + 3), os.path.basename(f)[:3], fill="yellow")
    sheet.save(f"{out}/sheet-{s // 36 + 1}.jpg", quality=80)
