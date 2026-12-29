# Morceau fourni par Nathan, qui dit avoir l'autorisation de l'auteur : MUSIQUE=morceau MORCEAU=<fichier> python son.py …   (le fichier n'est jamais mis dans le dépôt)
# Départ à la seconde 10 ; un battement = 9,5893 images, comme « battement » de repliques.json : les coupes tombent dessus.
import subprocess
_m=np.frombuffer(subprocess.run(["ffmpeg","-v","error","-ss","10.004","-i",os.environ["MORCEAU"],"-t",str(R["total"]/30+1),"-ac","2","-ar",str(SR),"-f","f32le","-"],capture_output=True,check=True).stdout,"<f4").reshape(-1,2).astype(float)
_m=_m[:len(MUS)]; _m=_m/np.sqrt((_m**2).mean())*10**(float(os.environ.get("NIVEAU","-22.5"))/20)
_s=lambda f:int(f/30*SR); _k=int(.02*SR)
# Le morceau ne s'arrête jamais (Nathan : « au début, la musique coupe ») : il s'étouffe seulement sur « C'était un jeudi » et pendant le ralenti.
_f=sosfilt(butter(2,650,"low",fs=SR,output="sos"),_m,axis=0); _r=np.zeros(len(_m)); _r[_s(P[JEUDI]):_s(P[COURT])]=1; _r[_s(D3-3):_s(D3+16)]=1; _r=np.convolve(_r,np.ones(5*_k)/(5*_k),"same")[:,None]
BAISSE,LENT=-4,25                                        # sous la voix : 4 dB de moins seulement, et en douceur (trois quarts de seconde)
MUS[:len(_m)]+=_m*(1-_r)+_f*_r
[pose("clock/tick",b+j,-17 if j else -14,salle=.5) for b in range(int(np.ceil(P[JEUDI]/14)),int(C[JEUDI]/14)) for j in (0,.5)]
