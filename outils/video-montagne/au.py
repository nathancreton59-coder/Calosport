import json,numpy as np,soundfile as sf
from scipy.signal import resample_poly,butter,sosfilt,fftconvolve
SR=48000;E=json.load(open("ev.json"));T=E["T"];P=T["P"];B=T["bridge"];N=int((T["end"])*SR);r=np.random.default_rng(3)
mus=np.zeros((N+SR*4,2));fx=np.zeros_like(mus);vo=np.zeros(N+SR*4)
def add(b,s,t,g=1,p=0):
    i=int(t*SR)
    if i<0 or i>=N:return
    s=s[:len(b)-i]; b[i:i+len(s),0]+=s*g*np.sqrt((1-p)/2)*1.2;b[i:i+len(s),1]+=s*g*np.sqrt((1+p)/2)*1.2
mt=lambda m:440*2**((m-69)/12)
def lp(x,f,k="low"):return sosfilt(butter(2,f,k,fs=SR,output="sos"),x)
def mar(m,d=.9):  # lame de bois
    t=np.arange(int(d*SR))/SR;f=mt(m);return (np.sin(2*np.pi*f*t)*np.exp(-t*5.5)+.28*np.sin(2*np.pi*f*3.93*t)*np.exp(-t*17)+.07*np.sin(2*np.pi*f*9.2*t)*np.exp(-t*45))*np.minimum(1,t/.002)
def pad(ms,d):
    t=np.arange(int((d+1.2)*SR))/SR;s=0
    for m in ms:
        for c in(-.05,.04):
            f=mt(m+c)
            for h in range(1,6):s=s+np.sin(2*np.pi*f*h*t+r.random()*6)/h**2.1
    e=np.minimum(1,t/.7)*np.minimum(1,np.maximum(0,(d+1.2-t)/1.2));return s*e/len(ms)
def kick():
    t=np.arange(int(.35*SR))/SR;return np.sin(2*np.pi*(48*t+3.2*(1-np.exp(-t*32))))*np.exp(-t*11)
def shk():
    t=np.arange(int(.09*SR))/SR;return lp(r.normal(size=len(t)),6500,"high")*np.exp(-t*55)*np.minimum(1,t/.006)
def bas(m,d):
    t=np.arange(int(d*SR))/SR;f=mt(m);return (np.sin(2*np.pi*f*t)+.3*np.sin(4*np.pi*f*t))*np.exp(-t*1.8)*np.minimum(1,t/.01)*np.minimum(1,(d-t)/.05)
bt=60/104;bar=4*bt;CH=[([62,66,69,73],38),([59,62,66,69],35),([55,59,62,66],43),([57,61,64,69],33)]
off=B[0]%bar  # la mesure tombe sur le premier pont
nb=int((T["end"])/bar)+2
for k in range(-1,nb):
    t0=off+k*bar;ch,b=CH[(k-round((B[0]-off)/bar))%4]
    lvl=sum(t0+.1>=x-bar/2 for x in B)
    if t0>P[14]["a"]+.2:continue
    dark=P[0]["b"]<t0<B[0]-.2
    add(mus,lp(pad([m-12 if dark else m for m in ch],bar),900 if dark else 1500+300*lvl),max(t0,0),.13)
    pat=[0,2,1,3,2,1,3,2]
    if not dark:
        for i in range(8):
            if lvl==0 and i%2 and t0>1:continue
            add(mus,mar(ch[pat[i]]+(12 if lvl>=3 and i%4==3 else 0)),t0+i*bt/2,.15*(1 if i%2==0 else .7),(-.35,.35)[i%2])
    if lvl>=1:
        add(mus,bas(b,bt*1.6),t0,.2);add(mus,bas(b,bt*1.2),t0+2.5*bt,.14)
    if lvl>=2:
        for i in(0,2):add(mus,kick(),t0+i*bt,.3)
    if lvl>=3:
        for i in range(8):add(mus,shk(),t0+i*bt/2,.05 if i%2 else .03,.2)
    if lvl>=5:
        for i,m in enumerate((81,78,76,74)):add(mus,mar(m,1.4),t0+i*bt,.09,.1)
fa=P[14]["a"]
for i,m in enumerate((50,62,66,69,74,78)):add(mus,mar(m,2.4),fa+.05+i*.045,.2)
add(mus,pad([50,62,66,69],1.6),fa,.15)
# effets
def whoosh(d,lo,hi):
    n=int(d*SR);x=r.normal(size=n);t=np.linspace(0,1,n);o=np.zeros(n);k=8
    for j in range(k):
        c=(j+.5)/k;f=lo*(hi/lo)**c;o+=sosfilt(butter(2,[f*.75,f*1.3],"band",fs=SR,output="sos"),x)*np.exp(-((t-c)/.13)**2)
    return o*np.sin(np.pi*t)**1.3
def thud():
    t=np.arange(int(.4*SR))/SR;return np.sin(2*np.pi*(95*t+1.4*(1-np.exp(-t*40))))*np.exp(-t*15)+.5*lp(r.normal(size=len(t)),1400)*np.exp(-t*55)+.35*np.sin(2*np.pi*410*t)*np.exp(-t*38)
def pop(f):
    t=np.arange(int(.12*SR))/SR;return np.sin(2*np.pi*(f*t+f*.5*t*t*6))*np.exp(-t*38)*np.minimum(1,t/.002)
def fall(f):
    t=np.arange(int(.45*SR))/SR;return np.sin(2*np.pi*(f*t-f*.75*t*t))*np.exp(-t*7)*np.minimum(1,t/.01)
l=-1
for w in sorted(E["falls"],key=lambda w:w["t"]):
    if w["t"]-l<.17:continue
    l=w["t"];add(fx,fall([587,494,440,392,330][w["k"]%5]*(.97+.06*r.random())),l,.055 if l<9.7 else .03,r.uniform(-.4,.4))
for k,b in enumerate(B):
    add(fx,pop(520+60*k),b-.95,.16);add(fx,whoosh(.5,400,2600),b-.42,.16);add(fx,thud(),b,.42)
    for i,m in enumerate((74,78,81)):add(fx,mar(m+[0,0,2,4,5][k]*0,1.2),b+.04+i*.06,.09)
for i in range(7):add(fx,pop(700+45*i),B[1]-.95+.45+i*.1,.07)
for q in(0,.13):add(fx,mar(86,.9)+.4*mar(93,.9),B[3]-.93+q,.1)
for i in range(5):add(fx,pop(330-20*i),P[2]["mid"]+i*.13,.1)
sc=[74,76,78,81,83,86]
for i,t in enumerate(sorted(E["tops"])):add(fx,mar(sc[min(i,99)%6],1),t,.06 if i>3 else .12,.25)
for a in(P[1]["b"]-.45,P[2]["mid"]-.6,P[13]["a"]+.1):add(fx,whoosh(.9,200,1100),a,.13)
add(fx,whoosh(1.0,300,3000),fa-.85,.16)
# voix
for p in P:
    a,s=sf.read(f"p{p['i']:02}.wav");a=resample_poly(a,SR,s);i=int(p["a"]*SR);vo[i:i+len(a)]+=a
vo=lp(vo,60,"high");vo/=np.sqrt(np.mean(vo[np.abs(vo)>.02]**2));vo=np.tanh(vo*.15*1.5)/1.5
# petite pièce
n=int(1.1*SR);t=np.arange(n)/SR
ir=np.stack([lp(r.normal(size=n),4500)*np.exp(-t*6) for _ in(0,1)],1);ir/=np.sqrt((ir**2).sum(0))
rv=lambda x,g:x+g*np.stack([fftconvolve(x[:,c],ir[:,c])[:len(x)] for c in(0,1)],1)
mus=rv(mus,.3);fx=rv(fx,.22)
env=lp(np.abs(vo),6)*1;du=1-.5*np.clip(env/.05,0,1)
def fin(x,name):
    x=x[:N].copy();f=int(1.0*SR);x[-f:]*=np.linspace(1,0,f)[:,None]**1.5;sf.write(name,x,SR,subtype="FLOAT")
v2=vo[:,None]*np.array([[1,1]])
fin(mus*du[:,None]*.55+fx*.85*(1-.25*np.clip(env/.05,0,1))[:,None]+v2*1.25,"mix.wav");fin(mus+fx,"novoix.wav")
rms=lambda x:20*np.log10(np.sqrt(np.mean(x[:N]**2))+1e-9);print("voix",rms(v2),"mus",rms(mus*du[:,None]),"fx",rms(fx))
