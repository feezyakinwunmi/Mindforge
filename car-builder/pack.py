"""Turns the finished renders into the website's photos."""
import os, glob
import numpy as np
from PIL import Image
S = 'site/'
r = Image.open('cars/pics/row.jpg').convert('RGB'); r.save(S + 'photos/room.webp', quality=84, method=6)
m = Image.open('cars/pics/row-mask.png').getchannel('A').resize((1300, 780), Image.LANCZOS)
g = np.array(r.resize((1300, 780)).convert('L')).astype(float)
a = 255 - np.array(m).astype(float); a = np.where(g > 200, a * .0, a)  # light tubes stay white
Y = 0
im = Image.fromarray(np.dstack([np.zeros((780, 1300, 3), 'uint8'), np.clip(a, 0, 255).astype('uint8')])); im.quantize(64, method=Image.Quantize.FASTOCTREE).save(S + 'photos/wall.png', optimize=True)
for d in sorted(glob.glob('out/turn/*')):
    n = os.path.basename(d); os.makedirs(S + 'cars/' + n, exist_ok=True)
    for f in sorted(glob.glob(d + '/*.png')):
        i = Image.open(f).convert('RGB'); i.save(f'{S}cars/{n}/{os.path.basename(f)[:2]}.webp', quality=82, method=6)
        if f.endswith('/04.png'): i.transpose(Image.FLIP_LEFT_RIGHT).crop((40, 60, 1000, 600)).save(f'{S}photos/{n}.webp', quality=84, method=6)
    print(n, len(os.listdir(S + 'cars/' + n)), sum(os.path.getsize(x) for x in glob.glob(S + 'cars/' + n + '/*')) // 1024, 'KB')
os.system('ls -la site/photos')
