# Musique, bruitages et voix du dessin animé « résolutions » : python son.py sortie.wav (timbres d'earshot, libres de droits ; air original)
# (sous 48, earshot confond les notes de piano et les hertz : on part de 48 et on transpose)
import os, sys, json, tempfile, numpy as np, soundfile as sf
from scipy.signal import fftconvolve, butter, sosfilt, resample_poly
from fractions import Fraction
from earshot.make import make
D=os.path.dirname(os.path.abspath(__file__)); T=json.load(open(D+"/temps.json")); SR=48000; F=T["image_par_temps"]; B=F/30; TOT=sum(d for _,d in T["plans"]); N=int(TOT*B*SR); rng=np.random.default_rng(7); CACHE=os.path.join(tempfile.gettempdir(),"reel-notes"); os.makedirs(CACHE,exist_ok=True)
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
br=lambda ident,sc,f,db,**k: pose(ident,sc+f/17,db,bus=BRU,**k)
SC={}; _t=0
for _n,_d in T["plans"]: SC[_n]=_t; _t+=_d
ACC={"C":(48,52,55),"G":(43,47,50),"Am":(45,48,52),"F":(41,45,48),"Dm":(50,53,57),"Em":(52,55,59)}
def mesure(b,ac,db=0,plein=True):                       # un temps de groupe : guitare, basse, batterie
    v=[x+12 if x<53 else x for x in ACC[ac]]; k=b%4
    for j in ((0,.5) if k in (0,2) else (.5,)):
        for i,x in enumerate(v): pose("note/steel_guitar",b+j+i*.008,-17+db,x,.32,(-.35,0,.35)[i],.25)
    pose("note/round_bass",b,-17+db,ACC[ac][0]-12 if ACC[ac][0]>47 else ACC[ac][0],B*.8)
    pose("kick/punch",b,-11+db); pose("hat/closed",b+.5,-20+db,pan=.25); pose("shaker/tick",b,-25+db,pan=-.3)
    if plein and k in (1,3): pose("clap/group",b,-14+db); pose("snare/tight",b,-19+db)
    if plein: pose("tambourine/hit",b+.5,-27+db,pan=.3)
def air(b0,notes,ident="note/grand_piano",db=-12,d=.5):
    for j,m in enumerate(notes):
        if m: pose(ident,b0+j*d,db,m,B*d*1.7,.12,.35)
def nappe(b,notes,db=-16,d=1.4,ident="note/felt_piano"):
    for i,x in enumerate(notes): pose(ident,b+i*.05,db,x,d,0,.5)
def coup(b,ac=(48,55,60,64,67,72),db=-12):                # accord d'arrivée
    for i,x in enumerate(ac): pose("note/steel_guitar",b+i*.02,db,x,1.1,(-.3,.3,-.1,.1,0,.2)[i%6],.5)
    pose("note/round_bass",b,db+1,ac[0]-12 if ac[0]>=48 else ac[0],1.); pose("kick/punch",b,-8); pose("cymbal/orchestral",b,-29,dur=1.1)
# Réveillon, puis départ en trombe
N0,CO,PL,CA,NO,LE,EN,DU,P2,C2,TO,FI=[SC[k] for k in ("nuit","course","pluie","canape","notif","lea","enfile","duo","pluie2","course2","tour","fin")]
for b,a in enumerate(["C","C","G","G","F"]): mesure(N0+b,a,-4,b>0)
air(1,[72,None,76,79,None,76,74,72],"note/glockenspiel",-21)
for b,a in enumerate(["C","G","Am","F","G"]): mesure(CO+b,a,0)
air(CO,[72,76,79,76,74,79,81,79,77,79])
# Pluie : tout s'arrête, le canard passe sur sa petite marche
air(PL+2.3,[60,None,64,None,67,64,62,None,65,None,59,None,60,None],"note/pizzicato",-14,.25)
for j,m in enumerate([72,76,79,76,77,74,71,74,72]): pose("note/marimba",PL+2.8+j*.25,-17,m,.4,.2,.3)
# Canapé : piano endormi
for b,v in ((0,(45,60,64,67)),(2,(41,57,60,64)),(4,(43,59,62,65))): nappe(CA+b,v,-15,1.5)
air(CA+.5,[76,None,74,72,None,None,71,None,None,None,69,67],"note/felt_piano",-17)
# La notification : silence, vibreur, puis la lumière monte
nappe(NO+2.2,(60,67,72),-20,1.6,"note/music_box"); air(NO+2.6,[79,None,83,None,84],"note/glockenspiel",-19,.35)
pose("riser/swell",NO+3.2,-21,dur=1.75*B)
# Léa jaillit : le groupe revient petit à petit
coup(LE+.3)
for b,a in enumerate(["C","F","G","C","F","G"]): mesure(LE+1+b,a,-5 if b<4 else -8,b in (0,1,2,3))
air(LE+1,[76,79,84,79,77,81,84,81,79,83,86,83],"note/glockenspiel",-23)
for j in range(4): pose("kick/punch",EN+j/2,-15+j); [pose("note/steel_guitar",EN+j/2,-21+j*1.3,x,.2) for x in (55,59,62)]
for j in range(6): pose("snare/tight",EN+1.25+j/8,-24+j*1.4)
# Séance à deux, pluie, course : le groupe entier
for b,a in enumerate(["C","G","Am","F","C","G"]): mesure(DU+b,a,1)
air(DU,[72,76,79,76,74,79,81,79,72,76,79,84])
for j in range(6): pose("snare/tight",DU+6.1+j/7,-25+j*1.5)
coup(DU+7,db=-10)
for b,a in enumerate(["F","G","Am","G"]): mesure(P2+b,a,0)
air(P2,[77,81,84,81,79,83,86,83,81,84,88,84,86,83,79,83],"note/grand_piano",-14,.25)
for b,a in enumerate(["C","G","Am","G"]): mesure(C2+b,a,1)
air(C2,[84,88,91,88,86,91,93,91])
# À son tour : plus doux, puis ça remonte
for b,a in enumerate(["F","C","G","Am","F","G"]): mesure(TO+b,a,-5 if b<4 else -3,b>=4)
air(TO+.5,[69,72,77,None,67,72,76,None,79,81,83],"note/marimba",-17)
# Chez Léa : piano endormi, vibreur, et on repart
nappe(FI,(45,60,64,67),-15,1.5); nappe(FI+1.5,(41,57,60,64),-16,1.3); air(FI+.5,[76,74,72,71],"note/felt_piano",-17)
air(FI+2.7,[79,83,84],"note/glockenspiel",-19,.35); pose("riser/swell",FI+3.1,-22,dur=1.25*B)
coup(FI+4.4)
for b,a in enumerate(["G","C","F"]): mesure(FI+5+b,a,-2)
air(FI+5,[79,83,86,83,84,79,76,79,77,81,84,86],"note/glockenspiel",-21); coup(FI+8,db=-11)
# Bruitages, posés sur l'image
br("crowd/cheer",N0,0,-23,dur=2.7); br("glass/clink",N0,32,-15)
for f,p,d in ((0,-.4,-17),(6,.5,-19),(24,0,-17),(42,-.5,-19),(50,.5,-18),(66,0,-17)): br("party_popper/pop",N0,f,d,pan=p,salle=.9); br("kick/deep",N0,f,d+3,pan=p,salle=.5)
for sc in (CO,C2):
    for i in range(1,(5 if sc==CO else 4)*2): br("step/concrete",sc,8.5*i-.8,-15 if i%2 else -17,dur=.2,pan=.05)
    br("whoosh/airy",sc,0,-16)
br("whoosh/pass",CO,50,-15,dur=.9); br("whoosh/pass",C2,26,-15,dur=.9); br("bicycle_bell/ring",CO,42,-25,dur=.7)
br("rain/street",PL,0,-15,dur=7*B); br("rain/umbrella",PL,46,-24,dur=3*B); br("door/open",PL,8,-14); br("duck/quack",PL,62,-15,dur=.9); br("door/slam",PL,117,-7,salle=.4)
br("rain/window",CA,0,-27,dur=11*B,entree=.2); br("cat/purr",CA,8,-24); br("apple/bite",CA,12,-19,dur=.3)
for f,d in ((3,.32),(15,.34)): br("phone/vibrate",NO,f,-10,dur=d); br("notify/mid_tine",NO,3,-15)
br("cat/meow",NO,12,-26,dur=.6); br("whoosh/soft",NO,33,-13); br("notify/mid_tine",NO,40,-13); br("magic/cast",NO,72,-20)
br("party_popper/pop",LE,1,-12,salle=.6); br("jump/spring",LE,2,-21); br("whoosh/pass",LE,0,-16,dur=.8); 0
br("thump/soft",EN,10,-7); br("toy/squeak",EN,11,-19); br("thump/soft",EN,18,-7); br("toy/squeak",EN,19,-19); br("whoosh/soft",EN,3,-16); br("whoosh/soft",EN,11,-16)
for k in (19,59): br("dumbbell/place",DU,k,-17)
br("dumbbell/grab",DU,3,-18); br("whoosh/pass",DU,32,-14,dur=.7); br("notify/mid_tine",DU,42,-18); br("tick/metal",DU,101,-17); br("dumbbell/place",DU,122,-10); br("heavy_drop/floor",DU,121,-13)
br("clap/hands",DU,119,-4,salle=.6); br("party_popper/pop",DU,119,-14,salle=.6); br("crowd/cheer",DU,119,-26,dur=1.)
br("rain/street",P2,0,-17,dur=4*B); br("notify/mid_tine",P2,2,-13); br("phone/vibrate",P2,3,-17,dur=.3); br("door/open",P2,9,-16); br("whoosh/soft",P2,43,-12); br("splash/plunge",P2,56,-9,dur=1.1); br("duck/quack",P2,58,-13,dur=.9)
br("breath/pant",TO,0,-19,dur=1.0); br("cat/purr",TO,2,-25); br("whoosh/soft",TO,36,-13); br("pop/soft",TO,80,-11); br("whoosh/pass",TO,84,-11,dur=.8)
br("rain/window",FI,0,-27,dur=9*B,entree=.2); br("apple/bite",FI,31,-19,dur=.3)
for f,d in ((42,.3),(55,.25)): br("phone/vibrate",FI,f,-10,dur=d)
br("notify/mid_tine",FI,43,-13); br("party_popper/pop",FI,75,-12,salle=.6); br("jump/spring",FI,76,-21); br("whoosh/pass",FI,73,-16,dur=.8); br("pop/soft",FI,102,-13)
# Les voix, et la musique qui s'efface dessous
VOI=np.zeros((N+8*SR,2)); PLACE={"allez":(.05,0),"attendez":(-.35,-2),"mouais":(.25,1),"biensur":(.2,1),"pasmal":(.15,1),"neuf":(-.35,-1.5),"dix":(-.35,-.5),"lneuf":(.35,-3),"ouais":(-.35,-2),"louais":(.35,-3),"ldix":(.35,-1),"oui":(-.1,-2),"huit":(0,0),"lea":(.15,1),"allez1":(.15,1),"parti2":(0,2)}; SALLE={"ouais":.3,"louais":.2,"huit":.3,"neuf":.3,"dix":.3,"lneuf":.2,"ldix":.2,"mets":.12,"parti":.12,"euhnon":.12,"parti2":.12}
for v,(sc,f) in T["voix"].items():
    x,sr=sf.read(f"{D}/voix/{v}.wav"); x=x if sr==SR else resample_poly(x,160,147); x=x/np.sqrt((x**2).mean())*.121; pan,db=PLACE.get(v,(0,0))
    x=(x*10**(db/20))[:,None]*np.array([np.cos((pan+1)*np.pi/4),np.sin((pan+1)*np.pi/4)])*1.414; i=int((SC[sc]+f/F)*B*SR); VOI[i:i+len(x)]+=x; REV[i:i+len(x)]+=x*SALLE.get(v,.06)
e=np.abs(VOI).max(1); k=int(.03*SR); e=np.maximum.reduceat(e,np.arange(0,len(e),k)); on=np.convolve((e>.02).astype(float),np.ones(9),"same")>0; g=np.where(on,10**(-9/20),1.); g=np.convolve(np.pad(g,4,"edge"),np.ones(9)/9,"valid"); g=np.interp(np.arange(len(VOI)),np.arange(len(g))*k,g)[:,None]
MUS*=g; BRU*=g**.45; REV*=1
n=int(1.1*SR); q=np.random.default_rng(3).standard_normal((n,2))*np.exp(-np.arange(n)/SR*5.5)[:,None]; q=sosfilt(butter(2,(250,5500),"band",fs=SR,output="sos"),q,axis=0); q/=np.sqrt((q**2).sum(0))
salle=np.stack([fftconvolve(REV[:,k],q[:,k])[:len(REV)] for k in (0,1)],1)
x=sosfilt(butter(2,45,"high",fs=SR,output="sos"),MUS+BRU+salle*.55*g+VOI*1.25,axis=0)[:N]
m=np.sqrt((x**2).mean()); x=m*3.6*np.tanh(x/(m*3.6)); g=int(.3*SR); x[-g:]*=np.cos(np.linspace(0,np.pi/2,g))[:,None]
sf.write(sys.argv[1],x/np.abs(x).max()*.7,SR,subtype="PCM_24")
q=lambda z:round(20*np.log10(np.sqrt((z**2).mean())+1e-9),1)
for v,(sc,f) in T["voix"].items():                          # contrôle : la voix doit passer nettement au-dessus du reste
    a=int((SC[sc]+f/F)*B*SR); b=a+int(sf.info(f"{D}/voix/{v}.wav").duration*SR); print(v,"voix",q(VOI[a:b]*1.25),"reste",q((MUS+BRU)[a:b]),"écart",round(q(VOI[a:b]*1.25)-q((MUS+BRU)[a:b]),1))
