import sys,json,soundfile as sf,numpy as np
from faster_whisper import WhisperModel
m=WhisperModel("small",compute_type="int8",cpu_threads=2);f=sys.argv[1];a=sf.read(f+".16.wav",dtype="float32")[0]
W=[(w.start,w.end,w.word) for s in m.transcribe(a,language="fr",word_timestamps=True)[0] for w in s.words]
json.dump(W,open(f+".json","w"));print(f,len(a)/16000," ".join(f"{w[2].strip()}[{w[0]:.1f}]" for w in W))
# hauteur moyenne
P=[]
for i in range(0,len(a)-1024,1600):
    x=a[i:i+1024]
    if np.sqrt((x**2).mean())<.03:continue
    c=np.correlate(x,x,"full")[1023:];k=60+np.argmax(c[60:260]) if False else 40+np.argmax(c[40:250])
    if c[k]>.5*c[0]:P.append(16000/k)
print("hauteur Hz",np.percentile(P,[10,50,90]).round())
