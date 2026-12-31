"""Original wall art for the model: stand-ins until real photos of The Native's own murals are used."""
import random, math
from PIL import Image, ImageDraw, ImageFilter, ImageChops
import numpy as np
def grain(im, k=9, seed=1):
    r=np.random.default_rng(seed); a=np.asarray(im.convert('RGB')).astype(float); h,w=a.shape[:2]
    n=np.asarray(Image.fromarray((r.random((h//24,w//24))*255).astype('uint8')).resize((w,h),3)).astype(float)-128
    return Image.fromarray(np.clip(a+n[...,None]*k/220+r.normal(0,3,(h,w,1)),0,255).astype('uint8'))
def pie(d,c,r,a,b,f): d.pieslice([c[0]-r,c[1]-r,c[0]+r,c[1]+r],a,b,fill=f)
if __name__!="__main__": raise SystemExit
# 1 entrance wall: bold flat shapes, drums, suns and cloth patterns
P=['#C9A227','#7A2E1D','#2F4A3A','#E8D9B0','#B5562B','#1F2B26','#8C9A5B']
W,H=2400,1400; im=Image.new('RGB',(W,H),'#D8B548'); d=ImageDraw.Draw(im); random.seed(11)
for i in range(7):
    x=i*W/6-150; d.polygon([(x,0),(x+420,0),(x+180,H),(x-260,H)],fill=P[(i*3+1)%7])
for cx,cy,r in((330,420,300),(1180,330,250),(2010,470,310)):
    for k,q in enumerate((1,.8,.62,.42,.22)): d.ellipse([cx-r*q,cy-r*q,cx+r*q,cy+r*q],fill=P[(k*2+cx//300)%7])
    for a in range(0,360,20): d.line([(cx+r*1.04*math.cos(math.radians(a)),cy+r*1.04*math.sin(math.radians(a))),(cx+r*1.2*math.cos(math.radians(a)),cy+r*1.2*math.sin(math.radians(a)))],fill='#1F2B26',width=14)
for cx,w,t in((260,190,760),(760,260,640),(1300,210,720),(1780,280,650),(2220,180,780)):  # drums
    d.polygon([(cx-w,t),(cx+w,t),(cx+w*.5,H-120),(cx-w*.5,H-120)],fill=P[(cx//200)%7]); d.ellipse([cx-w,t-55,cx+w,t+55],fill='#E8D9B0',outline='#1F2B26',width=12)
    for s in range(-4,5): d.line([(cx+s*w/4.2,t+50),(cx+(s+.5)*w/8.4,H-130)],fill='#1F2B26',width=8)
    y=t+210
    for s in range(-3,3): d.polygon([(cx+s*w/4.6,y),(cx+(s+1)*w/4.6,y),(cx+(s+.5)*w/4.6,y+90)],fill='#C9A227')
for i in range(26): x=i*96; d.polygon([(x,H),(x+96,H),(x+48,H-100)],fill=P[i%7])
grain(im,10,1).save('art/entrance.jpg',quality=92)
# 2 stage side wall: a loose watercolour garden with long blue plumes
W,H=1700,1500; r=np.random.default_rng(5); base=Image.new('RGB',(W,H),'#B9C4C6')
def wash(col,n,box,size,al,seed):
    global base
    rr=random.Random(seed)
    for _ in range(n):
        m=Image.new('L',(W,H),0); g=ImageDraw.Draw(m); cx,cy=rr.uniform(*box[0]),rr.uniform(*box[1]); s=rr.uniform(*size)
        g.polygon([(cx+s*rr.uniform(.6,1.2)*math.cos(t/14*6.283),cy+s*rr.uniform(.6,1.2)*math.sin(t/14*6.283)) for t in range(14)],fill=int(al*rr.uniform(.6,1.2))); base=Image.composite(Image.new('RGB',(W,H),col),base,m.filter(ImageFilter.GaussianBlur(s*.10)))
wash('#DCE3E2',14,((0,W),(0,H)),(200,420),110,1); wash('#8C6A66',10,((900,W),(600,H)),(120,300),90,2); wash('#5E7A5C',16,((0,W),(1000,H)),(90,260),110,3); wash('#3C5B49',12,((900,W),(0,420)),(70,200),110,4)
L=Image.new('RGBA',(W,H),(0,0,0,0)); d=ImageDraw.Draw(L); rr=random.Random(8)
for k in range(46):  # plumes: sweeping strokes, each ends with an eye
    a=rr.uniform(-.25,.95); ln=rr.uniform(500,1050); x0,y0=520+rr.uniform(-30,30),520+rr.uniform(-20,40); pts=[]
    for i in range(40): t=i/39; pts.append((x0+ln*t*math.cos(a+.9*t),y0+ln*t*math.sin(a+.9*t)))
    c=rr.choice([(18,74,128),(20,110,132),(28,96,84),(46,132,150),(14,48,96)])
    for i in range(39): d.line([pts[i],pts[i+1]],fill=(*c,190),width=int(5+18*i/39))
    x,y=pts[-1]
    for q,cc in((44,(40,120,96)),(31,(178,146,60)),(20,(20,92,150)),(10,(10,26,70))): d.ellipse([x-q*.8,y-q,x+q*.8,y+q],fill=(*cc,225))
for i in range(70): x,y=rr.uniform(0,W),rr.uniform(H*.72,H); a=rr.uniform(-2.4,-.7); l=rr.uniform(120,380); d.line([(x,y),(x+l*math.cos(a),y+l*math.sin(a))],fill=rr.choice([(48,84,58,190),(92,120,70,180),(30,60,50,190)]),width=rr.randint(6,20))
L=L.filter(ImageFilter.GaussianBlur(1.6)); base.paste(L,(0,0),L); grain(base,16,2).save('art/plumes.jpg',quality=92)
# 3 VIP painting: abstract strings and horns
W,H=900,1050; im=Image.new('RGB',(W,H),'#A32A1E'); d=ImageDraw.Draw(im)
d.rectangle([0,0,W*.42,H*.6],fill='#1E5E86'); d.polygon([(W*.35,0),(W,0),(W,H*.5),(W*.55,H*.62)],fill='#D89A22'); d.polygon([(0,H*.58),(W*.6,H*.5),(W*.5,H),(0,H)],fill='#2A1E1C')
for cx,cy,q,c in((330,700,210,'#6B3320'),(640,560,170,'#C7682A'),(250,330,140,'#E3B34B')):
    d.ellipse([cx-q,cy-q*.8,cx+q,cy+q*.8],fill=c); d.ellipse([cx-q*.35,cy-q*.3,cx+q*.35,cy+q*.3],fill='#17110F'); d.line([(cx,cy),(cx+q*1.5,cy-q*2.2)],fill='#17110F',width=26)
    for s in(-7,0,7): d.line([(cx+s,cy+q*.6),(cx+q*1.5+s,cy-q*2.2)],fill='#F0DFB6',width=2)
grain(im,14,3).save('art/strings.jpg',quality=92)
s=Image.new('RGB',(1500,500)); [s.paste(Image.open(f'art/{n}.jpg').resize((500,500)),(i*500,0)) for i,n in enumerate(('entrance','plumes','strings'))]; s.save('out/art.jpg')
