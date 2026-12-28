# Prépare les répliques : python voix.py <dossier des prises (wav Supertonic)>  → voix/*.wav et bouches.js (ouverture et largeur de la bouche, image par image)
# Voix de synthèse Supertonic 3 (licence OpenRAIL-M, usage commercial permis), voix fournies avec le modèle : aucune personne réelle imitée.
import sys,os,json,numpy as np,soundfile as sf,parselmouth
from parselmouth.praat import call
from scipy.signal import butter,sosfilt
D=os.path.dirname(os.path.abspath(__file__)); P=sys.argv[1]; SR=44100; os.makedirs(D+"/voix",exist_ok=True)
PRISES={"mets":"r-mets-M1-1","mouais":"p-mouais-M5-1","allez":"r-allez-M1-4","parti":"r-parti-M1-3","euhnon":"r-euhnon-M1-2","demain":"r-demain-M1-4","biensur":"p-biensur-M5-0","hein":"r-hein-M1-0",
 "lea":"s-lea-F4-1","bon":"r-bon-M1-2","oui":"q-oui-F2-1","huit":"r-huit-M1-4","neuf":"r-neuf-M1-2","dix":"r-dix-M1-0","lneuf":"s-lneuf-F4-0","ldix":"s-ldix-F4-0","parti2":"s-parti2-M1-1","attendez":"s-attendez-F2-1",
 "pasmal":"s-pasmal-M5-2","tour":"s-tour-M1-2","lirai":"s-lirai-F4-0","lhein":"s-lhein-F4-3","allez1":"r-allez-M1-4"}
DUO={"oui":"q-oui-F2-4"}
def serre(x,mx=.16):                                         # raccourcit les silences au milieu d'une phrase
    e=np.sqrt(np.convolve(x**2,np.ones(882)/882,"same")); c=e<e.max()*.03; r=[]; i=0
    while i<len(x):
        j=i
        while j<len(x) and c[j]==c[i]: j+=1
        if c[i] and j-i>mx*SR: h=int(mx*SR/2); g=np.linspace(0,1,200); d=x[j-h:j].copy(); d[:200]*=g; f=x[i:i+h].copy(); f[-200:]*=g[::-1]; r+=[f,d]
        else: r.append(x[i:j])
        i=j
    return np.concatenate(r)
def premier(x):                                              # le premier mot seulement
    x=net(x); e=np.sqrt(np.convolve(x**2,np.ones(882)/882,"same")); k=int(.18*SR); z=np.where(e[k:]<e.max()*.05)[0]; return net(x[:k+z[0]+1500])
def net(x,s=-38):                                            # coupe les silences de début et de fin
    e=np.sqrt(np.convolve(x**2,np.ones(882)/882,"same")); k=np.where(e>e.max()*10**(s/20))[0]; a,b=max(0,k[0]-900),min(len(x),k[-1]+2600); x=x[a:b].copy(); x[:300]*=np.linspace(0,1,300); x[-1800:]*=np.linspace(1,0,1800); return x/np.abs(x).max()*.8
lis=lambda n:sf.read(f"{P}/{n}.wav")[0]
def genre(x,formants,haut,ample,duree=1.): return call(parselmouth.Sound(x,SR),"Change gender",70,600,formants,haut,ample,duree).values[0]
B={}
def bouche(x):
    s=parselmouth.Sound(x,SR); fo=s.to_formant_burg(time_step=.01,maximum_formant=5200); n=int(np.ceil(len(x)/SR*30))+2; r=[]
    e=np.array([np.sqrt((x[int(i/30*SR):int((i+1)/30*SR)]**2).mean()) if int(i/30*SR)<len(x)-10 else 0 for i in range(n)]); e/=e.max()
    for i in range(n):
        t=(i+.5)/30; f1=fo.get_value_at_time(1,t) if t<s.duration else 500; f2=fo.get_value_at_time(2,t) if t<s.duration else 1500; f1=500 if np.isnan(f1) else f1; f2=1500 if np.isnan(f2) else f2
        o=min(1,e[i]**.55*np.interp(f1,[250,420,750],[.45,.8,1.15])); o=0 if e[i]<.05 else o; r.append([o,float(np.interp(f2,[900,1500,2200],[0,.5,1]))])
    r=np.array(r); k=np.array([.2,.6,.2]); r=np.stack([np.convolve(np.pad(r[:,j],1,"edge"),k,"valid") for j in (0,1)],1); return [[round(float(a),2),round(float(b),2)] for a,b in r]
def ecrit(n,x): sf.write(f"{D}/voix/{n}.wav",x,SR,subtype="PCM_16"); B[n]=bouche(x); print(n,round(len(x)/SR,2),"s",len(B[n]),"images")
for n,p in PRISES.items():
    x=lis(p)
    if n in DUO:
        x=net(genre(x,1.22,390,1.25))
        if 1: y=net(genre(lis(DUO[n]),1.36,430,1.2,len(x)/len(net(lis(DUO[n]))))); m=max(len(x),len(y)+900); z=np.zeros(m); z[:len(x)]+=x*.75; z[900:900+len(y)]+=y*.6; x=net(z)
    elif n=="demain": x=net(x); x=net(.45*x+.9*sosfilt(butter(2,1500,"low",fs=SR,output="sos"),x))      # la bouche pleine
    elif n=="lirai": x=net(x)
    elif n=="allez1": x=premier(x)
    elif n=="attendez": x=net(genre(x,1.04,285,1.3))
    else: x=net(serre(net(x)))
    ecrit(n,x)
open(D+"/bouches.js","w").write("// Fabriqué par voix.py : [ouverture, largeur] de la bouche pour chaque image\nconst BOUCHES="+json.dumps(B,separators=(",",":"))+";\n")
