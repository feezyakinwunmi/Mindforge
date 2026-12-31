"""Chairs, tables, sofas, lamps, band gear and trees, shaped after the reference photos."""
from kit import *
def materials():
    global DARK,TEAK,CREAM,GREEN,TAN,BLACK,STEEL,CHROME,WHITE,GREYF
    DARK=wood('darkwood',(.035,.012,.007),(.115,.040,.020),.28); TEAK=wood('teak',(.16,.055,.022),(.36,.145,.060),.42); CREAM=mat('cream',(.66,.58,.46),.9); GREEN=mat('greenleather',(.012,.032,.024),.34,0,Coat_Weight=.15)
    TAN=mat('tanleather',(.38,.095,.025),.36,0,Coat_Weight=.15); BLACK=mat('black',(.012,.012,.013),.42); STEEL=mat('steel',(.03,.033,.038),.45,.6); CHROME=mat('chrome',(.8,.8,.82),.12,1); WHITE=mat('white',(.74,.72,.68),.6); GREYF=mat('greyfabric',(.16,.15,.14),.95)
def cafe_chair():
    """bentwood chair: round seat, splayed legs, hoop back"""
    lathe([(.0,.445),(.19,.445),(.205,.455),(.205,.468),(.19,.476),(.0,.468)],DARK,cap=False)
    for sx in(-1,1):
        rod([(sx*.15,.14,.45),(sx*.165,.17,.25),(sx*.19,.21,0)],.0135,DARK)
        rod([(sx*.19,-.21,0),(sx*.165,-.17,.25),(sx*.155,-.17,.46),(sx*.172,-.205,.66),(sx*.165,-.235,.80),(sx*.09,-.255,.915),(0,-.258,.93)],.0135,DARK)
    rod([(.10,-.165,.47),(.105,-.20,.64),(.075,-.232,.78),(0,-.244,.835),(-.075,-.232,.78),(-.105,-.20,.64),(-.10,-.165,.47)],.010,DARK); rod([(.165*math.cos(i*.7854),.165*math.sin(i*.7854),.27) for i in range(8)],.009,DARK,closed=True)
def stool():
    lathe([(0,.72),(.17,.72),(.19,.735),(.19,.76),(.17,.775),(0,.775)],BLACK,cap=False)
    for sx in(-1,1):
        for sy in(-1,1): rod([(sx*.11,sy*.11,.73),(sx*.19,sy*.19,0)],.015,DARK)
    rod([(.165*math.cos(i*.7854),.165*math.sin(i*.7854),.28) for i in range(8)],.010,DARK,closed=True); rod([(-.17,-.10,.76),(-.20,-.17,.90),(0,-.24,.95),(.20,-.17,.90),(.17,-.10,.76)],.016,DARK)
def round_table(top):
    lathe([(0,.725),(.385,.725),(.40,.732),(.40,.750),(.385,.757),(0,.757)],top,cap=False,n=48); lathe([(.035,.03),(.032,.05),(.032,.70),(.12,.725)],BLACK,cap=False); lathe([(.235,0),(.235,.018),(.05,.035)],BLACK)
def setting(seed=0):
    """what sits on a table: menu, napkins, two glasses, a small candle"""
    g=random.Random(seed); glassy=glass('tableglass',(.97,.98,.98))
    for k in range(3):
        a=R(90+120*k); x,y=.27*math.cos(a),.27*math.sin(a); lathe([(0,.758),(.075,.758),(.105,.768),(.10,.768),(.07,.762),(0,.762)],WHITE,(x,y,0),24,False); box(x*.98-.022,x*.98+.022,y*.98-.05,y*.98+.05,.766,.775,mat('napkin',(.20,.055,.035),.9),.003,1,(0,0,a))
        b=a+.55; lathe([(.028,.758),(.004,.762),(.004,.82),(.030,.85),(.036,.89),(.030,.93)],glassy,(.22*math.cos(b),.22*math.sin(b),0),16,False)
    lathe([(.030,.758),(.034,.80),(.030,.83)],glassy,(0,0,0),16,False); lathe([(.024,.760),(.024,.795),(0,.797)],glow('candle',(1,.50,.16),26),(0,0,0),12,False)
def terrace_chair():
    """teak lounge chair with cream cushions"""
    for sx in(-1,1):
        x=sx*.33
        for y in(-.34,.34): box(x-.028,x+.028,y-.028,y+.028,0,.60,TEAK,.004,1)
        box(x-.032,x+.032,-.37,.37,.585,.62,TEAK,.004,1); box(x-.02,x+.02,-.32,.32,.05,.09,TEAK)
    for y in(-.33,.33): box(-.31,.31,y-.018,y+.018,.23,.30,TEAK)
    for i in range(4): box(-.31,.31,-.35,-.325,.36+i*.10,.42+i*.10,TEAK)
    cushion(-.30,.30,-.30,.33,.29,.44,CREAM); cushion(-.29,.29,-.08,.08,-.24,.24,CREAM,(R(-20),0,0)).location=(0,-.20,.63); cushion(-.2,.2,-.06,.06,-.2,.2,CREAM,(R(-28),R(9),R(6))).location=(.03,-.06,.62)
def low_table():
    box(-.42,.42,-.42,.42,.40,.435,TEAK,.005,1); [box(sx*.36-.028,sx*.36+.028,sy*.36-.028,sy*.36+.028,0,.40,TEAK) for sx in(-1,1) for sy in(-1,1)]; box(-.36,.36,-.36,.36,.12,.14,TEAK)
    lathe([(.045,.436),(.05,.50),(.045,.56)],glass('tableglass'),(.0,.0,0),18,False); lathe([(.034,.437),(.034,.49),(0,.492)],glow('candle',(1,.5,.16),26),(0,0,0),12,False)
def sofa(w,m,tuft=False):
    d=.44; box(-w/2,w/2,-d,d,.10,.30,m,.03,3); [box(sx*(w/2-.09)-.09,sx*(w/2-.09)+.09,-d,d,.12,.64,m,.045,4) for sx in(-1,1)]; box(-w/2+.05,w/2-.05,-d,-d+.20,.2,.76,m,.05,4)
    n=max(1,round((w-.36)/.62)); q=(w-.36)/n; [cushion(-w/2+.18+i*q+.005,-w/2+.18+(i+1)*q-.005,-d+.18,d+.01,.29,.45,m,puff=.42) for i in range(n)]
    if tuft: [lathe([(0,.012),(.014,.004),(.016,-.004)],m,(x*.13,-d+.215,.52+z*.11),10,False) for x in range(-2,3) for z in range(2)]
    else: [cushion(-.2,.2,-.07,.07,-.2,.2,m,(R(-20),0,R(s*8))).__setattr__('location',(s*(w/2-.42),-.12,.62)) for s in(-1,1)]
def marble_table(w=1.2,d=.7):
    box(-w/2,w/2,-d/2,d/2,.40,.43,marble('whitemarble',(.78,.77,.74),(.42,.38,.34)),.006,2)
    for sx in(-1,1):
        for sy in(-1,1): box(sx*(w/2-.05)-.012,sx*(w/2-.05)+.012,sy*(d/2-.05)-.012,sy*(d/2-.05)+.012,0,.40,BLACK)
def woven_lamp():
    w=bricks('wicker',(.42,.20,.075),(.24,.10,.035),(.05,.02,.01),.035,.016,.003,'wall',(.6,.8),b_=.8,mode='object'); lathe([(.05,.0),(.15,-.015),(.21,-.06),(.225,-.12),(.22,-.13),(.20,-.065),(.14,-.03),(.05,-.012)],w,cap=False,n=28); lathe([(0,-.05),(.038,-.07),(.045,-.10),(.03,-.135),(0,-.142)],glow('bulb',(1,.66,.34),30),n=14,cap=False); rod([(0,0,0),(0,0,.9)],.004,BLACK)
def bell_lamp():
    lathe([(.02,.0),(.05,-.02),(.085,-.03),(.09,-.035)],STEEL,cap=False,n=18); lathe([(.04,-.03),(.062,-.09),(.05,-.17),(0,-.175)],glow('frost',(1,.70,.36),14),cap=False,n=18); rod([(0,0,0),(0,0,.4)],.004,BLACK)
def cage_lamp():
    for a in range(6): c,s=math.cos(R(a*60)),math.sin(R(a*60)); rod([(0,0,0),(.13*c,.13*s,-.10),(.16*c,.16*s,-.30),(.13*c,.13*s,-.48)],.005,STEEL)
    rod([(.13*math.cos(i*.7854),.13*math.sin(i*.7854),-.48) for i in range(8)],.005,STEEL,closed=True); rod([(0,0,0),(0,0,.9)],.006,STEEL)
    for a in range(4): lathe([(.009,-.38),(.009,-.28),(.016,-.24),(.004,-.18)],glow('bulb',(1,.66,.34),30),(.06*math.cos(R(a*90)),.06*math.sin(R(a*90)),0),10)
def drums():
    shell=wood('shell',(.38,.11,.02),(.62,.24,.06),.18); skin=mat('skin',(.75,.73,.68),.6); brass=mat('brass',(.75,.52,.16),.22,1)
    def d(x,y,z,r,h,tilt=(0,0)):
        for p,m in (([(r,0),(r,h)],shell),([(r+.008,h-.02),(r+.008,h+.008),(0,h+.004)],skin),([(r+.012,h-.05),(r+.016,h-.03),(r+.012,h-.01)],CHROME),([(r+.012,.01),(r+.016,.03),(r+.012,.05)],CHROME)): o=lathe(p,m,(x,y,z),36,False); o.rotation_euler=(R(tilt[0]),R(tilt[1]),0)
    d(0,0,.29,.28,.42,(90,0)); d(-.17,-.05,.66,.15,.2,(14,8)); d(.17,-.05,.66,.16,.22,(14,-8)); d(-.52,.28,.50,.18,.14); d(.55,.25,.28,.21,.36)
    for x,y,z,r in((-.62,-.12,1.10,.23),(.66,-.10,1.16,.27),(-.75,.25,.92,.18),(.35,-.32,1.25,.2)):
        o=lathe([(0,.02),(.04,.014),(r,-.006)],brass,(x,y,z),36,False); o.rotation_euler=(R(12),R(6 if x<0 else -8),0); rod([(x,y,z),(x,y,.35)],.010,CHROME); [rod([(x,y,.4),(x+.22*math.cos(a),y+.22*math.sin(a),0)],.008,CHROME) for a in(0,2.1,4.2)]
    lathe([(.16,.50),(.17,.56),(0,.57)],BLACK,(0,.62,0)); rod([(0,.62,.5),(0,.62,0)],.02,CHROME)
def mic():
    rod([(0,0,0),(0,0,1.45)],.010,BLACK); rod([(0,0,1.42),(.28,-.12,1.58)],.008,BLACK); lathe([(.018,0),(.022,.05),(.026,.08),(.018,.11),(0,.115)],STEEL,(.28,-.12,1.57),14); lathe([(.14,0),(.14,.015),(.02,.03)],BLACK)
def amp(w,h,d,front):
    box(-w/2,w/2,-d/2,d/2,.03,h,BLACK,.015,2); box(-w/2+.03,w/2-.03,-d/2-.006,-d/2+.01,.07,h-.12,front); [lathe([(.012,0),(.012,.015)],CHROME,(-w/2+.08+i*.05,-d/2-.002,h-.06)).__setattr__('rotation_euler',(R(90),0,0)) for i in range(5)]
def pine(seed=0,h=6.5):
    """Norfolk pine: flat drooping tiers"""
    g=np.random.default_rng(seed); bark=mat('bark',(.09,.06,.04),.9); rod([(0,0,0),(0,0,h-.25)],.05,bark); P=[]
    for k in range(17):
        z=.7+k*(h-.9)/17; L=(1-(k/17)**1.25)*1.75+.12
        for j in range(6):
            a=j*1.0472+k*.5+g.uniform(-.12,.12); q=np.linspace(.05,1,44); x=L*q; dz=-.16*np.sin(q*2.2)*L+.10*q**3*L; P.append(np.stack([x*math.cos(a),x*math.sin(a),z+dz],1)); 
            for sd in(-1,1):
                for q0 in(.35,.5,.65,.8): qq=np.linspace(0,1,18); l=L*.34*(1.1-q0); xx=L*q0+qq*l*.6; yy=sd*qq*l*.9; zz=z-.16*math.sin(q0*2.2)*L+.1*q0**3*L+qq*.03; P.append(np.stack([xx*math.cos(a)-yy*math.sin(a),xx*math.sin(a)+yy*math.cos(a),zz],1))
    P=np.repeat(np.concatenate(P),7,0); P+=g.normal(0,.018,P.shape); me=leaves('needles',P,.10,leafmat('pine',(.012,.035,.014),(.030,.075,.028)),seed,None,.10); o=bpy.data.objects.new('n',me); bpy.context.collection.objects.link(o)
def bush(r=(1,1,1),n=5000,seed=0,size=.09,cols=((.018,.05,.012),(.05,.12,.022)),name='bush',trunk=0,flowers=0,z=0):
    g=np.random.default_rng(seed); p=g.normal(size=(n,3)); p/=np.linalg.norm(p,axis=1,keepdims=True); up=p.copy(); p*=g.uniform(.90,1.02,(n,1))*np.array(r); p[:,2]+=z; o=bpy.data.objects.new('b',leaves('b',p,size,leafmat(name,*cols),seed,up)); bpy.context.collection.objects.link(o)
    c=lathe([(.01,-.86*r[2])]+[(.88*r[0]*math.cos(t),.88*r[2]*math.sin(t)) for t in np.linspace(-1.4,1.5,9)],mat('inner',(.008,.018,.006),1),(0,0,z),16)
    c.scale=(1,r[1]/r[0],1)
    if trunk: lathe([(trunk*1.0,0),(trunk*.8,z*.45),(trunk*1.5,z)],leafmat(name,*cols),n=14); q=g.uniform(0,6.28,2600); zz=g.uniform(0,z*.9,2600); rr=trunk*1.05; o=bpy.data.objects.new('b',leaves('b',np.stack([rr*np.cos(q),rr*np.sin(q),zz],1),size,leafmat(name,*cols),seed+1)); bpy.context.collection.objects.link(o)
    if flowers: i=p[g.choice(n,flowers)]; i=np.repeat(i,14,0)*1.03+g.normal(0,.035,(flowers*14,3)); o=bpy.data.objects.new('f',leaves('f',i,.05,mat('petal',(.62,.045,.055),.6),seed+2)); bpy.context.collection.objects.link(o)
def potplant(kind=0,seed=0):
    g=np.random.default_rng(seed); pot=mat('pot',(.70,.68,.64),.55)
    if kind: lathe([(.17,0),(.25,.2),(.27,.45),(.22,.68),(.20,.68),(.2,.62)],pot,n=28)
    else: v=[(sx*a,sy*a,z) for a,z in((.22,.06),(.30,.56)) for sx,sy in((-1,-1),(1,-1),(1,1),(-1,1))]; obj('p',v,[(0,1,5,4),(1,2,6,5),(2,3,7,6),(3,0,4,7),(4,5,6,7),(3,2,1,0)],pot); box(-.34,.34,-.34,.34,.02,.06,TEAK,.005,1)
    if kind:
        for i in range(16): a=g.uniform(0,6.28); t=g.uniform(.03,.22); h=g.uniform(.5,1.0); x,y=.09*math.cos(a),.09*math.sin(a); w=.032; c,s=math.cos(a+1.57)*w,math.sin(a+1.57)*w; dx,dy=t*math.cos(a),t*math.sin(a); obj('s',[(x-c,y-s,.62),(x+c,y+s,.62),(x+dx*.5+c*1.2,y+dy*.5+s*1.2,.62+h*.55),(x+dx,y+dy,.62+h),(x+dx*.5-c*1.2,y+dy*.5-s*1.2,.62+h*.55)],[(0,1,2,4),(2,3,4)],leafmat('snake',(.03,.07,.02),(.10,.16,.05)))
    else:
        P=[]; 
        for i in range(22): a=g.uniform(0,6.28); r=g.uniform(.02,.26); h=g.uniform(.45,.95); q=np.linspace(.1,1,26)[:,None]; P.append(np.array([[.4*r*math.cos(a),.4*r*math.sin(a),.55]])+q*np.array([[1.3*r*math.cos(a),1.3*r*math.sin(a),h]]))
        P=np.concatenate(P); o=bpy.data.objects.new('q',leaves('q',P,.17,leafmat('lush',(.014,.06,.016),(.045,.15,.03)),seed,np.array([0,0,.15]),.2)); bpy.context.collection.objects.link(o)
# ---------------------------------------------------------------- the newer pieces seen in the video
def cane(): return bricks('cane',(.74,.50,.24),(.64,.40,.17),(.16,.075,.025),.013,.013,.003,'wall',(.5,.7),b_=.6,mode='object')
def walnut(): return wood('walnut',(.055,.022,.011),(.14,.060,.028),.32)
def cane_chair():
    """barrel chair: woven back that sweeps into arms, white seat, brass tips"""
    W2=walnut(); C=cane(); n=30; v=[]; top=[]
    for j in range(5):
        for i in range(n+1):
            a=R(-205+230*i/n); u=abs(i/n-.5)*2; h=.36-.17*max(0,u-.35)/.65; r=.265+.035*j/4; v.append((r*math.cos(a),r*math.sin(a)*1.0,.45+h*j/4))
    obj('back',v,[(j*(n+1)+i,j*(n+1)+i+1,(j+1)*(n+1)+i+1,(j+1)*(n+1)+i) for j in range(4) for i in range(n)],C,True).modifiers.new('s','SOLIDIFY').thickness=.012; bake(bpy.context.collection.objects[-1],True)
    rod([v[4*(n+1)+i] for i in range(0,n+1,2)],.016,W2); rod([v[i] for i in range(0,n+1,2)],.013,W2)
    for i in(0,n): rod([v[i],v[4*(n+1)+i]],.014,W2,smooth=False)
    lathe([(0,.37),(.27,.37),(.275,.40),(.27,.42),(0,.42)],W2,cap=False); lathe([(0,.42),(.25,.42),(.268,.445),(.262,.475),(.20,.492),(0,.496)],mat('seatwhite',(.72,.68,.60),.85),cap=False)
    for sx in(-1,1):
        for sy in(-1,1): rod([(sx*.19,sy*.19,.40),(sx*.235,sy*.235,.07)],.017,W2,smooth=False); rod([(sx*.235,sy*.235,.075),(sx*.245,sy*.245,0)],.0135,mat('brass',(.75,.52,.16),.22,1),smooth=False)
def cross_table(top):
    lathe([(0,.725),(.43,.725),(.45,.735),(.45,.752),(.435,.760),(0,.760)],top,cap=False,n=56)
    for a in(45,135,225,315): c,s=math.cos(R(a)),math.sin(R(a)); rod([(.30*c,.30*s,0),(-.24*c,-.24*s,.725)],.024,walnut(),smooth=False)
def round_rug():
    m=mat('palerug',(.40,.36,.31),.98) if 'palerug' in MATS else None
    if not m:
        m,t,b=nodes('palerug'); MATS['palerug']=m; v=coords(t,'object'); n=noise(t,v,9,8,2.5); link(t,ramp(t,n,(.42,(.44,.40,.34)),(.56,(.17,.15,.14))),b.inputs['Base Color']); b.inputs['Roughness'].default_value=.98
    lathe([(0,.006),(.60,.006),(.62,.002)],m,n=48,cap=False)
def booth_bench():
    """one side of a booth: tall channelled back, piped seat. Sits facing +x"""
    L=mat('oxblood',(.055,.018,.014),.33,0,Coat_Weight=.2); P=mat('piping',(.62,.55,.45),.6); box(0,.62,-.68,.68,0,.12,F_BLACK()); box(.02,.64,-.68,.68,.12,.34,L,.02,3); cushion(.10,.66,-.69,.69,.33,.47,L,puff=.35)
    for z in range(6): box(-.02,.12,-.69,.69,.44+z*.095,.53+z*.095,L,.025,3)
    for y in(-.69,.69): rod([(.12,y,.455),(.62,y,.455),(.655,y,.40),(.62,y,.35),(.12,y,.35)],.006,P)
    for y,c in((-.36,(.62,.56,.44)),(.34,(.40,.34,.27))): cushion(-.19,.19,-.06,.06,-.17,.17,mat('pil%d'%(y>0),c,.95),(R(-16),0,R(-90))).location=(.24,y,.60)
def F_BLACK(): return BLACK
def booth_table():
    v=[]; n=48; T=wood('boothtop',(.07,.026,.012),(.20,.085,.036),.24)
    p=[(math.copysign(abs(math.cos(6.2832*i/n))**.55,math.cos(6.2832*i/n))*.46,math.copysign(abs(math.sin(6.2832*i/n))**.55,math.sin(6.2832*i/n))*.58) for i in range(n)]; v=[(x*k,y*k,z) for k,z in((.93,.715),(1,.735),(1,.752),(.97,.762)) for x,y in p]; f=[(j*n+i,j*n+(i+1)%n,(j+1)*n+(i+1)%n,(j+1)*n+i) for j in range(3) for i in range(n)]+[tuple(range(3*n,4*n)),tuple(range(n))[::-1]]; obj('t',v,f,T,True); lathe([(.27,0),(.265,.02),(.17,.71)],T,n=24)
    lathe([(.045,.763),(.05,.85),(.045,.86)],mat('seatwhite',(.72,.68,.60),.85),(0,.32,0),14); o=bpy.data.objects.new('q',leaves('q',np.random.default_rng(1).normal((0,.32,.92),(.035,.035,.04),(60,3)),.07,leafmat('lush',(.014,.06,.016),(.045,.15,.03)),1)); bpy.context.collection.objects.link(o); lathe([(.024,.763),(.024,.80),(0,.802)],glow('candle',(1,.50,.16),26),(0,.10,0),12,False)
def screen():
    for x in(-.24,.24):
        [box(x-.23+a,x-.21+a,-.012,.012,.0,.82,walnut()) for a in(0,.105,.21,.315,.44)]; [box(x-.23,x+.23,-.010,.010,z,z+.016,walnut()) for z in(0,.13,.26,.39,.52,.65,.80)]; box(x-.22,x+.22,-.002,.002,.01,.81,mat('paper',(.62,.56,.46),.9))
def bar_stool():
    W2=walnut(); lathe([(0,.70),(.21,.70),(.22,.73),(.21,.77),(0,.78)],BLACK,cap=False); n=20; v=[]
    for j in range(4):
        for i in range(n+1): a=R(-180+180*i/n); r=.215+.03*j/3; v.append((r*math.cos(a),r*math.sin(a),.76+j*.40/3-(.10*(abs(i/n-.5)*2)**3 if j==3 else 0)))
    obj('b',v,[(j*(n+1)+i,j*(n+1)+i+1,(j+1)*(n+1)+i+1,(j+1)*(n+1)+i) for j in range(3) for i in range(n)],cane(),True); rod([v[3*(n+1)+i] for i in range(0,n+1,2)],.015,W2)
    for sx in(-1,1):
        for sy in(-1,1): rod([(sx*.14,sy*.14,.72),(sx*.19,sy*.19,0)],.018,W2,smooth=False)
    rod([(.225*math.cos(i*.7854),.225*math.sin(i*.7854),.26) for i in range(8)],.011,W2,closed=True)
def net_lamp(tall=False):
    """black woven basket lamp"""
    pr=[(.03,0),(.17,-.05),(.255,-.14),(.24,-.23),(.15,-.31)] if not tall else [(.02,0),(.05,-.08),(.10,-.24),(.115,-.36),(.09,-.48),(.05,-.54)]
    for i in range(40): a=6.2832*i/40; rod([(r*math.cos(a+k*.22),r*math.sin(a+k*.22),z) for k,(r,z) in enumerate(pr)],.0035,BLACK); rod([(r*math.cos(a-k*.22),r*math.sin(a-k*.22),z) for k,(r,z) in enumerate(pr)],.0035,BLACK)
    for r,z in pr[1:]: rod([(r*math.cos(i*.5236),r*math.sin(i*.5236),z) for i in range(12)],.005,BLACK,closed=True)
    lathe([(0,-.12),(.035,-.15),(.042,-.18),(.03,-.215),(0,-.222)],glow('bulb',(1,.66,.34),30),n=14,cap=False); rod([(0,0,0),(0,0,1.5)],.004,BLACK)
def rattan_seat(w,pill):
    """garden sofa: teak frame, woven sides and back, loose cushions"""
    K=bricks('rattan',(.36,.30,.23),(.25,.20,.15),(.05,.04,.03),.07,.022,.004,'wall',(.55,.75),b_=.8,mode='object'); h=w/2
    for x in(-h,h): [box(x-.028,x+.028,y-.028,y+.028,0,.62,TEAK,.005,1) for y in(-.36,.34)]; box(x-.034,x+.034,-.39,.38,.61,.645,TEAK,.006,1); box(x-.012,x+.012,-.33,.31,.22,.60,K)
    box(-h,h,-.385,-.36,.24,.72,K); box(-h,h,-.40,-.345,.72,.755,TEAK,.006,1); box(-h,h,-.35,.35,.20,.26,TEAK); n=max(1,round(w/.72)); q=(w-.08)/n
    for i in range(n): x0=-h+.04+i*q; cushion(x0+.005,x0+q-.005,-.33,.36,.26,.42,CREAM,puff=.42); cushion(-q/2+.02,q/2-.02,-.08,.08,-.21,.21,CREAM,(R(-14),0,0)).location=(x0+q/2,-.24,.60); cushion(-.19,.19,-.06,.06,-.18,.18,mat('p%s'%pill[3],pill[:3],.92),(R(-26),R(8*(-1)**i),R(6))).location=(x0+q/2+.05,-.10,.58)
def long_table(n=5):
    w=n*.62; G=mat('graphite',(.022,.024,.028),.45,.3); [box(-w/2,w/2,-.48+i*.121,-.48+i*.121+.115,.72,.745,G,.003,1) for i in range(8)]; [box(sx*(w/2-.06)-.035,sx*(w/2-.06)+.035,sy*.42-.035,sy*.42+.035,0,.72,G) for sx in(-1,1) for sy in(-1,1)]
    for x in(-w*.3,0,w*.3): lathe([(.03,.745),(.05,.80),(.035,.86)],mat('copper',(.32,.09,.04),.3,.7),(x,0,0),18); o=bpy.data.objects.new('f',leaves('f',np.random.default_rng(3).normal((x,0,.96),(.05,.05,.05),(70,3)),.06,mat('petal',(.62,.045,.055),.6),3)); bpy.context.collection.objects.link(o); lathe([(.024,.746),(.024,.79),(0,.792)],glow('candle',(1,.50,.16),26),(x+.25,0,0),12,False)
def mesh_chair():
    G=mat('graphite',(.022,.024,.028),.45,.3); M=mat('sling',(.20,.185,.165),.8)
    for x in(-.25,.25): rod([(x,.23,0),(x,.23,.62),(x,.0,.64),(x,-.22,.62)],.014,G,smooth=False); rod([(x,-.26,0),(x,-.20,.45),(x,-.30,.90)],.014,G,smooth=False)
    quad([(-.24,.22,.45),(.24,.22,.45),(.24,-.20,.43),(-.24,-.20,.43)],M); quad([(-.24,-.205,.46),(.24,-.205,.46),(.24,-.295,.89),(-.24,-.295,.89)],M); rod([(-.25,-.30,.90),(.25,-.30,.90)],.014,G,smooth=False); rod([(-.25,.22,.45),(.25,.22,.45)],.012,G,smooth=False)
def banana(seed=0):
    """tall banana plant in a black box"""
    g=np.random.default_rng(seed); box(-.55,.55,-.32,.32,0,.50,BLACK,.01,1); M=leafmat('banana',(.030,.10,.012),(.12,.26,.035)); st=mat('stem',(.16,.20,.06),.6)
    for k in range(10):
        x0,y0=g.uniform(-.42,.42),g.uniform(-.12,.12); a=g.uniform(0,6.28); h=g.uniform(1.0,1.7); ln=g.uniform(1.0,1.5); w=g.uniform(.16,.23); out=g.uniform(.25,.55); rod([(x0,y0,.45),(x0+.05*math.cos(a),y0+.05*math.sin(a),h)],.022,st,smooth=False); v=[]; n=26
        for i in range(n+1): t=i/n; r=.05+out*t**1.6; z=h+ln*(t-.42*t**3*out*2); c=math.sin(math.pi*min(1,t*.96+.03))**.6*w; tw=a+1.571; [v.append((x0+r*math.cos(a)+s*c*math.cos(tw),y0+r*math.sin(a)+s*c*math.sin(tw),z+abs(s)*c*.32+(.012*math.sin(i*2.6) if s else 0))) for s in(-1,-.5,0,.5,1)]
        obj('l',v,[(i*5+j,i*5+j+1,(i+1)*5+j+1,(i+1)*5+j) for i in range(n) for j in range(4)],M,True)
def grasses(seed=0):
    g=np.random.default_rng(seed); P=[]
    for i in range(300): a=g.uniform(0,6.28); r=g.uniform(.2,.6); q=np.linspace(0,1,7)[:,None]; b=g.uniform(-.22,.22,2); P.append(np.concatenate([b+q*np.array([[math.cos(a)*r,math.sin(a)*r]]),.05+.62*q*(1.3-.62*q)*g.uniform(.7,1.1)],1))
    o=bpy.data.objects.new('g',leaves('g',np.concatenate(P),.12,leafmat('grassy',(.05,.08,.015),(.20,.20,.05)),seed,np.array([0,0,.4]),.09)); bpy.context.collection.objects.link(o)

def high_table():
    """tall table for eight: grey marble on pale timber, with white orchids"""
    pale=wood('pale',(.34,.19,.085),(.55,.34,.16),.45); box(-1.15,1.15,-.42,.42,.98,1.03,marble('greymarble',(.42,.43,.42),(.14,.14,.14),1.7,.12),.008,2); [box(sx*1.06-.04,sx*1.06+.04,sy*.34-.04,sy*.34+.04,0,.98,pale) for sx in(-1,1) for sy in(-1,1)]; box(-1.06,1.06,-.03,.03,.22,.28,pale); box(-1.1,1.1,-.38,.38,.92,.98,pale)
    box(-.42,.42,-.07,.07,1.03,1.13,glass('tableglass')); g=np.random.default_rng(4); c=np.repeat(np.stack([g.uniform(-.45,.45,34),g.normal(0,.07,34),g.uniform(1.18,1.36,34)],1),14,0); o=bpy.data.objects.new('or',leaves('or',c+g.normal(0,.022,c.shape),.055,mat('orchid',(.80,.78,.74),.7),4)); bpy.context.collection.objects.link(o)
    for x in(-.75,.75): lathe([(.024,1.031),(.024,1.07),(0,1.072)],glow('candle',(1,.50,.16),26),(x,.05,0),12,False)
def high_chair():
    """tall chair in pale timber with woven panels and a buttoned seat"""
    pale=wood('pale',(.34,.19,.085),(.55,.34,.16),.45); [box(sx*.22-.02,sx*.22+.02,sy*.20-.02,sy*.20+.02,0,.66,pale) for sx in(-1,1) for sy in(-1,1)]; box(-.24,.24,-.22,.22,.62,.67,pale); cushion(-.22,.22,-.20,.21,.66,.74,mat('seatgrey',(.30,.28,.25),.9),puff=.45)
    for z,y in((.24,.20),(.30,-.20)): box(-.22,.22,y-.012,y+.012,z,z+.035,pale)
    box(-.24,.24,-.245,-.20,1.06,1.11,pale); [box(sx*.22-.02,sx*.22+.02,-.245,-.20,.66,1.10,pale) for sx in(-1,1)]; box(-.21,.21,-.228,-.218,.78,1.07,cane()); [box(sx*.22-.018,sx*.22+.018,-.22,.10,.88,.92,pale) for sx in(-1,1)]; [box(sx*.22-.004,sx*.22+.004,-.21,.08,.72,.89,cane()) for sx in(-1,1)]
