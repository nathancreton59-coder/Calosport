import json,re,soundfile as sf,numpy as np
from kokoro_onnx import Kokoro
k=Kokoro("../dl/kokoro-v1.0.onnx","../dl/voices-v1.0.bin")
L=json.load(open("script.json"));out=[]
for i,(t,say) in enumerate(L):
    a,sr=k.create(say or t.replace("*",""),voice="ff_siwis",speed=1.06,lang="fr-fr")
    n=np.where(np.abs(a)>.012)[0]; a=a[max(0,n[0]-500):n[-1]+1500]
    sf.write(f"p{i:02}.wav",a,sr); out.append(len(a)/sr); print(i,round(out[-1],2),t)
json.dump(out,open("dur.json","w")); print(sum(out))
