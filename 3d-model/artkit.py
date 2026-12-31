"""Original wall art for the model: stand-ins until real photos of The Native's own murals are used."""
import random, math
from PIL import Image, ImageDraw, ImageFilter, ImageChops
import numpy as np
def grain(im, k=9, seed=1):
    r=np.random.default_rng(seed); a=np.asarray(im.convert('RGB')).astype(float); h,w=a.shape[:2]
    n=np.asarray(Image.fromarray((r.random((h//24,w//24))*255).astype('uint8')).resize((w,h),3)).astype(float)-128
    return Image.fromarray(np.clip(a+n[...,None]*k/220+r.normal(0,3,(h,w,1)),0,255).astype('uint8'))
def pie(d,c,r,a,b,f): d.pieslice([c[0]-r,c[1]-r,c[0]+r,c[1]+r],a,b,fill=f)
