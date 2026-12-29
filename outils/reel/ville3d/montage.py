# python montage.py <dossier des prises> : coupe les prises choisies, retrouve l'instant de chaque mot, écrit voix/*.wav, mots.js et temps.json
# *mot* = mot important, en jaune. Chaque plan tombe sur un battement de la musique (« battement » de repliques.json, en images).
import sys,os,json,re,unicodedata,difflib,numpy as np,soundfile as sf
from scipy.signal import resample_poly
D=os.path.dirname(os.path.abspath(__file__)); O=sys.argv[1]; C=json.load(open(D+"/repliques.json")); P=C.get("battement",7); SR=48000; os.makedirs(D+"/voix",exist_ok=True)
net=lambda t:"".join(c for c in unicodedata.normalize("NFD",t.lower()) if c.isalnum()); cache=O+"/mots.json"; M=json.load(open(cache)) if os.path.exists(cache) else {}
def entend(f,x):
    k=f"{f}:{len(x)}"
    if k not in M:
        global W
        if "W" not in globals():
            from faster_whisper import WhisperModel; W=WhisperModel("small",device="cpu",compute_type="int8",cpu_threads=4,local_files_only=True)
        y=np.concatenate([np.zeros(8000),resample_poly(x,1,3),np.zeros(12000)]).astype("float32"); M[k]=[[w.word,w.start-.5,w.end-.5] for g in W.transcribe(y,language="fr",beam_size=5,word_timestamps=True)[0] for w in g.words]; json.dump(M,open(cache,"w"),ensure_ascii=False)
    return M[k]
V={}; t=C["debut"]; ecoute={}
for g in C["prises"]:
    x,sr=sf.read(f"{O}/{g['prise']}.wav"); x=x if x.ndim==1 else x.mean(1); mots=[(p["id"],m) for p in g["phrases"] for m in p["texte"].split(" ")]
    A=[];                                                     # une lettre entendue = un instant
    for w,a,b in entend(g["prise"],x): n=net(re.sub(r"(\d+) ?h\b",r"\1 heures",w).replace("20","vingt").replace("6","six")); A+=[(c,a+(b-a)*i/len(n),a+(b-a)*(i+1)/len(n)) for i,c in enumerate(n)]
    L=[(c,i) for i,(_,m) in enumerate(mots) for c in net(m)]; de=[None]*len(mots); fi=[None]*len(mots)
    for a,b,n in difflib.SequenceMatcher(None,[c for c,_ in L],[c for c,*_ in A],autojunk=False).get_matching_blocks():
        for j in range(n):
            i=L[a+j][1]; de[i]=A[b+j][1] if de[i] is None else de[i]; fi[i]=A[b+j][2]
    for i in range(len(mots)):
        if de[i] is None: de[i]=fi[i-1] if i else 0; fi[i]=next((d for d in de[i+1:] if d is not None),len(x)/SR)
    e=np.sqrt(np.convolve(x**2,np.ones(960)/960,"same")); s=.06*e.max(); i=0
    for p in g["phrases"]:
        n=len(p["texte"].split(" ")); a,b=de[i],fi[i+n-1]; bas=fi[i-1] if i else 0; haut=de[i+n] if i+n<len(mots) else len(x)/SR
        ia=int(max(bas-.05,0)*SR) if i else 0; ib=min(len(x),int((haut+.02)*SR)) if i+n<len(mots) else len(x)
        if i: ia=ia+int(np.argmin(e[ia:max(ia+1,int((a+.04)*SR))]))
        if i+n<len(mots): z=int(max(0,b-.08)*SR); ib=z+int(np.argmin(e[z:max(z+1,ib)]))
        on=np.where(e[ia:ib]>s*.3)[0]; ia,ib=max(ia,ia+on[0]-2600),min(ib,ia+on[-1]+4800); y=x[ia:ib].copy(); r=int(.006*SR);   # large : aucune consonne douce rognée au début ni à la fin
        y[:r]*=np.linspace(0,1,r); q=int(.03*SR); y[-q:]*=np.linspace(1,0,q)
        sf.write(f"{D}/voix/{p['id']}.wav",y,SR); d=t if "colle" not in p else fin+p["colle"]; d=round(np.ceil((d-3)/P-.12)*P)+3; nb=round(len(y)/SR*30); v=[]
        for j,m in enumerate(p["texte"].split(" ")): v.append([m.replace("*","").rstrip(".,"),max(0,round((de[i+j]-ia/SR)*30)),round((fi[i+j]-ia/SR)*30),1 if "*" in m else 0])
        for j in range(len(v)-1): v[j+1][1]=max(v[j+1][1],v[j][1]+2); v[j][2]=v[j+1][1] if v[j+1][1]-v[j][2]<9 else v[j][2]+3
        v[-1][2]=max(v[-1][2],nb)+4; k=[float(np.sqrt((y[int(f*1600):int((f+1)*1600)]**2).mean())) for f in range(nb)]; V[p["id"]]={"d":d,"n":nb,"m":v,"e":[round(min(1,c/max(k)),2) for c in k]}
        fin=d+nb; t=fin+p["apres"]; i+=n; ecoute[p["id"]]=" ".join(f"{m[0]}@{m[1]}" for m in v)
TOTAL=round(np.ceil(t/P)*P); open(D+"/mots.js","w").write("export const V="+json.dumps(V,ensure_ascii=False,separators=(",",":"))+",TOTAL="+str(TOTAL)+";\n")
for k,v in ecoute.items(): print(k,V[k]["d"],V[k]["n"],"|",v)
print("total",TOTAL,round(TOTAL/30,1),"s")
