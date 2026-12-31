"""Camera work. python3 shoot.py still NAME px,py,pz tx,ty,tz LENS WxH SPP  |  see shots.py for the full lists"""
import sys,time,os; sys.path.insert(0,'/home/claude/native')
from kit import *; import place
OUT='/home/claude/native/out/'
def scene():
    bpy.ops.wm.read_factory_settings(use_empty=True); s=bpy.context.scene; s.render.engine='CYCLES'; c=s.cycles; c.use_denoising=True; c.denoiser='OPENIMAGEDENOISE'
    c.max_bounces=6; c.diffuse_bounces=3; c.glossy_bounces=3; c.transmission_bounces=2; c.transparent_max_bounces=10; c.caustics_reflective=c.caustics_refractive=False; c.sample_clamp_indirect=4; c.sample_clamp_direct=30; c.use_adaptive_sampling=True; c.adaptive_threshold=.04; c.use_light_tree=True
    s.render.use_persistent_data=True; s.view_settings.view_transform='AgX'; s.view_settings.look='AgX - Medium High Contrast'; s.view_settings.exposure=.95; s.render.image_settings.file_format='JPEG'; s.render.image_settings.quality=94
    place.sky(); place.build(); o=bpy.data.objects.new('c',bpy.data.cameras.new('c')); s.collection.objects.link(o); s.camera=o; o.data.clip_start=.02; o.data.clip_end=900; return s
def snap(s,name,pos,to,lens,res,spp,fmt='jpg'):
    f=OUT+name+'.'+fmt; os.makedirs(os.path.dirname(f),exist_ok=True)
    if os.path.exists(f) and '--new' not in sys.argv: return
    c=s.camera; c.data.type='PERSP'; c.data.sensor_fit='AUTO'; c.data.lens=lens; c.location=pos; c.rotation_euler=(Vector(to)-Vector(pos)).to_track_quat('-Z','Y').to_euler(); s.render.resolution_x,s.render.resolution_y=res; s.cycles.samples=spp; s.render.filepath=f; t=time.time(); bpy.ops.render.render(write_still=True); print(name,round(time.time()-t,1),flush=True)
def pano(s,name,pos,res,spp):
    """a full 360 picture. The middle of it looks along +y"""
    f=OUT+name+'.jpg'; os.makedirs(os.path.dirname(f),exist_ok=True)
    if os.path.exists(f) and '--new' not in sys.argv: return
    c=s.camera; c.data.type='PANO'; c.data.panorama_type='EQUIRECTANGULAR'; c.location=pos; c.rotation_euler=(R(90),0,0); s.render.resolution_x,s.render.resolution_y=res; s.cycles.samples=spp; s.render.filepath=f; t=time.time(); bpy.ops.render.render(write_still=True); print(name,round(time.time()-t,1),flush=True)
if __name__=='__main__' and sys.argv[1]=='test':
    s=scene(); print('faces',sum(len(o.data.polygons) for o in bpy.data.objects if o.type=='MESH')); r=(900,560)
    for n,p,t,l in (('ext',(-1.6,-19.5,.75),(-.9,0,1.25),25),('hall',(1.0,1.2,1.65),(12,9,1.3),20),('hall2',(14.4,2.4,1.7),(5,10,1.3),20),('lng',(12.9,6.6,1.6),(17.5,10,1.1),20),('bar',(12.6,5.2,1.5),(18,2.6,1.35),24),('booth',(6.0,3.0,1.55),(10.4,.4,.95),22),('patio',(-1.0,-3.4,1.6),(-4.2,3.4,1.1),20),('terr',(-.8,-3.4,1.6),(12,-1.6,1.2),22),('vip',(6.3,11.8,1.6),(2.6,15.6,1.1),20),('wide',(4,-27,2.2),(5,0,1.6),26)):
        if len(sys.argv)<3 or n in sys.argv[2].split(','): snap(s,'t/'+n,p,t,l,r,14)

# ---------------------------------------------------------------- the real shoot
PANOS=dict(hall=(4.3,5.6,1.6),stage=(13.9,6.75,1.6),terrace=(-.55,-2.75,1.6),garden=(9.3,-3.75,1.6),vip=(4.0,12.95,1.5))
PATH=[((4.6,-28,1.6),(3.4,0,1.7)),((1.6,-22,1.1),(1.2,0,1.6)),((-2.0,-17.0,.75),(-1.2,0,1.5)),((-2.95,-11.5,1.25),(-1.7,1,1.6)),((-2.9,-6.2,1.65),(-1.6,3,1.35)),((-2.0,-2.2,1.65),(1.2,3,1.35)),((-.95,1.0,1.63),(6,4.6,1.2)),((.5,1.75,1.62),(9,6.6,1.15))]
def along(t):
    """a smooth walk through the PATH points (Catmull-Rom)"""
    n=len(PATH)-1; k=min(int(t*n),n-1); u=t*n-k; P=[PATH[max(0,min(n,k+d))] for d in(-1,0,1,2)]
    return [Vector([.5*((2*P[1][w][i])+(-P[0][w][i]+P[2][w][i])*u+(2*P[0][w][i]-5*P[1][w][i]+4*P[2][w][i]-P[3][w][i])*u*u+(-P[0][w][i]+3*P[1][w][i]-3*P[2][w][i]+P[3][w][i])*u**3) for i in range(3)]) for w in(0,1)]
N=24
def seat_views():
    """what you see when you sit down at each table"""
    P=place; V=[]
    for t in P.HALL: V.append((t['id'],t['x'],t['y'],(10.05,12.4,.9) if t['x']<12 else (15.5,10.5,1.0),1.0,1.32,21))
    for t in P.BOOTH: V.append((t['id'],t['x'],t['y']+.1,(t['x']+(2.4 if t['x']<8 else -1.5),9,1.0),.55,1.38,20))
    for t in P.TERRACE: V.append((t['id'],t['x'],t['y'],(t['x']+3.2,-9,.75),1.0,1.28,21))
    for t in P.GARDEN: V.append((t['id'],t['x'],t['y'],(t['x']-1.8,0,1.25),1.0,1.25,21))
    V+=[('H1',3.8,9.75,(12,8.2,1.1),1.95,1.55,21),('L1',15.6,9.2,(14.9,10.9,1.15),1.5,1.35,19),('LT',-3.0,1.6,(-2.4,4,1.0),2.6,1.5,20),('VIP',3.9,14.0,(3.6,16.6,1.25),2.1,1.5,19)]; return V
if __name__=='__main__' and sys.argv[1]=='all':
    s=scene(); s.cycles.use_adaptive_sampling=False; todo=sys.argv[2].split(',')
    for w in todo:
        if w=='walk':
            for order in(range(0,N,2),range(1,N,2)):
                for i in order: p,q=along(i/(N-1)); snap(s,f'walk/l{i:02d}',p,q,24,(1088,612),13)
        if w=='walkp':
            for i in range(N): p,q=along(i/(N-1)); snap(s,f'walk/p{i:02d}',p,q,23,(540,960),11)
        if w=='seats':
            for n,x,y,to,back,z,lens in seat_views():
                d=Vector((to[0]-x,to[1]-y,0)).normalized(); snap(s,f'seat/{n}',(x-d.x*back,y-d.y*back,z),to,lens,(760,494),10)
        if w=='still': snap(s,'stage',(7.9,5.2,1.55),(10.6,12.6,1.35),24,(1600,900),14)
        if w in PANOS: pano(s,'pano/'+w,PANOS[w],(3584,1792),9)
if __name__=='__main__' and sys.argv[1]=='probe':
    s=scene(); s.cycles.use_adaptive_sampling=False
    for i in(23,): p,q=along(i/(N-1)); snap(s,f't/w{i}',p,q,24,(576,324),10)
    V={v[0]:v for v in seat_views()}
    for n in('3','6','H1'): _,x,y,to,back,z,lens=V[n]; d=Vector((to[0]-x,to[1]-y,0)).normalized(); snap(s,f't/s{n}',(x-d.x*back,y-d.y*back,z),to,lens,(576,324),10)
