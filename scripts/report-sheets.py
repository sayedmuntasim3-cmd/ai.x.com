"""Job 2 helper: puts the tiles that report-pages.mjs wrote on numbered sheets, then drops the tiles. Usage: report-sheets.py <out dir>..."""
import json, os, shutil, sys
from PIL import Image, ImageDraw, ImageFont

Image.MAX_IMAGE_PIXELS = None
FONT = ImageFont.load_default(size=22)
SMALL = ImageFont.load_default(size=16)
PER = {3: 12, 5: 20, 4: 16, 1: 1}


def label(draw, x, y, text, font=FONT):
    box = draw.textbbox((x, y), text, font=font)
    draw.rectangle((box[0] - 3, box[1] - 2, box[2] + 3, box[3] + 2), fill=(255, 255, 0))
    draw.text((x, y), text, fill=(0, 0, 0), font=font)


def cut_image(t):
    im = Image.open(t["src"]).convert("RGB")
    if t.get("turn") == 90:
        im = im.rotate(-90, expand=True)
    w, h = im.size
    x0, y0, x1, y1 = t["crop"]
    c = im.crop((round(x0 * w), round(y0 * h), round(x1 * w), round(y1 * h)))
    return c


def main(out):
    spec = json.load(open(os.path.join(out, "sheets.json")))
    widths = {}
    for s in spec:
        tiles = s["tiles"]
        cols, size = s["cols"], s["tile"]
        per = PER.get(cols, 12)
        for n in range(0, len(tiles), per):
            group = tiles[n:n + per]
            ims = []
            for t in group:
                try:
                    if s.get("cut"):
                        im = cut_image(t)
                        widths[t["label"].split()[0]] = im.size
                        t["label"] += f" {im.size[0]}x{im.size[1]}" + (" SMALL" if im.size[0] < 1440 else "")
                    else:
                        im = Image.open(t["file"]).convert("RGB")
                        if t.get("turn") == 90:
                            im = im.rotate(-90, expand=True)
                except Exception as e:  # noqa: BLE001
                    im = Image.new("RGB", (size, size // 2), (200, 0, 0))
                    t["label"] += f" ERR {e}"
                if t.get("grid"):
                    d = ImageDraw.Draw(im)
                    w, h = im.size
                    for i in range(1, 10):
                        d.line((w * i / 10, 0, w * i / 10, h), fill=(255, 0, 0), width=1)
                        d.line((0, h * i / 10, w, h * i / 10), fill=(255, 0, 0), width=1)
                        label(d, w * i / 10 + 2, 2, f".{i}", SMALL)
                        label(d, 2, h * i / 10 + 2, f".{i}", SMALL)
                else:
                    im.thumbnail((size, size))
                ims.append((im, t["label"]))
            rows = (len(ims) + cols - 1) // cols
            cell_w = max(i.size[0] for i, _ in ims) if cols == 1 else size
            cell_h = max(i.size[1] for i, _ in ims) + 30
            sheet = Image.new("RGB", (cols * (cell_w + 8) + 8, rows * (cell_h + 8) + 8), (40, 40, 40))
            d = ImageDraw.Draw(sheet)
            for j, (im, lab) in enumerate(ims):
                x, y = 8 + (j % cols) * (cell_w + 8), 8 + (j // cols) * (cell_h + 8)
                sheet.paste(im, (x, y + 30))
                label(d, x, y + 2, lab)
            name = f"{s['name']}-{n // per + 1:02d}.jpg"
            sheet.save(os.path.join(out, name), quality=82)
    if widths:
        rows = json.load(open(os.path.join(out, "cut.json")))
        for r in rows:
            w = widths.get(str(r["k"]))
            if w:
                r["w"], r["h"] = w
        json.dump(rows, open(os.path.join(out, "cut.json"), "w"), indent=1)
        # The contact sheet for the pull request: every figure, numbered, in order.
        cs = [t for s in spec if s.get("cut") for t in s["tiles"]]
        cols, size = 5, 300
        ims = []
        for t in cs:
            try:
                im = cut_image(t); im.thumbnail((size, size)); ims.append((im, t["label"].split()[0]))
            except Exception:  # noqa: BLE001
                pass
        if ims:
            rows_n = (len(ims) + cols - 1) // cols
            sheet = Image.new("RGB", (cols * (size + 6) + 6, rows_n * (size + 34) + 6), (30, 30, 30))
            d = ImageDraw.Draw(sheet)
            for j, (im, lab) in enumerate(ims):
                x, y = 6 + (j % cols) * (size + 6), 6 + (j // cols) * (size + 34)
                sheet.paste(im, (x + (size - im.size[0]) // 2, y + 30))
                label(d, x, y + 2, lab)
            sheet.save(os.path.join(out, "contact.jpg"), quality=80)
    shutil.rmtree(os.path.join(out, "t"), ignore_errors=True)
    os.remove(os.path.join(out, "sheets.json"))


if __name__ == "__main__":
    for o in sys.argv[1:]:
        if os.path.exists(os.path.join(o, "sheets.json")):
            main(o)
