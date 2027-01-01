# nappe de piano sombre jusqu'au « recalcul » (25,2 s), puis le même motif en majeur avec une pulsation ; bruitages calés sur les images (secondes)
GAIN=6; BAISSE=-3
s=lambda x:x*30
def motif(a,z,ac,db):
    n=0
    while a+n*2<z-.3:
        x=ac[n%len(ac)]; b=(a+n*2)*2
        pose("note/felt_piano",b,-16+db,x[0]-12,2.4,0,.6)
        for j,k in enumerate((0,1,2,1,3,1,2,1)): pose("note/felt_piano",b+j*.5,-23+db+(2 if j==0 else 0),(x+(x[0]+12,))[k],1.2,(-.3,.3)[j%2],.55)
        n+=1
def coeur(a,z,db):
    for i in range(int((z-a)*2)): pose("kick/deep",(a+i*.5)*2,db if i%2==0 else db-5)
motif(0,18.7,[(57,60,64),(53,57,60),(50,57,62),(52,56,59)],-1); coeur(0,6,-19); coeur(11.1,18.6,-20)
motif(19.4,25,[(53,57,60),(52,56,59)],-3); coeur(22.3,25,-17)
motif(25.2,36.2,[(53,57,60),(55,59,62),(48,55,60),(57,60,64)],0); coeur(29.7,36.2,-17)
for i in range(13): pose("hat/closed",(29.7+i*.5+.25)*2,-31)
motif(36.9,40.2,[(48,55,64),(48,55,64)],1)
def e(i,t,db,**k): br(i,s(t),db,**k)
e("whoosh/soft",.0,-20); e("whoosh/low",2.1,-14,dur=.9); e("notify/mid_wood",2.25,-20); e("hit/drop",3.52,-16,salle=.4); e("click/soft",4.35,-16); e("click/soft",5.25,-16)
e("whoosh_fast/whip",6.3,-14); e("whoosh/pass",6.75,-16,dur=.6); e("glass/clink",7.72,-24); e("glass/set",7.85,-17); e("slide/paper",8.3,-22); e("hit/drop",9.55,-20)
for t in (11.05,12.5,13.85): e("slide/sweep",t,-20)
for t in (11.6,13.05): e("notify/mid_tine",t,-22)
e("whoosh/fast",14.85,-18); e("thump/soft",15.2,-5); e("whoosh/soft",15.65,-20)
for i in range(4): e("knock/soft",16.95+i*.22,-13)
e("click/thock",17.8,-15); e("riser/snatch",18.2,-22,dur=.5); e("whoosh/soft",19.35,-18); e("pop/soft",19.9,-15); e("thump/soft",21.5,-8)
for i in range(7): e("click/tink",22.7+i*.34,-22)
e("whoosh/low",25.05,-16,dur=.9); [e("drip/plink",25.4+i*1.25,-20,salle=.5) for i in range(3)]; e("pop/pluck",27.35,-14); e("whoosh/long",28.3,-20,dur=1.3); e("notify/motif",29.35,-19)
e("slide/sweep",29.65,-20); e("click/soft",30.3,-14); e("notify/mid_tine",30.75,-18); e("notify/mid_tine",32.0,-21); e("notify/mid_tine",32.5,-21)
for i in range(7): e("pop/bubble",33.3+i*.07,-25)
e("whoosh/soft",34.1,-22); e("success/fifth",34.6,-19); e("whoosh/long",36.9,-19,dur=1.6); e("success/rise",38.6,-17)
