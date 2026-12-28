# Musique et bruitages du dessin animé « résolutions » : python son.py sortie.wav (timbres d'earshot, libres de droits ; air original)
# (sous 48, earshot confond les notes de piano et les hertz : on part de 48 et on transpose)
import os, sys, tempfile, numpy as np, soundfile as sf
from scipy.signal import fftconvolve, butter, sosfilt, resample_poly
from fractions import Fraction
from earshot.make import make
SR=48000; B=17/30; TOT=43; N=int(TOT*B*SR); rng=np.random.default_rng(7); CACHE=os.path.join(tempfile.gettempdir(),"reel-notes"); os.makedirs(CACHE,exist_ok=True)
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
NUIT,COURSE,PLUIE,CANAPE,TOUX,REGARD,YEUX,SOUPIR,ENFILE,SQUAT,TEL=0,5,10,16,21,25,27,29,31,33,37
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
# Réveillon puis départ en trombe
for b,a in enumerate(["C","C","G","G","F"]): mesure(b,a,-4,b>0)
air(1,[72,None,76,79,None,76,74,72],"note/glockenspiel",-21)
for b,a in enumerate(["C","G","Am","F","G"]): mesure(COURSE+b,a,0)
air(COURSE,[72,76,79,76,74,79,81,79,77,79])
# Pluie : tout s'arrête, le canard passe sur sa petite marche
air(PLUIE+2.2,[60,None,64,None,67,64,62,None,65,None,59,None],"note/pizzicato",-14,.25)
for j,m in enumerate([72,76,79,76,77,74,71,74,72]): pose("note/marimba",PLUIE+2.7+j*.25,-17,m,.4,.2,.3)
# Canapé : piano endormi
for b,v in ((0,(45,60,64,67)),(2,(41,57,60,64)),(4,(43,59,62))):
    for i,x in enumerate(v): pose("note/felt_piano",CANAPE+b+i*.05,-15,x,1.5,0,.5)
air(CANAPE+.5,[76,None,74,72,None,None,71,None],"note/felt_piano",-17)
# Les baskets se réveillent
pose("note/pizzicato",TOUX+.85,-14,55); pose("note/pizzicato",TOUX+1.15,-14,60)
pose("note/pizzicato",REGARD+.6,-9,51,salle=.4); pose("note/pizzicato",REGARD+.6,-11,57,salle=.4)
air(YEUX,[79,76,77,74],"note/music_box",-13)
for x in (53,57,60): pose("note/felt_piano",YEUX,-18,x,1.1,0,.5)
for x in (55,59,62): pose("note/felt_piano",SOUPIR,-18,x,1.1,0,.5)
pose("note/music_box",SOUPIR+1.2,-15,83,salle=.4)
for j in range(4): pose("kick/punch",ENFILE+j/2,-15+j); [pose("note/steel_guitar",ENFILE+j/2,-21+j*1.3,x,.2) for x in (55,59,62)]
for j in range(6): pose("snare/tight",ENFILE+1.25+j/8,-24+j*1.4)
# La salle : le groupe entier
for b,a in enumerate(["C","G","Am","F","C","G","F","G"]): mesure(SQUAT+b,a,1)
air(SQUAT,[72,76,79,76,74,79,81,79,72,76,79,84,83,79,81,83])
for i,x in enumerate((48,55,60,64,67,72)): pose("note/steel_guitar",TEL+4+i*.03,-13,x,1.1,(-.3,.3,-.1,.1,0,.2)[i],.5); 
pose("note/round_bass",TEL+4,-12,36,1.); pose("kick/punch",TEL+4,-9); pose("cymbal/orchestral",TEL+4,-30,dur=1.1)
pose("note/glockenspiel",TEL+5,-17,84,.6); pose("note/glockenspiel",TEL+5.12,-17,88,.6)
# Bruitages, posés sur l'image
br("crowd/cheer",0,0,-23,dur=2.7); br("glass/clink",0,3,-14)
for f,p,d in ((0,-.4,-17),(6,.5,-19),(24,0,-17),(42,-.5,-19),(50,.5,-18),(62,0,-16)): br("party_popper/pop",0,f,d,pan=p,salle=.9); br("kick/deep",0,f,d+3,pan=p,salle=.5)
for i in range(1,16): br("step/concrete",COURSE,5.4*i-2.7,-17 if i%2 else -19,dur=.2,pan=.05)
br("whoosh/airy",COURSE,0,-16); br("whoosh/pass",COURSE,66,-14,dur=.9)
br("rain/street",PLUIE,0,-15,dur=6*B); br("rain/umbrella",PLUIE,30,-24,dur=3*B)
br("door/open",PLUIE,9,-14); br("duck/quack",PLUIE,50,-16,dur=.9); br("door/slam",PLUIE,88,-8,salle=.4)
br("rain/window",CANAPE,0,-27,dur=13*B,entree=.2); br("cat/purr",CANAPE,8,-22); br("cutlery/plate",CANAPE,40,-24)
for f in (14,24): br("pop/soft",TOUX,f,-20)
br("cough/person",TOUX,33,-7,dur=1.0); br("whoosh/airy",TOUX,34,-20); br("whoosh/airy",TOUX,46,-20); br("tick/soft",REGARD,10,-14)
br("sigh/person",SOUPIR,2,-9,dur=1.0)
br("thump/soft",ENFILE,10,-7); br("toy/squeak",ENFILE,11,-19); br("thump/soft",ENFILE,18,-7); br("toy/squeak",ENFILE,19,-19)
br("whoosh/soft",ENFILE,3,-16); br("whoosh/soft",ENFILE,11,-16)
for k in (15,49): br("tick/metal",SQUAT,k,-20)
br("whoosh/soft",TEL,2,-14); br("pop/soft",TEL,14,-13); br("jump/spring",TEL,60,-19); br("pop/mouth",TEL,84,-13); br("cat/meow",TEL,87,-24,dur=.8)
n=int(1.1*SR); q=np.random.default_rng(3).standard_normal((n,2))*np.exp(-np.arange(n)/SR*5.5)[:,None]; q=sosfilt(butter(2,(250,5500),"band",fs=SR,output="sos"),q,axis=0); q/=np.sqrt((q**2).sum(0))
salle=np.stack([fftconvolve(REV[:,k],q[:,k])[:len(REV)] for k in (0,1)],1)
x=sosfilt(butter(2,45,"high",fs=SR,output="sos"),MUS+BRU+salle*.55,axis=0)[:N]
m=np.sqrt((x**2).mean()); x=m*3.6*np.tanh(x/(m*3.6)); g=int(.3*SR); x[-g:]*=np.cos(np.linspace(0,np.pi/2,g))[:,None]
sf.write(sys.argv[1],x/np.abs(x).max()*.7,SR,subtype="PCM_24")
r=lambda a,b:round(20*np.log10(np.sqrt((x[int(a*B*SR):int(b*B*SR)]**2).mean())/np.abs(x).max()+1e-9),1)
print({k:r(a,b) for k,a,b in (("nuit",0,5),("course",5,10),("pluie",10,16),("canape",16,21),("toux",21,25),("regard",25,27),("yeux",27,29),("soupir",29,31),("enfile",31,33),("squat",33,37),("tel",37,43))})
