# python preparer.py NOM <dossier des prises> : coupe les silences, retrouve l'instant de chaque mot, écrit voix/NOM/*.wav et films/NOM-mots.js
# films/NOM.json : "prise" (0 ou 1), "coupe" [début, fin] en secondes dans la prise, "vitesse" (1.1 = plus rapide), "apres" = images de pause ensuite. *mot* = en jaune.
import sys,os,json,re,subprocess,unicodedata,difflib,numpy as np,soundfile as sf
from scipy.signal import resample_poly,butter,sosfilt
from faster_whisper import WhisperModel
D=os.path.dirname(os.path.abspath(__file__)); NOM,O=sys.argv[1:3]; F=json.load(open(f"{D}/films/{NOM}.json")); SR=48000; os.makedirs(f"{D}/voix/{NOM}",exist_ok=True)
net=lambda t:"".join(c for c in unicodedata.normalize("NFD",t.lower()) if c.isalnum()); W=WhisperModel("small",device="cpu",compute_type="int8",cpu_threads=4); V={}; t=F.get("debut",3)
def serre(x,mx=.3):
    e=np.sqrt(np.convolve(x**2,np.ones(960)/960,"same")); c=e<e.max()*.03; r=[]; i=0
    while i<len(x):
        j=i
        while j<len(x) and c[j]==c[i]: j+=1
        if c[i] and j-i>mx*SR: h=int(mx*SR/2); g=np.linspace(0,1,200); d=x[j-h:j].copy(); d[:200]*=g; f=x[i:i+h].copy(); f[-200:]*=g[::-1]; r+=[f,d]
        else: r.append(x[i:j])
        i=j
    return np.concatenate(r)
for r in F["repliques"]:
    f=f"{O}/{NOM}-{r['id']}-{r.get('prise',0)}.wav"; x=sf.read(f)[0]; a,b=r.get("coupe",[0,None]); x=x[int(a*SR):int(b*SR) if b else None]; x=sosfilt(butter(2,70,"high",fs=SR,output="sos"),x); out=f"{D}/voix/{NOM}/{r['id']}.wav"
    if r.get("vitesse",1)!=1: sf.write("/tmp/_v.wav",x,SR); subprocess.run(["ffmpeg","-v","error","-y","-i","/tmp/_v.wav","-af",f"atempo={r['vitesse']}","/tmp/_w.wav"],check=True); x=sf.read("/tmp/_w.wav")[0]
    e=np.sqrt(np.convolve(x**2,np.ones(960)/960,"same")); k=np.where(e>.018*e.max())[0]; x=serre(x[max(0,k[0]-1500):k[-1]+3000].copy(),r.get("silence",.3)); x[:300]*=np.linspace(0,1,300); x[-1500:]*=np.linspace(1,0,1500); x=x/np.abs(x).max()*.8; sf.write(out,x,SR,subtype="PCM_16")
    y=np.concatenate([np.zeros(8000),resample_poly(x,1,3),np.zeros(12000)]).astype("float32"); H=[[w.word,w.start-.5,w.end-.5] for g in W.transcribe(y,language="fr",beam_size=5,word_timestamps=True)[0] for w in g.words]; mots=[m for m in re.split(r"(?<![«:]) (?![»!?:])",r["texte"])]; d=len(x)/SR; A=[]
    for w,a,b in H:
        n=net({"50":"cinquante","40":"quarante","12":"douze","100":"cent","3":"trois","4":"quatre"}.get(w.strip(" .,%!?"),w)); A+=[(c,a+(b-a)*i/len(n),a+(b-a)*(i+1)/len(n)) for i,c in enumerate(n)]
    L=[(c,i) for i,m in enumerate(mots) for c in net(m)]; de=[None]*len(mots); fi=[None]*len(mots)
    for a,b,n in difflib.SequenceMatcher(None,[c for c,_ in L],[c for c,*_ in A],autojunk=False).get_matching_blocks():
        for j in range(n): i=L[a+j][1]; de[i]=A[b+j][1] if de[i] is None else de[i]; fi[i]=A[b+j][2]
    for i in range(len(mots)):
        if de[i] is None: de[i]=fi[i-1] if i else 0; fi[i]=next((q for q in de[i+1:] if q is not None),d)
    nb=round(d*30); v=[[m.replace("*","").rstrip(".,"),max(0,round(de[i]*30)),round(fi[i]*30),1 if "*" in m else 0] for i,m in enumerate(mots)]; v[0][1]=min(v[0][1],3)
    for j in range(len(v)-1): v[j+1][1]=max(v[j+1][1],v[j][1]+3); v[j][2]=v[j+1][1] if v[j+1][1]-v[j][2]<9 else v[j][2]+3
    v[-1][2]=max(v[-1][2],nb)+3; k=[float(np.sqrt((x[int(f*1600):int((f+1)*1600)]**2).mean()+1e-12)) for f in range(nb)]; V[r["id"]]={"d":t,"n":nb,"m":v,"e":[round(min(1,c/max(k)),2) for c in k]}; print(r["id"],t,nb,"| entendu :","".join(h[0] for h in H),"|"," ".join(f"{m[0]}@{m[1]}" for m in v)); t+=nb+r["apres"]
T=t+F["fin"]; open(f"{D}/films/{NOM}-mots.js","w").write("export const V="+json.dumps(V,ensure_ascii=False,separators=(",",":"))+",TOTAL="+str(T)+";\n"); print("total",T,round(T/30,1),"s")
