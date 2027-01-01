# python son.py <voix.wav> <sortie.wav> <reperes.json> : musique originale (150 à la minute), bruitages d'earshot, voix
import os,sys,json,re,numpy as np,soundfile as sf
ICI=os.path.dirname(os.path.abspath(__file__));H=open(ICI+"/../histoire/son.py").read().split("# Réveillon",1)[0].replace("os.path.dirname(os.path.abspath(__file__))","ICI")
R=json.load(open(sys.argv[3]));TOT_=R["total"];P=R["plans"];I=12
H=H[:H.index("SC={}")]+H[H.index("ACC={"):];H=re.sub(r"T=json.load\(open\(D\+\"/temps.json\"\)\)",'T={"image_par_temps":I,"plans":[["x",TOT_/I]]}',H);H=H.split("def mesure")[0];exec(H)
t=lambda s:round(s*30+3);b=lambda s:t(s)/I;br=lambda i,s,db,**k:pose(i,s if k.pop("im",0) else b(s),db,bus=BRU,**k)
# 1. la piscine : nappe grave tendue ; 2. néon : basse, grosse caisse, claquement ; coupures avant les mots forts
D0=b(7.9);NB=int(TOT_/I);COUPE=[(7.3,7.9),(18.0,18.25),(26.2,28.95),(32.1,32.72)];BA=[45,45,41,43];AR=[69,76,72,76,69,76,74,71]
mut=lambda q:any(b(x)<=q<b(y) for x,y in COUPE)
for s,m in((.0,45),(2.5,45),(5.0,41),(26.4,41),(28,43)): pose("note/reese_bass",b(s),-22,m,2.4,0,.4);pose("note/felt_piano",b(s),-20,m+24,2.2,.1,.5)
q=D0
while q<NB:
    k=round(q-D0);ba=BA[(k//8)%4]
    if not mut(q):
        pose("kick/punch",q,-8)
        if k%2: pose("clap/group",q,-14)
        for h in(.25,.5,.75):
            if not mut(q+h): pose("hat/closed",q+h,-25 if h!=.5 else -20,pan=.3)
        for h in(0,.5,.75):
            if not mut(q+h): pose("note/round_bass",q+h,-12,ba,.17)
        if k>=24:                                          # le motif entre quand « ils reviennent »
            for j in(0,.5): pose("note/pizzicato",q+j,-17,AR[(2*k+int(j*2))%8]-(4 if ba==41 else 2 if ba==43 else 0),.25,.2 if j else -.2,.3)
    q+=1
for s in(7.9,10.85,12.9,14.74,18.25,22.2,23.68,25.36,30.34,32.75): pose("cymbal/orchestral",b(s),-25,dur=.9)
pose("rise/air",b(32.72)-2.5/(I/30),-20);pose("rise/reverse",b(7.9)-1.5/(I/30),-19)
# bruitages
for f in P[1:]: br("whoosh/soft",(f-3)/I,-22,im=1)
br("shot/pistol",.82,-7);br("keys/bunch",1.25,-27,dur=.25);br("whoosh/fast",1.5,-13);br("splash/big",2.28,-7);br("underwater/deep",3.2,-14,dur=4.4,entree=.1);br("bubble/rise",3.5,-13);br("bubble/rise",4.3,-12);br("bubble/rise",5.3,-15);br("thump/soft",6.55,-8)
br("drop/sack",7.9,-4);br("thump/door",9.13,-3);br("heavy_drop/floor",11.06,-4)
for i in range(3): br("whoosh/fast",9.7+i*.36,-20)
for i in range(12): br("ui_pop/boop",11.6+i*.09,-19)
for i in range(7): br("heavy_drop/floor",12.95+i*.09,-14-i*.6)
for i in range(3): br("pop/soft",13.78+i*.1,-15)
br("drop/sack",14.15,-10);br("heavy_drop/floor",14.9,-7);br("thump/door",18.22,-8);br("thump/door",19.44,-7);br("heart/beat",24.5,-5,dur=.85);br("explosion/distant",24.55,-13,dur=.9)
br("underwater/deep",27.42,-15,dur=.6);br("thump/door",27.97,-4);br("explosion/distant",28.48,-13,dur=.8);br("heavy_drop/floor",31.68,-4);br("glass/break",31.68,-9);br("bubble/rise",32.25,-12);br("drop/sack",32.75,-4);br("pop/soft",35.66,-13);br("logo/bag",33.6,-9)
v,_=sf.read(sys.argv[1]);x=np.zeros(len(MUS));o=int(.1*SR);x[o:o+len(v)]=v;x/=np.abs(x).max()
ir=np.random.default_rng(3).normal(size=(int(.8*SR),2))*np.exp(-np.linspace(0,7,int(.8*SR)))[:,None];W=np.stack([fftconvolve(REV[:,c],ir[:,c])[:len(REV)] for c in(0,1)],1);W*=.18/max(1e-6,np.abs(W).max())
e=np.sqrt(np.convolve(x**2,np.ones(4800)/4800,"same"));g=1-.4*np.clip(e/.08,0,1);M=(MUS+W)*g[:,None];n=int(TOT_/30*SR);rm=lambda a:np.sqrt((a**2).mean())
M*=10**(-11/20)*rm(x[:n])*1.41/rm(M[:n]);B_=BRU*.5;Y=(M+B_+x[:,None])[:n];k=int(.35*SR);Y[-k:]*=np.linspace(1,0,k)[:,None];sf.write(sys.argv[2],Y/np.abs(Y).max()*.8,SR);print("voix / reste, dB :",round(20*np.log10(rm(x[:n])/rm((M+B_)[:n].mean(1))),1))
