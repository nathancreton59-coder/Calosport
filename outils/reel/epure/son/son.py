# python son.py NOM <reperes.json> sortie.wav : musique, bruitages et voix d'un Reel. Partie propre au film : films/NOM.py (timbres d'earshot, libres de droits ; airs originaux)
import os, sys, json, tempfile, numpy as np, soundfile as sf
from scipy.signal import fftconvolve, butter, sosfilt, resample_poly
from fractions import Fraction
from earshot.make import make
D=os.path.dirname(os.path.abspath(__file__)); NOM=sys.argv[1]; R=json.load(open(sys.argv[2])); T={"image_par_temps":15,"plans":[["film",R["total"]/15]],"voix":{k:["film",v] for k,v in R["voix"].items()}}; SR=48000; F=T["image_par_temps"]; B=F/30; TOT=sum(d for _,d in T["plans"]); N=int(TOT*B*SR); rng=np.random.default_rng(7); CACHE=os.path.join(tempfile.gettempdir(),"reel-notes"); os.makedirs(CACHE,exist_ok=True)
MUS=np.zeros((N+8*SR,2)); BRU=MUS.copy(); REV=MUS.copy(); NOTES="C C# D D# E F F# G G# A A# B".split(); _c={}
def son(ident,midi=None):
    if (ident,midi) in _c: return _c[ident,midi]
    base=None if midi is None else max(48,3*round(midi/3)) if ident!="note/round_bass" else 3*round(midi/3); f=os.path.join(CACHE,f"{ident.replace('/','-')}-{base}.wav")
    if not os.path.exists(f): make(ident.replace("/"," "),out=f,sound=ident,**({} if base is None else {"pitch":f"{NOTES[base%12]}{base//12-1}"}))
    x=sf.read(f,always_2d=True)[0]; x=np.repeat(x,2,1) if x.shape[1]==1 else x
    if base is not None and midi!=base: r=Fraction(2**((base-midi)/12)).limit_denominator(200); x=resample_poly(x,r.numerator,r.denominator,axis=0)
    _c[ident,midi]=x/np.abs(x).max(); return _c[ident,midi]
def pose(ident,b,db,midi=None,dur=None,pan=0.,salle=.15,bus=None,entree=0.):
    """b : moment en temps de musique ; dur : durée en secondes."""
    x=son(ident,midi); t=b*B
    if dur: n=min(len(x),int(dur*SR)); r=min(n,int(.09*SR)); x=x[:n].copy(); x[-r:]*=np.cos(np.linspace(0,np.pi/2,r))[:,None]
    if entree: x=x.copy(); k=int(entree*SR); x[:k]*=np.linspace(0,1,k)[:,None]
    i=max(0,int(t*SR)); x=x[:max(0,len(MUS)-i)]*10**(db/20)*np.array([np.cos((pan+1)*np.pi/4),np.sin((pan+1)*np.pi/4)])*1.414
    (MUS if bus is None else bus)[i:i+len(x)]+=x; REV[i:i+len(x)]+=x*salle
SC={"film":0}; b_=lambda f:f/F; br=lambda ident,f,db,**k: pose(ident,max(0,f)/F,db,bus=BRU,**k); TOT_I=R["total"]; P=R["plans"]; V=R["voix"]; BAISSE,LENT=-4,11; PLACE={}; SALLE={}
def air(a,notes,ident="note/marimba",db=-18,pas=.5,pan=.15,tenue=1.4,salle=.3):  # notes à la suite, à partir de l'image a ; None = silence
    for j,m in enumerate(notes):
        if m: pose(ident,b_(a)+j*pas,db,m,pas*B*tenue,pan,salle)
def tapis(a,z,grille,db=0,motif=None,plein=True):              # petit air de comédie entre deux images : basse et cordes pincées, un accord par mesure de 4 temps (120 à la minute)
    for n in range(int((z-a)/F)+1):
        b=b_(a)+n; ac=grille[(n//4)%len(grille)]; k=n%4
        if b>=b_(z)-.1: break
        if k in (0,2): pose("note/round_bass",b,-19+db,ac[0]-12+(7 if k==2 else 0),.3)
        for j in ((.5,) if k%2==0 else (0,.5)): [pose("note/pizzicato",b+j,-22+db,x+12,.25,(-.35,0,.35)[i],.3) for i,x in enumerate(ac)]
        if plein: pose("shaker/tick",b+.5,-27+db,pan=-.3); k in (1,3) and pose("finger_snap/snap" if 0 else "hat/closed",b,-25+db,pan=.3)
        if motif:
            m=motif[n%len(motif)]
            for j,x in enumerate(m): x and pose("note/marimba",b+j/len(m),-20+db,x,.4,.2,.35)
Am,Dm,E7,Fa,Do,Sol=(57,60,64),(50,57,65),(52,56,62),(53,57,60),(48,55,64),(55,59,62)
# commun à la série « épure » : q = début de chaque phrase, fin = carte de fin ; motif = piano en boucle de 2 s, coeur = battement, e = bruitage à l'instant t
q=R.get("t",[0]); fin=R.get("fin",0)
def motif(a,z,ac,db=0,tr=0):
    n=0
    while a+n*2<z-.3:
        x=[v+tr for v in ac[n%len(ac)]]; b=(a+n*2)*2
        pose("note/felt_piano",b,-16+db,x[0]-12,2.4,0,.6)
        for j,k in enumerate((0,1,2,1,3,1,2,1)): pose("note/felt_piano",b+j*.5,-23+db+(2 if j==0 else 0),(x+[x[0]+12])[k],1.2,(-.3,.3)[j%2],.55)
        n+=1
def coeur(a,z,db):
    for i in range(int((z-a)*2)): pose("kick/deep",(a+i*.5)*2,db if i%2==0 else db-5)
def e(i,t,db,**k): br(i,t*30,db,**k)
SOMBRE=[(57,60,64),(53,57,60),(50,57,62),(52,56,59)]; CLAIR=[(53,57,60),(55,59,62),(48,55,60),(57,60,64)]; FINAL=[(48,55,64)]
def trame(a,b,c,tr=0):   # sombre jusqu'à a, silence, hésitant jusqu'à b, clair jusqu'à c, accord final
    motif(0,a-.1,SOMBRE,-1,tr); coeur(0,a-.2,-19); motif(b,c,CLAIR,0,tr); coeur(b,c-.1,-17); motif(c,fin+2,FINAL,1,tr)
GAIN=6; BAISSE=-3; exec(open(f"{D}/films/{NOM}.py").read()); MUS*=10**(GAIN/20)
# Les voix, et la musique qui s'efface dessous
VOI=np.zeros((N+8*SR,2))
for v,(sc,f) in T["voix"].items():
    x,sr=sf.read(f"{D}/voix/{NOM}/{v}.wav"); x=x if sr==SR else resample_poly(x,160,147); x=x/np.sqrt((x**2).mean())*.121; pan,db=PLACE.get(v,(0,0))
    x=(x*10**(db/20))[:,None]*np.array([np.cos((pan+1)*np.pi/4),np.sin((pan+1)*np.pi/4)])*1.414; i=int((SC[sc]+f/F)*B*SR); VOI[i:i+len(x)]+=x; REV[i:i+len(x)]+=x*SALLE.get(v,.06)
e=np.abs(VOI).max(1); k=int(.03*SR); e=np.maximum.reduceat(e,np.arange(0,len(e),k)); on=np.convolve((e>.02).astype(float),np.ones(9),"same")>0; g=np.where(on,10**(BAISSE/20),1.); g=np.convolve(np.pad(g,LENT//2,"edge"),np.ones(LENT)/LENT,"valid"); g=np.interp(np.arange(len(VOI)),np.arange(len(g))*k,g)[:,None]
MUS*=g; BRU*=g**.45; REV*=1
n=int(1.1*SR); q=np.random.default_rng(3).standard_normal((n,2))*np.exp(-np.arange(n)/SR*5.5)[:,None]; q=sosfilt(butter(2,(250,5500),"band",fs=SR,output="sos"),q,axis=0); q/=np.sqrt((q**2).sum(0))
salle=np.stack([fftconvolve(REV[:,k],q[:,k])[:len(REV)] for k in (0,1)],1)
x=sosfilt(butter(2,45,"high",fs=SR,output="sos"),MUS+BRU+salle*.55*g+VOI*1.25,axis=0)[:N]
m=np.sqrt((x**2).mean()); x=m*3.6*np.tanh(x/(m*3.6)); g=int(.3*SR); x[-g:]*=np.cos(np.linspace(0,np.pi/2,g))[:,None]
sf.write(sys.argv[3],x/np.abs(x).max()*.7,SR,subtype="PCM_24")
q=lambda z:round(20*np.log10(np.sqrt((z**2).mean())+1e-9),1)
for v,(sc,f) in T["voix"].items():                          # contrôle : la voix doit passer nettement au-dessus du reste
    a=int((SC[sc]+f/F)*B*SR); b=a+int(sf.info(f"{D}/voix/{NOM}/{v}.wav").duration*SR); print(v,"voix",q(VOI[a:b]*1.25),"reste",q((MUS+BRU)[a:b]),"écart",round(q(VOI[a:b]*1.25)-q((MUS+BRU)[a:b]),1))
