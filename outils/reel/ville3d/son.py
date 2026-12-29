# Musique, bruitages et voix du Reel « Dans ma ville » en 3D : python son.py sortie.wav (air original, timbres d'earshot libres de droits)
# Les outils (pose, son) et le mixage final sont ceux de ../histoire/son.py : on en reprend le début et la fin tels quels. Ici : 14 images par temps.
import os
H=open(os.path.join(os.path.dirname(os.path.abspath(__file__)),"../histoire/son.py")).read(); debut,suite=H.split("# Réveillon",1); exec(debut)
R=T["reperes"]; P=R["plans"]+[R["total"]]; C=R["cris"]; b_=lambda f:f/14; br=lambda ident,f,db,**k: pose(ident,b_(f),db,bus=BRU,**k)
VILLE,LUNDI,QUEL,MAMIE,ESC,LAMP,PIG,FORT,NOTI,JEUDI,COURT,DOUB,SIX,CHAT,FIN=range(15)
AC={"Am":(45,57,60,64),"F":(41,57,60,65),"Dm":(50,57,62,65),"E":(40,56,59,64),"C":(48,60,64,67),"G":(43,59,62,67),"Am2":(45,64,69,72)}
def basse(b,m,d=.9,db=-10): pose("note/kick_808",b,db,m,d*B,0,0)
def rythme(b,db=0,charge=1,claque=True):                  # batterie trap : charley en doubles croches avec des roulements, claque sur le 3e temps
    k=int(round(b))%4
    if k==0: pose("kick/punch",b,-10+db)
    if k==1: pose("kick/punch",b+.5,-12+db)
    if k==2 and claque: pose("clap/electro",b,-13+db,salle=.3); pose("snare/tight",b,-19+db)
    if k==3 and charge>1: pose("kick/punch",b+.25,-14+db)
    pas=[0,.25,.5,.75] if k<3 or charge<1 else [0,.25,.5,.5+1/6,.5+2/6]
    for j in pas:
        if charge>0 or j in (0,.5): pose("hat/electro",b+j,(-23 if j in (0,.5) else -27)+db,pan=.2)
MOTIF=[69,None,72,None,71,69,None,64, 69,None,None,76,None,74,72,71, 69,None,72,None,71,69,None,74, 72,None,71,None,68,None,64,None]   # doubles croches, sur 8 temps
SUITE=["Am","Am","F","F","Dm","Dm","E","E"]
def motif(b,db=-15,ident="note/pizzicato",dt=0,n=4):
    i=int(round(b))%8
    for j in range(n):
        m=MOTIF[i*4+j]
        if m: pose(ident,b+j/4,db,m+dt,.35,(-.15,.15)[j%2],.25)
def groupe(b,db=0,charge=1,mel="note/pizzicato",dt=0,ac=None,mdb=-15):
    i=int(round(b))%8; a=AC[ac or SUITE[i]]; k=i%4
    if k in (0,3): basse(b if k==0 else b+.5,a[0],1.6 if k==0 else .5,-9+db)
    if k==1: basse(b+.5,a[0],.8,-10+db)
    [pose("note/muted_pluck",b+.5+j*.008,-24+db,x,.2,(-.4,0,.4)[j],.3) for j,x in enumerate(a[1:])]
    rythme(b,db,charge); mel and motif(b,mdb+db,mel,dt)
def tranche(a,z): return [x for x in range(int(np.ceil(a/14-1e-6)),int(np.ceil(z/14-1e-6)))]   # les temps d'un passage
def notes(f,l,ident,db,d=.25,duree=.4): [pose(ident,b_(f)+i*d,db,m,duree,(-.2,.2)[i%2],.35) for i,m in enumerate(l) if m]
def boum(f,l=(45,57,64,69,72,76),db=-13): [pose("note/grand_piano",b_(f)+i*.015,db,x,1.1,(-.3,.3,-.1,.1,0,.2)[i%6],.5) for i,x in enumerate(l)]; basse(b_(f),l[0],2,-7); pose("kick/deep",b_(f),-9); pose("cymbal/orchestral",b_(f),-28,dur=1.)
# 1. la ville : tout le monde est là dès la première seconde
boum(0,(45,57,64,69,72,76),-12)
for b in tranche(P[VILLE],P[LUNDI]): groupe(b,-1,2,"note/xylophone",12,mdb=-17); motif(b,-17)
# 2. le gars du lundi, puis le silence de la question
for b in tranche(P[LUNDI],C[LUNDI]): groupe(b,-2)
boum(C[LUNDI],(45,57,64,69,72,76),-17)
for b in tranche(C[LUNDI]+14,P[QUEL]): rythme(b,-3,2)
for i,b in enumerate(tranche(P[QUEL],P[MAMIE])): basse(b,(45,41,38,40)[i%4],.7,-11); motif(b,-15,"note/marimba"); [pose("clock/tick",b+j,-18 if j else -15,salle=.3) for j in (0,.5)]
# 3. la mamie : double vitesse
boum(P[MAMIE],(45,57,60,64,69),-14)
for b in tranche(P[MAMIE],P[ESC]): groupe(b,0,2,None); motif(b,-19,"note/banjo",12); pose("snare/tight",b+.5,-20); pose("kick/punch",b,-14); notes(b*14,[[81,80,81,84],[81,80,81,76],[77,76,77,81],[77,76,77,72]][b%4],"note/xylophone",-22)
# 4. Léa : grand soleil, en majeur
for i,b in enumerate(tranche(P[ESC],P[PIG])): groupe(b,-2,1,None,ac=["C","C","G","G","Am","Am","F","F"][b%8]); notes(b*14,[[76,None,79,84],[None,79,76,None],[74,None,79,83],[None,79,74,None],[72,None,76,81],[None,76,72,None],[77,None,81,84],[None,81,79,None]][b%8],"note/steel_drum",-17)
# 5. les pigeons : plus rien, trois notes sur la pointe des pieds
for i,b in enumerate(tranche(P[PIG],C[PIG])): pose("note/upright_bass",b,-13,(45,40)[i%2],B*.7); pose("note/pizzicato",b+.5,-17,(57,56)[i%2],.3)
basse(b_(C[PIG]),33+12,1.5,-9)
# 6. le pigeon musclé : lourd, roulement, puis la fanfare
L=R["leve"]; bl=b_(L)
for b in tranche(P[FORT],L): basse(b,(45,45,41,40)[b%4],.8,-9); pose("kick/deep",b,-12); pose("note/reese_bass",b,-21,(45,45,41,40)[b%4],B*.8); [pose("hat/electro",b+j/4,-25) for j in range(4)]; pose("clap/electro",b+.5,-18,salle=.4)
for j in range(12): pose("snare/tight",bl-1.5+j/8,-27+j*1.2,pan=.1)
pose("riser/snatch",bl-.63/B,-17); boum(L,(48,60,64,67,72,79),-11)
for b in tranche(L+14,P[NOTI]): groupe(b,0,2,None,ac=["C","G"][b//2%2]); notes(b*14,[[79,None,84,None],[79,84,88,None]][b%2],"note/steel_drum",-15)
# 7. la notification : boîte à musique ; le jeudi : une horloge, puis tout tombe
for i,m in enumerate((60,64,69,72)): pose("note/felt_piano",b_(P[NOTI])+i*.06,-18,m,2.,0,.5)
for b in tranche(P[NOTI]+14,R["notif"][0]): pose("note/felt_piano",b,-22,(57,60,64,60)[b%4],.8,0,.5)
notes(R["notif"][0]+6,[79,None,84,None,83,None,88,None,None,None,86,None,91],"note/music_box",-15,.25,1.)
for i,m in enumerate((53,60,65,69)): pose("note/felt_piano",b_(R["notif"][0])+i*.06,-19,m,2.4,0,.5)
for b in tranche(P[JEUDI],C[JEUDI]): [pose("clock/tick",b+j,-13 if j else -10,salle=.5) for j in (0,.5)]
boum(C[JEUDI],(44,56,62,65,71,74),-16)
# 8. il y va : tout le monde joue
pose("riser/snatch",b_(P[COURT])-.63/B,-16); boum(P[COURT],(48,60,64,67,72,76),-12); D3=R["double"]
for b in tranche(P[COURT],D3-3): groupe(b,1,2,None,ac=["F","F","G","G","Am","Am","C","G"][b%8]); notes(b*14,[[81,None,84,86],[None,84,81,None],[83,None,86,88],[None,86,83,None],[84,None,88,91],[None,88,84,None],[86,None,88,91],[None,95,91,None]][b%8],"note/grand_piano",-15); [pose("note/pizzicato",b+j/4,-22,m,.2,.3) for j,m in enumerate((69,72,76,72))]; pose("snare/tight",b+.5,-20)
pose("record/scratch",b_(D3-4),-12); basse(b_(D3+5),40,1.4,-9)                                        # au ralenti
boum(D3+16,(45,57,64,69,72,76),-12)
for b in tranche(D3+30,P[SIX]): groupe(b,-1,2,"note/xylophone",12,mdb=-17)
# 9. six heures : le même air, en plus décidé
for b in tranche(P[SIX],P[CHAT]): groupe(b,-1,1,"note/marimba",0,mdb=-15); pose("note/reese_bass",b,-25,AC[SUITE[b%8]][0],B*.6); pose("shaker/tick",b+.25,-24,pan=-.3)
# 10. le chat : contrebasse et doigts qui claquent ; la question, puis toute la ville
CH=[(45,57,60,64),(43,55,59,62),(41,57,60,65),(40,56,59,64)]; Z=R["ville"]
for i,b in enumerate(tranche(P[CHAT],Z-6)): c=CH[i//2%4]; pose("note/upright_bass",b,-11,c[0] if i%2==0 else c[0]+7,B*.8); [pose("note/pizzicato",b+.5+j*.01,-20,x+12,.3,(-.3,0,.3)[j],.3) for j,x in enumerate(c[1:])]; i%2 and pose("snap/finger",b,-14,pan=.2,salle=.3); pose("snare/brush",b+.5,-26)
pose("riser/snatch",b_(Z)-.63/B,-16); boum(Z,(45,57,64,69,72,76),-11); FZ=R["total"]
for b in tranche(Z+10,FZ-28): groupe(b,0,2,"note/xylophone",12,mdb=-16); motif(b,-16)
boum(FZ-28,(45,57,64,69,76,81),-13); pose("snap/finger",b_(FZ-14),-15,salle=.4)
# Bruitages, posés sur l'image
br("city/distant",0,-26,dur=2.2,entree=.1); br("whoosh/long",0,-17,dur=1.6); br("whoosh/pass",P[LUNDI]-4,-13,dur=.6); br("pop/soft",C[LUNDI]-6,-15)
for f in R["saisons"]: br("shutter/snap" if 0 else "page/turn",P[QUEL]+f-1,-11,dur=.3); br("ui_pop/boop",P[QUEL]+f,-16)
br("wind/window",P[QUEL]+R["saisons"][-1],-25,dur=.9); br("jump/spring",P[QUEL]+R["saisons"][-1]+6,-22)
br("whoosh/pass",P[MAMIE]-3,-12,dur=.7); br("whoosh/pass",R["recul"]-4,-12,dur=.8); br("car_horn/honk",R["recul"]+8,-22,dur=.35); br("bell/bike",R["recul"]+2,-24,dur=.8)
for f in range(P[MAMIE],P[ESC],9): br("step/concrete",f,-20,dur=.18)
br("whoosh/soft",P[ESC]-2,-14); br("toy/squeak",C[ESC]+3,-20); br("whoosh/fast",C[ESC]+3,-14); br("whoosh/soft",P[LAMP]-2,-14); br("metal/drop",C[LAMP]+2,-24,dur=.6)
br("cat/purr" if 0 else "wings/flap",C[PIG]+1,-14,dur=.9); br("whoosh/airy",C[PIG]-2,-12); br("pop/soft",C[PIG]+18,-15)
br("whoosh/heavy",P[FORT]-3,-13); br("dumbbell/grab",L-22,-13); br("whoosh/heavy",L-9,-11); br("dumbbell/place",L+2,-10); br("crowd/cheer",L+3,-22,dur=1.7,entree=.05); br("wings/flap",L+4,-18,dur=1.)
br("whoosh/soft",P[NOTI]-2,-15); br("phone/vibrate",R["notif"][0]-5,-9,dur=.34); br("notify/mid_tine",R["notif"][0]+1,-8); br("paper/crumple" if 0 else "ui_pop/boop",R["notif"][0]+5,-16)
br("whoosh/soft",P[JEUDI]-2,-15); br("hit/drop",R["jeudi"],-8,salle=.4); br("whoosh/fast",C[JEUDI]-4,-12)
br("whoosh/pass",P[COURT]-3,-9,dur=.7); br("paper/rip",P[COURT]+2,-14,dur=.4)
for f in range(P[COURT],D3-4,6): br("step/concrete",f,-15 if f%12 else -17,dur=.16)
br("whoosh/pass",P[DOUB]-3,-12,dur=.7); br("whoosh/low",D3-2,-10,dur=1.); br("whoosh/pass",D3+13,-9,dur=.8)
br("rooster/crow",P[SIX]-2,-19,dur=1.4); br("notify/mid_tine",R["notif"][1]+1,-12)
for i in range(6):
    f=P[SIX]+22*i
    if f<P[CHAT]-6: br("whoosh/soft",f+2,-18); br("dumbbell/place",f+21,-20)
br("whoosh/soft",P[CHAT]-2,-14); br("pop/soft",R["moi"],-14); br("cat/purr",P[CHAT]+30,-21); br("cat/meow",R["miaou"],-22,dur=.8)
br("whoosh/long",Z-10,-13,dur=1.4); br("party_popper/pop",Z+3,-12,salle=.6); br("party_popper/pop",Z+16,-15,salle=.6,pan=.5); br("crowd/cheer",Z+3,-20,dur=2.4,entree=.05); br("ui_pop/boop",R["total"]-54,-13)
def roucoule(f,db):                                      # le pigeon : un son pur qui monte et retombe, roulé comme un « rrr »
    for a,d,h0,h1 in ((0,.16,360,420),(.2,.55,430,350),(.82,.3,390,340)):
        n=int(d*SR); t=np.arange(n)/SR; h=h0+(h1-h0)*t/d+18*np.sin(2*np.pi*3*t); w=2*np.pi*np.cumsum(h)/SR; y=(np.sin(w)+.35*np.sin(2*w)+.12*np.sin(3*w))*(.62+.38*np.sin(2*np.pi*27*t))*np.minimum(1,np.minimum(t/.03,(d-t)/.07)); i=int((f/30+a)*SR); BRU[i:i+n]+=y[:,None]*10**(db/20)*.6; REV[i:i+n]+=y[:,None]*10**(db/20)*.12
roucoule(C[FORT]-1,-9); roucoule(P[PIG]+6,-19)
MUS*=10**(-1.5/20)
exec("# Les voix"+suite.split("# Les voix",1)[1].replace("10**(-9/20)","10**(-11/20)").replace("PLACE={",'PLACE={"c-lundi":(.1,-1),"c-lents":(0,-1),"c-allez1":(-.2,-1),"c-allez2":(-.2,-1),"c-allez3":(-.4,0),"c-jeudi":(0,-1),"c-hein":(.2,-1),"c-hop":(0,-2),',1).replace("SALLE={",'SALLE={"c-allez1":.25,"c-allez2":.25,"c-allez3":.3,"c-lundi":.25,"c-jeudi":.25,"c-hein":.2,"c-lents":.2,"c-hop":.2,',1))
