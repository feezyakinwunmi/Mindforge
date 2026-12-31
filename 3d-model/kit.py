"""Small modelling kit: shapes, procedural materials, furniture and plants. Units are metres."""
import bpy, math, random
import numpy as np
from mathutils import Vector, Matrix
R=math.radians
# ---------------------------------------------------------------- materials
MATS={}
def nodes(name):
    m=bpy.data.materials.new(name); m.use_nodes=True; t=m.node_tree
    b=next(n for n in t.nodes if n.type=='BSDF_PRINCIPLED'); return m,t,b
def mat(name,col=None,rough=.5,metal=0,**k):
    if name in MATS: return MATS[name]
    m,t,b=nodes(name); b.inputs['Base Color'].default_value=(*col,1); b.inputs['Roughness'].default_value=rough; b.inputs['Metallic'].default_value=metal
    for a,v in k.items(): b.inputs[a.replace('_',' ')].default_value=v
    MATS[name]=m; return m
def glow(name,col,power):
    if name in MATS: return MATS[name]
    m=bpy.data.materials.new(name); m.use_nodes=True; t=m.node_tree; t.nodes.clear(); e=t.nodes.new('ShaderNodeEmission'); e.inputs[0].default_value=(*col,1); e.inputs[1].default_value=power
    t.links.new(e.outputs[0],t.nodes.new('ShaderNodeOutputMaterial').inputs[0]); MATS[name]=m; return m
def link(t,a,b): t.links.new(a,b)
def coords(t,mode='world',swap=None,scale=(1,1,1)):
    """a vector for textures. swap 'wall' = run bricks along the wall and up it"""
    N=t.nodes.new
    p=N('ShaderNodeNewGeometry').outputs['Position'] if mode=='world' else N('ShaderNodeTexCoord').outputs['Object']
    if swap:
        s=N('ShaderNodeSeparateXYZ'); link(t,p,s.inputs[0]); c=N('ShaderNodeCombineXYZ')
        if swap=='wall': a=N('ShaderNodeMath'); link(t,s.outputs[0],a.inputs[0]); link(t,s.outputs[1],a.inputs[1]); link(t,a.outputs[0],c.inputs[0]); link(t,s.outputs[2],c.inputs[1])
        if swap=='yx': link(t,s.outputs[1],c.inputs[0]); link(t,s.outputs[0],c.inputs[1])
        if swap=='xz': link(t,s.outputs[0],c.inputs[0]); link(t,s.outputs[2],c.inputs[1])
        p=c.outputs[0]
    v=N('ShaderNodeVectorMath'); v.operation='MULTIPLY'; link(t,p,v.inputs[0]); v.inputs[1].default_value=scale; return v.outputs[0]
def noise(t,vec,scale,detail=5,dist=0):
    n=t.nodes.new('ShaderNodeTexNoise'); link(t,vec,n.inputs['Vector']); n.inputs['Scale'].default_value=scale; n.inputs['Detail'].default_value=detail; n.inputs['Distortion'].default_value=dist; return n.outputs[0]
def ramp(t,f,*stops):
    r=t.nodes.new('ShaderNodeValToRGB'); e=r.color_ramp.elements
    while len(e)<len(stops): e.new(.5)
    for x,(p,c) in zip(e,stops): x.position=p; x.color=(*c,1)
    link(t,f,r.inputs[0]); return r.outputs[0]
def mix(t,a,b,f,kind='MIX'):
    m=t.nodes.new('ShaderNodeMix'); m.data_type='RGBA'; m.blend_type=kind
    fi=[i for i in m.inputs if i.name=='Factor' and i.type=='VALUE'][0]; A=[i for i in m.inputs if i.name=='A' and i.type=='RGBA'][0]; B=[i for i in m.inputs if i.name=='B' and i.type=='RGBA'][0]
    (link(t,f,fi) if not isinstance(f,(int,float)) else setattr(fi,'default_value',f)); link(t,a,A); link(t,b,B); return [o for o in m.outputs if o.type=='RGBA'][0]
def bump(t,b,h,s=.3,d=.01):
    n=t.nodes.new('ShaderNodeBump'); n.inputs['Strength'].default_value=s; n.inputs['Distance'].default_value=d; link(t,h,n.inputs['Height']); link(t,n.outputs[0],b.inputs['Normal'])
def rough(t,b,f,lo,hi):
    r=t.nodes.new('ShaderNodeMapRange'); r.inputs['From Min'].default_value=.3; r.inputs['From Max'].default_value=.7; r.inputs['To Min'].default_value=lo; r.inputs['To Max'].default_value=hi; link(t,f,r.inputs['Value']); link(t,r.outputs[0],b.inputs['Roughness'])
def bricks(name,c1,c2,mortar,w,h,gap,vec=None,r=(.4,.6),grain=(1,14,1),b_=.4,offset=.5,mode='world'):
    """planks, tiles, stone cladding and paving are all this one pattern"""
    if name in MATS: return MATS[name]
    m,t,b=nodes(name); v=coords(t,mode,vec); k=t.nodes.new('ShaderNodeTexBrick'); link(t,v,k.inputs['Vector'])
    for a,x in (('Color1',(*c1,1)),('Color2',(*c2,1)),('Mortar',(*mortar,1)),('Scale',1),('Mortar Size',gap),('Mortar Smooth',.2),('Brick Width',w),('Row Height',h)): k.inputs[a].default_value=x
    k.offset=offset; g=t.nodes.new('ShaderNodeVectorMath'); g.operation='MULTIPLY'; link(t,v,g.inputs[0]); g.inputs[1].default_value=grain
    n=noise(t,g.outputs[0],2.2,8,.4); shade=ramp(t,n,(.25,(.45,.45,.45)),(.75,(1,1,1))); link(t,mix(t,k.outputs[0],shade,.75,'MULTIPLY'),b.inputs['Base Color']); rough(t,b,n,*r)
    s=t.nodes.new('ShaderNodeMath'); s.operation='SUBTRACT'; link(t,n,s.inputs[0]); link(t,k.outputs[1],s.inputs[1]); bump(t,b,s.outputs[0],b_,.008); MATS[name]=m; return m
def wood(name,dark,light,rgh=.38,mode='object',stretch=(3,3,.5)):
    if name in MATS: return MATS[name]
    m,t,b=nodes(name); v=coords(t,mode,None,stretch); n=noise(t,v,5,7,1.2); link(t,ramp(t,n,(.3,dark),(.7,light)),b.inputs['Base Color']); b.inputs['Roughness'].default_value=rgh; bump(t,b,n,.12,.004); MATS[name]=m; return m
def marble(name,base,vein,scale=1.4,rgh=.12):
    if name in MATS: return MATS[name]
    m,t,b=nodes(name); v=coords(t,'world'); n=noise(t,v,scale,9,2.2); link(t,ramp(t,n,(.40,base),(.485,vein),(.52,tuple(x*.9 for x in base)),(.7,base)),b.inputs['Base Color']); b.inputs['Roughness'].default_value=rgh; MATS[name]=m; return m
def picture(name,path,rgh=.7,power=0):
    if name in MATS: return MATS[name]
    m,t,b=nodes(name); i=t.nodes.new('ShaderNodeTexImage'); i.image=bpy.data.images.load(path); link(t,i.outputs[0],b.inputs['Base Color']); b.inputs['Roughness'].default_value=rgh; MATS[name]=m; return m
def glass(name='glass',tint=(.93,.97,.95)):
    """thin window glass: see through it, with a reflection. Costs almost nothing to render"""
    if name in MATS: return MATS[name]
    m=bpy.data.materials.new(name); m.use_nodes=True; t=m.node_tree; t.nodes.clear(); N=t.nodes.new
    a,g,x,f,o=N('ShaderNodeBsdfTransparent'),N('ShaderNodeBsdfGlossy'),N('ShaderNodeMixShader'),N('ShaderNodeFresnel'),N('ShaderNodeOutputMaterial')
    a.inputs[0].default_value=(*tint,1); g.inputs['Roughness'].default_value=.0; f.inputs[0].default_value=1.45; link(t,f.outputs[0],x.inputs[0]); link(t,a.outputs[0],x.inputs[1]); link(t,g.outputs[0],x.inputs[2]); link(t,x.outputs[0],o.inputs[0]); MATS[name]=m; return m
def slats(name='slats'):
    """the stage wall: square panels of thin wood strips, each panel turned its own way"""
    if name in MATS: return MATS[name]
    m,t,b=nodes(name); N=t.nodes.new; v=coords(t,'world','xz',(1/1.05,1/1.05,1))
    fl=N('ShaderNodeVectorMath'); fl.operation='FLOOR'; link(t,v,fl.inputs[0]); w=N('ShaderNodeTexWhiteNoise'); w.noise_dimensions='2D'; link(t,fl.outputs[0],w.inputs['Vector'])
    def M(op,a,c=None):
        n=N('ShaderNodeMath'); n.operation=op
        for i,q in enumerate((a,c)):
            if q is None: continue
            if isinstance(q,(int,float)): n.inputs[i].default_value=q
            else: link(t,q,n.inputs[i])
        return n.outputs[0]
    an=M('MULTIPLY',M('FLOOR',M('MULTIPLY',w.outputs[0],4)),R(45)); s=N('ShaderNodeSeparateXYZ'); link(t,v,s.inputs[0])
    st=M('MULTIPLY',M('ADD',M('MULTIPLY',s.outputs[0],M('COSINE',an)),M('MULTIPLY',s.outputs[1],M('SINE',an))),19); fr=M('ABSOLUTE',M('SUBTRACT',M('FRACT',st),.5))
    idn=N('ShaderNodeTexWhiteNoise'); idn.noise_dimensions='2D'; cc=N('ShaderNodeCombineXYZ'); link(t,M('FLOOR',st),cc.inputs[0]); link(t,w.outputs[0],cc.inputs[1]); link(t,cc.outputs[0],idn.inputs['Vector'])
    base=ramp(t,idn.outputs[0],(0,(.36,.19,.075)),(1,(.62,.38,.17))); gap=ramp(t,fr,(.36,(1,1,1)),(.47,(.10,.08,.07))); link(t,mix(t,base,gap,1,'MULTIPLY'),b.inputs['Base Color']); b.inputs['Roughness'].default_value=.45
    bump(t,b,M('SUBTRACT',.5,fr),.8,.02); MATS[name]=m; return m
def rug(name='rug'):
    if name in MATS: return MATS[name]
    m,t,b=nodes(name); v=coords(t,'world'); vo=t.nodes.new('ShaderNodeTexVoronoi'); link(t,v,vo.inputs['Vector']); vo.inputs['Scale'].default_value=7; vo.distance='MANHATTAN'
    link(t,ramp(t,vo.outputs[0],(.0,(.35,.22,.10)),(.22,(.30,.018,.02)),(.45,(.03,.03,.09)),(.7,(.32,.02,.03))),b.inputs['Base Color']); b.inputs['Roughness'].default_value=.95; MATS[name]=m; return m
def leafmat(name,a,b2):
    if name in MATS: return MATS[name]
    m,t,b=nodes(name); i=t.nodes.new('ShaderNodeObjectInfo'); v=coords(t,'object'); n=noise(t,v,9,2); link(t,ramp(t,n,(.3,a),(.7,b2)),b.inputs['Base Color']); b.inputs['Roughness'].default_value=.5
    tr=t.nodes.new('ShaderNodeBsdfTranslucent'); tr.inputs[0].default_value=(b2[0]*1.5,b2[1]*1.6,b2[2],1); x=t.nodes.new('ShaderNodeMixShader'); x.inputs[0].default_value=.3; o=next(q for q in t.nodes if q.type=='OUTPUT_MATERIAL'); link(t,b.outputs[0],x.inputs[1]); link(t,tr.outputs[0],x.inputs[2]); link(t,x.outputs[0],o.inputs[0]); MATS[name]=m; return m
# ---------------------------------------------------------------- shapes
def own(o,m,smooth=False):
    if m: o.data.materials.clear(); o.data.materials.append(m)
    if smooth: o.data.polygons.foreach_set('use_smooth',[True]*len(o.data.polygons))
    return o
def obj(name,v,f,m=None,smooth=False):
    d=bpy.data.meshes.new(name); d.from_pydata([tuple(x) for x in v],[],f); d.update(); o=bpy.data.objects.new(name,d); bpy.context.collection.objects.link(o); return own(o,m,smooth)
def box(x0,x1,y0,y1,z0,z1,m,bev=0,seg=2,rot=None):
    c=((x0+x1)/2,(y0+y1)/2,(z0+z1)/2); a,b,h=(x1-x0)/2,(y1-y0)/2,(z1-z0)/2
    v=[(sx*a,sy*b,sz*h) for sx in(-1,1) for sy in(-1,1) for sz in(-1,1)]; o=obj('box',v,[(0,1,3,2),(4,6,7,5),(0,4,5,1),(2,3,7,6),(0,2,6,4),(1,5,7,3)],m); o.location=c
    if rot: o.rotation_euler=rot
    if bev: k=o.modifiers.new('b','BEVEL'); k.width=bev; k.segments=seg; bake(o,True)
    return o
def bake(o,smooth=False):
    dg=bpy.context.evaluated_depsgraph_get(); d=bpy.data.meshes.new_from_object(o.evaluated_get(dg)); o.modifiers.clear(); o.data=d
    if smooth: d.polygons.foreach_set('use_smooth',[True]*len(d.polygons))
def cushion(x0,x1,y0,y1,z0,z1,m,rot=None,puff=.5):
    """a soft cushion: rounded box with a swollen middle"""
    o=box(x0,x1,y0,y1,z0,z1,m,min(x1-x0,y1-y0,z1-z0)*puff*.96,5,rot); return o
def lathe(profile,m,loc=(0,0,0),n=32,cap=True):
    v=[];f=[]
    for r,z in profile: v+=[(r*math.cos(6.28319*i/n),r*math.sin(6.28319*i/n),z) for i in range(n)]
    for j in range(len(profile)-1): f+=[(j*n+i,j*n+(i+1)%n,(j+1)*n+(i+1)%n,(j+1)*n+i) for i in range(n)]
    if cap: f+=[tuple(range(n))[::-1],tuple(range((len(profile)-1)*n,len(profile)*n))]
    o=obj('lathe',v,f,m,True); o.location=loc; return o
def rod(pts,r,m,res=6,closed=False,smooth=True):
    """a bent rod through points"""
    c=bpy.data.curves.new('rod','CURVE'); c.dimensions='3D'; c.bevel_depth=r; c.bevel_resolution=2; c.resolution_u=res; c.use_fill_caps=True
    s=c.splines.new('NURBS' if smooth and len(pts)>2 else 'POLY'); s.points.add(len(pts)-1)
    for p,q in zip(s.points,pts): p.co=(*q,1)
    if s.type=='NURBS': s.order_u=3; s.use_endpoint_u=not closed
    s.use_cyclic_u=closed; o=bpy.data.objects.new('rod',c); bpy.context.collection.objects.link(o)
    d=bpy.data.meshes.new_from_object(o.evaluated_get(bpy.context.evaluated_depsgraph_get())); bpy.data.objects.remove(o); q=bpy.data.objects.new('rod',d); bpy.context.collection.objects.link(q); return own(q,m,True)
def quad(p,m,uv=True):
    """one flat picture: corners bottom-left, bottom-right, top-right, top-left"""
    o=obj('quad',p,[(0,1,2,3)],m); l=o.data.uv_layers.new()
    for i,u in enumerate(((0,0),(1,0),(1,1),(0,1))): l.data[i].uv=u
    return o
def prefab(make):
    """run a function that builds objects, weld them into one mesh, and hand it back for re-use"""
    before=set(bpy.data.objects); make(); new=[o for o in bpy.data.objects if o not in before]
    vs,fs,mi,sm,mats=[],[],[],[],[]
    bpy.context.view_layer.update()
    for o in new:
        k=len(vs); M=o.matrix_world; vs+=[tuple(M@x.co) for x in o.data.vertices]; ms=[]
        for m in o.data.materials:
            if m not in mats: mats.append(m)
            ms.append(mats.index(m))
        for p in o.data.polygons: fs.append([k+i for i in p.vertices]); mi.append(ms[p.material_index] if ms else 0); sm.append(p.use_smooth)
    for o in new: bpy.data.objects.remove(o)
    d=bpy.data.meshes.new('prefab'); d.from_pydata(vs,[],fs); [d.materials.append(m) for m in mats]; d.polygons.foreach_set('material_index',mi); d.polygons.foreach_set('use_smooth',sm); d.update(); return d
def put(mesh,loc,turn=0,scale=1,tilt=(0,0)):
    o=bpy.data.objects.new('i',mesh); bpy.context.collection.objects.link(o); o.location=loc; o.rotation_euler=(R(tilt[0]),R(tilt[1]),R(turn)); o.scale=(scale,)*3 if isinstance(scale,(int,float)) else scale; return o
def lamp(loc,watts,col=(1,.72,.42),size=.05,kind='POINT',to=None,angle=70,blend=.8,area=None):
    l=bpy.data.lights.new('l',kind); l.energy=watts; l.color=col
    if kind=='AREA': l.shape='RECTANGLE'; l.size,l.size_y=area
    else: l.shadow_soft_size=size
    if kind=='SPOT': l.spot_size=R(angle); l.spot_blend=blend
    o=bpy.data.objects.new('l',l); bpy.context.collection.objects.link(o); o.location=loc
    if to: o.rotation_euler=(Vector(to)-Vector(loc)).to_track_quat('-Z','Y').to_euler()
    if kind=='AREA': o.visible_camera=False; o.visible_glossy=False
    return o
# ---------------------------------------------------------------- plants
def leaves(name,pos,size,m,seed=0,up=None,narrow=.45):
    """many small folded leaves at the given points, as one mesh"""
    g=np.random.default_rng(seed); n=len(pos); a=g.normal(size=(n,3)); 
    if up is not None: a=a*.55+up
    a/=np.linalg.norm(a,axis=1,keepdims=True); b=np.cross(a,g.normal(size=(n,3))); b/=np.linalg.norm(b,axis=1,keepdims=True); c=np.cross(a,b); s=size*g.uniform(.65,1.25,(n,1))
    v=np.stack([pos,pos+a*s*.5+b*s*narrow+c*s*.12,pos+a*s,pos+a*s*.5-b*s*narrow+c*s*.12],1).reshape(-1,3); i=np.arange(n)*4; f=np.concatenate([np.stack([i,i+1,i+2],1),np.stack([i,i+2,i+3],1)])
    d=bpy.data.meshes.new(name); d.from_pydata(v.tolist(),[],f.tolist()); d.materials.append(m); d.update(); return d
def crazy(name='crazy'):
    """natural stone laid in random pieces, each its own shade"""
    if name in MATS: return MATS[name]
    m,t,b=nodes(name); v=coords(t,'world'); w=noise(t,v,1.6,3); N=t.nodes.new; a=N('ShaderNodeVectorMath'); a.operation='ADD'; q=N('ShaderNodeVectorMath'); q.operation='SCALE'; link(t,w,q.inputs[0]); q.inputs['Scale'].default_value=.12; link(t,v,a.inputs[0]); link(t,q.outputs[0],a.inputs[1])
    e,c=N('ShaderNodeTexVoronoi'),N('ShaderNodeTexVoronoi'); e.feature='DISTANCE_TO_EDGE'
    for k in(e,c): link(t,a.outputs[0],k.inputs['Vector']); k.inputs['Scale'].default_value=2.3; k.voronoi_dimensions='2D'
    s=N('ShaderNodeSeparateColor'); link(t,c.outputs['Color'],s.inputs[0]); tone=ramp(t,s.outputs[0],(0,(.30,.19,.12)),(.3,(.42,.30,.19)),(.6,(.33,.24,.19)),(1,(.24,.20,.18))); n=noise(t,v,7,9,.6)
    col=mix(t,tone,ramp(t,n,(.25,(.5,.5,.5)),(.75,(1.0,1.0,1.0))),.8,'MULTIPLY'); gap=ramp(t,e.outputs[0],(.012,(.16,.14,.12)),(.035,(1,1,1))); link(t,mix(t,col,gap,1,'MULTIPLY'),b.inputs['Base Color']); rough(t,b,n,.38,.62); bump(t,b,ramp(t,e.outputs[0],(.0,(0,0,0)),(.05,(1,1,1))),.6,.012); MATS[name]=m; return m
