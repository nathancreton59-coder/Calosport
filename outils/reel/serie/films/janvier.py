# 2 janvier : la foule, tambour battant ; 9 janvier : plus calme ; aujourd'hui : un air de western
MO=[(69,72),(76,),(75,76),(72,),(74,77),(76,),(74,71),(69,)]; DZ=R["douze"]; TR=R["trois"]; LE=R["leve"]
tapis(0,DZ,[Am,Dm,E7,Am],1,MO); [pose("kick/punch",b_(0)+j,-15) for j in range(int(b_(DZ)))]
br("crowd/cheer",0,-25,dur=b_(DZ)*.5+.3); [br("dumbbell/place",f,-22,pan=(-.5,.5)[i%2]) for i,f in enumerate(range(9,DZ-4,17))]
tapis(DZ,TR-4,[Am,Dm],-3,None,False); br("whoosh/soft",DZ-3,-14)
br("wind/open",TR-2,-22,dur=2.2); br("whoosh/low",TR-4,-14,dur=1.)
air(TR+6,[69,None,64,67,69],"note/reed_piano",-20,.5); pose("note/church_bell",b_(R["voix"]["r3"]+30),-21,57,1.8,0,.6)
[br("pop/pluck",f-2,-15) for f in (R["moi"],R["mamie"],R["pigeon"])]; air(R["moi"]-2,[57,None,60,None,64],"note/upright_bass",-14,.5)
tapis(V["r5"]-4,V["r6"]-4,[Do,Fa],-1,[(76,79),(84,),(83,79),(76,)])
pose("drum/roll",b_(LE)-1.6,-22,dur=.8); br("whoosh/heavy",LE-3,-15); pose("cymbal/orchestral",b_(LE+4),-24,dur=1.2); br("dumbbell/place",LE+10,-15); br("whoosh/soft",P[5]-3,-16)
tapis(LE+16,TOT_I-18,[Do,Fa,Sol,Do],0,[(76,79),(84,),(83,79),(76,),(77,81),(84,),(83,81),(79,)]); [pose("note/marimba",b_(TOT_I-16)+i*.03,-17,x,1.,0,.5) for i,x in enumerate((60,64,67,72))]
br("pop/soft",TOT_I-50,-13)
