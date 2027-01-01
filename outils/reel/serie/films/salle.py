# un petit air par habitué
MA,LV,TO,RE,BA,TS=R["mardi"],R["leve"],R["toi"],R["recule"],R["banc"],R["tous"]; MO=[(69,72),(76,),(75,76),(72,),(74,77),(76,),(74,71),(69,)]
tapis(0,MA-2,[Am,Dm,E7,Am],0,MO); br("whoosh/low",MA-2,-14,dur=.9); br("night/crickets",MA,-26,dur=(P[2]-MA)/30); br("owl/hoot",MA+10,-21,salle=.5); pose("note/felt_piano",b_(MA+2),-14,45,1.5,0,.5)
br("whoosh/fast",P[2]-3,-15); pose("drum/roll",b_(LV)-1.6,-23,dur=.8); br("whoosh/heavy",LV-3,-16); pose("kick/deep",b_(LV+2),-13); br("dumbbell/place",LV+8,-16); tapis(LV+12,P[4]-5,[Dm,Am,E7,Am],-1,MO)
br("breath/pant",TO+4,-22,dur=1.)
[br("camera/shutter",P[4]+13*j,-18) for j in range(1+int((P[5]-P[4])*.5/13))]; tapis(P[4],P[5]-6,[Fa,Do,Sol,Do],0,[(77,81),(84,),(83,79),(76,)])
br("whoosh/soft",P[5]-3,-16); nr=[(45,52,57),(44,52,56)]; [pose("note/felt_piano",b_(P[5])+i*3+j*.05,-18,x,1.8,0,.5) for i in range(5) for j,x in enumerate(nr[i%2]) if b_(P[5])+i*3<b_(BA)-1]
[br("step/concrete",RE+i*5,-20,dur=.2,pan=(-.5,.5)[i%2]) for i in range(5)]; air(RE,[64,63,62,61],"note/pizzicato",-17,.4)
br("knock/table",BA,-16); pose("cymbal/orchestral",b_(BA),-25,dur=.9); br("whoosh/soft",TS-2,-15)
tapis(TS,TOT_I-16,[Do,Fa,Sol,Do],0,[(76,79),(84,),(83,79),(76,),(77,81),(84,),(83,81),(79,)]); [pose("note/marimba",b_(TOT_I-14)+i*.03,-17,x,1.,0,.5) for i,x in enumerate((60,64,67,72))]; br("pop/soft",TOT_I-50,-13)
