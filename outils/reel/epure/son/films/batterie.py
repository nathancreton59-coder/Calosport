# tension légère jusqu'au « non », puis motif en majeur dès qu'on branche ; tout est calé sur q = début de chaque phrase (secondes)
GAIN=6; BAISSE=-3
q=R["t"]; fin=q[23]+1.6
def motif(a,z,ac,db):
    n=0
    while a+n*2<z-.3:
        x=ac[n%len(ac)]; b=(a+n*2)*2
        pose("note/felt_piano",b,-16+db,x[0]-12,2.4,0,.6)
        for j,k in enumerate((0,1,2,1,3,1,2,1)): pose("note/felt_piano",b+j*.5,-23+db+(2 if j==0 else 0),(x+(x[0]+12,))[k],1.2,(-.3,.3)[j%2],.55)
        n+=1
def coeur(a,z,db):
    for i in range(int((z-a)*2)): pose("kick/deep",(a+i*.5)*2,db if i%2==0 else db-5)
motif(0,q[4]-.1,[(57,60,64),(53,57,60),(50,57,62)],-1); coeur(q[1],q[4]-.2,-18)
motif(q[4],q[11]-.1,[(57,60,64),(52,56,59),(53,57,60),(52,56,59)],-2); coeur(q[7],q[9]-.1,-19)
motif(q[12],q[14]-.1,[(53,57,60),(55,59,62)],-3)
motif(q[14],q[19],[(53,57,60),(55,59,62),(48,55,60),(57,60,64)],0); coeur(q[15],q[19],-17)
motif(q[19],q[22]-.1,[(53,57,60),(55,59,62)],0); coeur(q[19],q[22]-.2,-17)
motif(q[23],fin+2,[(48,55,64),(48,55,64)],1)
def e(i,t,db,**k): br(i,t*30,db,**k)
for i in range(8): e("click/tink",.3+i*.16,-24)
e("hit/drop",1.65,-18,salle=.4)
for i in range(3): e("knock/soft",q[1]+.03+i*.17,-13)
e("whoosh/pass",q[2]-.1,-17,dur=.6); d=q[3]-q[2]
for i in range(3): e("thump/soft",q[2]+(i+.5)*d/3.3,-12); e("click/soft",q[2]+(i+.75)*d/3.3,-18)
e("pop/soft",q[3]+.25,-15); m=q[3]+(q[4]-q[3])*.5; e("whoosh/soft",m,-18); e("click/thock",m+.55,-13); e("notify/mid_tine",m+.65,-20)
e("whoosh/low",q[4]-.1,-16,dur=.8); e("glass/set",q[5]+.15,-17); e("slide/paper",q[6]-.05,-21); e("glass/clink",q[6]+.25,-24); e("slide/sweep",q[7]-.05,-20)
for i in range(6): e("click/tink",q[7]+.1+i*(q[8]-q[7])/6,-21)
e("hit/drop",q[8],-12,salle=.4); e("slide/sweep",q[9]-.05,-20)
for i in range(3): e("click/soft",q[9]+.2+i*.22,-19)
e("thump/soft",q[10],-8); e("whoosh_fast/whip",q[11]-.03,-14); e("whoosh/soft",q[12]-.1,-17); e("pop/pluck",q[12]+.15,-15)
for x in (.25,.65,1.05): e("pop/soft",q[13]+x,-13)
e("whoosh/soft",q[14]-.2,-17); e("click/thock",q[14]+.25,-10); e("success/fifth",q[14]+.35,-20)
e("whoosh/soft",q[15]-.05,-20); e("glass/set",q[15]+.1,-18); e("click/thock",q[15]+.95,-13)
for i in range(6): e("pop/bubble",q[15]+1.05+i*.2,-25)
e("whoosh/long",q[17],-22,dur=1.5); e("notify/mid_tine",q[18],-18); e("slide/sweep",q[19],-19); e("knock/soft",q[20]+.03,-11); e("click/thock",q[20]+.25,-15)
e("whoosh/soft",q[21],-20); e("success/fifth",q[21]+.78,-18); e("whoosh/soft",q[23]-.2,-17); e("click/thock",q[23]+.3,-9); e("success/rise",q[23]+.5,-18); e("whoosh/long",fin,-22,dur=1.4)
