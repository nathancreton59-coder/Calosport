# python voix.py <voix.wav> <sortie.wav> : resserre les silences comme dans la référence, puis note le moment de chaque mot → mots.json
import sys,json,numpy as np,soundfile as sf
from scipy.signal import resample_poly
x,sr=sf.read(sys.argv[1]);h=int(.01*sr);e=np.array([20*np.log10(np.sqrt((x[i:i+h]**2).mean())+1e-6) for i in range(0,len(x)-h,h)]);s=e<e.max()-40
K=[];i=0;G=json.loads(sys.argv[3]) if len(sys.argv)>3 else {};out=[]
while i<len(s):
    j=i
    while j<len(s) and s[j]==s[i]:j+=1
    if s[i]:
        d=(j-i)*.01;cap=next((v for k,v in G.items() if abs(float(k)-i*.01)<.35),.13);k=min(d,cap);a=x[i*h:i*h+int(k/2*sr)];b=x[j*h-int(k/2*sr):j*h];out+=[a,b];K.append((round(i*.01,2),round(d,2)))
    else:out.append(x[i*h:j*h])
    i=j
y=np.concatenate(out);y=y[:len(y)];env=np.sqrt(np.convolve(y**2,np.ones(1200)/1200,"same"))+1e-5;g=(np.maximum(env,.02)/.16)**-.35;y=y*g;y/=abs(y).max()/.9;sf.write(sys.argv[2],y,sr);print(len(x)/sr,"→",len(y)/sr,[k for k in K if k[1]>.15])
from faster_whisper import WhisperModel
W=WhisperModel("small",device="cpu",compute_type="int8",cpu_threads=3);z=resample_poly(y,1,3).astype("float32")
M=[[w.word.strip(),round(w.start,2),round(w.end,2)] for q in W.transcribe(z,language="fr",word_timestamps=True,beam_size=5)[0] for w in q.words];print(" ".join(f"{a}@{b}" for a,b,c in M))
