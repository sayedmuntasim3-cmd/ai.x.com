"""One phone proof sheet of our own three thumbnails (A4, 31 Dec 2026).

Each variant is shown at 1280x720, 320x180 and 168x94, with its numbers (salientPct, cap height, contrast, words cover,
source px, picture title). No other channel's thumbnail is downloaded or stored (THUMBNAIL-STYLE.md section 9).

usage: python3 thumb-proof-sheet.py OURS_DIR OUT.png
"""
import glob
import json
import os
import sys

from PIL import Image, ImageDraw, ImageFont

IDS = ("A", "B", "C")
BG = (14, 16, 20)
INK = (238, 238, 232)
DIM = (165, 172, 182)
ORANGE = (255, 106, 26)


def font(size):
    for p in ("/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf", "/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf"):
        try:
            return ImageFont.truetype(p, size)
        except Exception:
            pass
    return ImageFont.load_default()


def main():
    ours, out = sys.argv[1], sys.argv[2]
    rec = {}
    try:
        rec = json.load(open(os.path.join(ours, "thumbnails.json")))
    except Exception:
        pass
    by_id = {str(t.get("id")): t for t in (rec.get("thumbnails") or []) if isinstance(t, dict)}

    def find(k):
        t = by_id.get(f"TH-{k}", {})
        cands = ([os.path.join(ours, str(t["file"]))] if t.get("file") else []) + [os.path.join(ours, f"thumb-{k}.jpg")] + sorted(glob.glob(os.path.join(ours, f"film.TH-{k}*.jpg")))
        for c in cands:
            if os.path.isfile(c):
                return c, t
        return None, t

    rows = []
    for k in IDS:
        f, t = find(k)
        if f:
            rows.append((k, f, t))
    if not rows:
        print("no thumbnail to compare")
        return

    W, row_h = 1820, 752
    H = 70 + row_h * len(rows) + 20
    sheet = Image.new("RGB", (W, H), BG)
    d = ImageDraw.Draw(sheet)
    d.text((20, 18), "Thumbnail proof sheet — 1280x720, 320x180, 168x94 (own three variants only)", font=font(26), fill=INK)
    for i, (k, f, t) in enumerate(rows):
        top = 70 + i * row_h
        im = Image.open(f).convert("RGB")
        sheet.paste(im.resize((1280, 720), Image.LANCZOS), (20, top))
        sheet.paste(im.resize((320, 180), Image.LANCZOS), (1320, top + 40))
        sheet.paste(im.resize((168, 94), Image.LANCZOS), (1650, top + 40))
        if t.get("chosen"):
            d.rectangle([20, top + 716, 20 + 1280, top + 720], fill=ORANGE)
        x, y = 1320, top + 244
        lines = [
            f"{t.get('id', 'TH-' + k)}{' — CHOSEN' if t.get('chosen') else ''}",
            f"\"{t.get('words', '')}\"",
            f"salientPct {t.get('salientPct', t.get('measured', {}).get('subjectPct', 'n/a'))}%  (panel {t.get('subjectPct', 'n/a')}%)",
            f"cap height {t.get('capHeightPct', 'n/a')}%  contrast {t.get('contrast', 'n/a')}:1",
            f"words cover {t.get('coversPct', 'n/a')}%  source {t.get('sourcePx', 'n/a')} px{' upscaled' if t.get('upscaled') else ''}",
            f"view: {t.get('view', 'photo')}{' / drawn part: ' + str(t.get('drawnPart')) if t.get('drawnPart') else ''}",
        ]
        for j, line in enumerate(lines):
            d.text((x, y + j * 30), line[:62], font=font(22 if j == 0 else 19), fill=ORANGE if j == 0 and t.get("chosen") else INK if j < 2 else DIM)
        title = str(t.get("credit", {}).get("title") or t.get("picture") or t.get("frameFrom") or "")
        for j in range(0, min(len(title), 120), 48):
            d.text((x, y + len(lines) * 30 + (j // 48) * 22), title[j:j + 48], font=font(16), fill=DIM)
    os.makedirs(os.path.dirname(os.path.abspath(out)) or ".", exist_ok=True)
    sheet.save(out)
    print(json.dumps({"ok": True, "file": out, "ours": len(rows)}))


if __name__ == "__main__":
    main()
