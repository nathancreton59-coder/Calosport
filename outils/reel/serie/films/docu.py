BAISSE=-3; GAIN=4
def nappe2(a,z,ac,db=-20):                                    # nappe grave de documentaire
    n=0
    while b_(a)+n*4<b_(z)-.5:
        for i,x in enumerate(ac[n%len(ac)]): pose("note/felt_piano",b_(a)+n*4+i*.06,db,x,2.2,0,.6)
        n+=1
M,Q,NUI=V["r6"],R["quatre"],R["nuit"]
nappe2(0,V["r4"]-10,[(45,57,64),(41,57,60),(43,55,62),(40,56,59)],-17)
air(6,[None,69,None,76,None,74,None,72,None,69,None,71,None,64],"note/marimba",-21,1,-.3,1.6,.6)
for j in range(int(b_(V["r4"]-10))): pose("shaker/tick",j+.5,-27,pan=.4); j%4==0 and pose("kick/deep",j,-22)
[pose("clock/tick",b_(f),-13,salle=.4) for f in range(V["r4"]+50,V["r5"]+4,15)]
pose("riser/swell",b_(M-26),-22,dur=.9); pose("kick/deep",b_(M),-9); pose("cymbal/orchestral",b_(M),-27,dur=1.)
pose("kick/deep",b_(Q),-13); [pose("note/felt_piano",b_(Q)+i*.02,-18,x,1.5,0,.5) for i,x in enumerate((40,52,56,59))]
air(NUI+14,[64,67,71,76,None,74,71,67,64,None,66,67,71],"note/music_box",-21,.5,0,1.8,.6); nappe2(NUI,TOT_I-20,[(40,55,59),(45,57,60)],-20)
br("night/crickets",NUI-6,-25); br("owl/hoot",NUI+26,-20,salle=.5); br("whoosh/soft",P[1]-2,-17); br("pop/soft",P[1]+20,-20); br("pop/soft",P[1]+44,-20); br("whoosh/soft",P[2]-2,-15)
for f in range(P[2]+6,P[3],11): br("step/concrete",f,-22,dur=.18)
br("whoosh/soft",P[3]-2,-17); br("whoosh/fast",V["r5"]-7,-14); br("whoosh/heavy",P[4]-2,-18); br("hit/drop",Q-1,-20,salle=.4); br("whoosh/low",NUI-4,-13,dur=1.); br("pop/soft",TOT_I-50,-13)
