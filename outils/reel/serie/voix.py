# Voix des Reels en 3D : HF_HOME=… python voix.py <dossier des prises hors du dépôt> casting | NOM [NOM…]
# VoxCPM2 (Apache 2.0, usage commercial permis). Voix INVENTÉES d'après une description : ne jamais y mettre l'enregistrement d'une vraie personne.
# 1. « casting » : 3 voix par personnage, garder la meilleure dans CHOIX. 2. NOM : joue les répliques de films/NOM.json. Un calcul à la fois (7 Go de mémoire).
import sys,os,json,time,torch,soundfile as sf
D=os.path.dirname(os.path.abspath(__file__)); O=sys.argv[1]; os.makedirs(O,exist_ok=True); torch.set_num_threads(os.cpu_count())
C=json.load(open(D+"/casting.json")); J=[]
if sys.argv[2]=="casting":
    for n,c in C.items(): J+=[(f"{n}-{i}",c["desc"],c["essai"],None,i) for i in range(3)]
    J.sort(key=lambda j:j[4])
else:
    for film in sys.argv[2:]:
        F=json.load(open(f"{D}/films/{film}.json")); J+=[(f"{film}-{r['id']}-{i}",r.get("jeu",C[r["qui"]]["jeu"]),r.get("dit",r["texte"]).replace("*",""),f"{O}/{r['qui']}-{C[r['qui']]['choix']}.wav",i) for i in range(int(os.environ.get("PRISES",1))) for r in F["repliques"]]
from voxcpm import VoxCPM
M=VoxCPM.from_pretrained("openbmb/VoxCPM2",load_denoiser=False,optimize=False,device="cpu")
for n,jeu,texte,ref,i in J:
    f=f"{O}/{n}.wav"
    if os.path.exists(f): continue
    torch.manual_seed(100*i+7); t=time.time(); w=M.generate(text=f"({jeu}){texte}",cfg_value=2.0,inference_timesteps=10,retry_badcase=False,max_len=110,**({"reference_wav_path":ref} if ref else {})); sf.write(f,w,48000); print(n,round(len(w)/48000,2),"s, calcul",round(time.time()-t),"s",flush=True)
