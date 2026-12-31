"""The whole place in one model: car park, ramp, terrace, main hall, stage, bar, lounge and VIP room.
x runs along the front, y goes from the road into the building, z is up. Hall floor is z=0."""
from kit import *
import furniture as F, grounds, json
D=11.0; L=18.0; GROUND=-1.1
HALL=[dict(id=f'{i+1+r*4}',x=2.7+3.0*i+(.35 if r else 0),y=(3.75,7.45)[r],turn=(i*47+r*31)%120) for r in range(2) for i in range(4)]
LOUNGE=[dict(id='L1',x=15.4,y=9.3,turn=0)]
BOOTH=[dict(id=f'B{i+1}',x=4.5+3*i,y=.80,turn=0) for i in range(4)]
HIGH=[dict(id='H1',x=3.8,y=9.75,turn=0)]
LONG=[dict(id='LT',x=-3.0,y=1.6,turn=0)]
TERRACE=[dict(id=f'T{i+1}',x=1.9+2.95*i,y=-1.75,turn=0) for i in range(6)]
GARDEN=[dict(id=f'G{i+1}',x=(3.2,8.2,13.2)[i],y=-6.1,turn=0) for i in range(3)]
VIP=[dict(id='VIP',x=4.0,y=14.0,turn=0)]
def sky():
    w=bpy.data.worlds.new('w'); bpy.context.scene.world=w; w.use_nodes=True; t=w.node_tree; b=next(n for n in t.nodes if n.type=='BACKGROUND'); N=t.nodes.new
    c=N('ShaderNodeTexCoord').outputs['Generated']; s=N('ShaderNodeSeparateXYZ'); link(t,c,s.inputs[0]); col=ramp(t,s.outputs[2],(.0,(.30,.155,.085)),(.07,(.20,.13,.125)),(.22,(.060,.080,.135)),(.6,(.014,.028,.070)))
    v=N('ShaderNodeVectorMath'); v.operation='MULTIPLY'; link(t,c,v.inputs[0]); v.inputs[1].default_value=(1,1,3.2); n=noise(t,v.outputs[0],2.6,8,.3); cl=ramp(t,n,(.48,(0,0,0)),(.75,(.16,.115,.12))); link(t,mix(t,col,cl,1,'ADD'),b.inputs[0]); b.inputs[1].default_value=1.8
def opening(axis,at,a0,a1,z0,z1,frame,every=.72,trim=None,thick=.05,glassy=True):
    """a window: frame, upright bars and thin glass. axis 'x' = runs along x at y=at"""
    def b(a,c,z,q,m,t=thick): box(a,c,at-t/2,at+t/2,z,q,m) if axis=='x' else box(at-t/2,at+t/2,a,c,z,q,m)
    n=max(1,round((a1-a0)/every)); [b(a0+(a1-a0)*i/n-.022,a0+(a1-a0)*i/n+.022,z0,z1,frame) for i in range(n+1)]; b(a0,a1,z0,z0+.05,frame); b(a0,a1,z1-.05,z1,frame)
    if trim:
        o=.07; off=.12
        for u,v,z,q in((a0-o,a0+.02,z0-o,z1+o),(a1-.02,a1+o,z0-o,z1+o),(a0,a1,z1-.02,z1+o),(a0-o,a1+o,z0-o,z0+.02)): (box(u,v,at+off-.07,at+off,z,q,trim) if axis=='x' else box(at+off-.07,at+off,u,v,z,q,trim))
    if glassy: g=glass(); quad([(a0,at,z0),(a1,at,z0),(a1,at,z1),(a0,at,z1)] if axis=='x' else [(at,a0,z0),(at,a1,z0),(at,a1,z1),(at,a0,z1)],g)
def curtain(x0,x1,y,z0,z1,m,waves=9,deep=.06,tie=None):
    n=waves*10; zs=np.linspace(z0,z1,18); v=[]
    for z in zs:
        k=1 if tie is None else 1-.62*math.exp(-((z-tie)/.35)**2)
        for i in range(n+1): u=i/n; v.append((x0+(x1-x0)*u*k,y+deep*math.sin(u*waves*6.283)*(.6+.4*k),z))
    obj('curtain',v,[(j*(n+1)+i,j*(n+1)+i+1,(j+1)*(n+1)+i+1,(j+1)*(n+1)+i) for j in range(17) for i in range(n)],m,True)
def slope(x0,x1,y0,y1,z0a,z0b,h,m,base=None):
    """a wall or ramp whose top climbs from y0 to y1"""
    b=GROUND-.1 if base is None else base; v=[(x0,y0,b),(x1,y0,b),(x1,y1,b),(x0,y1,b),(x0,y0,z0a+h),(x1,y0,z0a+h),(x1,y1,z0b+h),(x0,y1,z0b+h)]; return obj('slope',v,[(3,2,1,0),(4,5,6,7),(0,1,5,4),(1,2,6,5),(2,3,7,6),(3,0,4,7)],m)
def cap(x0,x1,y0,y1,z0,z1,h,m):
    """a thin rail that follows the slope of a wall"""
    v=[(x,y,z+k) for k in(0,h) for x,y,z in((x0,y0,z0),(x1,y0,z0),(x1,y1,z1),(x0,y1,z1))]; return obj('cap',v,[(3,2,1,0),(4,5,6,7),(0,1,5,4),(1,2,6,5),(2,3,7,6),(3,0,4,7)],m)
def build():
    cars=grounds.cars_first(); F.materials(); W=F.WHITE; g=random.Random(3)
    cream=mat('creamwall',(.62,.53,.38),.75); inner=mat('innerwall',(.66,.68,.66),.7); ceil=mat('ceil',(.80,.79,.76),.8); steel=F.STEEL; black=F.BLACK
    floor=bricks('floor',(.17,.092,.052),(.105,.055,.032),(.05,.03,.02),1.5,.19,.004,None,(.20,.34),(.7,9,1),.10); vfloor=bricks('vfloor',(.27,.13,.055),(.18,.08,.032),(.03,.015,.01),1.3,.13,.003,'yx',(.18,.32),(.7,9,1),.10)
    stone=bricks('stone',(.27,.115,.070),(.12,.075,.060),(.02,.015,.012),.34,.075,.006,'wall',(.6,.85),(3,3,1),1.0); tile=red=crazy()
    paver=bricks('paver',(.24,.19,.14),(.16,.125,.095),(.045,.036,.028),.22,.11,.010,None,(.55,.8),(3,3,1),.7); beam=wood('beam',(.10,.036,.013),(.27,.105,.040),.30,'world',(.5,4,4)); trim=wood('trim',(.16,.062,.022),(.30,.13,.05),.4); metal=mat('roofmetal',(.034,.044,.066),.40,.5); rail=mat('rail',(.14,.15,.165),.4,.5); grass=bricks('grass',(.050,.105,.022),(.040,.085,.020),(.045,.09,.02),40,40,0,None,(.9,1),(.35,.35,1),.1)
    # ---- ground, car park, ramp and steps
    box(-5.5,L+.5,-4.35,.0,-.3,0,tile); box(-5.5,0,0,4,-.3,0,tile); box(-5.5,L+.5,-7.5,-4.35,-.3,-.005,red); box(1.5,L+.5,-7.72,-7.5,GROUND-.1,.42,stone); box(1.5,L+.55,-7.76,-7.46,.42,.47,rail); [box(-1.18,1.3,-7.5-.36*(7-i),-7.4,GROUND-.1,GROUND+(i+1)*.157,red,.008,1) for i in range(7)]; [slope(x,x+.2,-10.4,-7.5,GROUND,0,.55,stone) for x in(1.3,)]; cap(1.27,1.53,-10.4,-7.5,GROUND+.55,.55,.05,rail); box(L+.4,L+.6,-7.6,0,GROUND,.42,stone); box(-5.7,-5.5,-7.5,4,GROUND,.0,stone)
    slope(-4.5,-1.4,-16.5,-7.5,GROUND,0,0,red); 
    for x in(-4.72,-1.4): slope(x,x+.22,-16.5,-7.5,GROUND,0,.62,stone); cap(x-.03,x+.25,-16.5,-7.5,GROUND+.62,.62,.05,rail); rod([(x+.11,-16.5,GROUND+.86),(x+.11,-7.5,.86)],.028,rail); [rod([(x+.11,-16.4+i*1.27,GROUND+.62+i*.155),(x+.11,-16.4+i*1.27,GROUND+.88+i*.155)],.014,rail) for i in range(8)]
    rod([(-5.4,-7.5,.95),(-5.4,4,.95)],.025,rail); [rod([(-5.4,-7.5,.2+i*.18),(-5.4,4,.2+i*.18)],.012,rail) for i in range(4)]; [rod([(-5.4,-7.5+i*1.9,0),(-5.4,-7.5+i*1.9,.95)],.018,rail) for i in range(7)]
    rod([(1.6,-7.6,.92),(L+.5,-7.6,.92)],.022,rail); [rod([(1.6+i*1.88,-7.6,.45),(1.6+i*1.88,-7.6,.92)],.014,rail) for i in range(10)]
    for i in range(7): lamp((-1.75,-15.6+i*1.25,GROUND+.36+i*.153),1.6,(1,.62,.28),.03); lathe([(.045,-.02),(.045,.02),(0,.021)],glow('step',(1,.62,.3),40),(-1.43,-15.6+i*1.25,GROUND+.36+i*.153),12).rotation_euler=(0,R(-90),0)
    # ---- walls of the hall
    box(0,L,-.2,0,0,.8,cream); box(0,L,-.2,0,2.95,4.75,cream); [box(3*i-.16,3*i+.16,-.22,.02,.8,2.95,cream) for i in range(7)]; [box(3*i+.35+k*.85,3*i+.95+k*.85,-.215,-.2,.16,.66,W,.01,1) for i in range(6) for k in range(3)]
    box(.02,L-.02,.0,.02,3.0,4.7,inner); box(0,L,0,.02,0,.78,inner)
    [opening('x',-.08,3*i+.16,3*i+2.84,.8,2.95,steel,.67,trim) for i in range(6)]
    box(-.2,0,0,.5,0,4.75,cream); box(-.2,0,3.5,D,0,4.75,cream); box(-.2,0,.5,3.5,2.95,4.75,cream); box(0,.02,3.5,D,0,4.7,inner); opening('y',-.1,2.35,3.5,0,2.95,steel,.6); opening('y',-.1,.5,1.05,0,2.95,steel,.6); [opening('x',y,-1.12,-.14,0.02,2.32,steel,2,None,.04) for y in(1.05,2.35)]; opening('y',-.1,1.05,2.35,2.35,2.95,steel,1.4)
    box(L,L+.2,-.2,D+.2,0,4.75,cream); box(L-.02,L,0,D,0,4.7,inner)
    box(0,1.2,D,D+.2,0,3.2,inner); box(6.7,7.2,D,D+.2,0,3.2,inner); box(12.9,L,D,D+.2,0,3.2,inner); box(0,L,D,D+.2,3.1,4.75,inner); box(0,L,D-.34,D,3.05,3.5,beam,.01,1)
    [box(1.2+i*2.1,2.9+i*2.1,D-.02,D+.0,3.85,4.25,mat('nightglass',(.006,.008,.012),.05)) for i in range(8)]
    quad([(13.05,D-.015,.12),(17.95,D-.015,.12),(17.95,D-.015,3.04),(13.05,D-.015,3.04)],picture('garden','/home/claude/native/art/garden.jpg')); box(13,L,D-.05,D,0,.12,trim)
    box(0,L,0,D,-.05,0,floor)
    # ---- ceiling with glowing trays, trusses, wooden air units
    box(-.2,L+.2,-.2,D+.2,4.70,4.76,ceil); cove=glow('cove',(1,.82,.62),8.5); trays=[(1.2,5.6),(6.8,11.2),(12.4,16.8)]
    xs=[0]+[a for t in trays for a in t]+[L]; [box(xs[i],xs[i+1],0,D,4.34,4.42,ceil) for i in range(0,8,2)]
    for a,b in trays:
        box(a,b,0,2.2,4.34,4.42,ceil); box(a,b,8.2,D,4.34,4.42,ceil)
        for q in((a-.10,b+.10,2.08,2.12),(a-.10,b+.10,8.28,8.32),(a-.12,a-.08,2.1,8.3),(b+.08,b+.12,2.1,8.3)): box(*q,4.43,4.46,cove)
    r0=np.random.default_rng(9)
    for a,b in trays:  # ivy tied in neat rows across a white tray
        P=[]
        for x in np.arange(a+.14,b-.05,.235): n=120; P.append(np.stack([x+r0.normal(0,.028,n)+.02*np.sin(np.linspace(0,30,n)),r0.uniform(2.2,8.2,n),4.665-np.abs(r0.normal(0,.030,n))],1))
        o=bpy.data.objects.new('cv',leaves('cv',np.concatenate(P),.095,leafmat('ceilvine',(.020,.060,.018),(.06,.13,.035)),int(a*9),np.array([0,0,-.5]))); bpy.context.collection.objects.link(o)
    for x in(3.4,6.2,9.0,11.8,14.6):
        for z in(3.62,4.12): rod([(x,.05,z),(x,D-.05,z)],.026,black,smooth=False)
        rod([(x,.1+i*.6,3.62 if i%2 else 4.12) for i in range(19)],.014,black,smooth=False)
    for y in(3.0,8.0): rod([(0.05,y,4.16),(L-.05,y,4.16)],.026,black,smooth=False)
    for x,y in((4.8,5.4),(10.4,5.4),(15.2,5.4)): box(x-.5,x+.5,y-.5,y+.5,3.62,3.86,beam,.01,1); box(x-.44,x+.44,y-.44,y+.44,3.60,3.625,W); box(x-.2,x+.2,y-.2,y+.2,3.59,3.605,mat('grille',(.25,.25,.25),.6)); [rod([(x+a,y+b,3.86),(x+a,y+b,4.4)],.005,black) for a in(-.4,.4) for b in(-.4,.4)]
    # ---- tables
    btable=prefab(lambda:F.round_table(mat('blacktop',(.012,.013,.014),.14))); chair,rtable,rrug=prefab(F.cane_chair),prefab(lambda:F.cross_table(marble('tabletop',(.76,.75,.72),(.36,.33,.31),2.6))),prefab(F.round_rug); dress=[prefab(lambda s=s:F.setting(s)) for s in range(2)]
    for i,t in enumerate(HALL):
        put(rtable if i%4==0 else btable,(t['x'],t['y'],0),t['turn']); put(rrug,(t['x'],t['y'],0),i*40); put(dress[i%2],(t['x'],t['y'],.003),t['turn'])
        for k in range(3): a=t['turn']+90+120*k+g.uniform(-6,6); d=.70+g.uniform(-.03,.06); put(chair,(t['x']+d*math.cos(R(a)),t['y']+d*math.sin(R(a)),0),a+90+g.uniform(-9,9))
    woven=prefab(F.woven_lamp); net,tall=prefab(F.net_lamp),prefab(lambda:F.net_lamp(True))
    for i,x in enumerate((2.7,5.7,8.7,11.7,14.4)):
        for y in(3.9,7.3): put(net,(x+(.35 if y>5 else 0),y,3.05)); lamp((x+(.35 if y>5 else 0),y,2.62),46,(1,.80,.58),.06)
    for x in(1.5,6.5,11.5): put(tall,(x,9.6,3.0)); lamp((x,9.6,2.35),12,(1,.72,.44),.05)
    for x in(2.3,7.2,12.1): lamp((x,4.4,4.2),70,(1,.86,.68),.05,'SPOT',(x,5.6,0),95)
    # ---- the high marble table with tall cane chairs
    put(prefab(F.high_table),(3.8,9.75,0)); hc=prefab(F.high_chair)
    for k in range(3): put(hc,(3.8-.75+k*.75,9.75-.78,0),g.uniform(-6,6)); put(hc,(3.8-.75+k*.75,9.75+.78,0),180+g.uniform(-6,6))
    put(hc,(3.8-1.45,9.75,0),-90); put(hc,(3.8+1.45,9.75,0),90); lamp((3.8,9.7,2.7),30,(1,.80,.58),.08)
    # ---- booths under the front windows
    bench,bt,scr,sconce=prefab(F.booth_bench),prefab(F.booth_table),prefab(F.screen),prefab(lambda:(lathe([(.05,0),(.11,-.14)],F.cane(),n=20,cap=False),box(-.012,.012,-.16,-.0,-.02,.0,F.walnut())))
    for t in BOOTH: put(bench,(t['x']-1.36,t['y'],0)); put(bench,(t['x']+1.36,t['y'],0),180); put(bt,(t['x'],t['y']+.02,0)); lamp((t['x'],t['y']+.1,2.7),14,(1,.72,.44),.06)
    for x in(3,6,9,12,15): put(scr,(x,.62,1.02),90); put(sconce,(x,.17,2.05)); lamp((x,.19,1.93),5,(1,.62,.32),.04)
    # ---- lounge corner in front of the VIP glass
    taupe=mat('taupe',(.30,.245,.185),.95); so,so2,ott=prefab(lambda:F.sofa(2.9,taupe)),prefab(lambda:F.sofa(1.7,taupe)),prefab(lambda:box(-.46,.46,-.46,.46,.06,.42,F.BLACK,.05,4)); put(so,(15.4,8.05,0),0); put(so2,(17.35,9.4,0),90); put(ott,(14.0,9.75,0)); put(ott,(14.95,9.75,0))
    lathe([(0,.40),(.52,.40),(.54,.415),(.52,.43),(0,.43)],F.BLACK,(15.6,9.2,0),44,False); lathe([(.35,0),(.35,.40)],F.BLACK,(15.6,9.2,0),30); lathe([(.05,.43),(.06,.55),(.045,.62)],glass('tableglass'),(15.6,9.2,0),18,False); o=bpy.data.objects.new('fl',leaves('fl',np.random.default_rng(6).normal((15.6,9.2,.80),(.12,.12,.08),(420,3)),.05,mat('iris',(.08,.09,.38),.6),6)); bpy.context.collection.objects.link(o)
    lathe([(.034,.431),(.034,.485),(0,.487)],glow('candle',(1,.5,.16),26),(15.3,9.35,0),12); lathe([(0,.50),(.25,.50),(.26,.51),(.25,.52),(0,.52)],marble('whitemarble',(.78,.77,.74),(.42,.38,.34)),(14.5,8.95,0),32,False); lathe([(.02,0),(.02,.5)],F.CHROME,(14.5,8.95,0))
    for x in(13.4,15.2,17.0): lathe([(.15,0),(.15,.02),(.02,.03),(.02,.95),(.04,.98),(0,1.01)],mat('brass',(.75,.52,.16),.22,1),(x,10.55,0),18)
    [rod([(x+1.8*k/8,10.55,.90-.26*(1-(k/4-1)**2)) for k in range(9)],.016,mat('velvetrope',(.30,.01,.015),.8)) for x in(13.4,15.2)]
    # ---- bar
    dm=marble('darkmarble',(.10,.115,.115),(.34,.34,.32),2.2,.10); rib=wood('rib',(.12,.034,.014),(.30,.105,.045),.33); core=F.walnut()
    box(16.05,16.6,.9,5.7,0,1.05,core); [box(16.02,16.055,.92+i*.075,.92+i*.075+.052,.04,1.03,rib,.006,1) for i in range(64)]; box(15.92,16.7,.8,5.8,1.05,1.10,dm,.008,2); st=prefab(F.bar_stool); [put(st,(15.62,1.45+i*.93,0),-90+g.uniform(-16,16)) for i in range(5)]
    box(L-.5,L-.02,.7,5.9,0,.95,core); box(L-.54,L-.02,.65,5.95,.95,.99,dm); mir=mat('mirror',(.62,.60,.55),.04,1); strip=glow('shelflight',(1,.62,.30),9)
    bot=[prefab(lambda c=c,h=h:lathe([(.034,0),(.037,.02),(.037,h*.62),(.013,h*.78),(.013,h),(0,h)],mat('b%d'%c[3],c[:3],.08,0,Coat_Weight=.6),n=12,cap=False)) for c,h in(((.16,.050,.010,1),.29),((.012,.045,.018,2),.30),((.34,.32,.27,3),.28),((.022,.010,.007,4),.30),((.24,.12,.03,5),.26),((.015,.03,.07,6),.29))]
    for k in range(4):  # four arched shelves
        y0=.95+k*1.24; w=1.04; arc=[(y0,1.12)]+[(y0,2.25)]+[(y0+w/2-w/2*math.cos(math.pi*q/16),2.25+.46*math.sin(math.pi*q/16)) for q in range(1,16)]+[(y0+w,2.25),(y0+w,1.12)]; obj('m',[(L-.03,y,z) for y,z in arc],[tuple(range(len(arc)))],mir); rod([(L-.16,y,z) for y,z in arc+arc[:1]],.045,rib,smooth=False); rod([(L-.06,y,z) for y,z in arc+arc[:1]],.05,core,smooth=False)
        for z in(1.17,1.60,2.03): box(L-.30,L-.03,y0+.03,y0+w-.03,z,z+.022,rib); box(L-.05,L-.035,y0+.06,y0+w-.06,z+.03,z+.042,strip); y=y0+.10; 
        for z in(1.192,1.622,2.052):
            y=y0+.10
            while y<y0+w-.10: put(g.choice(bot),(L-.17+g.uniform(-.04,.04),y,z),0,g.uniform(.9,1.05)); y+=g.uniform(.085,.12)
    for y in(1.6,3.3,5.0): put(net,(16.3,y,3.05),0,.8); lamp((16.3,y,2.7),22,(1,.66,.36),.05); lamp((L-.7,y,3.2),14,(1,.72,.44),.05)
    bell=prefab(F.bell_lamp); box(L-.09,L-.02,6.9,8.3,1.75,2.55,F.BLACK,.008,1)
    # ---- stage
    box(7.2,12.9,9.75,14.2,0,.36,beam,.01,1); box(7.2,12.9,9.74,14.2,.36,.375,vfloor); quad([(7.2,14.0,.36),(12.9,14.0,.36),(12.9,14.0,3.4),(7.2,14.0,3.4)],slats()); quad([(7.25,13.985,.40),(9.55,13.985,.40),(9.55,13.985,3.34),(7.25,13.985,3.34)],picture('drumart','/home/claude/native/art/entrance_crop.jpg')); lamp((8.6,11.6,3.2),60,(1,.85,.62),.05,'SPOT',(8.3,13.98,1.9),70); box(7.0,7.19,D+.2,14.2,0,3.4,inner); box(12.91,13.1,D+.2,14.2,0,3.4,inner); box(7,13.1,D,14.2,3.35,3.42,ceil); box(8.0,12.1,10.2,13.2,.375,.385,rug())
    dr=prefab(F.drums); put(dr,(10.0,12.4,.385)); mc=prefab(F.mic); put(mc,(9.6,10.6,.385),200); put(mc,(11.3,10.8,.385),160); put(mc,(8.6,11.2,.385),230)
    put(prefab(lambda:F.amp(.62,.62,.32,mat('tweed',(.42,.26,.10),.9))),(11.5,12.2,.385),-10); put(prefab(lambda:F.amp(.55,1.15,.45,mat('mesh',(.03,.03,.03),.8))),(12.5,11.3,.385),-16); put(prefab(lambda:F.amp(.55,1.15,.45,mat('mesh',(.03,.03,.03),.8))),(7.65,11.3,.385),16)
    con=prefab(lambda:(lathe([(.11,0),(.165,.35),(.14,.74)],wood('shell',(.38,.11,.02),(.62,.24,.06),.18)),lathe([(.145,.73),(.147,.76),(0,.765)],mat('skin',(.75,.73,.68),.6)))); put(con,(8.35,12.3,.385)); put(con,(8.72,12.45,.385))
    for x,c in((8.2,(1,.50,.18)),(10.05,(1,.72,.42)),(11.9,(1,.42,.20))): lamp((x,11.3,3.2),150,c,.05,'SPOT',(x+(10.05-x)*.3,13.3,1.0),75); lathe([(.07,0),(.09,.10),(.08,.26),(.03,.30)],black,(x,11.3,3.05),16)
    lamp((10.05,10.1,3.0),90,(1,.78,.52),.05,'SPOT',(10.0,11.9,.6),70)
    for x in(13.8,15.5,17.2): lamp((x,9.5,3.7),120,(1,.86,.70),.05,'SPOT',(x,10.98,1.5),75)
    # ---- VIP room
    vx0,vx1,vy0,vy1=.6,7.0,D+.2,16.6; vw=mat('vipwall',(.68,.55,.34),.75); box(vx0,vx1,vy0,vy1,-.05,0,vfloor); box(vx0-.2,vx0,vy0-.2,vy1+.2,0,3.3,vw); box(vx1-.02,vx1-.001,vy0,vy1,0,3.3,vw); box(vx1,vx1+.2,14.2,vy1+.2,0,3.3,vw)
    box(vx0,vx1,vy1,vy1+.2,0,.85,vw); box(vx0,vx1,vy1,vy1+.2,2.45,3.3,vw); [box(a,b,vy1,vy1+.2,.85,2.45,vw) for a,b in((vx0,1.5),(2.5,5.1),(6.1,vx1))]; [opening('x',vy1+.05,a,a+1.0,.85,2.45,trim,.5) for a in(1.5,5.1)]
    box(vx0,vx1,vy0,vy1,3.12,3.3,ceil); [box(*q,2.98,3.06,ceil) for q in((vx0,vx1,vy0,vy0+.7),(vx0,vx1,vy1-.7,vy1),(vx0,vx0+.7,vy0+.7,vy1-.7),(vx1-.7,vx1,vy0+.7,vy1-.7))]; [box(*q,3.065,3.085,cove) for q in((1.2,6.4,vy0+.6,vy0+.63),(1.2,6.4,vy1-.63,vy1-.6),(1.2,1.23,vy0+.6,vy1-.6),(6.37,6.4,vy0+.6,vy1-.6))]
    opening('x',D+.1,1.2,6.7,0,3.05,steel,1.1,None,.03); velvet=mat('velvet',(.20,.010,.014),.85,0,Sheen_Weight=.6); sheer=mat('sheer',(.62,.55,.42),.9); curtain(1.1,2.2,vy0+.12,.02,2.98,velvet,8,.055,1.1); curtain(6.75,5.75,vy0+.12,.02,2.98,velvet,8,.055,1.1); curtain(2.0,2.4,vy0+.24,.02,2.98,sheer,5,.03); curtain(5.9,5.5,vy0+.24,.02,2.98,sheer,5,.03)
    box(3.0,4.6,vy1-.06,vy1,.98,2.72,F.DARK,.01,1); quad([(3.09,vy1-.065,1.07),(4.51,vy1-.065,1.07),(4.51,vy1-.065,2.63),(3.09,vy1-.065,2.63)],picture('strings','/home/claude/native/art/strings.jpg')); lamp((3.8,15.4,2.9),30,(1,.85,.66),.04,'SPOT',(3.8,16.6,1.8),55)
    gs2,gs3,tan=prefab(lambda:F.sofa(1.9,F.GREEN)),prefab(lambda:F.sofa(2.3,F.GREEN)),prefab(lambda:F.sofa(1.02,F.TAN,True)); put(gs2,(2.8,15.95,0),180); put(gs2,(4.85,15.95,0),180); put(gs3,(6.4,13.9,0),90); put(tan,(1.35,14.6,0),-90); put(tan,(1.35,13.2,0),-90); put(tan,(3.0,12.05,0),8); put(tan,(4.7,12.05,0),-8)
    box(1.9,5.8,12.4,15.5,.0,.012,rug()); mt=prefab(lambda:F.marble_table(1.3,.75)); put(mt,(3.2,14.0,0),0); put(mt,(4.65,14.0,0),0); dress0=dress[0]
    for x in(3.0,4.8): lathe([(.034,.432),(.034,.485),(0,.487)],glow('candle',(1,.5,.16),26),(x,14.05,0),12); lathe([(.05,.432),(.055,.50),(.048,.56)],glass('tableglass'),(x,14.05,0),16,False); [lathe([(.028,.432),(.004,.436),(.004,.50),(.030,.53),(.036,.57),(.030,.61)],glass('tableglass'),(x+a,13.85+b,0),16,False) for a,b in((-.25,.05),(.25,.1))]
    box(vx0+.02,vx0+.34,15.6,16.5,0,2.1,F.DARK); 
    for k in range(5):
        y=15.66; z=.12+k*.40; box(vx0+.1,vx0+.345,15.64,16.46,z-.02,z+.33,black)
        while y<16.38: w=g.uniform(.02,.045); box(vx0+.16,vx0+.36,y,y+w,z,z+g.uniform(.2,.29),mat('bk%d'%g.randrange(6),[(.30,.03,.02),(.03,.07,.16),(.5,.42,.28),(.05,.12,.07),(.35,.18,.04),(.08,.08,.09)][g.randrange(6)],.7)); y+=w+.003
    put(prefab(F.cage_lamp),(3.9,14.0,2.62)); lamp((3.9,14.0,2.34),70,(1,.68,.38),.08); [(put(bell,(vx1-.12,y,1.98)),lamp((vx1-.22,y,1.75),9,(1,.62,.32),.04)) for y in(12.6,15.2)]
    # ---- roof and canopy
    box(-.9,L+.9,-1.3,17.6,4.78,4.86,W); slope(-.9,L+.9,-1.35,17.6,5.02,5.6,0,metal,4.86); 
    [rod([(-.9+i*.62,-1.35,5.03),(-.9+i*.62,17.6,5.61)],.022,metal,smooth=False) for i in range(33)]
    def canopy(x0,x1,y0,y1):
        v=[(x0,y0,2.92),(x1,y0,2.92),(x1,y1,3.38),(x0,y1,3.38)]; obj('c',v+[(a,b,c+.09) for a,b,c in v],[(0,1,2,3),(7,6,5,4),(0,4,5,1),(1,5,6,2),(2,6,7,3),(3,7,4,0)],metal); n=int((x1-x0)/.55); [rod([(x0+(x1-x0)*i/n,y0,3.02),(x0+(x1-x0)*i/n,y1,3.48)],.022,metal,smooth=False) for i in range(n+1)]
    canopy(-6.1,L+.7,-4.1,-.2); box(-6.1,-.2,-.2,4.0,3.30,3.40,metal); box(-5.6,-.0,4,4.2,GROUND,3.4,cream); [box(-5.5+i*.265-.012,-5.5+i*.265+.012,3.93,3.95,.02,3.0,F.TEAK) for i in range(21)]; [box(-5.5,-.2,3.95,3.97,.1+i*.29,.124+i*.29,F.TEAK) for i in range(11)]; vr=np.random.default_rng(12); q=vr.uniform(size=(9000,3)); q=q[np.sin(q[:,0]*19)+np.sin(q[:,2]*7+q[:,0]*9)*.7+q[:,2]*.5>-.2]; o=bpy.data.objects.new('tr',leaves('tr',np.stack([-5.45+q[:,0]*5.2,3.90-q[:,1]*.10,.1+q[:,2]*2.9],1),.085,leafmat('vine',(.030,.065,.012),(.10,.15,.030)),2,np.array([0,-.5,0]))); bpy.context.collection.objects.link(o)
    for z in(.02,1.0,1.95,2.9): box(-5.52,-5.46,-3.9,4,z,z+.05,F.BLACK)
    [box(-5.52,-5.46,-3.9+i*.79-.02,-3.9+i*.79+.02,0,3.0,F.BLACK) for i in range(11)]; [box(-5.50,-5.48,-3.9,4,z,z+.02,F.BLACK) for z in(.34,.67,1.32,1.64,2.27,2.59)]; quad([(-5.49,-3.9,0),(-5.49,4,0),(-5.49,4,3),(-5.49,-3.9,3)],glass()); [box(x-.09,x+.09,-4.0,-3.82,0,2.95,cream) for x in(-5.4,18.2)]
    r=np.random.default_rng(4); vine=leafmat('vine',(.030,.065,.012),(.10,.15,.030)); n=52000; x=r.uniform(-6.0,L+.6,n); y=r.uniform(-4.05,3.9,n); keep=(y<-.25)|(x<-.25); x,y=x[keep],y[keep]; z=np.where(y<-.2,2.92+(y+4.1)/3.9*.46,3.32)-.02-r.exponential(.045,len(x)); P=[np.stack([x,y,z],1)]
    for i in range(900):  # hanging strands, thicker at the edge
        e=r.random(); xx=r.uniform(-6.0,L+.6); yy=-4.05+r.exponential(.12) if e<.6 else r.uniform(-4,-.4); ln=r.uniform(.12,.55)*(1 if e<.6 else .7); q=np.arange(0,ln,.028); P.append(np.stack([xx+np.cumsum(r.normal(0,.007,len(q))),np.full(len(q),yy),2.92+(yy+4.1)/3.9*.46-q],1))
    for i in range(200): yy=r.uniform(-4,3.9); q=np.arange(0,r.uniform(.12,.6),.028); P.append(np.stack([np.full(len(q),-6.05),np.full(len(q),yy),3.0-q+ (0.3 if yy>-.2 else (yy+4.1)/3.9*.4)],1))
    o=bpy.data.objects.new('vines',leaves('vines',np.concatenate(P),.075,vine,5,np.array([0,0,-.5]))); bpy.context.collection.objects.link(o)
    fairy=glow('fairy',(1,.72,.34),55); dot=prefab(lambda:lathe([(0,-.011),(.010,-.005),(.010,.005),(0,.011)],fairy,n=8,cap=False))
    for i in range(330): a=i/330; xx=-6.0+a*(L+6.6); o=put(dot,(xx,-4.02+r.uniform(-.05,.25),2.86+r.uniform(-.06,.04))); o.visible_diffuse=False
    for i in range(160): o=put(dot,(r.uniform(-5.9,-.4),r.uniform(-3.8,3.7),3.02+r.uniform(-.05,.10))); o.visible_diffuse=False
    for i in range(9): x=-4.8+i*2.85; put(woven,(x,-1.5,2.86)); lamp((x,-1.5,2.62),26,(1,.62,.28),.07); put(bell,(x+1.4,-2.7,2.78))
    for i in range(4): put(bell,(-4.6+i*1.2,1.6+(i%2)*.7,2.95)); lamp((-4.6+i*1.2,1.6+(i%2)*.7,2.7),20,(1,.62,.28),.07)
    lamp((-2.9,1.4,3.05),110,(1,.72,.38),.1,'SPOT',(-2.9,3.99,1.3),95); [lamp((x,-3.9,2.8),40,(1,.70,.36),0,'AREA',(x,-2.6,3.3),area=(5.5,.06)) for x in(-3,3,9,15)]
    # ---- outdoor seating and planting
    lt=prefab(F.low_table); PC=((.24,.48,.47,'aqua'),(.60,.40,.30,'clay')); love=[prefab(lambda c=c:F.rattan_seat(1.45,c)) for c in PC]; one=[prefab(lambda c=c:F.rattan_seat(.76,c)) for c in PC]
    for t in TERRACE+GARDEN:
        put(lt,(t['x'],t['y'],0)); 
        
        k=int(t['x']*3)%2
        for a,dx,dy,me in((180,0,1.08,love[k]),(-90,-1.0,-.1,one[k]),(90,1.0,-.1,one[1-k])): put(me,(t['x']+dx+g.uniform(-.04,.04),t['y']+dy+g.uniform(-.04,.04),0),a+g.uniform(-6,6))
    put(prefab(F.long_table),(-3.0,1.6,0)); mc2=prefab(F.mesh_chair)
    for i in range(4): put(mc2,(-3.0-.99+i*.66,.80,0),0); put(mc2,(-3.0-.99+i*.66,2.40,0),180)
    [lamp((t['x'],t['y'],.62),2.2,(1,.5,.18),.04) for t in GARDEN]
    pots=[prefab(lambda k=k,s=s:F.potplant(k,s)) for k,s in((0,1),(1,2),(0,3))]; [put(pots[i%3],(.6+i*1.95,-4.55,0),i*37) for i in range(10)]; [put(pots[0],(-5.0,-3.4+i*2.6,0),i*50) for i in range(2)]; put(pots[1],(-.5,3.6,0))
    ban=[prefab(lambda k=k:F.banana(k)) for k in range(2)]; gr=prefab(F.grasses)
    for i,(x,y,a) in enumerate(((-5.5,-16.2,90),(-5.5,-18.4,90),(3.5,-12.4,90),(3.5,-14.6,90),(3.5,-16.8,90))): put(ban[i%2],(x,y,GROUND),a); lamp((x+(.7 if x<0 else -.7),y+.9,GROUND+.12),95,(1,.80,.5),.06,'SPOT',(x,y,1.2),95); lamp((x+(.9 if x<0 else -.9),y-1.3,GROUND+.12),60,(1,.80,.5),.06,'SPOT',(x,y,1.0),95)
    for y in(-8.0,-9.2): put(gr,(1.42,y,-.05 if y>-9 else -.35),y*30); put(gr,(-1.29,y+.3,.35 if y>-9 else .1),y*50,.7)
    for y in(-9.5,-13.5): lamp((-2.9,y,3.2),90,(1,.72,.42),.3)
    top=prefab(lambda:F.bush((.95,.95,.50),11000,1,.075,name='topiary',trunk=.20,z=1.35)); shrub=prefab(lambda:F.bush((.62,.55,.48),4200,2,.075,((.02,.06,.014),(.07,.14,.03)),'shrub',flowers=26)); hedge=prefab(lambda:F.bush((1.05,.42,.40),6500,3,.065,name='hedge')); pines=[prefab(lambda s=s:F.pine(s)) for s in range(2)]
    for i in range(10): put(top,(3.4+i*1.9,-10.2,GROUND-.03),i*70,g.uniform(.9,1.05))
    for i in range(12): put(hedge,(2.6+i*1.5,-8.95,GROUND+.32),0)
    for i in range(13): put(shrub,(2.4+i*1.35,-8.25,GROUND+.95),i*80,g.uniform(.8,1.1))
    for i,(x,y,s) in enumerate(((5.4,-8.9,.88),(11.0,-9.0,.98),(17.2,-8.8,1.05),(-7.4,-6,.9),(-8.2,-12,1.1),(21.5,-6,1.1))): put(pines[i%2],(x,y,GROUND),i*50,s)
    for i in range(6): put(hedge,(-6.5,-7+i*2.0,GROUND+.35),90)
    grounds.build(cars)
    [lamp((3.4+i*1.9,-11.7,GROUND+.1),42,(1,.80,.5),.06,'SPOT',(3.4+i*1.9,-10.2,GROUND+1.3),75) for i in range(8)]
    lamp((11,-15.5,5.5),260,(1,.84,.62),0,'AREA',(11,-9.6,0),area=(16,1.5)); [lamp((x,-21,4.6),330,(1,.78,.50),.2) for x in(-3.5,9)]
    for x in(1.5,7.5,13.5,19): lamp((x,-10.9,GROUND+.25),30,(1,.70,.38),.06); lathe([(.06,0),(.06,.22),(0,.23)],black,(x,-10.95,GROUND),12)
    for x,y,h in((5.4,-9.6,2.2),(11.0,-9.7,2.2),(-6.8,-6.6,2.0)): lamp((x,y,GROUND+.1),260,(1,.82,.55),.08,'SPOT',(x,y+.9,3),70)
if __name__=='__main__': json.dump(dict(HALL=HALL,LOUNGE=LOUNGE,BOOTH=BOOTH,HIGH=HIGH,LONG=LONG,TERRACE=TERRACE,GARDEN=GARDEN,VIP=VIP),open('/home/claude/native/tables.json','w'))
