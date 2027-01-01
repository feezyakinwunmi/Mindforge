"""
pack-leaves.py
Joins the photographed leaf clusters, a drawn palm frond and grass into one
see-through picture (public/assets/leaves.webp).
Usage: python3 tools/pack-leaves.py <folder with leaf0.png, leaf1.png, grass.png>
"""
import math, random, sys
import numpy as np
from PIL import Image, ImageDraw, ImageFilter

src = sys.argv[1]
random.seed(3)
S = 512
sheet = Image.new('RGBA', (S * 2, S * 2))

for i in range(2):
    im = Image.open(f'{src}/leaf{i}.png').convert('RGBA').resize((S, S), Image.LANCZOS)
    # a ragged round edge, so a cluster never looks like a cut-out disc
    yy, xx = np.mgrid[0:S, 0:S] / (S / 2) - 1
    lump = np.array(Image.fromarray((np.random.default_rng(i).random((9, 9)) * 255).astype(np.uint8)).resize((S, S), Image.BICUBIC)) / 255
    mask = Image.fromarray(((np.hypot(xx, yy) < 0.62 + 0.36 * lump) * 255).astype(np.uint8))
    a = np.minimum(np.array(im.split()[3]), np.array(mask))
    im.putalpha(Image.fromarray(a))
    sheet.paste(im, (i * S, 0))

# Palm frond, drawn four times larger and then shrunk so its edges are smooth.
K = 4
palm = Image.new('RGBA', (S * K, S * K))
d = ImageDraw.Draw(palm)
cx = S * K / 2
for k in range(66):
    t = k / 65
    y = S * K * (0.97 - 0.93 * t)
    length = S * K * 0.47 * math.sin(math.pi * min(1, 0.2 + t * 0.78)) ** 0.8
    for side in (-1, 1):
        ang = math.radians(28 + 34 * t + random.uniform(-5, 5))
        ex, ey = cx + side * length * math.cos(ang), y - length * math.sin(ang) * 0.75 + length * 0.22
        mx, my = (cx + ex) / 2, (y + ey) / 2 - length * 0.08
        w = 13 + random.random() * 5
        g = random.randint(-12, 14)
        col = (78 + g + int(26 * t), 104 + g + int(14 * t), 42 + g // 2)
        d.polygon([(cx, y - w / 3), (mx, my - w), (ex, ey), (mx, my + w), (cx, y + w / 3)], fill=col)
        d.line([(cx, y), (mx, my), (ex, ey)], fill=(132 + g, 148 + g, 76), width=4)
d.line([(cx, S * K * 0.99), (cx, S * K * 0.04)], fill=(150, 142, 84), width=15)
sheet.paste(palm.resize((S, S), Image.LANCZOS), (0, S))

grass = Image.open(f'{src}/grass.png').convert('RGBA').resize((S, S), Image.LANCZOS)
sheet.paste(grass, (S, S))

# Spread leaf colour into the see-through parts, so no pale outline shows.
base = np.array(sheet).astype(float)
a = base[..., 3:] / 255
colour, known = base[..., :3].copy(), (a[..., 0] > 0.5)
blur = lambda x, r: np.array(Image.fromarray(np.clip(x, 0, 255).astype(np.uint8), 'L').filter(ImageFilter.GaussianBlur(r))).astype(float)
solid = known.astype(float)
for r in (2, 6, 20, 70):
    w = np.maximum(blur(solid * 255, r), 1)
    fill = np.stack([blur(base[..., c] * solid, r) for c in range(3)], -1) * 255 / w[..., None]
    take = ~known & (w > 6)
    colour[take] = fill[take]
    known |= take
out = np.dstack([np.clip(colour, 0, 255), base[..., 3]]).astype(np.uint8)
Image.fromarray(out, 'RGBA').save('public/assets/leaves.webp', quality=82, exact=True, method=6)
