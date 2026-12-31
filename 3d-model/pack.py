"""Turn the renders into small web pictures"""
import glob,os
from PIL import Image,ImageEnhance
os.makedirs('site/photos',exist_ok=True)
def save(a,b,q,size=None):
    if os.path.exists(b) and os.path.getmtime(b)>os.path.getmtime(a): return
    im=Image.open(a).convert('RGB'); im=im.resize(size,3) if size else im; im.save(b,quality=q,**({'method':5} if b.endswith('webp') else {}))
for f in glob.glob('out/walk/*.jpg'): save(f,'site/walk/'+os.path.basename(f)[:-3]+'webp',78)
for f in glob.glob('out/seat/*.jpg'): save(f,'site/seats/'+os.path.basename(f)[:-3]+'webp',80)
for f in glob.glob('out/pano/*.jpg'): save(f,'site/rooms/'+os.path.basename(f)[:-3]+'webp',80)
if os.path.exists('out/stage.jpg'): save('out/stage.jpg','site/photos/stage.jpg',84)
if os.path.exists('out/walk/l09.jpg'): im=Image.open('out/walk/l09.jpg'); w,h=im.size; im.crop((0,(h-int(w*.525))//2,w,(h+int(w*.525))//2)).resize((1200,630),3).save('site/share.jpg',quality=86)
