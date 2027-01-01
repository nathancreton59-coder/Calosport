# python voix.py refs, puis python voix.py <n° de la référence> <essais> [phrases] : voix inventée VoxCPM2 (HF_HUB_DISABLE_XET=1), voir ../histoire/prises.py
import sys,os,time,torch,soundfile as sf
O="/tmp/prises"; torch.set_num_threads(4)
from voxcpm import VoxCPM
M=VoxCPM.from_pretrained("openbmb/VoxCPM2",load_denoiser=False,optimize=False,device="cpu")
REF="A French man in his thirties with a deep, warm, low-pitched voice, mischievous storyteller, lively, speaking clearly at full volume in a studio, unhurried, native Parisian French"
J=[["p1","clear, unhurried, telling a story with a smile","Imagine. Tu montes un escalier. Et là, tu rates une marche.",130],
["p2","low calm voice, unhurried, asking a question with dry humour","Est-ce que tu redescends tout en bas, en disant : je recommence lundi ? Ben non. Personne fait ça !",190],
["p3","unhurried, clearly articulated, teasing and ironic","Sauf avec le sport. Là, tu rates mardi... et hop ! Semaine foutue !",130],
["p4","low calm voice, slow, sincere statement, pause between the two sentences","T'as raté une marche. Pas l'escalier.",100],
["p5","encouraging, warm, smiling","Ta séance de mardi, décale-la à demain. Et continue de monter !",130]]
def g(f,c,t,n,seed,**k):
    f=f"{O}/{f}.wav"
    if os.path.exists(f): return
    torch.manual_seed(seed); a=time.time(); w=M.generate(text=f"({c}){t}",cfg_value=2.0,inference_timesteps=10,retry_badcase=False,max_len=n,**k); sf.write(f,w,48000); print(f,round(len(w)/48000,1),"s en",round(time.time()-a),flush=True)
if sys.argv[1]=="refs":
    for i in range(6): g(f"ref{i}",REF,"Alors écoute, je vais te raconter un truc. Tu vas voir, c'est tout bête, mais ça change tout.",140,7+100*i)
else:
    for s in map(int,sys.argv[2].split(",")):
        for n,c,t,m in J:
            if len(sys.argv)<4 or n in sys.argv[3]: g(f"{n}-{s}",c,t,m,11+100*s,reference_wav_path=f"{O}/ref{sys.argv[1]}.wav")
