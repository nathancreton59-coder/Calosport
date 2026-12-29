# Musique, bruitages et voix du Reel « Dans ma ville » en 3D : python son.py sortie.wav (air original, timbres d'earshot libres de droits)
# Les outils (pose, son) et le mixage final sont ceux de ../histoire/son.py : on en reprend le début et la fin tels quels. Ici : 14 images par temps.
import os
H=open(os.path.join(os.path.dirname(os.path.abspath(__file__)),"../histoire/son.py")).read(); debut,suite=H.split("# Réveillon",1); exec(debut)
R=T["reperes"]; P=R["plans"]+[R["total"]]; C=R["cris"]; b_=lambda f:f/14; br=lambda ident,f,db,**k: pose(ident,b_(f),db,bus=BRU,**k)
VILLE,LUNDI,QUEL,MAMIE,ESC,LAMP,PIG,FORT,NOTI,JEUDI,COURT,DOUB,SIX,CHAT,FIN=range(15)
L,D3,Z=R["leve"],R["double"],R["ville"]; BAISSE,LENT=-11,9   # musique sous la voix : combien de dB, et sur combien de tranches de 30 ms
exec(open(os.path.join(D,"musique-"+os.environ.get("MUSIQUE","valse")+".py")).read())   # valse (par défaut), trap, ou aucune (voix et bruitages seuls, pour ajouter un morceau dans Instagram)
# Bruitages, posés sur l'image
br("city/distant",0,-26,dur=2.2,entree=.1); br("whoosh/long",0,-24,dur=1.6); br("whoosh/pass",P[LUNDI]-4,-13,dur=.6); br("pop/soft",C[LUNDI]-6,-15)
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
exec("# Les voix"+suite.split("# Les voix",1)[1].replace("10**(-9/20)","10**(BAISSE/20)").replace("np.pad(g,4,\"edge\"),np.ones(9)/9","np.pad(g,LENT//2,\"edge\"),np.ones(LENT)/LENT").replace("PLACE={",'PLACE={"c-lundi":(.1,-1),"c-lents":(0,-1),"c-allez1":(-.2,-1),"c-allez2":(-.2,-1),"c-allez3":(-.4,0),"c-quoi":(0,1.5),"c-hein":(.2,-1),"c-hop":(0,-2),',1).replace("SALLE={",'SALLE={"c-allez1":.25,"c-allez2":.25,"c-allez3":.3,"c-lundi":.25,"c-quoi":.25,"c-hein":.2,"c-lents":.2,"c-hop":.2,',1))
