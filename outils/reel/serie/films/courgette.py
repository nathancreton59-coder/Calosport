# mélodrame : piano et cordes pincées, frigo qui ronronne, porte qui s'ouvre et qui se referme
TD=R["semaines"]; PO=R["porte"]; FE=R["ferme"]
tapis(0,P[1],[Do,Fa],-2,[(76,79),(84,),(83,79),(76,)],False)
for i,a in enumerate((Am,Dm,E7,Am,Dm,E7)):
    b=b_(P[1])+i*4
    if b<b_(PO)-2: [pose("note/felt_piano",b+j*.5,-19,x+12*(j==3),1.2,(-.2,.2)[j%2],.45) for j,x in enumerate(a+(a[0],))]; pose("note/round_bass",b,-20,a[0]-12,.8)
for i in range(3): pose("clock/tick",b_(TD)+i*.6,-15,salle=.4)
pose("drip/drop",b_(TD)+2,-17,salle=.5)
for c in "yfs": br("whoosh_fast/crisp",R[c]-2,-16); br("pop/pluck",R[c],-16)
br("door/open",PO,-13); air(PO+4,[72,76,79,84,88],"note/harp",-15,.2); tapis(PO+30,FE-12,[Fa,Sol],-3,None,False)
br("fridge/hum",P[1],-31,dur=2.); br("whoosh/soft",P[1]-2,-17); br("click/tink",V["r7"]-4,-20)
br("door/slam",FE-1,-13,salle=.3); br("hit/drop",FE+3,-21,salle=.4)
nz=[(57,60,64),(52,56,62)]; [pose("note/felt_piano",b_(FE+8)+i*2+j*.06,-17,x,1.6,0,.5) for i,a in enumerate(nz) for j,x in enumerate(a)]
br("phone/vibrate",R["appli"],-20,dur=.5); air(R["appli"]+4,[76,79,84],"note/music_box",-16,.3); tapis(R["appli"]+14,TOT_I-16,[Do,Fa,Sol,Do],-2,[(76,79),(84,),(83,79),(76,)],False)
br("pop/soft",TOT_I-50,-13)
