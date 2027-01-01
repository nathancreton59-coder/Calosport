# Plans hors de l'eau : l'homme au bord du bassin, le tir, la balle qui file, la gerbe, le visage.
# python tireur.py <images> <dossier>   (les images d'un même appel doivent appartenir au même plan)
from tir import *
PL=[("homme",0,t(.5)),("tir",t(.5),t(1.5)),("vol",t(1.5),t(2.14)),("gerbe",t(2.14),t(3.25)),("visage",t(6),t(7.86))]
F=list(frames());nom,A,Z=next(p for p in PL if p[1]<=F[0]<p[2]);S=neuf();cam=camera();Z0=-8.285 if nom=="homme" else -8.47;EAU=-6.35;BX=5.6;GX,GY=27,0
S.render.motion_blur_shutter=.5
# --- la salle
sol=carrelage("Sol","#7CCBEA","#FFFFFF",3.2,.10,.16,.07,eclat=.02);mur=carrelage("Mur","#0B3F9E","#55B7EE",3.2,.16,.2,.18 if nom!="visage" else .5,eclat=.05,spec=.5 if nom!="visage" else .05);fd=carrelage("Fond","#3CC8E2","#F4FFFF",1.6,.9 if nom!="gerbe" else .5,.35 if nom!="gerbe" else .24,.2,eclat=.30);blanc=pbr("Bord","#F6FAFC",.16,**{"Coat Weight":.6})
def bloc(x0,x1,y0,y1,z0,z1,m,b=.18):return boite("b",(x1-x0,y1-y0,z1-z0),((x0+x1)/2,(y0+y1)/2,(z0+z1)/2),m,b)
plan("sol1",46,110,(BX-23+.5,0,Z0),(0,0,0),sol);plan("mur1",130,70,(74,0,Z0+35),(math.pi/2,0,-math.pi/2),mur);plan("mur2",160,70,(10,46,Z0+35),(math.pi/2,0,0),mur)
if nom!="homme":plan("mur3",160,70,(10,-52,Z0+35),(math.pi/2,0,math.pi),mur)
plan("mur4",110,70,(-40,0,Z0+35),(math.pi/2,0,math.pi/2),mur);h=EAU+.75
bloc(BX,BX+2.4,-36,36,Z0-.2,h,blanc);bloc(62,64.4,-36,36,Z0-.2,h,blanc);bloc(BX,64.4,33.6,36,Z0-.2,h,blanc);bloc(BX,64.4,-36,-33.6,Z0-.2,h,blanc);plan("sol2",14,110,(71,0,Z0),(0,0,0),sol);plan("sol3",120,12,(20,41.9,Z0),(0,0,0),sol)
plan("fond",60,70,(35,0,EAU-7),(0,0,0),fd)
for p,w,r in(((BX+2.38,0,EAU-3.5),70,(math.pi/2,0,math.pi/2)),((62.02,0,EAU-3.5),70,(math.pi/2,0,-math.pi/2)),((35,33.62,EAU-3.5),60,(math.pi/2,0,0)),((35,-33.62,EAU-3.5),60,(math.pi/2,0,math.pi))):plan("paroi",w,7.2,p,r,fd)
VE=verre("Eau",1.333,"#DDF8FF");NE,majN=nappe("nappe",60,260,EAU,VE,amp=.05,ech=.36,vit=1.1,centre=(0,0));NE.location=(35,0,0);NE.scale=(.99,1.13,1)
monde("#8FC2FF",.35)
lumiere("AREA",(-16,-16,26),(4,0,-3),15000,"#FFF1DC",9);lumiere("AREA",(34,-4,44),(32,0,-6),34000,"#F2FBFF",26);lumiere("AREA",(20,26,20),(0,0,0),7000,"#8CD0FF",12);lumiere("AREA",(4,-20,2),(3,0,2),900,"#FFE2C0",5)
if nom=="visage":lumiere("AREA",(-5,8,11),(0,21,6),1500,"#FFE9D0",4);lumiere("AREA",(5,10,5),(0,21,6),420,"#BFE4FF",5);lumiere("AREA",(3,30,12),(0,22,6),1500,"#7FC8FF",4)
def ecume():
    """eau projetée : verre + part blanche (bulles et brume) d'autant plus forte qu'elle est haute et agitée"""
    N=Noeuds("Ecume");a=N.n("ShaderNodeAttribute",attribute_name="mousse").outputs["Fac"];co=N.n("ShaderNodeTexCoord").outputs["Object"];b=N.n("ShaderNodeTexNoise",{"Vector":co,"Scale":2.6,"Detail":6,"Roughness":.72}).outputs["Fac"];a=N.math("MULTIPLY",a,N.math("ADD",.10,N.math("MULTIPLY",N.math("SUBTRACT",b,.47,cl=True),7,cl=True)));g=N.n("ShaderNodeBsdfPrincipled",{"Base Color":rgb("#DDF8FF"),"Roughness":0,"IOR":1.333,"Transmission Weight":1}).outputs[0];d=N.n("ShaderNodeMixShader",{0:.55,1:N.n("ShaderNodeBsdfDiffuse",{"Color":rgb("#FFFFFF")}).outputs[0],2:N.n("ShaderNodeBsdfTranslucent",{"Color":rgb("#F4FDFF")}).outputs[0]}).outputs[0];d=N.n("ShaderNodeAddShader",{0:d,1:N.n("ShaderNodeEmission",{"Color":rgb("#DFF6FF"),"Strength":.22}).outputs[0]}).outputs[0]
    return N.surf(N.n("ShaderNodeMixShader",{0:a,1:g,2:d}).outputs[0])
if nom=="gerbe":EC=ecume();lumiere("AREA",(GX+14,GY+18,16),(GX,GY,EAU+2),4500,"#FFFFFF",8).visible_glossy=False
def fumee():
    """bouffée : sphères de bruit transparentes qui grossissent"""
    N=Noeuds("Fumee");co=N.n("ShaderNodeTexCoord").outputs["Object"];i=N.n("ShaderNodeObjectInfo");n=N.n("ShaderNodeTexNoise",{"Vector":co,"Scale":1.5,"Detail":5,"W":N.math("ADD",N.math("MULTIPLY",i.outputs["Random"],50),temps(N,.8))},noise_dimensions="4D").outputs["Fac"];f=N.n("ShaderNodeLayerWeight",{"Blend":.5}).outputs["Facing"]
    al=N.math("MULTIPLY",N.math("POWER",N.math("SUBTRACT",1,f,cl=True),1.7),N.math("MULTIPLY",N.math("SUBTRACT",n,.34,cl=True),2.6,cl=True));al=N.math("MULTIPLY",al,N.n("ShaderNodeSeparateColor",{0:i.outputs["Color"]}).outputs[0]);x=N.n("ShaderNodeMixShader",{0:al,1:N.n("ShaderNodeBsdfTransparent").outputs[0],2:N.n("ShaderNodeEmission",{"Color":rgb("#E9F3FB"),"Strength":.95}).outputs[0]}).outputs[0]
    o=[]
    for k in range(14):
        bpy.ops.mesh.primitive_uv_sphere_add(radius=1,segments=32,ring_count=16);q=bpy.context.object;q.data.materials.append(N.m);q.data.polygons.foreach_set("use_smooth",[True]*len(q.data.polygons));q.visible_shadow=False;o.append(q)
    N.surf(x);return o
def flamme():
    N=Noeuds("Feu");lw=N.n("ShaderNodeLayerWeight",{"Blend":.35}).outputs["Facing"];c=N.n("ShaderNodeMix",data_type="RGBA");N.t.links.new(lw,c.inputs[0]);c.inputs[6].default_value=(1,.86,.55,1);c.inputs[7].default_value=(1,.22,.02,1);m=N.surf(N.n("ShaderNodeEmission",{"Color":c.outputs[2],"Strength":14}).outputs[0]);v=[];f=[];R=np.random.default_rng(4)
    for i in range(9):
        a=i/9*TAU+.3*R.random();d=np.array([1. if i%3 else 1.6,math.cos(a)*(.75 if i%3 else .22),math.sin(a)*(.75 if i%3 else .22)]);l=(.55+.5*R.random())*(1.5 if i%3==0 else .8);d=uni(d);u=uni(np.cross(d,(0,.3,1)));w=np.cross(d,u);b=len(v)
        for s,r in((0,.05),(.3,.13),(.65,.075),(1,0.004)):v+=[tuple(d*l*s+(u*math.cos(x)+w*math.sin(x))*r) for x in np.linspace(0,TAU,10,endpoint=False)]
        f+=[(b+j*10+q,b+(j+1)*10+q,b+(j+1)*10+(q+1)%10,b+j*10+(q+1)%10) for j in range(3) for q in range(10)]
    o=maille("feu",v,f,m);o.visible_shadow=False;return o
H=None
if nom in("homme","tir","visage"):H=notre_homme()
if nom in("homme","tir"):G,CU=pistolet()
if nom=="tir":
    FU=fumee();FE=flamme();FL=lumiere("POINT",(0,0,0),(1,0,0),0,"#FFB060",.15);DO=tube("douille",.075,.30,(0,0,0),pbr("Lai","#E8A83A",.18,1),None,.06);DO.rotation_mode="QUATERNION";BT=balle();BT.scale=(.12,)*3
if nom=="vol":BV=balle();BV.scale=(.3,)*3
if nom=="gerbe":BV=balle();BV.scale=(.16,)*3
def rampe(a,b,x):x=min(1,max(0,(x-a)/(b-a)));return x*x*(3-2*x)
J=9                                                            # image du coup de feu dans le plan "tir"
def pose_image(f,sec=False):
    """place tout pour l'instant f (fraction possible)"""
    k=f-A
    if nom=="homme":
        tenir(H,G,0,resp=.04*math.sin(f*.12));z=k/22;vise(cam,(-15+2.5*z,-30+4*z,3.2-.3*z),(5.6,0,-1.6),0,41)
    if nom=="tir":
        j=k-J;r=0 if j<0 else min(1,(j+1)/1.6)*math.exp(-max(0,j-.6)*.16)*(1-.25*math.sin(j*.9)*math.exp(-j*.3));p=tenir(H,G,r,resp=.02*math.sin(f*.12));R=np.array(G.rotation_euler.to_matrix());W=lambda x:Vector(p+R@np.array(x,float))
        CU.location=(-.52*max(0,min(1,(j+.5)/1.2))*(1-rampe(3.5,6.5,j)) if j>-.5 else 0,0,0);m=W((1.44,0,.43));FE.hide_render=True;FE.location=m;FE.rotation_euler=(j*1.3,G.rotation_euler.y,0);FE.scale=[[.9,1.25,.5][int(max(0,min(2,j)))]]*3;FL.location=W((1.9,-.2,.6));FL.data.energy=[900,600,150][int(max(0,min(2,j)))] if -.5<=j<3 else 0
        BT.hide_render=j<-.5;BT.location=W((1.7+2.6*max(0,j),0,.43));BT.rotation_euler=(j,G.rotation_euler.y,0)
        s=max(0,j-1)/30*.55;DO.hide_render=j<1;DO.location=W((.42,-.2,.50))+Vector((-1.5*s*3,-.9*s*3,8.2*s-.5*14*s*s));DO.rotation_quaternion=Euler((s*9,s*23,s*14)).to_quaternion()
        for i,q in enumerate(FU):
            a=np.random.default_rng(i);n=a.normal(0,1,3);d=max(0,j-i*.15);e=1-math.exp(-d*.25);L=1.1+2.1*a.random() if i<10 else .2;q.hide_render=j<0;q.location=Vector(W((1.5+L*e,.35*n[0]*e,.43+.3*n[1]*e))) +Vector((0,0,.035*d));x=(.14+.55*e*(.6+.6*a.random())+.014*d);q.scale=(x*1.15,x,x*.9);q.rotation_euler=(n[0],n[1],n[2]+d*.02);q.color=(.85*math.exp(-d*.07),0,0,1)
        u=k/33;vise(cam,(5.3+.45*u,-6.9+.5*u,6.9),(5.35+.25*u+(.05*math.sin(j*2.4)*math.exp(-j*.25) if j>=0 else 0),0,5.25+(.06*math.sin(j*3.1)*math.exp(-j*.25) if j>=0 else 0)),.02,48);cam.data.dof.focus_distance=6.9
    if nom=="vol":
        x=3.2+.42*k;zb=-2.2-.105*k;BV.location=(x,0,zb);BV.rotation_euler=(k*.55,.245,0);vise(cam,(x-1.85+.02*k,-2.9+.01*k,zb+1.0),(x-.12+.012*k,0,zb-.02),.05,40);cam.data.dof.focus_distance=3.45
    if nom=="gerbe":
        BV.hide_render=k>=3;BV.location=(GX-1.6+.55*(k-2),GY,EAU+.9-2.0*(k-2));BV.rotation_euler=(0,1.3,0);q=max(0,k-3);tr=.14*math.exp(-q*.12)*math.sin(q*2.3) if k>=3 else 0;vise(cam,(GX-7.6+.03*k,GY-10.6+.05*k,EAU+4.4+.03*k+tr),(GX+.2,GY,EAU+1.7+.045*k+tr),.0,31);cam.data.dof.focus_distance=13
    if nom=="visage":
        o=f-t(6.56);q=.10*rampe(0,12,k)+(0 if o<0 else .42*rampe(0,3,o)+.40*rampe(13,16,o)+.0035*o)
        tete=(.03+.01*math.sin(f*.1),0);c=.5*(1-rampe(3,11,k));b=math.sin(f*.13)*.012
        H.pose(vise={"upperarm01.R":("lowerarm01.R",(-.22,.05,-1)),"upperarm01.L":("lowerarm01.L",(.22,.05,-1)),"lowerarm01.R":("wrist.R",(-.05,-.2,-1)),"lowerarm01.L":("wrist.L",(.05,-.2,-1))},tour={"spine02":((1,0,0),b),"neck01":((0,0,1),-c*.5+.02*math.sin(f*.05)),"head":((0,0,1),-c*.5),"neck02":((1,0,0),.05+b),"jaw":((1,0,0),0.0)},pos=(0,22,0))
        e_=H.X["eye.R"];q=min(q,1);di=12.6-6.9*q;ce=e_[2]-.42-.75*(1-q);vise(cam,(.35*(1-q),e_[1]-di,ce+.25-.1*q),(0,e_[1],ce),0,52);cam.data.dof.focus_distance=di-.12
# embruns : gouttelettes lancées en couronne puis avec le jet, trajectoires balistiques
if nom=="gerbe":
    import bmesh;_b=bmesh.new();bmesh.ops.create_icosphere(_b,subdivisions=2,radius=1);IV=np.array([v.co[:] for v in _b.verts]);IF=np.array([[v.index for v in f.verts] for f in _b.faces]);_b.free()
    r_=np.random.default_rng(9);ND=950;a_=r_.uniform(0,TAU,ND);je=np.arange(ND)>650;n0=np.where(je,r_.uniform(22,33,ND),r_.uniform(2,9,ND));R0=np.where(je,r_.uniform(0,.7,ND),1.3+.28*n0);vr=np.where(je,r_.normal(1.5,2,ND),r_.uniform(3,13,ND));vz=np.where(je,r_.uniform(18,46,ND),r_.uniform(10,40,ND)*(1-.05*n0));ra=.02+.045*r_.random(ND)**3;OD=maille("embruns",np.zeros((ND*len(IV),3)),(IF[None]+(np.arange(ND)*len(IV))[:,None,None]).reshape(-1,3).tolist(),VE)
    def embruns(n):
        s=(n-n0)*.55/30;ok=s>=0;s=np.maximum(s,0);z=np.where(je,3.,1.)+vz*s-49*s*s;r=R0+vr*s;p=np.stack([GX+np.cos(a_)*r,GY+np.sin(a_)*r,EAU+np.where(ok&(z>0),z,-50)],1);OD.data.vertices.foreach_set("co",(p[:,None]+IV[None]*ra[:,None,None]).astype("f4").ravel());OD.data.update()
ob=[None]
cam.data.dof.use_dof=nom!="homme";cam.data.dof.aperture_fstop=dict(homme=8,tir=.55,vol=.35,gerbe=1.2,visage=.9)[nom]
SIM=os.environ.get("SIM","/tmp/bo/man/c")
def maj(f):
    k=f-A
    # flou de mouvement : position de l'image suivante en 2e clé
    mob=[cam]+([G,CU,BT,DO] if nom=="tir" else [BV] if nom in("vol","gerbe") else [])
    pose_image(f+1);b=[(o.location.copy(),o.rotation_euler.copy(),o.rotation_quaternion.copy()) for o in mob];pose_image(f)
    for o,(l,r,q) in zip(mob,b):
        o.animation_data_clear();l0,r0,q0=o.location.copy(),o.rotation_euler.copy(),o.rotation_quaternion.copy();m="rotation_quaternion" if o.rotation_mode=="QUATERNION" else "rotation_euler"
        for g,x in((f,(l0,r0,q0)),(f+1,(l,r,q))):o.location,o.rotation_euler,o.rotation_quaternion=x;o.keyframe_insert("location",frame=g);o.keyframe_insert(m,frame=g)
        a=o.animation_data.action
        for c in a.layers[0].strips[0].channelbags[0].fcurves:
            for p in c.keyframe_points:p.interpolation="LINEAR"
        o.location,o.rotation_euler,o.rotation_quaternion=l0,r0,q0
    if nom=="gerbe":
        if ob[0]:bpy.data.objects.remove(ob[0]);ob[0]=None
        n=k-1 if k>=4 else 0;embruns(n);v=NE.data.vertices;majN(f)
        if n:
            z=np.load(f"{SIM}/{min(40,n):03d}.npz");P,T=z["v"],z["t"];e=10-np.maximum(abs(P[:,0]),abs(P[:,1]));ok=(e>.35)&(P[:,2]>-4.2);T=T[ok[T].all(1)];g=np.clip((e-.35)/2.6,0,1);g=g*g*(3-2*g);P=P.copy();c=np.empty(len(v)*3,"f4");v.foreach_get("co",c);P[:,2]=np.where(P[:,2]>-2,P[:,2]*g,P[:,2])
            u=np.unique(T);r=np.full(len(P),-1);r[u]=np.arange(len(u));ob[0]=maille("gerbe",P[u],r[T],EC);at=ob[0].data.attributes.new("mousse","FLOAT","POINT");h_=P[u][:,2];d_=np.hypot(P[u][:,0],P[u][:,1]);m_=np.clip((h_-.35)/2.5,0,1)*.42;at.data.foreach_set("value",m_.astype("f4"));ob[0].location=(GX,GY,EAU)
            # la nappe fait un trou là où la simulation prend la place
            w=c.reshape(-1,3);X,Y=w[:,0]*.99+35-GX,w[:,1]*1.13-GY;d=9.6-np.maximum(abs(X),abs(Y));w[:,2]=np.where(d>.2,EAU-6.9,EAU+(w[:,2]-EAU)*np.clip(-d/2+.1,0,1));v.foreach_set("co",w.ravel());NE.data.update()
    else:majN(f)
rendre(F,maj,sys.argv[2])
