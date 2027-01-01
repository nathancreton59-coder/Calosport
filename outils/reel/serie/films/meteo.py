# indicatif de bulletin télé, soleil, orage, vent, puis trois pas
SO,OR,A=R["soleil"],R["orage"],R["aie"]; JT=[(67,72),(76,79),(74,),(72,76),(74,77),(76,),(74,71),(72,)]
tapis(0,OR-8,[Do,Fa,Sol,Do],0,JT); br("whoosh/soft",P[1]-3,-16); br("magic/cast",SO-2,-21,dur=.8); air(SO,[79,84,88],"note/glockenspiel",-18,.2)
br("thunder/clap",OR-1,-16,dur=1.6); br("rain/street",OR-6,-24,dur=(P[3]-OR+6)/30); br("thunder/roll",OR+17,-20,dur=1.2); [pose("note/felt_piano",b_(OR),-15,x,1.8,0,.5) for x in (40,47,52)]
br("whoosh/soft",P[3]-3,-15); tapis(P[3],P[4]-6,[Am,E7],-3,None,False); [br("step/wood",f,-17) for f in (P[3]+30,P[3]+44)]
br("wind/gale",P[4]-4,-19,dur=(P[5]-P[4])/30); br("whoosh_big/gust",P[4]-2,-19); tapis(P[4]+2,P[5]-4,[Dm,Sol],-3,None,False)
tapis(P[5],A[0]-6,[Do,Fa],-2,JT)
for i,f in enumerate(A): br("thump/soft",f-3,-8); br("toy/squeak",f-3,-22); pose("note/pizzicato",b_(f-3),-13,(64,63,60)[i],.5)
tapis(A[2]+18,TOT_I-16,[Do,Sol,Do],0,JT); br("pop/soft",TOT_I-50,-13)
