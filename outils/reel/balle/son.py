# python son.py <voix.wav> <sortie.wav> <reperes.json> [sans-musique] : musique originale, bruitages d'earshot, voix
import os,sys,json,re,numpy as np,soundfile as sf
ICI=os.path.dirname(os.path.abspath(__file__));H=open(ICI+"/../histoire/son.py").read().split("# Réveillon",1)[0].replace("os.path.dirname(os.path.abspath(__file__))","ICI")
R=json.load(open(sys.argv[3]));TOT_=R["total"];P=R["plans"];I=12
H=H[:H.index("SC={}")]+H[H.index("ACC={"):];H=re.sub(r"T=json.load\(open\(D\+\"/temps.json\"\)\)",'T={"image_par_temps":I,"plans":[["x",TOT_/I]]}',H);H=H.split("def mesure")[0];exec(H)
K_=json.load(open(ICI+"/temps.json"));t=lambda s:int(np.floor(np.interp(s,*zip(*K_["k"]))*30+3.5));b=lambda s:t(s)/I;br=lambda i,s,db,**k:pose(i,s if k.pop("im",0) else b(s),db,bus=BRU,**k)
# ---- musique originale, entièrement fabriquée ici : nappe sombre qui descend, basse profonde, coups graves, montée finale
from scipy.signal import butter,sosfilt
se=lambda s:t(s)/30;n_=len(MUS);X_=np.arange(n_)/SR;Z_=np.random.default_rng(21);HZ_=lambda m:440*2**((m-69)/12)
def filtre(x,fc,ty="low",o=2):return sosfilt(butter(o,np.clip(fc,20,20000),ty,fs=SR,output="sos"),x,axis=0)
def mets(x,s,g,pan=0):
    i=int(s*SR);m=min(len(x),n_-i)
    if m>0 and i>=0:
        y=x if x.ndim==2 else np.stack([x*(1-max(0,pan)),x*(1+min(0,pan))],1);MUS[i:i+m]+=y[:m]*g
def scie(f,d,v=7,det=.16):
    """plusieurs voix légèrement désaccordées, en stéréo"""
    x=np.arange(int(d*SR))/SR;y=np.zeros((len(x),2))
    for k in range(v):
        c=(k/(v-1)-.5)*2;p=(x*f*2**(c*det/12)+Z_.random())%1;s=2*p-1;q=(c+1)/2;y+=s[:,None]*np.array([math.cos(q*1.57),math.sin(q*1.57)])
    return y/math.sqrt(v)
def env(n,a,r):x=np.arange(n)/SR;return np.clip(x/a,0,1)**1.3*np.clip((n/SR-x)/r,0,1)**1.2
import math
# accords [début, basse, notes, ouverture du filtre, force] : ré mineur qui descend (ré do si♭ sol / la), puis ré majeur à la fin
fin=TOT_/30;AC=[(0,38,[50,57,62,65],380,.55),(2.9,36,[48,55,60,64],430,.6),(5.3,34,[46,53,58,62],520,.7),(se(7.86),38,[50,57,62,65,69],1100,1.),(se(10.83),36,[48,55,64,67,72],1150,1.),(se(12.88),34,[46,53,62,65,70],1250,1.05),(se(14.72),31,[43,55,58,62,67],1150,1.05),(se(16.6),33,[45,52,57,61],700,.7),(se(18.8),38,[50,57,62,65,69],1200,1.),(se(21),36,[48,55,60,64,72],1300,1.),(se(22.17),34,[46,58,62,65,74],1700,1.1),(se(23.66),31,[43,58,62,67,74],1850,1.12),(se(25.34),33,[45,57,61,64,76],2000,1.15),(se(27.42),26,[50,57],300,.6),(se(29.16),34,[46,58,62,65,74],1500,1.),(se(30.32),36,[48,60,64,67,76],1900,1.08),(se(31.68),33,[45,57,61,64,76],2200,1.1),(se(32.72),38,[50,57,62,66,74],2600,1.2),(se(33.58),38,[50,57,62,66,69],1300,.95)]
for (s,ba,no,fc,g),nx in zip(AC,AC[1:]+[(fin,)]):
    d=nx[0]-s+(.7 if nx[0]<fin else 0);n=int(d*SR);e=env(n,.22 if g>.9 else .7,.65)[:,None];p=sum(scie(HZ_(m),d)*(1 if m<60 else .7) for m in no);p=filtre(p,fc)*.5+filtre(p,fc*.45)*.6;lf=1+.18*np.sin(2*np.pi*.9*np.arange(n)/SR)[:,None];mets(p*e*lf,s,.055*g)
    x=np.arange(n)/SR;f=HZ_(ba);gl=np.exp(-x*9)*.12;ph=2*np.pi*np.cumsum(f*(1+gl))/SR;su=np.sin(ph)+.35*np.sin(2*ph)+.12*np.sin(3*ph);mets(np.tanh(su*1.4)*e[:,0],s,.23*g)
    c=filtre(scie(HZ_(ba+12),d,5,.1),240 if g<.9 else 520);mets(c*e,s,.13*g)
def impact(s,g=1.,m=26):
    """gros coup de cinéma : grosse peau grave + cuivres écrasés"""
    n=int(2.6*SR);x=np.arange(n)/SR;ph=2*np.pi*np.cumsum(HZ_(m)+95*np.exp(-x*24))/SR;k=np.sin(ph)*np.exp(-x*2.3)+.35*filtre(Z_.normal(size=n),900)*np.exp(-x*16);mets(np.tanh(k*1.8),s,.42*g)
    cu=scie(HZ_(m+12),2.6,9,.3)+scie(HZ_(m+19),2.6,7,.3)*.6+scie(HZ_(m+24),2.6,7,.3)*.5;cu=np.tanh(filtre(cu,1500)*1.6)*(np.clip(x/.012,0,1)*np.exp(-x*2.1))[:,None];mets(cu,s,.15*g)
def montee(s,d,g=1.):
    n=int(d*SR);x=np.linspace(0,1,n);w=Z_.normal(size=(n,2));y=np.zeros((n,2));
    for a,fc in((0,500),(.35,1400),(.65,4000)):y+=filtre(filtre(w,fc),fc*.4,"high")*np.clip((x-a)/.35,0,1)[:,None]
    ph=2*np.pi*np.cumsum(110*2**(x*2))/SR;y+=.25*(np.sin(ph)+np.sin(ph*1.5))[:,None]*x[:,None];mets(y*(x**2.2)[:,None],s-d,.30*g)
def tambour(s,g=1.,m=33):
    n=int(.7*SR);x=np.arange(n)/SR;ph=2*np.pi*np.cumsum(HZ_(m)+60*np.exp(-x*30))/SR;mets(np.sin(ph)*np.exp(-x*7)+.18*filtre(Z_.normal(size=n),1800)*np.exp(-x*40),s,.26*g)
q=.25                                                       # cœur qui bat, très discret, pendant la balle
while q<se(7.3): tambour(q,.55,31);tambour(q+.22,.36,31);q+=1.18
for s,g,m in((7.86,1.15,26),(9.14,.8,26),(10.9,.95,24),(12.95,1.,22),(14.8,1.05,31),(18.3,.9,26),(19.5,.8,26),(22.2,1.,22),(23.7,1.05,31),(25.4,1.1,21),(27.97,.8,26),(29.16,.9,22),(30.56,.8,24),(31.68,1.1,21),(32.72,1.3,26)): impact(se(s),g,m)
montee(se(7.86),1.5);montee(se(22.17),1.1,.8);montee(se(29.16),.7,.7);montee(se(32.72),1.5,1.15)
# orgue en arpège rapide et continu (doubles croches à 128 à la minute), motif et notes à nous, sur les accords ci-dessus
PAS=60/128/4;MOT=[0,2,3,4,1,3,4,5,0,3,4,6,2,4,5,3];HA=[1,.62,.40,.26,.13,.10,.05,.05]
def orgue(s,m,g,d=PAS*1.04):
    n=int((d+.05)*SR);x=np.arange(n)/SR;f=HZ_(m);e=np.clip(x/.006,0,1)*np.clip((d+.05-x)/.05,0,1);y=np.zeros((n,2))
    for h,a in enumerate(HA,1):
        if f*h<9000:
            for c,de in((0,.9992),(1,1.0008)):y[:,c]+=a*np.sin(2*np.pi*f*h*de*x+h)
    y+=.05*filtre(Z_.normal(size=(n,2)),3000)*np.exp(-x*90)[:,None];mets(y*e[:,None],s,g)
def gamme(ba,no):
    q=sorted({m%12 for m in no}|{ba%12});r=[m for m in range(69,108) if m%12 in q];return r
for a,z,g,dv in((.05,se(7.3),.05,2),(se(7.86),se(18.02),.125,1),(se(18.3),se(27.0),.14,1),(se(27.42),se(29.1),.035,2),(se(29.16),se(32.3),.15,1),(se(32.72),fin-1.5,.16,1)):
    s=a;k=0
    while s<z:
        c=[c for c in AC if c[0]<=s+.02][-1];r=gamme(c[1],c[2]);l=g*(1.18 if k%4==0 else 1)*(1 if z<se(33) else float(np.clip((z-s)/3,.08,1)));orgue(s,r[MOT[k%16]],l,PAS*dv*1.04)
        if dv==1:orgue(s,r[MOT[k%16]]+12,l*.30)
        if k%8==0 and dv==1:tambour(s,.42,c[1])
        s+=PAS*dv;k+=1
for a,z in((18.02,18.28),(27.0,27.42),(32.3,32.70)):        # silences avant les mots forts
    i0,i1=int(se(a)*SR),int(se(z)*SR);m=i1-i0;MUS[i0:i1]*=(.10+.9*np.exp(-np.arange(m)/SR*28))[:,None]
wet=np.random.default_rng(5).normal(size=(int(2.2*SR),2))*np.exp(-np.linspace(0,7,int(2.2*SR)))[:,None];wet=filtre(wet,3800);SALLE=np.stack([fftconvolve(MUS[:,c],wet[:,c])[:n_] for c in(0,1)],1);MUS=MUS+SALLE*.16*np.abs(MUS).max()/max(1e-6,np.abs(SALLE).max())*1.6;MUS=filtre(MUS,32,"high");MUS[:int(.15*SR)]*=np.linspace(.2,1,int(.15*SR))[:,None]
# bruitages
for f in P[1:]: br("whoosh/soft",(f-3)/I,-22,im=1)
pose("shot/pistol",28/I,-6,bus=BRU);pose("keys/bunch",45/I,-25,bus=BRU,dur=.25);br("whoosh/fast",1.5,-13);pose("splash/big",77/I,-5,bus=BRU);pose("splash/big",99/I,-13,bus=BRU);br("underwater/deep",3.2,-14,dur=4.4,entree=.1);br("bubble/rise",3.5,-13);br("bubble/rise",4.3,-12);br("bubble/rise",5.3,-15);br("thump/soft",6.55,-8)
br("drop/sack",7.9,-4);br("thump/door",9.1,-3);pose("heavy_drop/floor",287/I,-14,bus=BRU);pose("heavy_drop/floor",347/I,-4,bus=BRU);pose("heavy_drop/floor",355/I,-12,bus=BRU)
for i in range(3): br("whoosh/fast",9.7+i*.36,-20)
for i in range(12): br("ui_pop/boop",11.6+i*.09,-19)
for i in range(7): br("heavy_drop/floor",12.95+i*.09,-14-i*.6)
for i in range(3): br("pop/soft",13.78+i*.1,-15)
br("drop/sack",14.15,-10);br("heavy_drop/floor",14.9,-7);br("thump/door",18.22,-8);br("thump/door",19.44,-7);pose("heavy_drop/floor",778/I,-13,bus=BRU);br("heart/beat",24.5,-5,dur=.85);br("explosion/distant",24.55,-13,dur=.9)
br("underwater/deep",27.42,-15,dur=.6);br("thump/door",27.97,-4);br("explosion/distant",28.48,-13,dur=.8);br("heavy_drop/floor",31.68,-4);br("glass/break",31.68,-9);br("bubble/rise",32.25,-12);br("drop/sack",32.75,-4);br("pop/soft",35.66,-13);br("logo/bag",33.6,-9)
v,_=sf.read(sys.argv[1]);x=np.zeros(len(MUS));o=int(.1*SR);x[o:o+len(v)]=v;x/=np.abs(x).max()
ir=np.random.default_rng(3).normal(size=(int(.8*SR),2))*np.exp(-np.linspace(0,7,int(.8*SR)))[:,None];W=np.stack([fftconvolve(REV[:,c],ir[:,c])[:len(REV)] for c in(0,1)],1);W*=.18/max(1e-6,np.abs(W).max())
e=np.sqrt(np.convolve(x**2,np.ones(4800)/4800,"same"));g=1-.4*np.clip(e/.08,0,1);M=(MUS+W)*g[:,None];n=int(TOT_/30*SR);rm=lambda a:np.sqrt((a**2).mean())
SANS=len(sys.argv)>4 and sys.argv[4]=="sans-musique"
M*=10**(float(os.environ.get("MUSIQUE","-7"))/20)*rm(x[:n])*1.41/rm(M[:n]);B_=BRU*.5*(1-.25*np.clip(e/.08,0,1))[:,None]
# ---- grondement grave qui monte avant « Toi », puis vrai silence juste avant (comme dans la référence)
TOI=P[8]/30;tt=np.arange(n)/SR;gr=np.cumsum(np.random.default_rng(8).normal(size=n));from scipy.signal import butter as _b,sosfiltfilt as _s
gr=_s(_b(3,[32,95],"band",fs=SR,output="sos"),gr);gr*=.16/np.abs(gr).max()*np.interp(tt,[3.2,TOI-.3,TOI-.18,TOI],[0,1,0,0],left=0,right=0)**1.6;B_=B_[:n]+gr[:,None]
sil=np.interp(tt,[TOI-.24,TOI-.17,TOI-.012,TOI-.004],[1,0,0,1]);B_*=sil[:,None]
# ---- morceau fourni par Nathan (MORCEAU=fichier, pas dans le dépôt) : il remplace la musique composée ici.
# La grosse basse du morceau (BASSE=7,015 s) tombe pile sur « Toi » ; avant, il monte tout bas ; volume sous la voix réglé sur la référence.
if os.environ.get("MORCEAU"):
    mo,sr_=sf.read(os.environ["MORCEAU"]);assert sr_==SR;deb=TOI-float(os.environ.get("BASSE","7.015"));print("le morceau commence à",round(deb,3),"s de la vidéo")
    M=np.zeros((n,2));i0=int(deb*SR);q=mo[:n-i0];M[i0:i0+len(q)]=q
    M+=.5*_s(_b(1,[700,5000],'band',fs=SR,output='sos'),M,axis=0);fin=P[-1]/30;a_=int(TOI*SR);z_=int(fin*SR);M*=10**(float(os.environ.get("MUSIQUE","-3.5"))/20)*rm(x[a_:z_])/rm(M[a_:z_].mean(1))
    M*=(10**(np.interp(tt,[0,3.2,TOI-.4,TOI-.02,TOI-.01],[-60,-26,-5,-5,0])/20)*sil*(1-.28*np.clip(e[:n]/.08,0,1)))[:,None]
if SANS:M=M*0
if os.environ.get("SEULE"):sf.write(os.environ["SEULE"],M[:n]/np.abs(M[:n]).max()*.8,SR)
Y=M[:n]+B_[:n]+x[:n,None];k=int(.6*SR);Y[-k:]*=np.linspace(1,0,k)[:,None]**1.5;sf.write(sys.argv[2],Y/np.abs(Y).max()*.8,SR);print("voix / reste, dB :",round(20*np.log10(rm(x[:n])/rm((M[:n]+B_[:n]).mean(1))),1))
