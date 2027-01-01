# python son.py <voix.wav> <sortie.wav> : musique originale (128 à la minute, calée sur les squats), bruitages d'earshot et voix
import os,sys,json,re,numpy as np,soundfile as sf
ICI=os.path.dirname(os.path.abspath(__file__));H=open(ICI+"/../histoire/son.py").read().split("# Réveillon",1)[0].replace("os.path.dirname(os.path.abspath(__file__))","ICI")
S=open(ICI+"/mots.js").read();V=json.loads(re.search(r"V=(\{.*\}),TOTAL",S)[1]);TOT_=int(re.search(r"TOTAL=(\d+)",S)[1]);R=json.load(open(sys.argv[3]))["plans"]
H=H.split("N0,CO")[0];H=H[:H.index("SC={}")]+H[H.index("ACC={"):];H=re.sub(r"T=json.load\(open\(D\+\"/temps.json\"\)\)",'T={"image_par_temps":14,"plans":[["x",TOT_/14]]}',H);exec(H)
q=lambda f:f/14;br=lambda i,f,db,**k:pose(i,q(f),db,bus=BRU,**k);m=lambda v,i:V[v]["d"]+V[v]["m"][i][1]
NB=int(q(TOT_));cam=q(m("a3",16));RIFF=[57,None,60,57,64,None,62,60,57,None,60,57,55,None,52,55];BA=[45,45,41,43]
for b in range(NB+1):
    stop=cam-1.2<b<cam                                     # la musique se coupe juste avant le camembert
    if stop: continue
    pose("kick/punch",b,-9);pose("hat/closed",b+.5,-21,pan=.25)
    if b%2: pose("clap/group",b,-15)
    for h in (0,.5,.75): pose("note/round_bass",b+h,-15,BA[(b//4)%4],.2)
    for j in range(2):
        n=RIFF[(2*b+j)%16]
        if n: pose("note/pizzicato",b+j*.5,-15,n+12,.3,.15 if j else -.15,.25)
pose("cymbal/orchestral",0,-24,dur=1.2);pose("cymbal/orchestral",cam,-20,dur=1.4)
for f in R[1:]: br("whoosh/soft",f-3,-19)
for i in range(4): br("whoosh/fast",4+i*14,-22)
br("alarm/clock" if 0 else "bell/bike",V["a2"]["d"]+8,-15,dur=.6);br("toy/squeak",V["a2"]["d"]+14,-18)
for i in range(6): br("ui_pop/boop",m("a2",6)+i*3,-20)
br("heavy_drop/floor",m("a3",16),-11);br("thump/soft",m("a3",16),-6);br("pop/soft",m("a4",6),-16);br("toy/squeak",m("a4",11),-20)
v,_=sf.read(sys.argv[1]);x=np.zeros(len(MUS));v=v[:len(x)-int(.1*SR)];x[int(.1*SR):int(.1*SR)+len(v)]=v;x/=np.abs(x).max()
ir=np.random.default_rng(3).normal(size=(int(.7*SR),2))*np.exp(-np.linspace(0,7,int(.7*SR)))[:,None];W=np.stack([fftconvolve(REV[:,c],ir[:,c])[:len(REV)] for c in(0,1)],1);W*=.18/max(1e-6,np.abs(W).max())
e=np.sqrt(np.convolve(x**2,np.ones(4800)/4800,"same"));g=1-.45*np.clip(e/.08,0,1);M=(MUS+W)*g[:,None]
r=lambda a:np.sqrt((a**2).mean());M*=10**(-13/20)*r(x[:TOT_*1600])*1.41/r(M[:TOT_*1600])*.9;B_=BRU*.42
n=int(TOT_/30*SR);Y=(M+B_+x[:,None]*1.0)[:n];k=int(.25*SR);Y[-k:]*=np.linspace(1,0,k)[:,None];sf.write(sys.argv[2],Y/np.abs(Y).max()*.8,SR);print("voix / reste, dB :",round(20*np.log10(r(x[:n])/r((M+B_)[:n].mean(1))),1))
