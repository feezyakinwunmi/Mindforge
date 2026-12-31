"""Everything around the building that a drone would see: the carved name, gate, wall, road, trees, parked cars."""
from kit import *
import furniture as F, sys
GROUND=-1.1
def cars_first():
    """the parked cars come from our own car builder. Called before anything else so material names stay apart"""
    sys.path.insert(0,'/home/claude/asty/cars')
    try: import fleet,studio
    except Exception as e: print('no cars',e); return []
    out=[]
    for n,p,k in(('suv',(.012,.014,.018),.5),('saloon',(.42,.43,.45),.6)):
        root=fleet.CARS[n](); studio.tune(p,k)
        bpy.context.view_layer.update()
        for o in root.children:
            if o.data.materials and o.data.materials[0] and o.data.materials[0].name=='paint': q=bpy.data.materials['paint'].copy(); q.name='paint_'+n; o.data.materials.clear(); o.data.materials.append(q)
        out.append(root)
    return out
def carved_name():
    """THE NATIVE, clipped out of flowering hedge on a bed of white stones, tilted towards the road"""
    c=bpy.data.curves.new('n','FONT'); c.body='THE NATIVE'; c.size=2.55; c.extrude=.17; c.offset=.055; c.bevel_depth=.05; c.bevel_resolution=2; c.space_character=1.10; c.align_x='CENTER'; c.align_y='CENTER'
    o=bpy.data.objects.new('n',c); bpy.context.collection.objects.link(o); d=bpy.data.meshes.new_from_object(o.evaluated_get(bpy.context.evaluated_depsgraph_get())); bpy.data.objects.remove(o); d.calc_loop_triangles()
    V=np.array([v.co for v in d.vertices]); T=np.array([t.vertices for t in d.loop_triangles]); a,b,e=V[T[:,0]],V[T[:,1]],V[T[:,2]]; area=np.linalg.norm(np.cross(b-a,e-a),axis=1); g=np.random.default_rng(2)
    def spread(n): i=g.choice(len(T),n,p=area/area.sum()); u=g.random((n,2)); u=np.where(u.sum(1,keepdims=True)>1,1-u,u); return a[i]+u[:,:1]*(b[i]-a[i])+u[:,1:]*(e[i]-a[i])
    P=spread(46000)+g.normal(0,.018,(46000,3)); q=spread(420); q=q[q[:,2]>0]; q=np.repeat(q,9,0)+g.normal(0,.022,(len(q)*9,3))+[0,0,.05]
    core=bpy.data.objects.new('core',d); bpy.context.collection.objects.link(core); own(core,mat('inner',(.008,.018,.006),1)); core.scale=(1,1,.85)
    hedge=bpy.data.objects.new('l',leaves('l',P,.075,leafmat('carved',(.030,.105,.018),(.085,.24,.035)),1,np.array([0,0,.6]))); bloom=bpy.data.objects.new('f',leaves('f',q,.05,mat('petal',(.62,.045,.055),.6),4))
    stones,t,s=nodes('pebbles'); v=coords(t,'object'); k=t.nodes.new('ShaderNodeTexVoronoi'); link(t,v,k.inputs['Vector']); k.inputs['Scale'].default_value=16; link(t,ramp(t,k.outputs[0],(.15,(.80,.78,.74)),(.75,(.34,.32,.30))),s.inputs['Base Color']); s.inputs['Roughness'].default_value=.7; bump(t,s,k.outputs[0],.9,-.02)
    bed=box(-7.6,7.6,-1.65,1.65,-.42,-.17,stones,.10,3); kerb=box(-7.75,7.75,-1.8,1.8,-.9,-.26,mat('kerbstone',(.42,.40,.37),.7),.05,2); e0=bpy.data.objects.new('bed',None); bpy.context.collection.objects.link(e0)
    for x in(hedge,bloom): bpy.context.collection.objects.link(x)
    for x in(core,hedge,bloom,bed,kerb): x.parent=e0
    e0.location=(-6.6,-22.3,GROUND+.78); e0.rotation_euler=(R(17),0,0)
    for i in range(6): x=-13.2+i*2.65; lamp((x,-25.0,GROUND+.35),75,(1,.86,.62),.06,'SPOT',(x,-22.3,GROUND+.9),105); lathe([(.05,0),(.06,.12),(0,.13)],F.BLACK,(x,-25.1,GROUND),12)
def solar():
    """dark blue panels along the back half of the roof"""
    m,t,b=nodes('panel'); v=coords(t,'object'); k=t.nodes.new('ShaderNodeTexBrick'); link(t,v,k.inputs['Vector']); k.offset=0
    for a,x in(('Color1',(.010,.018,.060,1)),('Color2',(.014,.024,.075,1)),('Mortar',(.20,.22,.26,1)),('Scale',1),('Mortar Size',.010),('Brick Width',.33),('Row Height',.33)): k.inputs[a].default_value=x
    link(t,k.outputs[0],b.inputs['Base Color']); b.inputs['Roughness'].default_value=.16; p=prefab(lambda:box(-.5,.5,-.98,.98,0,.04,m))
    for i in range(16):
        for j in range(2): y=9.2+j*2.05; put(p,(1.6+i*1.03,y,5.02+(y+1.35)/18.95*.58+.06),0,1,(1.75,0))
def build(cars):
    paver=MATS['paver']; asphalt=bricks('asphalt',(.030,.030,.032),(.026,.026,.028),(.026,.026,.028),50,50,0,None,(.6,.85),(6,6,1),.3); white=mat('paint white',(.70,.69,.65),.7); cream=MATS['creamwall']; metal=mat('darkmetal',(.04,.042,.046),.45,.5); grass=MATS['grass']
    # the last of the sunset, low from the left, so the grounds are not black from the air
    l=bpy.data.lights.new('sunset','SUN'); l.energy=.85; l.angle=.6; l.color=(1,.70,.52); o=bpy.data.objects.new('sunset',l); bpy.context.collection.objects.link(o); o.rotation_euler=(R(48),R(-34),0)
    l=bpy.data.lights.new('skyfill','SUN'); l.energy=.55; l.angle=2.4; l.color=(.55,.70,1); o=bpy.data.objects.new('skyfill',l); bpy.context.collection.objects.link(o)
    # the ground: grass everywhere, paving in front, kerbs, road
    box(-300,320,-300,330,GROUND-.3,GROUND-.03,grass); box(-15,26,-31,-9.6,GROUND-.2,GROUND,paver); box(2.6,9.4,-36.4,-31,GROUND-.2,GROUND,paver)
    box(-300,320,-46,-37,GROUND-.2,GROUND-.02,asphalt); [box(-120+i*6,-117+i*6,-41.6,-41.4,GROUND-.02,GROUND-.012,white) for i in range(42)]
    for x0,x1 in((-300,2.4),(9.6,320)): box(x0,x1,-37.0,-36.7,GROUND-.2,GROUND+.10,white)
    box(-15,26,-19.0,-18.75,GROUND,GROUND+.006,metal); box(-15.2,-15,-31,-9,GROUND-.1,GROUND+.12,white); box(26,26.2,-31,-9,GROUND-.1,GROUND+.12,white)
    # front wall with pillars, ivy and the gate
    ivy=prefab(lambda:F.bush((1.35,.30,.62),5200,8,.085,((.018,.055,.012),(.06,.13,.025)),'ivy'))
    for x0,x1 in((-15.6,2.4),(9.6,26.6)):
        box(x0,x1,-31.35,-31.2,GROUND,GROUND+.55,cream); [box(x0,x1,-31.31,-31.26,GROUND+.72+k*.17,GROUND+.80+k*.17,white) for k in range(7)]; n=round((x1-x0)/3.0)
        for i in range(n+1): x=x0+(x1-x0)*i/n; box(x-.22,x+.22,-31.5,-31.05,GROUND,GROUND+2.15,MATS['stone']); box(x-.27,x+.27,-31.55,-31.0,GROUND+2.15,GROUND+2.25,white); lamp((x,-31.28,GROUND+2.5),7,(1,.72,.42),.08); lathe([(.07,2.25),(.08,2.42),(0,2.46)],glow('frost',(1,.70,.36),14),(x,-31.28,GROUND),12)
        [put(ivy,(x0+(x1-x0)*(i+.5)/n,-31.0,GROUND+1.35),180*(i%2)) for i in range(n)]
    [box(9.7+i*.22,9.76+i*.22,-31.0,-30.95,GROUND+.1,GROUND+1.9,metal) for i in range(27)]; box(9.7,15.6,-31.0,-30.95,GROUND+1.9,GROUND+1.97,metal); box(9.7,15.6,-31.0,-30.95,GROUND+.05,GROUND+.13,metal)
    box(10.6,13.4,-29.9,-27.6,GROUND,GROUND+2.6,cream); box(10.2,13.8,-30.2,-27.3,GROUND+2.6,GROUND+2.72,white); box(11.2,12.4,-27.62,-27.58,GROUND+1.0,GROUND+2.0,glow('gatewindow',(1,.68,.36),2.2)); lamp((10.0,-28.7,GROUND+2.3),30,(1,.74,.44),.08)
    # roof panels, thatched hut, umbrellas
    solar(); th=bricks('thatch',(.20,.13,.07),(.13,.085,.045),(.03,.02,.01),.05,.30,.006,'wall',(.85,.95),(18,2,1),1.0,mode='object'); hx,hy=21.6,-1.6
    lathe([(2.35,2.05),(2.45,2.10),(1.2,3.25),(.12,4.05),(0,4.1)],th,(hx,hy,-.2),40,False); [lathe([(.08,0),(.07,2.3)],F.TEAK,(hx+1.9*math.cos(R(a)),hy+1.9*math.sin(R(a)),-.2),12) for a in range(20,380,60)]; lathe([(1.7,0),(1.7,.95),(1.85,.97),(1.85,1.03),(0,1.03)],MATS['stone'],(hx,hy,-.2),36); lathe([(3.0,-1.0),(3.0,0),(0,.0)],MATS['crazy'],(hx,hy,-.2),40); lamp((hx,hy,1.9),60,(1,.70,.38),.12)
    um=mat('canvas',(.74,.70,.62),.9)
    for x,y in((4.7,-5.9),(9.7,-5.9),(14.7,-5.9)): lathe([(1.45,2.25),(1.0,2.52),(.06,2.85),(0,2.86)],um,(x,y,0),8,False); lathe([(.028,0),(.028,2.8)],F.TEAK,(x,y,0)); lathe([(.26,0),(.26,.09),(.05,.12)],mat('pot',(.70,.68,.64),.55),(x,y,0),20); lamp((x,y,2.1),14,(1,.70,.40),.05)
    # parked cars
    if cars:
        bpy.context.view_layer.update()
        def copy(root,x,y,turn):
            e=bpy.data.objects.new('car',None); bpy.context.collection.objects.link(e)
            for o in root.children: q=o.copy(); bpy.context.collection.objects.link(q); q.parent=e; q.matrix_parent_inverse=Matrix(); q.matrix_basis=root.matrix_world.inverted()@o.matrix_world
            e.location=(x,y,GROUND); e.rotation_euler=(0,0,R(turn))
        for k,x,y,a in((0,9.3,-13.9,4),(1,12.5,-13.8,-2),(1,19.0,-13.9,183),(0,22.4,-25.6,88)): copy(cars[k],x,y,a)
        for r in cars:
            for o in list(r.children): bpy.data.objects.remove(o)
    # trees, near and far, and a few neighbours
    g=random.Random(5); big=[prefab(lambda s=s:F.bush((3.2,3.0,2.5),9000,s,.30,((.022,.055,.014),(.060,.120,.030)),'far')) for s in(7,8)]; palm=prefab(palm_tree)
    def clear(x,y): return not(-19<x<30 and -36.5<y<21) and not(-48.5<y<-35.5)
    k=0
    while k<330:
        q=g.uniform(24,190)**1.0; a=g.uniform(0,6.283); x,y=6+q*math.cos(a),-8+q*math.sin(a)
        if clear(x,y): put(g.choice(big),(x,y,GROUND+g.uniform(.6,1.6)),g.uniform(0,360),g.uniform(.7,1.5)*(1+q/260)); k+=1
    for x,y in((-18,-14),(-20,-27),(29,-20),(31,-6),(-22,6),(27,16),(-12,24),(12,27),(34,-29)): put(palm,(x,y,GROUND),x*30,g.uniform(.9,1.25))
    redroof=mat('redroof',(.26,.035,.030),.5,.2); tin=mat('tinroof',(.15,.16,.17),.4,.5)
    for x,y,w,d,h,m in((14,62,34,9,3.4,redroof),(-34,40,11,9,3,tin),(-48,14,12,9,3,tin),(52,34,13,10,3.2,tin),(58,-6,12,10,3,tin),(-44,-68,13,10,3,tin),(26,-74,14,10,3.2,redroof),(-8,-80,12,9,3,tin)):
        box(x-w/2,x+w/2,y-d/2,y+d/2,GROUND,GROUND+h,cream); v=[(x-w/2-.6,y-d/2-.6,GROUND+h),(x+w/2+.6,y-d/2-.6,GROUND+h),(x+w/2+.6,y+d/2+.6,GROUND+h),(x-w/2-.6,y+d/2+.6,GROUND+h),(x-w/2+2,y,GROUND+h+2),(x+w/2-2,y,GROUND+h+2)]; obj('r',v,[(0,1,5,4),(2,3,4,5),(1,2,5),(3,0,4)],m); [box(x-w/2+1+i*2.4,x-w/2+1.9+i*2.4,y-d/2-.03,y-d/2,GROUND+1,GROUND+2,glow('far window',(1,.62,.30),2.2 if g.random()<.6 else 2.2)) for i in range(int(w/2.4)-1) if g.random()<.55]
def palm_tree():
    g=np.random.default_rng(3); rod([(0,0,0),(.25,.1,2.6),(.2,.2,5.2)],.13,mat('bark',(.09,.06,.04),.9)); P=[]
    for i in range(18): a=i*.72+g.uniform(-.1,.1); L=g.uniform(1.9,2.5); up=g.uniform(.1,1.1); q=np.linspace(.05,1,46); x=L*q; z=up*q-1.5*q**2.2; P.append(np.stack([.2+x*math.cos(a),.2+x*math.sin(a),5.2+z],1))
    P=np.repeat(np.concatenate(P),6,0)+g.normal(0,.05,(18*46*6,3)); o=bpy.data.objects.new('p',leaves('p',P,.42,leafmat('palm',(.015,.045,.012),(.05,.11,.025)),3,np.array([0,0,-.3]),.06)); bpy.context.collection.objects.link(o)
