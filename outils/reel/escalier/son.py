# Musique, bruitages et voix de « L'escalier » : python son.py sortie.wav (air original, timbres d'earshot). Outils et mixage : ../histoire/son.py. 20 images par temps (90 à la minute).
import os,json
ICI=os.path.dirname(os.path.abspath(__file__)); H=open(ICI+"/../histoire/son.py").read().replace("os.path.dirname(os.path.abspath(__file__))","ICI"); debut,suite=H.split("# Réveillon",1); exec(debut)
R=T["reperes"]; P=R["plans"]+[R["total"]]; q=lambda f:f/20; br=lambda i,f,db,**k: pose(i,q(f),db,bus=BRU,**k)
MONTE,RATE,BAS,LUNDI,CHAT,SPORT,MARDI,HOP,MARCHE,APPLI,FIN=range(11)
GAM=[60,62,64,67,69,72,74,76,79,81,84,86,88,91]
def grimpe(a,z,dep=0,db=-15,ident="note/pizzicato",pas=.5,sens=1):      # une gamme qui monte, une note par marche
    i=0; b=a
    while b<z-.1: pose(ident,b,db,GAM[(dep+sens*i)%len(GAM)],.35,.1,.3); b+=pas; i+=1
def groupe_(a,z,acc,db=0,plein=True):
    i=0
    while a+i<z-.4: mesure(a+i,acc[i%len(acc)],db,plein); i+=1
# 1-2. ça monte, puis tout s'arrête sur la chute
groupe_(0,q(R["paf"]-9),["C","C","F","G"],-4,False); grimpe(0,q(R["paf"]-9),0)
# 3-4. en bas : pizzicatos qui descendent, petit tuba de fanfare sur « lundi »
a=np.ceil(q(P[BAS])); grimpe(a,q(R["lundi"])-.2,11,-16,"note/pizzicato",.5,-1); [pose("note/round_bass",a+i,-17,48-2*i,.4) for i in range(int(q(P[LUNDI])-a)+1)]
[pose("note/glockenspiel",q(R["lundi"])+i*.12,-19,m,.5,.1,.5) for i,m in enumerate((72,76,79,84))]
# 5. le chat : deux notes qui disent non
[pose("note/marimba",q(R["voix"]["e6"])+i*.5,-14,m,.4,0,.3) for i,m in enumerate((64,61,64,61))]
# 6-7. le sport : le groupe repart, puis s'arrête sur la croix
groupe_(q(P[SPORT]),q(P[MARDI]),["Am","Am"],-3); [pose("clock/tick",q(P[MARDI])+i*.5,-13,salle=.4) for i in range(int((R["croix"]-P[MARDI])/10)+1)]
# 8. la dégringolade : gamme qui tombe très vite
grimpe(q(P[HOP]),q(P[MARCHE]),13,-14,"note/marimba",.25,-1); [pose("kick/punch",q(P[HOP])+i*.25,-13) for i in range(int((P[MARCHE]-P[HOP])/5)-1)]
# 9-10. piano doux, puis la musique se rallume
m0=q(P[MARCHE])
for i,ac in enumerate([(48,55,64,67),(45,57,60,64),(41,57,60,65),(43,59,62,67)]*3):
    b=m0+.3+i*2
    if b<q(P[FIN])-1: nappe(b,ac,-15,1.5)
grimpe(q(P[APPLI]),q(P[FIN]),2,-20,"note/felt_piano",.5); pose("riser/swell",q(P[FIN])-2,-22,dur=2*B)
# 11. tout le groupe
coup(q(P[FIN]),db=-19); z=q(R["total"]); groupe_(q(P[FIN])+.0,z-1.6,["C","G","Am","F"],-3); grimpe(q(P[FIN]),z-2,0,-16,"note/glockenspiel",.5); coup(z-1.6,db=-10)
# Bruitages
br("wind/window",0,-27,dur=3); br("whoosh/long",R["voix"]["e2"]-4,-17,dur=1.5)
for i in range(1,40):                                                     # un pas par marche
    f=(i-.15)/.085
    if f<P[RATE]-2: br("step/wood" if 0 else "step/concrete",f,-16,dur=.18)
    f=P[FIN]+(i+.85)/R["foulee"]-10
    if f<R["total"]-30: br("step/concrete",f,-17,dur=.18)
pf=R["paf"]; br("whoosh/fast",pf-9,-12); br("jump/spring",pf-8,-22); br("thump/soft",pf,-5); br("heavy_drop/floor",pf,-11); br("toy/squeak",pf+3,-17)
br("whoosh/long",P[BAS]-3,-15,dur=1.8); br("wind/window",P[BAS],-22,dur=2.4,entree=.2)
br("pop/soft",R["lundi"],-11); br("whoosh/soft",P[CHAT]-2,-14); br("cat/meow",P[CHAT]-1,-26,dur=.5)
br("dumbbell/grab",P[SPORT]-1,-13); br("whoosh/soft",P[SPORT]+20,-17); br("whoosh/soft",P[MARDI]-2,-14); br("hit/drop",R["croix"],-9,salle=.35); br("paper/rip",R["croix"]+2,-19,dur=.3)
for i in range(1+int((P[MARCHE]-P[HOP])*.2)): br("thump/soft",P[HOP]+2+i*5,-9); (i%2==0) and br("toy/squeak",P[HOP]+3+i*5,-22)
br("whoosh/pass",P[HOP]-2,-10,dur=.7); br("page/turn",P[HOP]+8,-16,dur=.4); br("wind/window",P[MARCHE],-25,dur=3.,entree=.3)
br("notify/mid_tine",R["marche"],-16); br("whoosh/long",R["voix"]["e12"]-6,-14,dur=1.6); br("ui_pop/boop",R["voix"]["e12"]+14,-12)
br("whoosh/soft",P[APPLI]+1,-14); br("ui_pop/boop",R["demain"],-9); br("ui_pop/boop",R["demain"]+13,-9); br("notify/mid_tine",R["demain"]+17,-11)
br("whoosh/pass",P[FIN]-3,-11,dur=.7); br("whoosh/pass",R["cri"]-4,-12,dur=.8); br("bell/bike",R["cri"]-2,-22,dur=.7); br("ui_pop/boop",R["cri"]+32,-11)
exec("# Les voix"+suite.split("# Les voix",1)[1].replace("10**(-9/20)","10**(-7/20)").replace("np.pad(g,4,\"edge\"),np.ones(9)/9","np.pad(g,6,\"edge\"),np.ones(13)/13").replace("PLACE={",'PLACE={"c-lents":(-.1,0),',1).replace("SALLE={",'SALLE={"c-lents":.2,',1).replace("F)*B*SR","20)*B*SR"))
