# Plans sous l'eau : balle qui freine (traînée de l'eau : v = v0/(1+k·v0·t)), poche d'air, bulles, surface vue d'en dessous.
from base import *
S=neuf();cam=camera()
PL=[("frein",t(3.25),t(4.05)),("angle2",t(4.05),t(4.99)),("coule",t(4.99),t(6)),("rappel",t(27.42),t(27.97)),("vert",t(32.22),t(32.72))]
F=list(frames());nom,A,Z=next(p for p in PL if p[1]<=F[0]<p[2]);nuit=nom=="vert"
SOL=carrelage("Sol","#4AD0E4" if not nuit else "#14679A","#F2FFFF" if not nuit else "#7FC4DC",1.15,.55 if not nuit else .2,.42,eclat=.16,brume="#5FD8EE" if not nuit else "#0E4C7C",dens=.022,spec=.25);MUR=carrelage("Mur","#0F8CCB" if not nuit else "#08386E","#BFF0FA" if not nuit else "#3E86B4",1.15,.45 if not nuit else .15,.42,eclat=.14,brume="#38B4E4" if not nuit else "#0C4070",dens=.026,spec=.12)
plan("sol",70,70,(0,0,-6),(0,0,0),SOL);plan("fond",70,30,(0,11,0),(math.pi/2,0,0),MUR);plan("g",70,30,(-20,0,0),(math.pi/2,0,math.pi/2),MUR);plan("d",70,30,(20,0,0),(math.pi/2,0,-math.pi/2),MUR)
NS,majN=nappe("surface",60,420,5.2,verre("Eau",1/1.333),amp=.2,ech=.55,vit=1.1)
ciel(.95) if not nuit else monde("#BFE8FF",.9);lumiere("AREA",(-6,-2,17),(0,2,0),9000 if not nuit else 2500,"#FFFFFF",9);lumiere("AREA",(5,-9,3),(0,0,0),1900 if not nuit else 420,"#FFDDB0",4);rayons(44,13,(0,4,-.9),.5 if not nuit else .22);rayons(30,13,(3,-1.5,-.9),.16 if not nuit else .1);lumiere("AREA",(-7,-4,-3),(0,0,0),250,"#7FE0FF",5)
B=balle() if not nuit else balle("B","#12C47A","#0E9A63");AIR=verre("Air",1/1.333)
# poche d'air : tube ondulé qui s'élargit puis se déchire
NU,NV=150,40
def poche(f,L,force,dech):
    u=np.linspace(0,1,NU);a=np.linspace(0,TAU,NV,endpoint=False);U,Q=np.meshgrid(u,a,indexing="ij");T=f/30
    r=.44+1.15*U**.62*force;n=np.zeros_like(U);R=np.random.default_rng(2)
    for i in range(26):
        k=R.uniform(3,34);m=R.integers(0,7);n+=np.sin(U*k*L*.35+m*Q+R.uniform(0,TAU)+T*R.uniform(-9,9))/(1+.16*k)
    r=r*(1+n*.085*np.clip(U*7,0,1)*(1+dech));r*=1-np.clip((U-.9)/.1,0,1)**2
    et=1-dech*.9*np.exp(-((U-.33)/.05)**2)-dech*.95*np.exp(-((U-.62)/.07)**2);r*=np.clip(et,.02,2)
    x=-1.28-U*L;dy=.35*U*np.sin(U*8+T*5)*force;dz=.3*U*np.sin(U*6.3+1+T*6)*force+.5*U**2*dech
    return np.stack([x,dy+r*np.cos(Q),dz+r*np.sin(Q)],-1).reshape(-1,3)
fa=[(i*NV+j,(i+1)*NV+j,(i+1)*NV+(j+1)%NV,i*NV+(j+1)%NV) for i in range(NU-1) for j in range(NV)]
PO=maille("poche",poche(0,9,1,0),fa,AIR);V=lien(bpy.data.objects.new("vide",None));B.parent=V;PO.parent=V
# bulles : chaque bulle monte à sa vitesse limite (les grosses vont plus vite) en zigzaguant
bm=[]
def bulle(r):
    import bmesh;k=bpy.data.meshes.new("b");b=bmesh.new();bmesh.ops.create_icosphere(b,subdivisions=4 if r>.16 else 3,radius=1);b.to_mesh(k);b.free();k.polygons.foreach_set("use_smooth",[True]*len(k.polygons));k.materials.append(AIR);return lien(bpy.data.objects.new("b",k))
R=np.random.default_rng(11);nB=dict(frein=130,angle2=150,coule=60,rappel=120,vert=26)[nom];BU=[]
for i in range(nB):
    r=min(.62,.035+.085*R.pareto(1.7));
    if nuit:r=R.uniform(.1,.75)
    BU.append(dict(o=bulle(r),r=r,ne=R.uniform(-22,Z-A),p=R.normal(0,1,3),ph=R.uniform(0,TAU),w=R.uniform(4,8)))
def traj(k):
    """position de la balle le long de sa route, k = images depuis l'entrée du plan"""
    s=max(k,-1)/30
    if nom=="frein":return math.log(1+26*s)*1.55
    if nom=="angle2":return 5.05+math.log(1+7*s)*.72
    return 2.2*s
def etat(k):
    x=traj(k)
    if nom=="frein":return Vector((-3.0+x*.94,0,1.9-x*.34)),Euler((k*.25,.34+.02*math.sin(k*.5),0))
    if nom=="angle2":q=x-5.05;return Vector((1.1-q*.8,-.4*q,.35-q*.45)),Euler((k*.12,.36+.010*k,math.pi+.62+.004*k))
    if nom=="coule":s=k/30;return Vector((.25*s,0,1.35-1.5*s-.35*s*s)),Euler((.3+s*.8,.35+1.5*s+.5*s*s,.5+.5*s))
    if nom=="rappel":return Vector((1.1-math.log(1+9*max(k,-1)/30)*1.1,0,.6-.05*k/30)),Euler((k*.25,.12,math.pi))
    return Vector((0,0,0)),Euler((.05*k,-.55-.05*k,.35+.04*k))
def maj(f):
    k=f-A;L=Z-A;p,e=etat(k);V.location=p;V.rotation_euler=e;V.keyframe_insert
    if nom in("coule","vert"):PO.hide_render=True
    else:
        PO.hide_render=False;d=max(0,(k-8)/(L-8)) if nom=="angle2" else 0;PO.data.vertices.foreach_set("co",poche(f,11,1.05,min(1,d)*.95).ravel());PO.data.update()
    M=e.to_matrix()
    for b in BU:
        q=k-b["ne"];
        if nuit:
            o=b["o"];s=(k+40+b["ne"])/30;o.location=(b["p"][0]*2.3+.12*math.sin(b["w"]*s),1.2+b["p"][1]*1.6,-5+((b["ne"]+22)*.28+s*(1.6+2*b["r"]))%9.5);o.scale=[b["r"]]*3;continue
        if q<0:b["o"].hide_render=True;continue
        b["o"].hide_render=False;pn,en=etat(max(-4,b["ne"])) if nom!="coule" else etat(max(0,b["ne"]));ax=en.to_matrix()@Vector((-1,0,0));s=q/30
        ec=Vector(b["p"])*(.28+.5*min(1,s*2));dep=(1.5+2.2*abs(b["p"][0])) if nom!="coule" else .9
        vl=.9+2.6*math.sqrt(b["r"]);o=b["o"];o.location=pn+ax*dep+ec+Vector((.10*math.sin(b["w"]*s+b["ph"]),.10*math.cos(b["w"]*s+b["ph"]),vl*(s-.12*(1-math.exp(-s/.12)))))
        a=.14*math.sin(b["w"]*1.7*s+b["ph"]);g=min(1,q/3)*b["r"];o.scale=(g*(1.08+a),g*(1.08-a),g*(.86))
    majN(f)
    if nom=="frein":vise(cam,(p.x*.55+.2,-10.2,-1.0),(p.x*.55-.6,0,p.z*.5+.55),.05,33)
    elif nom=="angle2":vise(cam,(-.7,-8.0+.02*k,-1.15),(.75+p.x*.25,0,.25),-.07,34)
    elif nom=="coule":vise(cam,(0,-10.5+.03*k,-2.6),(0,0,1.2-.018*k),0,31)
    elif nom=="rappel":vise(cam,(.3,-9.6,.0),(.5,0,.95),.05,34)
    else:vise(cam,(0,-9+2.2*(k/15)**2,-.3),(0,0,.25),0,33)
# mouvement flou : on pose deux clés par image
def maj2(f):
    maj(f+1);a=(V.location.copy(),V.rotation_euler.copy());bb=[(b["o"].location.copy()) for b in BU];maj(f)
    V.animation_data_clear();V.keyframe_insert("location",frame=f);V.keyframe_insert("rotation_euler",frame=f);l,r=V.location.copy(),V.rotation_euler.copy();V.location,V.rotation_euler=a;V.keyframe_insert("location",frame=f+1);V.keyframe_insert("rotation_euler",frame=f+1);V.location,V.rotation_euler=l,r
    for c in(V.animation_data.action.layers[0].strips[0].channelbags[0].fcurves if hasattr(V.animation_data.action,"layers") else V.animation_data.action.fcurves):
        for q in c.keyframe_points:q.interpolation="LINEAR"
rendre(F,maj2,sys.argv[2])
