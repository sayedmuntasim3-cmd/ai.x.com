"""Draw render/assets/causes/gauges.jpg: two dials on one system, one high and one at zero (a drawing, and it says so). No number is claimed.

    python3 render/three-d/gauges.py
"""
import math
import os
from PIL import Image, ImageDraw, ImageFont

HERE = os.path.dirname(os.path.abspath(__file__))
S = 1680  # drawn three times larger, then reduced


def dial(d, cx, cy, r, share, hot):
    d.ellipse([cx - r - 26, cy - r - 26, cx + r + 26, cy + r + 26], fill=(150, 156, 166))
    d.ellipse([cx - r, cy - r, cx + r, cy + r], fill=(244, 243, 238))
    box = [cx - r + 22, cy - r + 22, cx + r - 22, cy + r - 22]
    d.arc(box, 135, 405, fill=(40, 44, 52), width=16)
    d.arc(box, 135 + 270 * 0.62, 405, fill=(220, 60, 30), width=52)
    for k in range(11):
        a = math.radians(135 + 27 * k)
        d.line([(cx + math.cos(a) * (r - 40), cy + math.sin(a) * (r - 40)), (cx + math.cos(a) * (r - 96), cy + math.sin(a) * (r - 96))], fill=(40, 44, 52), width=14)
    a = math.radians(135 + 270 * share)
    tip = (cx + math.cos(a) * (r - 60), cy + math.sin(a) * (r - 60))
    side = (math.cos(a + math.pi / 2) * 34, math.sin(a + math.pi / 2) * 34)
    d.polygon([(cx + side[0], cy + side[1]), tip, (cx - side[0], cy - side[1])], fill=(225, 55, 20) if hot else (25, 28, 34))
    d.ellipse([cx - 52, cy - 52, cx + 52, cy + 52], fill=(40, 44, 52))


def main():
    im = Image.new("RGB", (S, S), (16, 22, 34))
    d = ImageDraw.Draw(im)
    dial(d, 430, 720, 370, 0.86, True)
    dial(d, 1250, 720, 370, 0.0, False)
    font = ImageFont.truetype(os.path.join(HERE, "..", "assets", "fonts", "Anton-Regular.ttf"), 230)
    for x, word in ((430, "HIGH"), (1250, "ZERO")):
        d.text((x, 1240), word, font=font, anchor="mm", fill=(255, 106, 26) if word == "HIGH" else (244, 243, 238))
    small = ImageFont.truetype(os.path.join(HERE, "..", "assets", "fonts", "Anton-Regular.ttf"), 76)
    d.text((840, 1480), "DRAWING", font=small, anchor="mm", fill=(150, 156, 166))
    im.resize((560, 560), Image.LANCZOS).save(os.path.join(HERE, "..", "assets", "causes", "gauges.jpg"), quality=92)


if __name__ == "__main__":
    main()
