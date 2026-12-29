# Musique, bruitages et voix de « Dans ma ville » : python son.py sortie.wav (air original, timbres d'earshot libres de droits)
# Les outils (pose, br, air, nappe, coup…) et le mixage final sont ceux de ../histoire/son.py : on en reprend le début et la fin tels quels.
import os
H=open(os.path.join(os.path.dirname(os.path.abspath(__file__)),"../histoire/son.py")).read(); debut,suite=H.split("# Réveillon",1); exec(debut)
V={k:v[1] for k,v in T["voix"].items()}; M=T["mots"]; nb=dict(T["plans"])
OU,SA,MA,PA,PI,NO,JE,SO,DO,SX,CH,FI=[SC[k] for k in ("ouvre","saisons","mamie","parc","pigeon","notif","jeudi","sort","double","six","chat","fin")]
P={"Am":(45,57,60,64),"Dm":(50,57,62,65),"E":(52,56,59,64),"F":(41,57,60,65),"G":(43,55,59,62),"C":(48,55,60,64)}
ACC["E"]=(52,56,59)
def pas(b,ac,db=0,claque=True,balai=True):               # pas de loup du chat : contrebasse, cordes pincées, doigts qui claquent
    g,*v=P[ac]; k=b%2
    pose("note/upright_bass",b,-13+db,g,B*.8); pose("note/upright_bass",b+.5,-19+db,g+7 if g<48 else g-5,B*.4)
    for j in (.5,) if k==0 else (.25,.5): [pose("note/pizzicato",b+j+i*.01,-19+db,x+12,.3,(-.3,0,.3)[i],.3) for i,x in enumerate(v)]
    if claque and k: pose("snap/finger",b,-15+db,pan=.2,salle=.3)
    if balai: pose("snare/brush",b+.5,-25+db); pose("shaker/tick",b,-26+db,pan=-.3); pose("shaker/tick",b+.5,-28+db,pan=-.3)
def file(b,ac,db=0,n=1): [mesure(b+i,a,db) for i,a in enumerate(ac)]
# Le thème du chat : ville, puis les lundis qui passent (de plus en plus vite)
for b,a in enumerate(["Am","Am","Dm","E","Am","E"][:nb["ouvre"]]): pas(OU+b,a,0,b>0)
air(OU,[69,None,72,71,69,None,76,None,74,None,72,71],"note/marimba",-17)
for b in range(nb["saisons"]): pas(SA+b,["Am","F","Dm","E"][b%4],-1)
for j in range(4*nb["saisons"]-6): pose("note/pizzicato",SA+.5+j*.25,-20+j*.25,[69,72,76,72,70,73,77,73,71,74,78,74,72,75,79,75][j%16],.2,.2)
# La mamie : la course-poursuite
coup(MA,(45,57,60,64,69),-13); file(MA,["Am","Am","G","G","F","F","E","E","Am","G"][:nb["mamie"]],-1)
air(MA,[81,80,81,84,81,80,81,76,79,78,79,83,79,78,79,74,77,76,77,81,77,76,77,72,76,75,76,80,83,80,76,80][:4*nb["mamie"]],"note/banjo",-19,.25)
# Léa : le soleil ; les pigeons : trois notes toutes fragiles
for b in range(nb["parc"]): mesure(PA+b,["C","G","Am","F"][b%4],-6,False)
air(PA,[76,79,84,79,74,79,83,79,72,76,81,76,77,81,84,81,76,79,84,79][:2*nb["parc"]],"note/glockenspiel",-22)
# Le pigeon musclé : lourd, puis la fanfare
Lh=V["v5"]+M["v5"][2]+2; bl=PI+Lh/17
for b in range(int(Lh/17)): pose("kick/deep",PI+b,-9); pose("note/round_bass",PI+b,-13,33 if b%2==0 else 36,B*.7); pose("note/muted_guitar",PI+b+.5,-18,45,.25); pose("note/muted_guitar",PI+b+.75,-20,45,.2)
for j in range(6): pose("snare/tight",bl-.8+j/8,-24+j*1.5)
coup(bl,(48,55,60,64,67,72),-9)
for b in range(int(PI+nb["pigeon"]-bl)): mesure(int(bl)+1+b,["C","G"][b%2],-3)
air(bl+.35,[72,76,79,84,None,79,84],"note/steel_drum",-17,.25)
# La notification : boîte à musique ; le jeudi : plus rien qu'une horloge
nappe(NO+20/17,(60,67,72,76),-19,1.8,"note/music_box"); air(NO+27/17,[79,83,84,None,88],"note/celesta",-19,.4)
for j in range(int(2*(nb["jeudi"]+V["v8"]/17))): pose("clock/ticktock" if 0 else "clock/tick",JE+.2+j/2,-17 if j%2 else -14,salle=.5)
# Il y va : tout repart
E_=V["v8"]+19; be=SO+E_/17; pose("riser/swell",be-1.3,-20,dur=1.3*B); coup(be,(45,57,60,64,69,76),-10)
b0=int(be)+1; DB=V["v9"]+16; G0=DB+16; P1=G0+14; bg=DO+G0/17
for i in range(b0,int(bg)): mesure(i,["F","G","Am","G"][(i-b0)%4],1)
air(b0,[81,84,88,84,83,86,91,86,84,88,93,88,86,91,95,91][:4*max(0,int(bg)-b0)],"note/grand_piano",-14,.25)
pose("record/scratch",bg,-10); [pose("clock/tick",bg+.35+j*.4,-15) for j in range(2)]
# Six heures : le pas du chat, plus fier
A=V["v10"]+M["v10"][1]
for b in range(nb["six"]): pas(SX+b,["Am","Am","F","E"][b%4],0); pose("kick/deep",SX+b,-14)
air(SX+1,[57,None,60,64,None,60,57,None,53,None,57,60,56,59,64,None],"note/muted_guitar",-17)
# Le chat, puis la question : le thème revient pour boucler sur le début
for b in range(nb["chat"]): pas(CH+b,["Am","Dm","Am","E"][b%4],-3,b>1,b>1)
nappe(CH,(57,60,64,71),-18,1.8,"note/vibraphone"); nappe(CH+2,(57,62,65,69),-20,1.8,"note/vibraphone")
for b in range(nb["fin"]): pas(FI+b,["Am","F","E","Am","Am","Am"][b],-2)
air(FI+(V["v12"]+42)/17,[69,72,71,None,69],"note/marimba",-15,.5)
# Bruitages, posés sur l'image
Z=V["v1"]+M["v1"][1]-9; br("city/distant",OU,0,-24,dur=2.2,entree=.1); br("bird/chirp" if 0 else "wings/flap",OU,0,-26,dur=.9); br("whoosh/pass",OU,Z-1,-13,dur=.7); br("pop/soft",OU,Z+9,-16)
for i in range(16): br("page/turn" if i%3==0 else "cards/shuffle",SA,14+i*(17*nb["saisons"]-42)/16,-21+i*.25,dur=.16,pan=.3)
br("jump/spring",SA,17*nb["saisons"]-12,-27); br("whoosh/pass",MA,0,-14,dur=.7)
R0=41; br("bicycle_bell/ring",MA,10,-22,dur=.7); br("shutter/film",MA,R0,-9); br("car_horn/honk",MA,54,-24,dur=.5); br("whoosh/pass",MA,22,-15,dur=.8); br("whoosh/pass",MA,60,-13,dur=.8); br("whoosh/pass",MA,92,-14,dur=.8)
P0=V["v4"]+M["v4"][2]-6; br("whoosh/soft",PA,0,-14); br("wind/trees",PA,0,-30,dur=nb["parc"]*B,entree=.3); br("toy/squeak",PA,V["v4"]+M["v4"][1]+4,-24); br("whoosh/soft",PA,P0-2,-14); br("wings/flap",PA,P0+18,-19,dur=.6); [br("note/celesta",PA,P0+14+i*3,-22,midi=84+4*i) for i in range(3)]
br("whoosh/heavy",PI,0,-15); br("dumbbell/grab",PI,Lh-20,-15); br("whoosh/pass",PI,Lh-8,-15,dur=.6); br("party_popper/pop",PI,Lh+2,-13,salle=.6); br("crowd/cheer",PI,Lh+2,-25,dur=1.6); br("wings/flap",PI,Lh+3,-19,dur=1.2)
br("whoosh/soft",NO,0,-15); br("phone/vibrate",NO,7,-9,dur=.34); br("whoosh/soft",NO,19,-13); br("notify/mid_tine",NO,28,-11)
J=V["v7"]+20; br("paper/rip",JE,J-2,-15,dur=.4); br("cat/meow",JE,J+15,-27,dur=.6)
br("wind/window",NO,40,-33,dur=(nb["notif"]+nb["jeudi"]-1)*B,entree=.8)
br("jump/spring",SO,E_-3,-20); br("whoosh/pass",SO,E_-1,-10,dur=.7); br("window/open",SO,E_+3,-15,dur=.6); br("toy/squeak",SO,E_+4,-24); br("cards/shuffle",SO,E_+5,-20,dur=.5)
br("whoosh/pass",DO,0,-15,dur=.7); br("whoosh/pass",DO,DB-6,-10,dur=.9)
for i in range(int((G0-4)/7)): br("step/concrete",DO,3+i*7,-16 if i%2 else -18,dur=.2)
br("whoosh/soft",DO,P1-1,-17); br("heavy_drop/floor",DO,P1+8,-5,salle=.4); br("dumbbell/place",DO,P1+9,-9); br("wings/flap",DO,P1+9,-20,dur=.8)
br("rooster/crow",SX,2,-23,dur=1.4); br("notify/mid_tine",SX,11,-14); br("phone/vibrate",SX,11,-18,dur=.3)
for i in range(4):
    f=A+26*i
    if f<17*nb["six"]-8: br("whoosh/soft",SX,f+2,-19); br("dumbbell/place",SX,f+24,-21)
    if 0<i and f<17*nb["six"]-4: br("whistle/referee",SX,f-1,-27,dur=.22)
br("whoosh/soft",CH,0,-16); br("wind/trees",CH,0,-31,dur=(nb["chat"]+nb["fin"])*B,entree=.4); br("cat/purr",CH,2,-23); br("cat/purr",FI,V["v12"]+48,-20); br("pop/soft",FI,V["v12"]+44,-14)
exec("# Les voix"+suite.split("# Les voix",1)[1].replace("PLACE={","PLACE={\"v8\":(0,2),",1))
