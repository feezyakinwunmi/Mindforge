"""Stand-in for the hall mural: our own night garden of broad leaves and orange crane flowers."""
import math,random
from PIL import Image,ImageDraw,ImageFilter
from artkit import grain
W,H=2600,1560; S=1; im=Image.new('RGB',(W,H),'#0b1a1c'); rr=random.Random(21)
def leaf(cx,cy,a,ln,wd,c1,c2,rib,bend=.35):
    """a broad leaf: a curved rib with many side strokes, light on one half"""
    L=Image.new('RGBA',(W,H),(0,0,0,0)); d=ImageDraw.Draw(L); n=150; pts=[]
    for i in range(n+1): t=i/n; b=a+bend*(t-.3); pts.append((cx+ln*t*math.cos(b),cy+ln*t*math.sin(b)))
    for i in range(4,n): 
        t=i/n; w=wd*math.sin(math.pi*min(1,t**.75))**.8; x,y=pts[i]; dx,dy=pts[i+1][0]-pts[i-1][0],pts[i+1][1]-pts[i-1][1]; q=math.hypot(dx,dy); ux,uy=dx/q,dy/q
        for s,c in((1,c1),(-1,c2)):
            k=rr.uniform(.80,1.12)*(1-.22*(i%19<2)); ex=x+(-uy*s*.9+ux*.42)*w; ey=y+(ux*s*.9+uy*.42)*w; d.line([(x,y),(ex,ey)],fill=tuple(int(min(255,v*k)) for v in c)+(255,),width=int(ln/n*1.9)+2)
    d.line(pts,fill=(*rib,255),width=9,joint='curve'); L=L.filter(ImageFilter.GaussianBlur(1.1)); im.paste(L,(0,0),L)
def petal(cx,cy,a,ln,wd,c1,c2):
    L=Image.new('RGBA',(W,H),(0,0,0,0)); d=ImageDraw.Draw(L); n=60
    for k in range(9):
        f=1-k/9; c=tuple(int(c1[j]*(k/8)+c2[j]*(1-k/8)) for j in range(3)); up,dn=[],[]
        for i in range(n+1): t=i/n; b=a+.16*(t-.5); x,y=cx+ln*t*math.cos(b),cy+ln*t*math.sin(b); w=wd*f*math.sin(math.pi*t**.7)**1.1; up.append((x-math.sin(b)*w,y+math.cos(b)*w)); dn.append((x+math.sin(b)*w*.75,y-math.cos(b)*w*.75))
        d.polygon(up+dn[::-1],fill=(*c,255))
    L=L.filter(ImageFilter.GaussianBlur(1.3)); im.paste(L,(0,0),L)
D=math.radians; g=[((38,84,58),(22,58,44)),((66,112,72),(38,82,58)),((26,66,62),(14,42,44)),((92,134,84),(52,98,66))]
for x,y,a,l,w,c in((200,1500,-112,1050,150,2),(980,1560,-70,1200,170,2),(1500,1500,-120,900,150,2),(2300,1560,-105,1150,170,2),(2600,1100,-160,800,140,2),(1500,700,-30,700,120,2),(480,1400,-96,1250,190,1),(1180,1430,-38,900,150,0),(860,1500,-128,1000,170,0),(1980,1560,-82,1150,180,1),(2380,1500,-55,700,140,0),(60,1200,-60,800,140,0),(1350,1560,-92,820,140,3),(2560,1560,-120,820,130,3)): leaf(x,y,D(a),l,w,*g[c],(134,160,104),rr.uniform(-.5,.5))
for i in range(120): x=rr.uniform(0,W); y=H+20; a=D(rr.uniform(-130,-50)); petal(x,y,a,rr.uniform(160,430),rr.uniform(8,16),(70,120,80),(24,60,46))
for cx,cy,q in((620,1130,1.0),(1840,860,.92)):  # crane flowers
    petal(cx-520*q,cy+70*q,D(-7),620*q,44*q,(150,120,66),(74,96,60))
    for a,l,w in((-150,560,58),(-128,700,66),(-104,760,70),(-80,740,68),(-55,640,62),(-30,520,54)): petal(cx,cy,D(a+(12 if cx>1000 else 0)),l*q,w*q,(246,184,82),(190,92,26))
    for a,l in((-22,470),(-12,400)): petal(cx,cy,D(a),l*q,30*q,(120,84,150),(52,44,104))
grain(im,14,9).save('art/garden.jpg',quality=93); im.resize((900,540)).save('out/garden.jpg')
