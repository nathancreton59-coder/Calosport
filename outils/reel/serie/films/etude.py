# générique d'émission savante, graphiques qui montent, pizza qui passe, frigo la nuit
CE,PZ,ET=R["cent"],R["pizza"],R["etais"]
tapis(0,CE-4,[Do,Sol],-2,[(72,),(76,79),(74,),(71,74)],False)
for i in range(6): br("pop/bubble",CE+i*2,-20); pose("note/marimba",b_(CE+i*2),-18,60+i*3,.3)
br("bell/desk",CE+13,-17); tapis(CE+18,P[2]-4,[Do,Fa,Sol,Do],-3,[(72,),(76,79),(74,),(71,74)],False)
br("whoosh/soft",P[2]-3,-15); tapis(P[2]+4,PZ-8,[Am,Dm],-3,None,False)
br("whoosh/pass",PZ-3,-13,dur=.9); air(PZ,[84,83,81,79,77,76,74,72],"note/xylophone",-19,.16)
br("click/soft",ET-4,-14); br("fridge/hum",ET,-28,dur=2.6); [pose("note/felt_piano",b_(ET+2)+i*2+j*.05,-18,x,1.7,0,.6) for i,a in enumerate(((45,52,57,60),(44,52,56,59),(45,52,57,60))) for j,x in enumerate(a) if b_(ET+2)+i*2<b_(TOT_I)-1]
pose("drip/drop",b_(ET+14),-16,salle=.6); br("pop/soft",TOT_I-50,-13)
