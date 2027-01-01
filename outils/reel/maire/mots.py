# python mots.py <voix.mp3> : place chaque mot de l'extrait d'après la voix → mots.js (images, 30 par seconde)
import sys,json,re,difflib,unicodedata
from faster_whisper import WhisperModel
import soundfile as sf;from scipy.signal import resample_poly;X,_=sf.read(sys.argv[1]);X=resample_poly(X if X.ndim==1 else X.mean(1),1,3).astype("float32")
T=json.load(open("extrait.json"));DEB=3
n=lambda s:re.sub(r"[^a-z0-9]","",unicodedata.normalize("NFD",s.lower()).encode("ascii","ignore").decode())
W=[w for s in WhisperModel("small",device="cpu",compute_type="int8",cpu_threads=3).transcribe(X,language="fr",word_timestamps=True,beam_size=5)[0] for w in s.words]
print(" ".join(f"{w.word.strip()}@{w.start:.2f}" for w in W))
M=[(p,x) for p,s in T for x in s.split(" ")];A=[n(x) for _,x in M];B=[n(w.word) for w in W];t=[None]*len(M)
for a,b,k in difflib.SequenceMatcher(None,A,B,False).get_matching_blocks():
    for i in range(k): t[a+i]=W[b+i].start
print("sans repère :",[M[i][1] for i in range(len(M)) if t[i] is None])
t.append(W[-1].end)
for i in range(len(M)):
    if t[i] is None:
        j=next(j for j in range(i,len(t)) if t[j] is not None); t[i]=t[i-1]+(t[j]-t[i-1])/(j-i+1)
f=[DEB+round(x*30) for x in t];V={}
for i,(p,x) in enumerate(M):
    v=V.setdefault(p,{"d":f[i],"m":[]});v["m"].append([x.strip("*").rstrip(".,"),f[i]-v["d"],max(f[i+1],f[i]+2)-v["d"],int("*" in x)]);v["n"]=v["m"][-1][2]
open("mots.js","w").write("export const V="+json.dumps(V,ensure_ascii=False)+",TOTAL="+str(f[-1]+14)+";")
print(f[-1]+14)
