# Briques communes (Blender, moteur Cycles) : matières, piscine, balle, lumière, rendu.
import bpy,math,random,sys,os,numpy as np
from mathutils import Vector,Matrix,Euler
TAU=2*math.pi
import json
_K=json.load(open(os.path.join(os.path.dirname(os.path.abspath(__file__)),"..","temps.json")))["k"]
def t(s):return math.floor(float(np.interp(s,[a for a,_ in _K],[b for _,b in _K]))*30+3.5)
def neuf():
    bpy.ops.wm.read_factory_settings(use_empty=True);S=bpy.context.scene
    S.render.engine="CYCLES";c=S.cycles;c.device="CPU";c.samples=int(os.environ.get("SPP","24"));c.use_adaptive_sampling=True;c.adaptive_threshold=.03;c.use_denoising=True
    try:c.denoiser="OPENIMAGEDENOISE"
    except Exception as e:print("débruitage",e)
    c.max_bounces=10;c.transparent_max_bounces=12;c.transmission_bounces=8;c.glossy_bounces=4;c.diffuse_bounces=2;c.caustics_reflective=False;c.caustics_refractive=False;c.sample_clamp_indirect=6;c.use_light_tree=True
    S.render.resolution_x=1080;S.render.resolution_y=1920;S.render.resolution_percentage=int(os.environ.get("PC","100"));S.render.fps=30
    S.view_settings.view_transform="Khronos PBR Neutral" if 1 else "AgX";S.view_settings.exposure=.1
    S.render.image_settings.file_format="PNG";S.render.use_persistent_data=True;S.render.use_motion_blur=True;S.render.motion_blur_shutter=.5
    return S
def lien(o):bpy.context.scene.collection.objects.link(o);return o
def maille(nom,v,f,m=None,lisse=True):
    k=bpy.data.meshes.new(nom);k.from_pydata([tuple(x) for x in v],[],[tuple(x) for x in f]);k.update()
    if lisse:k.polygons.foreach_set("use_smooth",[True]*len(k.polygons))
    if m:k.materials.append(m)
    return lien(bpy.data.objects.new(nom,k))
class Noeuds:
    def __init__(s,nom):
        s.m=bpy.data.materials.new(nom);s.m.use_nodes=True;s.t=s.m.node_tree;s.t.nodes.clear();s.out=s.n("ShaderNodeOutputMaterial")
    def n(s,ty,_i=None,**k):
        q=s.t.nodes.new(ty)
        for a,b in k.items():setattr(q,a,b)
        for a,b in (_i or {}).items():
            p=q.inputs[a]
            if isinstance(b,bpy.types.NodeSocket):s.t.links.new(b,p)
            else:p.default_value=b
        return q
    def math(s,op,a,b=0,c=0,cl=False):return s.n("ShaderNodeMath",{0:a,1:b,2:c},operation=op,use_clamp=cl).outputs[0]
    def surf(s,x):s.t.links.new(x,s.out.inputs["Surface"]);return s.m
def rgb(h,a=1):
    h=h.lstrip("#");c=[int(h[i:i+2],16)/255 for i in(0,2,4)];return tuple((x/12.92 if x<=.04045 else((x+.055)/1.055)**2.4) for x in c)+(a,)
def pbr(nom,col,rug=.5,metal=0,**k):
    N=Noeuds(nom);i={"Base Color":rgb(col) if isinstance(col,str) else col,"Roughness":rug,"Metallic":metal};i.update(k);return N.surf(N.n("ShaderNodeBsdfPrincipled",i).outputs[0])
# reflets de l'eau (caustiques), calculés pour de vrai : 1 million de rayons déviés par les vagues, comptés là où ils tombent
CAU=None
def caustiques(f,n=512,prof=1.0):
    global CAU
    if CAU is None:
        im=bpy.data.images.new("caustiques",n,n,float_buffer=True,is_data=True);R=np.random.default_rng(8);O=[]
        for kx in range(-7,8):
            for ky in range(-7,8):
                k=math.hypot(kx,ky)
                if 1.5<k<7.3 and R.random()<.45:O.append((kx,ky,R.uniform(0,TAU),R.normal()*k**-2.1,math.sqrt(k)*1.5*R.choice([-1,1])))
        CAU=(im,O)
    im,O=CAU;m=1024;g=np.arange(m)/m;X,Y=np.meshgrid(g,g);dx=np.zeros_like(X);dy=np.zeros_like(X);t=f/30
    for kx,ky,p,a,w in O:
        s=np.cos(TAU*(kx*X+ky*Y)+p+w*t)*a;dx+=s*kx;dy+=s*ky
    u=((X+dx*.055*prof)%1)*n;v=((Y+dy*.055*prof)%1)*n;i,j=u.astype(int),v.astype(int);fu,fv=u-i,v-j;H=np.zeros(n*n)
    for di,wi in((0,1-fu),(1,fu)):
        for dj,wj in((0,1-fv),(1,fv)):H+=np.bincount((((j+dj)%n)*n+(i+di)%n).ravel(),(wi*wj).ravel(),n*n)
    H=H.reshape(n,n)*(n*n/m/m);H=(H*2+np.roll(H,1,0)+np.roll(H,-1,0)+np.roll(H,1,1)+np.roll(H,-1,1))/6
    p=np.ones((n*n,4),"f4");p[:,:3]=np.clip(H-.55,0,7).reshape(-1,1);im.pixels.foreach_set(p.ravel());im.update();return im
def caustique(N,vec,ech,_=None):
    im=CAU[0] if CAU else caustiques(0);r=None
    for e,o in((1,0),(.71,.37)):
        q=N.n("ShaderNodeTexImage",{"Vector":N.n("ShaderNodeMapping",{"Vector":vec,"Scale":(ech*e*.32,)*3,"Location":(o,o*1.7,0),"Rotation":(0,0,o*2)}).outputs[0]},image=im).outputs["Color"];q=N.n("ShaderNodeSeparateColor",{0:q}).outputs[0]
        r=q if r is None else N.math("ADD",N.math("MULTIPLY",r,.6),N.math("MULTIPLY",q,.4))
    return r
def temps(N,vit=.9):
    v=N.n("ShaderNodeValue");v.outputs[0].default_value=0;f=v.outputs[0].driver_add("default_value").driver;f.expression=f"frame/30*{vit}";return v.outputs[0]
def carrelage(nom,c,joint,taille=1.,caus=0.,ech=.35,rug=.12,eclat=0.,brume=None,dens=.03,spec=.5):
    N=Noeuds(nom);co=N.n("ShaderNodeTexCoord").outputs["Object"]
    b=N.n("ShaderNodeTexBrick",{"Vector":co,"Color1":rgb(c),"Color2":tuple(x*.78 for x in rgb(c)[:3])+(1,),"Mortar":rgb(joint),"Scale":1/taille,"Mortar Size":.022,"Mortar Smooth":.25,"Bias":-.1,"Brick Width":1,"Row Height":1},offset=0,squash=1)
    bu=N.n("ShaderNodeBump",{"Strength":.5,"Distance":.05*taille,"Height":N.math("SUBTRACT",1,b.outputs["Fac"])})
    wv=N.n("ShaderNodeTexNoise",{"Vector":co,"Scale":1.3/taille,"Detail":1});bu2=N.n("ShaderNodeBump",{"Strength":.06,"Distance":.1*taille,"Height":wv.outputs["Fac"],"Normal":bu.outputs[0]})
    P=N.n("ShaderNodeBsdfPrincipled",{"Base Color":b.outputs["Color"],"Roughness":N.math("ADD",rug,N.math("MULTIPLY",b.outputs["Fac"],.5)),"Normal":bu2.outputs[0],"Specular IOR Level":spec})
    if not caus:return N.surf(P.outputs[0])
    k=caustique(N,co,ech);e=N.n("ShaderNodeEmission",{"Color":b.outputs["Color"],"Strength":N.math("ADD",N.math("MULTIPLY",k,caus),eclat)})
    x=N.n("ShaderNodeAddShader",{0:P.outputs[0],1:e.outputs[0]}).outputs[0]
    if brume:                                              # l'eau voile ce qui est loin
        l=N.n("ShaderNodeLightPath").outputs["Ray Length"];x=N.n("ShaderNodeMixShader",{0:N.math("SUBTRACT",1,N.math("EXPONENT",N.math("MULTIPLY",l,-dens))),1:x,2:N.n("ShaderNodeEmission",{"Color":rgb(brume),"Strength":1}).outputs[0]}).outputs[0]
    return N.surf(x)
def rayons(w,h,pos,force=.35,col="#CFF8FF",inc=.35):
    """rais de lumière sous l'eau"""
    N=Noeuds("Rais");co=N.n("ShaderNodeTexCoord").outputs["Object"];s=N.n("ShaderNodeSeparateXYZ",{0:co});u=N.math("ADD",s.outputs[0],N.math("MULTIPLY",s.outputs[1],inc));v=N.n("ShaderNodeCombineXYZ",{0:u,1:N.math("MULTIPLY",s.outputs[1],.02)}).outputs[0]
    n=N.n("ShaderNodeTexNoise",{"Vector":v,"Scale":.55,"Detail":3,"W":temps(N,.35)},noise_dimensions="4D").outputs["Fac"];g=N.math("POWER",N.math("MULTIPLY",N.math("SUBTRACT",n,.42,cl=True),3.2,cl=True),1.6)
    f=N.math("MULTIPLY",g,N.math("POWER",N.math("ADD",N.math("DIVIDE",s.outputs[1],h),.5,cl=True),1.5));x=N.n("ShaderNodeAddShader",{0:N.n("ShaderNodeBsdfTransparent").outputs[0],1:N.n("ShaderNodeEmission",{"Color":rgb(col),"Strength":N.math("MULTIPLY",f,force)}).outputs[0]}).outputs[0]
    o=plan("rais",w,h,pos,(math.pi/2,0,0),N.surf(x));o.visible_shadow=o.visible_diffuse=o.visible_glossy=False;return o
def verre(nom,ior,teinte="#FFFFFF",rug=0.):
    N=Noeuds(nom);return N.surf(N.n("ShaderNodeBsdfPrincipled",{"Base Color":rgb(teinte),"Roughness":rug,"IOR":ior,"Transmission Weight":1}).outputs[0])
def plan(nom,w,h,pos,rot,m):
    o=maille(nom,[(-w/2,-h/2,0),(w/2,-h/2,0),(w/2,h/2,0),(-w/2,h/2,0)],[(0,1,2,3)],m,False);o.location=pos;o.rotation_euler=rot;return o
def nappe(nom,w,n,z,m,amp=.1,ech=.6,vit=1.,centre=(0,0)):
    """surface de l'eau : grille déformée par des vagues qui avancent (mêmes formules dessus et dessous)"""
    g=np.linspace(-w/2,w/2,n);X,Y=np.meshgrid(g+centre[0],g+centre[1]);v=np.stack([X.ravel(),Y.ravel(),np.full(X.size,z)],1);i=np.arange(n*n).reshape(n,n)
    f=np.stack([i[:-1,:-1],i[:-1,1:],i[1:,1:],i[1:,:-1]],-1).reshape(-1,4);o=maille(nom,v,f.tolist(),m);R=np.random.default_rng(5);O=[(a,R.uniform(.5,2.6)*ech*3,R.uniform(0,TAU)) for a in R.uniform(0,TAU,16)]
    def maj(fr,plus=None):
        h=np.zeros(X.size);t=fr/30*vit
        for a,k,p in O:h+=np.sin((v[:,0]*math.cos(a)+v[:,1]*math.sin(a))*k+p-t*2.2*math.sqrt(k))/k
        w_=v.copy();w_[:,2]+=h*amp*.55+(plus(v[:,0],v[:,1]) if plus else 0);o.data.vertices.foreach_set("co",w_.ravel());o.data.update()
    return o,maj
def lumiere(ty,pos,cible,puis,col="#FFFFFF",taille=1.,ty_=None):
    l=bpy.data.lights.new("L",ty);l.energy=puis;l.color=rgb(col)[:3]
    if ty=="AREA":l.size=taille
    elif ty=="SUN":l.angle=taille
    else:l.shadow_soft_size=taille
    o=lien(bpy.data.objects.new("L",l));o.location=pos;o.rotation_euler=(Vector(cible)-Vector(pos)).to_track_quat("-Z","Y").to_euler();return o
def monde(c,f=1.):
    w=bpy.data.worlds.new("W");bpy.context.scene.world=w;w.use_nodes=True;w.node_tree.nodes["Background"].inputs[0].default_value=rgb(c);w.node_tree.nodes["Background"].inputs[1].default_value=f
def camera(foc=35):
    c=bpy.data.cameras.new("C");o=lien(bpy.data.objects.new("C",c));c.sensor_fit="VERTICAL";c.sensor_height=36;c.lens=foc;bpy.context.scene.camera=o;return o
def vise(o,pos,cible,roul=0.,foc=None):
    o.location=pos;o.rotation_mode="QUATERNION";o.rotation_quaternion=(Vector(cible)-Vector(pos)).to_track_quat("-Z","Y")@Euler((0,0,roul)).to_quaternion()
    if foc:o.data.lens=foc
PROF=[(0,0),(.47,0),(.5,.03),(.5,.13),(.43,.18),(.43,.25),(.5,.31),(.5,1.42),(.487,1.46),(.487,1.5),(.497,1.53),(.49,1.8),(.455,2.1),(.385,2.38),(.28,2.6),(.15,2.74),(.05,2.79),(0,2.8)]
def balle(nom="Balle",cuivre="#FF8A48",laiton="#FFAA48"):
    """balle de 2,8 de long, pointe vers +X, centrée"""
    P=[PROF[0]]
    for a,b in zip(PROF,PROF[1:]):
        for t in(.08,.5,.92,1):P.append((a[0]+(b[0]-a[0])*t,a[1]+(b[1]-a[1])*t))
    n=72;v=[(y-1.4,r*math.cos(i/n*TAU),r*math.sin(i/n*TAU)) for r,y in P for i in range(n)];f=[(j*n+i,(j+1)*n+i,(j+1)*n+(i+1)%n,j*n+(i+1)%n) for j in range(len(P)-1) for i in range(n)]
    def met(n_,c):
        N=Noeuds(n_);co=N.n("ShaderNodeTexCoord").outputs["Object"];s=N.n("ShaderNodeMapping",{"Vector":co,"Scale":(90,2.,2.)}).outputs[0];g=N.n("ShaderNodeTexNoise",{"Vector":s,"Scale":1.4,"Detail":4}).outputs["Fac"]
        d=N.n("ShaderNodeTexNoise",{"Vector":co,"Scale":2.2,"Detail":5}).outputs["Fac"];ru=N.math("ADD",.13,N.math("MULTIPLY",d,.16));b=N.n("ShaderNodeBump",{"Strength":.08,"Distance":.01,"Height":g})
        cr=N.n("ShaderNodeMix",{"Factor":N.math("MULTIPLY",d,.5),"A":rgb(c),"B":tuple(x*.55 for x in rgb(c)[:3])+(1,)},data_type="RGBA") if 0 else None
        return N.surf(N.n("ShaderNodeBsdfPrincipled",{"Base Color":rgb(c),"Metallic":1,"Roughness":ru,"Normal":b.outputs[0]}).outputs[0])
    o=maille(nom,v,f,met("Laiton",laiton));o.data.materials.append(met("Cuivre",cuivre))
    for p in o.data.polygons:p.material_index=1 if p.center.x>.09 else 0
    return o
def rendre(frames,maj,dossier):
    S=bpy.context.scene;os.makedirs(dossier,exist_ok=True);import time
    for f in frames:
        out=f"{dossier}/{f:04d}.png"
        if os.path.exists(out) and not os.environ.get("REFAIRE"):continue
        t=time.time();S.frame_set(f);caustiques(f);maj(f);S.render.filepath=out;bpy.ops.render.render(write_still=True);print(f,round(time.time()-t,1),"s",flush=True)
def frames():
    a=sys.argv[1];return range(int(a.split("-")[0]),int(a.split("-")[1])+1) if "-" in a else [int(x) for x in a.split(",")]
def ciel(force=1.,haut="#1E7FD0",bas="#D8F2FF"):
    """ciel d'été avec nuages (se voit déformé à travers la surface)"""
    w=bpy.data.worlds.new("Ciel");bpy.context.scene.world=w;w.use_nodes=True;T=w.node_tree;l=T.links.new;co=T.nodes.new("ShaderNodeTexCoord").outputs["Generated"];s=T.nodes.new("ShaderNodeSeparateXYZ");l(co,s.inputs[0])
    r=T.nodes.new("ShaderNodeValToRGB");l(s.outputs[2],r.inputs[0]);r.color_ramp.elements[0].color=rgb(bas);r.color_ramp.elements[1].color=rgb(haut);r.color_ramp.elements[1].position=.85
    n=T.nodes.new("ShaderNodeTexNoise");l(co,n.inputs["Vector"]);n.inputs["Scale"].default_value=3.2;n.inputs["Detail"].default_value=5;c=T.nodes.new("ShaderNodeValToRGB");l(n.outputs["Fac"],c.inputs[0]);c.color_ramp.elements[0].position=.48;c.color_ramp.elements[1].position=.66
    m=T.nodes.new("ShaderNodeMix");m.data_type="RGBA";l(c.outputs[0],m.inputs[0]);l(r.outputs[0],m.inputs[6]);m.inputs[7].default_value=(1.5,1.6,1.7,1);b=w.node_tree.nodes["Background"];l(m.outputs[2],b.inputs[0]);b.inputs[1].default_value=force
