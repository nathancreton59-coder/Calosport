# Homme réaliste : corps, peau, habits et cheveux de MakeHuman (dossier MH, non fourni dans le dépôt), articulé par nos soins.
from base import *
MH=os.environ.get("MH","/tmp/mh/deb/usr/share/makehuman/data")
V3=lambda p:np.stack([p[...,0],-p[...,2],p[...,1]],-1)          # MakeHuman (y en haut) → Blender (z en haut), la personne regarde vers -Y
uni=lambda v:np.asarray(v,float)/np.linalg.norm(v)
def tourne(a,t):
    a=uni(a);K=np.array([[0,-a[2],a[1]],[a[2],0,-a[0]],[-a[1],a[0],0]]);return np.eye(3)+math.sin(t)*K+(1-math.cos(t))*K@K
def vers(a,b):
    a,b=uni(a),uni(b);c=np.cross(a,b);s=np.linalg.norm(c);return np.eye(3) if s<1e-6 else tourne(c,math.atan2(s,a@b))
def repere(d,n):
    d=uni(d);n=np.asarray(n,float);n=uni(n-d*(n@d));return np.stack([d,n,np.cross(d,n)],1)
def image(ch,data=False):
    im=bpy.data.images.load(ch,check_existing=True)
    if data:im.colorspace_settings.name="Non-Color"
    return im
class Homme:
    def __init__(s,cibles,habits,peau="young_darkskinned_male_diffuse",cheveux="afro01",yeux="brown",sourcils="eyebrow006",teinte=None):
        b=np.load(f"{MH}/3dobjs/base.npz",allow_pickle=True);s.co=b["coord"].astype(float);z=np.load(f"{MH}/targets.npz",allow_pickle=True)
        for n,k in cibles.items():
            i=z[f"targets/{n}.index"].astype(int);s.co[i]+=z[f"targets/{n}.vector"]*1e-3*k
        sk=json.load(open(f"{MH}/rigs/default.mhskel"));s.J={k:V3(s.co[v].mean(0)) for k,v in sk["joints"].items()};s.P={k:v["parent"] for k,v in sk["bones"].items()};s.ordre=[]
        def aj(k):
            if k in s.ordre:return
            if s.P[k]:aj(s.P[k])
            s.ordre.append(k)
        for k in s.P:aj(k)
        s.i={k:i for i,k in enumerate(s.ordre)};s.T={k:s.J[k+"____head"] for k in s.ordre};s.Q={k:s.J[k+"____tail"] for k in s.ordre}
        w=json.load(open(f"{MH}/rigs/default_weights.mhw"))["weights"];s.W=np.zeros((len(s.co),len(s.ordre)),"f4")
        for k,l in w.items():
            if k in s.i and l:a=np.array(l);s.W[a[:,0].astype(int),s.i[k]]=a[:,1]
        v=s.W.sum(1);s.W[v==0,s.i["root"]]=1;s.W/=s.W.sum(1,keepdims=True);s.objs=[];cache=set()
        cor=dict(f=b["fvert"],u=b["fuvs"],t=b["texco"],g=b["group"])
        for h in habits:cache|=s.ajuste(h)
        ok=(cor["g"]==0)&~np.array([all(int(x) in cache for x in f) for f in cor["f"]]);s.fabrique("Corps",V3(s.co),s.W,cor["f"][ok],cor["u"][ok],cor["t"],s.peau(f"{MH}/skins/textures/{peau}.png",teinte),sub=1)
        s.ajuste(dict(ch="eyes/high-poly",nom="high-poly",tex=yeux if "/" in yeux else f"{MH}/eyes/materials/{yeux}_eye.png",oeil=1));s.ajuste(dict(ch=f"eyebrows/{sourcils}",nom=sourcils,poil=1));s.ajuste(dict(ch="hair/short04",nom="short04",poil=1,cheveux=1,boucles=1) if cheveux=="boucles" else dict(ch=f"hair/{cheveux}",nom=cheveux,poil=1,cheveux=1))
    def peau(s,tex,teinte):
        N=Noeuds("Peau");t=N.n("ShaderNodeTexImage",image=image(tex)).outputs[0];c=t
        if teinte:c=N.n("ShaderNodeHueSaturation",{"Color":t,"Value":teinte[0],"Saturation":teinte[1]}).outputs[0]
        co=N.n("ShaderNodeTexCoord").outputs["Object"];p=N.n("ShaderNodeTexVoronoi",{"Vector":co,"Scale":38}).outputs["Distance"];q=N.n("ShaderNodeTexNoise",{"Vector":co,"Scale":9,"Detail":4}).outputs["Fac"]
        bu=N.n("ShaderNodeBump",{"Strength":.035,"Distance":.012,"Height":p});return N.surf(N.n("ShaderNodeBsdfPrincipled",{"Base Color":c,"Roughness":N.math("ADD",.42,N.math("MULTIPLY",q,.2)),"Normal":bu.outputs[0],"Subsurface Weight":.18,"Subsurface Radius":(.10,.04,.02),"Subsurface Scale":.6,"Specular IOR Level":.45}).outputs[0])
    def ajuste(s,h):
        d=f"{MH}/{h['ch']}";n=h["nom"];L=open(f"{d}/{n}.mhclo").read().split("\n");ec=np.ones(3);co=[];V=[];cache=set();m=None
        for l in L:
            p=l.split()
            if not p or p[0][0]=="#":continue
            if p[0] in("x_scale","y_scale","z_scale"):k="xyz".index(p[0][0]);ec[k]=abs(s.co[int(p[1]),k]-s.co[int(p[2]),k])/float(p[3]);continue
            if p[0]=="verts":m="v";continue
            if p[0]=="delete_verts":m="d";continue
            if m=="v" and p[0].lstrip("-").isdigit():
                if len(p)>=6:V.append([float(x) for x in p[:9]]+[0]*(9-len(p[:9])))
                elif len(p)==1:V.append([int(p[0])]*3+[1,0,0,0,0,0])
                continue
            if m=="d":
                if not(p[0].isdigit()):m=None;continue
                j=0
                while j<len(p):
                    if j+2<len(p) and p[j+1]=="-":cache|=set(range(int(p[j]),int(p[j+2])+1));j+=3
                    else:cache.add(int(p[j]));j+=1
        V=np.array(V);I=V[:,:3].astype(int);w=V[:,3:6];c=(s.co[I]*w[...,None]).sum(1)+V[:,6:9]*ec;W=(s.W[I]*w[...,None]).sum(1);W=np.clip(W,0,None);W/=W.sum(1,keepdims=True)+1e-9
        k=np.load(f"{d}/{n}.npz",allow_pickle=True);tex=h.get("tex") or next((f"{d}/{x}" for x in(f"{n}_diffuse.png",f"{n}.png","afro_diffuse.png") if os.path.exists(f"{d}/{x}")));N=Noeuds(n);t=N.n("ShaderNodeTexImage",image=image(tex));c_=t.outputs[0]
        if h.get("poil"):
            a=t.outputs[1];P=N.n("ShaderNodeBsdfPrincipled",{"Base Color":N.n("ShaderNodeHueSaturation",{"Color":c_,"Value":h.get("val",.8)}).outputs[0],"Roughness":.42 if h.get("cheveux") else .6,"Alpha":a,"Specular IOR Level":.35});mat=N.surf(P.outputs[0])
        elif h.get("oeil"):mat=N.surf(N.n("ShaderNodeBsdfPrincipled",{"Base Color":c_,"Roughness":.08,"Coat Weight":1,"Coat Roughness":.02,"Alpha":t.outputs[1]}).outputs[0])
        else:
            if h.get("couleur"):                                # recolore seulement le haut clair (tissu presque blanc)
                hs=N.n("ShaderNodeSeparateColor",{0:c_},mode="HSV");f=N.math("MULTIPLY",N.math("SUBTRACT",.22,hs.outputs[1]),9,cl=True);f=N.math("MULTIPLY",f,N.math("MULTIPLY",N.math("SUBTRACT",hs.outputs[2],.25),6,cl=True),cl=True)
                x=N.n("ShaderNodeMix",data_type="RGBA",blend_type="MULTIPLY");N.t.links.new(f,x.inputs[0]);N.t.links.new(c_,x.inputs[6]);x.inputs[7].default_value=rgb(h["couleur"]);c_=x.outputs[2]
            co=N.n("ShaderNodeTexCoord").outputs["UV"];g=N.n("ShaderNodeTexNoise",{"Vector":co,"Scale":420,"Detail":2}).outputs["Fac"];nm=f"{d}/{n}_normal.png";i={"Strength":.12,"Distance":.01,"Height":g}
            if os.path.exists(nm):i["Normal"]=N.n("ShaderNodeNormalMap",{"Color":N.n("ShaderNodeTexImage",image=image(nm,1)).outputs[0],"Strength":h.get("relief",1.2)}).outputs[0]
            mat=N.surf(N.n("ShaderNodeBsdfPrincipled",{"Base Color":c_,"Roughness":h.get("rug",.85),"Normal":N.n("ShaderNodeBump",i).outputs[0],"Sheen Weight":.25}).outputs[0])
        if h.get("boucles"):return s.boucles(V3(c),W,k["fvert"].astype(int),k["fuvs"].astype(int),k["texco"],t.image)
        s.fabrique(n,V3(c),W,k["fvert"],k["fuvs"],k["texco"],mat,sub=0 if h.get("poil") else 1);return cache
    def fabrique(s,nom,co,W,F,U,T,mat,sub=0):
        F=F.astype(int);U=U.astype(int);used=np.unique(F);r=np.full(len(co),-1);r[used]=np.arange(len(used));tri=F[:,3]==F[:,0];f=[list(a[:3]) if t else list(a) for a,t in zip(r[F].tolist(),tri)];o=maille(nom,co[used].tolist(),f,mat);uv=o.data.uv_layers.new(name="UV");L=[]
        for a,t in zip(U.tolist(),tri):L+=a[:3] if t else a
        uv.data.foreach_set("uv",T[L].astype("f4").ravel())
        if sub:m=o.modifiers.new("lisse","SUBSURF");m.levels=m.render_levels=sub
        if nom.startswith("male"):q=o.modifiers.new("ampleur","DISPLACE");q.strength=.07;q.mid_level=0
        s.objs.append((o,co[used],W[used]));return o
    def boucles(s,co,W,F,U,T,im,nb=15000):
        """cheveux crépus courts : de vraies petites boucles plantées sur le crâne"""
        R=np.random.default_rng(6);w_,h_=im.size;px=np.empty(w_*h_*4,"f4");im.pixels.foreach_get(px);al=px.reshape(h_,w_,4)[...,3];tr=np.concatenate([F[:,[0,1,2]],F[:,[0,2,3]]]);tu=np.concatenate([U[:,[0,1,2]],U[:,[0,2,3]]]);n=np.cross(co[tr[:,1]]-co[tr[:,0]],co[tr[:,2]]-co[tr[:,0]]);ar=np.linalg.norm(n,axis=1);ce=s.J["head____head"]+np.array([0,.1,.55])
        k=R.choice(len(tr),nb,p=ar/ar.sum());b=R.dirichlet((1,1,1),nb);p=(co[tr[k]]*b[...,None]).sum(1);u=(T[tu[k]]*b[...,None]).sum(1);ok=al[(u[:,1]%1*(h_-1)).astype(int),(u[:,0]%1*(w_-1)).astype(int)]>.55;p,k,b=p[ok],k[ok],b[ok];w=(W[tr[k]]*b[...,None]).sum(1);nn=p-ce;nn/=np.linalg.norm(nn,axis=1,keepdims=True)
        S_,C_=11,3;a=np.linspace(0,1,S_);q=np.linspace(0,TAU,C_,endpoint=False);v=[];f=[];M=len(p);r=R.uniform(.030,.055,M);l=R.uniform(.05,.13,M);ph=R.uniform(0,TAU,M);t1=np.cross(nn,R.normal(size=(M,3)));t1/=np.linalg.norm(t1,axis=1,keepdims=True);t2=np.cross(nn,t1);ang=ph[:,None]+a[None]*R.uniform(7,11,M)[:,None]
        cx=p[:,None]-nn[:,None]*.05+nn[:,None]*(a[None,:,None]*l[:,None,None])+t1[:,None]*(np.cos(ang)*r[:,None])[...,None]+t2[:,None]*(np.sin(ang)*r[:,None])[...,None];di=np.gradient(cx,axis=1);di/=np.linalg.norm(di,axis=2,keepdims=True)+1e-9;e1=np.cross(di,nn[:,None]);e1/=np.linalg.norm(e1,axis=2,keepdims=True)+1e-9;e2=np.cross(di,e1);ep=.0085
        v=(cx[:,:,None]+(e1[:,:,None]*np.cos(q)[None,None,:,None]+e2[:,:,None]*np.sin(q)[None,None,:,None])*ep).reshape(-1,3);i,j=np.meshgrid(np.arange(S_-1),np.arange(C_),indexing="ij");f0=np.stack([i*C_+j,(i+1)*C_+j,(i+1)*C_+(j+1)%C_,i*C_+(j+1)%C_],-1).reshape(-1,4);f=(f0[None]+(np.arange(M)*S_*C_)[:,None,None]).reshape(-1,4)
        m=pbr("Cheveux","#17100C",.5,0,**{"Specular IOR Level":.4});o=maille("boucles",v,f,m);s.objs.append((o,v,np.repeat(w,S_*C_,0)))
        s.fabrique("calotte",co*1.0-(co-ce)*.012,W,F,U,T,pbr("Crane","#120C09",.9)) if 0 else None;return set()
    def long(s,a,b):return np.linalg.norm(s.T[b]-s.T[a])
    def pose(s,vise={},tour={},bras={},mains={},pos=(0,0,0),lacet=0.,doigts={}):
        """vise {os:(os_bout,direction)} · tour {os:(axe,angle)} (repère du parent) · bras {côté:(poignet,coude)} · mains {côté:(direction,paume)} · doigts {côté:[pouce,index,majeur,annulaire,auriculaire]}, chacun = 3 angles"""
        R={};X={};Z=tourne((0,0,1),lacet);pos=np.asarray(pos,float)
        def cote(k):return k[-1] if k[-2:] in(".R",".L") else None
        for k in s.ordre:
            p=s.P[k];Rp=R[p] if p else Z;X[k]=(X[p]+Rp@(s.T[k]-s.T[p])) if p else pos+Z@s.T[k];r=Rp;c=cote(k)
            if k in tour:r=r@tourne(*tour[k])
            if k in vise:b,d=vise[k];r=vers(r@(s.T[b]-s.T[k]),d)@r
            if c in bras and k=="upperarm01."+c:
                w,el=map(np.asarray,bras[c]);a,b=s.long("upperarm01."+c,"lowerarm01."+c),s.long("lowerarm01."+c,"wrist."+c);d=w-X[k];D=min(np.linalg.norm(d),(a+b)*.998);u=uni(d);q=(a*a+D*D-b*b)/(2*D);h=math.sqrt(max(a*a-q*q,0));v=el-X[k];v=uni(v-u*(u@v));E=X[k]+u*q+v*h;s._b=getattr(s,"_b",{});s._b[c]=(E,X[k]+u*D);r=vers(r@(s.T["lowerarm01."+c]-s.T[k]),E-X[k])@r
            if c in bras and k=="lowerarm01."+c:r=vers(r@(s.T["wrist."+c]-s.T[k]),s._b[c][1]-X[k])@r
            if c in mains and k in("wrist."+c,"lowerarm02."+c):
                W=s.T["wrist."+c];d0=s.T["finger3-1."+c]-W;n0=np.cross(s.T["finger2-1."+c]-W,s.T["finger5-1."+c]-W)*(1 if c=="R" else -1);rt=repere(*mains[c])@repere(d0,n0).T
                if k[0]=="w":r=rt
                else:                                          # la moitié de la torsion se fait dans l'avant-bras
                    q=rt@r.T;ax=uni(r@(W-s.T["lowerarm01."+c]));v=np.array([q[2,1]-q[1,2],q[0,2]-q[2,0],q[1,0]-q[0,1]]);an=math.acos(np.clip((np.trace(q)-1)/2,-1,1));r=tourne(ax,.5*an*(uni(v)@ax if np.linalg.norm(v)>1e-6 else 0))@r
            if c in doigts and k.startswith("finger"):
                i,j=int(k[6])-1,int(k[8])-1;W=s.T["wrist."+c];n0=np.cross(s.T["finger2-1."+c]-W,s.T["finger5-1."+c]-W)*(1 if c=="R" else -1);d=s.Q[k]-s.T[k];a=doigts[c][i][j]
                if i:r=r@tourne(np.cross(d,n0),a)
                else:r=r@tourne(np.cross(s.T["finger2-1."+c]-W,n0) if j else -(s.T["finger2-1."+c]-W),a)
            if k[:5]=="foot.":r=Z                                  # semelles à plat
            R[k]=r
        A=np.stack([R[k] for k in s.ordre]);B=np.stack([X[k]-R[k]@s.T[k] for k in s.ordre]);s.X,s.R=X,R
        for o,co,W in s.objs:
            v=np.einsum("ni,ijk,nk->nj",W,A,co)+W@B;o.data.vertices.foreach_set("co",v.ravel());o.data.update()
        return s
def notre_homme():
    M="macrodetails/";e="expression/units/african/"
    return Homme({M+"african-male-young":.55,M+"caucasian-male-young":.45,M+"universal-male-young-averagemuscle-averageweight":.5,M+"universal-male-young-maxmuscle-averageweight":.5,M+"proportions/male-young-averagemuscle-averageweight-idealproportions":.6},[dict(ch="clothes/male_casualsuit06",nom="male_casualsuit06",couleur="#F2A81E",tex=os.environ.get("TSHIRT","/tmp/mh/tshirt.png")),dict(ch="clothes/shoes02",nom="shoes02",rug=.5)],teinte=(1.5,.95),cheveux="boucles",sourcils="eyebrow001",yeux="/tmp/mh/oeil.png")
