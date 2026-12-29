# Prépare les répliques : python voix.py <dossier des prises>  (REEL=dossier d'un autre dessin animé)  → voix/*.wav et bouches.js (ouverture et largeur de la bouche, image par image)
# Prises fabriquées par prises.py (VoxCPM2, licence Apache 2.0, usage commercial permis) : voix inventées à partir d'une description, aucune personne réelle imitée.
import sys,os,json,numpy as np,soundfile as sf,parselmouth
from parselmouth.praat import call
from scipy.signal import butter,sosfilt
D=os.environ.get("REEL") or os.path.dirname(os.path.abspath(__file__)); P=sys.argv[1]; SR=48000; os.makedirs(D+"/voix",exist_ok=True)
PRISES=json.load(open(D+"/prises.json"))
def serre(x,mx=.24):                                         # raccourcit les silences au milieu d'une phrase
    e=np.sqrt(np.convolve(x**2,np.ones(960)/960,"same")); c=e<e.max()*.03; r=[]; i=0
    while i<len(x):
        j=i
        while j<len(x) and c[j]==c[i]: j+=1
        if c[i] and j-i>mx*SR: h=int(mx*SR/2); g=np.linspace(0,1,200); d=x[j-h:j].copy(); d[:200]*=g; f=x[i:i+h].copy(); f[-200:]*=g[::-1]; r+=[f,d]
        else: r.append(x[i:j])
        i=j
    return np.concatenate(r)
def net(x,s=-38):                                            # coupe les silences de début et de fin
    e=np.sqrt(np.convolve(x**2,np.ones(960)/960,"same")); k=np.where(e>e.max()*10**(s/20))[0]; a,b=max(0,k[0]-900),min(len(x),k[-1]+2600); x=x[a:b].copy(); x[:300]*=np.linspace(0,1,300); x[-1800:]*=np.linspace(1,0,1800); return x/np.abs(x).max()*.8
def lis(n):                                                  # "prise" entière, ou ["prise", début, fin] en secondes quand le mot est pris dans une phrase
    n,a,b,aigu=(n+[1])[:4] if isinstance(n,list) else (n,0,None,1); x=sf.read(f"{P}/{n}.wav")[0][int(a*SR):int(b*SR) if b else None]; return x if aigu==1 else np.interp(np.arange(0,len(x)-1,aigu),np.arange(len(x)),x)
def tenue(x):                                                 # niveau régulier sans écraser l'expression : compression douce 2:1
    e=np.sqrt(np.convolve(x**2,np.ones(1440)/1440,"same")); r=.25*e.max(); return x*np.where(e>r,(np.maximum(e,1e-6)/r)**-.5,1)
B={}
def bouche(x):
    s=parselmouth.Sound(x,SR); fo=s.to_formant_burg(time_step=.01,maximum_formant=5200); n=int(np.ceil(len(x)/SR*30))+2; r=[]
    e=np.array([np.sqrt((x[int(i/30*SR):int((i+1)/30*SR)]**2).mean()) if int(i/30*SR)<len(x)-10 else 0 for i in range(n)]); e/=e.max()
    for i in range(n):
        t=(i+.5)/30; f1=fo.get_value_at_time(1,t) if t<s.duration else 500; f2=fo.get_value_at_time(2,t) if t<s.duration else 1500; f1=500 if np.isnan(f1) else f1; f2=1500 if np.isnan(f2) else f2
        o=min(1,e[i]**.55*np.interp(f1,[250,420,750],[.45,.8,1.15])); o=0 if e[i]<.05 else o; r.append([o,float(np.interp(f2,[900,1500,2200],[0,.5,1]))])
    r=np.array(r); k=np.array([.2,.6,.2]); r=np.stack([np.convolve(np.pad(r[:,j],1,"edge"),k,"valid") for j in (0,1)],1); return [[round(float(a),2),round(float(b),2)] for a,b in r]
def ecrit(n,x): sf.write(f"{D}/voix/{n}.wav",x,SR,subtype="PCM_16"); B[n]=bouche(x); print(n,round(len(x)/SR,2),"s",len(B[n]),"images")
T=json.load(open(D+"/temps.json")); F=T["image_par_temps"]; P_={n:d*F for n,d in T["plans"]}; V=sorted(T["voix"].items(),key=lambda v:v[1][1])
for n,p in PRISES.items():
    l=[net(tenue(serre(net(sosfilt(butter(2,70,"high",fs=SR,output="sos"),lis(q)))))) for q in (p if isinstance(p,list) and isinstance(p[0],list) else [p])]; x=l[0]
    if len(l)>1:                                             # plusieurs petites voix presque ensemble
        z=np.zeros(max(len(y)+i*1300 for i,y in enumerate(l)))
        for i,y in enumerate(l): z[i*1300:i*1300+len(y)]+=y*(.7 if i==0 else .55)
        x=net(z)
    ecrit(n,x); sc,f=T["voix"][n]; fin=min([g for m,(s_,g) in T["voix"].items() if s_==sc and g>f+2]+[P_[sc]]); print("   place restante",round(fin-f-len(x)/SR*30),"images")
open(D+"/bouches.js","w").write("// Fabriqué par voix.py : [ouverture, largeur] de la bouche pour chaque image\nconst BOUCHES="+json.dumps(B,separators=(",",":"))+";\n")
