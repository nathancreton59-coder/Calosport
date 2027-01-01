M=[(69,72),(76,),(75,76),(72,),(74,77),(76,),(74,71),(69,)]
SQ,GL,NON=R["squats"],R["parti"],V["r6"]
tapis(0,SQ,[Am,Dm,E7,Am],-1,M)
for j in range(8): pose("kick/punch",b_(SQ)+j*14/F/2,-15); pose("clap/group",b_(SQ)+j*14/F/2+.25,-21)
air(SQ,[69,72,76,81,76,81,84,88],"note/marimba",-18,14/F/2)
tapis(P[3],NON-6,[Am,Dm,E7,Am],-3,None,False)
air(GL,[84,81,79,77,76,74,72,71,69],"note/marimba",-13,5.2/F,0,1.2)               # la descente : une note par marche
tapis(GL+48,TOT_I-20,[Do,Fa,Sol,Do],0,[(76,79),(84,),(83,79),(76,),(77,81),(84,),(83,81),(79,)])
[pose("note/marimba",b_(TOT_I-18)+i*.03,-17,x,1.,0,.5) for i,x in enumerate((60,64,67,72))]
br("whoosh/soft",0,-16); br("pop/soft",4,-15); br("whoosh/low",P[1]-2,-11,dur=1.); br("wind/window",P[1],-24,dur=1.)
br("whoosh/fast",P[2]-3,-14); br("whoosh/fast",SQ-3,-12); br("breath/pant",SQ,-19,dur=1.)
for i in range(4): br("dumbbell/place",SQ+14*i+12,-19)
br("whoosh/fast",P[3]-3,-13); br("whoosh/soft",V["r5"]-6,-16); br("hit/drop",R["non"]-8,-16,salle=.3)
for i in range(9): br("thump/soft",GL+5.2*(i+1),-5); i%2 and br("toy/squeak",GL+5.2*(i+1),-21)
br("whoosh/pass",GL-2,-13,dur=.8); br("pop/soft",TOT_I-50,-13)
PLACE.update(r1=(-.2,0),r3=(-.2,0),r6=(-.15,0),r2=(.2,1),r4=(.2,1),r7=(.2,1))
