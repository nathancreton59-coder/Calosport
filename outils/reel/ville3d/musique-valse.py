# Musique du Reel : petite valse de jeu vidéo, flûte douce et notes pincées, sans batterie ni basse (air original)
# Une mesure = 3 temps = 28 images, soit 2 « b » du montage : les coupes tombent sur la mesure ou sur ses quarts.
P3=2/3; VAL=[(69,1),(76,.5),(75,.5),(76,1), (72,1.5),(71,.5),(69,1), (74,1),(77,.5),(76,.5),(74,1), (69,2),(0,1), (68,1),(71,.5),(74,.5),(77,1), (76,1.5),(74,.5),(71,1), (72,.5),(74,.5),(72,.5),(71,.5),(69,1), (64,2),(0,1),
 (81,1),(79,.5),(77,.5),(72,1), (77,1.5),(79,.5),(81,1), (79,1),(76,.5),(72,.5),(67,1), (72,1.5),(74,.5),(76,1), (77,.5),(76,.5),(77,.5),(74,.5),(69,1), (68,.5),(71,.5),(76,1),(74,1), (72,1),(71,.5),(68,.5),(69,1), (69,2),(0,1)]
GRI=["Am","Am","Dm","Dm","E","E","Am","Am","F","F","C","C","Dm","E","Am","Am"]; HAR={"Am":(57,60,64),"Dm":(50,57,65),"E":(52,56,62),"F":(53,57,60),"C":(55,60,64)}
def flute(b,m,d,db,pan=0.,salle=.5,souffle=.05):         # sons purs, un peu de souffle, vibrato qui arrive après l'attaque
    s=d*P3*B+.07; n=int(s*SR); t=np.arange(n)/SR; h=440*2**((m-69)/12)*(1-.012*np.exp(-t/.018)+.0045*np.minimum(1,t/.35)*np.sin(2*np.pi*5.3*t)); w=2*np.pi*np.cumsum(h)/SR
    y=np.sin(w)+.16*np.sin(2*w)+.07*np.sin(3*w)+.02*np.sin(4*w); y+=souffle*sosfilt(butter(2,(900,3800),"band",fs=SR,output="sos"),rng.standard_normal(n))*(1+3*np.exp(-t/.03)); e=np.minimum(1,t/.018)*np.minimum(1,(s-t)/.07)*(.82+.18*np.exp(-t/.12)); y*=e
    i=int(b*B*SR); y=y[:max(0,len(MUS)-i)]; x=y[:,None]*10**(db/20)*np.array([np.cos((pan+1)*np.pi/4),np.sin((pan+1)*np.pi/4)]); MUS[i:i+len(x)]+=x; REV[i:i+len(x)]+=x*salle
_l=[]; _k=0
for m,d in VAL: _l.append((_k,m,d)); _k+=d
def valse(a,z,db=0,chant=1.,accomp=True,dt=0,double=False):   # la valse entre deux moments (en « b ») ; elle suit toujours la même grille
    for tour in range(int(z//32)+1):
        for k,m,d in _l:
            b=tour*32+k*P3
            if m and chant and a-1e-6<=b<z-.05: flute(b,m+dt,min(d,(z-b)/P3),-17+db); double and flute(b,m+dt-12,min(d,(z-b)/P3),-27+db,.35,.6,0)
        for i,ac in enumerate(GRI):
            for j in range(3):
                b=tour*32+i*2+j*P3; c=HAR[ac]
                if accomp and a-1e-6<=b<z-.05:
                    if j==0: pose("note/soft_pluck",b,-22+db,c[0],.5,-.15,.35); pose("note/mallet_synth",b,-28+db,c[0]+12,.35,.2,.4)
                    else: [pose("note/soft_pluck",b+q*.012,-27+db,x+(12 if x<55 else 0),.28,(-.35,.35)[q],.35) for q,x in enumerate(c[1:])]
q=lambda f:f/14
JE,SI,VI,FZ=C[JEUDI],P[SIX],R["ville"],R["total"]
valse(0,q(P[PIG]),0)                                                 # la ville, le gars du lundi, la mamie, Léa
valse(q(P[PIG]),q(C[PIG]),1,chant=0)                                  # les pigeons : l'accompagnement seul, sur la pointe des pieds
valse(q(P[FORT]),q(P[JEUDI]),0,double=True)                          # le pigeon musclé : la flûte doublée à l'octave
[pose("clock/tick",b+j,-13 if j else -10,salle=.5) for b in range(int(np.ceil(q(P[JEUDI]))),int(q(JE))) for j in (0,.5)]   # jeudi : plus qu'une horloge
flute(q(JE)+.05,75,1.2,-15); flute(q(JE)+.05,69,1.2,-19); flute(q(JE)+.05,66,1.2,-20)
valse(q(P[COURT]),q(R["double"]-3),1,double=True)                     # il y va
[flute(q(R["double"]+5)+i*.9,m,1.6,-20) for i,m in enumerate((76,74,71))]   # au ralenti
valse(q(R["double"]+16),q(SI),1,double=True); valse(q(SI),q(P[CHAT]),0); valse(q(P[CHAT]),q(VI-6),0,chant=0)
valse(q(VI),q(FZ-30),1,double=True); [flute(q(FZ-28)+i*.02,m,2.6,-19-i,(-.3,0,.3)[i]) for i,m in enumerate((81,76,72))]; pose("note/music_box",q(FZ-28),-20,93,1.5,0,.6)
MUS*=10**(5/20)
