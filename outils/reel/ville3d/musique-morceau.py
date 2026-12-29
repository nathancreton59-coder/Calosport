# Morceau fourni par Nathan, qui dit avoir l'autorisation de l'auteur : MUSIQUE=morceau MORCEAU=<fichier> python son.py …   (le fichier n'est jamais mis dans le dépôt)
# Départ à la seconde 10 ; un battement = 9,5893 images, comme « battement » de repliques.json : les coupes tombent dessus.
import subprocess
_m=np.frombuffer(subprocess.run(["ffmpeg","-v","error","-ss","10.004","-i",os.environ["MORCEAU"],"-t",str(R["total"]/30+1),"-ac","2","-ar",str(SR),"-f","f32le","-"],capture_output=True,check=True).stdout,"<f4").reshape(-1,2).astype(float)
_m=_m[:len(MUS)]; _m=_m/np.sqrt((_m**2).mean())*10**(float(os.environ.get("NIVEAU","-17.5"))/20)
_g=np.ones(len(_m)); _s=lambda f:int(f/30*SR)
_g[_s(P[JEUDI]):_s(P[COURT])]=0                          # « C'était un jeudi » : plus qu'une horloge, puis la musique repart avec lui
_k=int(.02*SR); _g=np.convolve(np.pad(_g,_k,"edge"),np.ones(_k)/_k,"same")[_k:-_k][:,None]
_f=sosfilt(butter(2,650,"low",fs=SR,output="sos"),_m,axis=0); _r=np.zeros(len(_m)); _r[_s(D3-3):_s(D3+16)]=1; _r=np.convolve(_r,np.ones(3*_k)/(3*_k),"same")[:,None]   # le ralenti : la musique s'étouffe
MUS[:len(_m)]+=(_m*(1-_r)+_f*_r)*_g
[pose("clock/tick",b+j,-13 if j else -10,salle=.5) for b in range(int(np.ceil(P[JEUDI]/14)),int(C[JEUDI]/14)) for j in (0,.5)]
