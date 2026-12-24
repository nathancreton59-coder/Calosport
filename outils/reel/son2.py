# Musiques des Reels originaux, fabriquées de zéro (aucun échantillon, aucun air existant), calées sur les images.
# python3 son2.py sortie.wav courgette|quiz|squats|match
import numpy as np, sys, wave
SR = 48000; REEL = sys.argv[2]; D = 23.0 if REEL == "squats" else 22.0; N = int(SR * D); mix = np.zeros((N, 2)); rng = np.random.default_rng(7)
f = lambda i: i / 30
hz = lambda m: 440 * 2 ** ((m - 69) / 12)
T = lambda d: np.arange(int(SR * d)) / SR
def put(x, t, g=1.0, pan=0.0):
    i = int(t * SR); x = x[: max(0, N - i)]; mix[i:i+len(x), 0] += x * g * (1 - max(0, pan)); mix[i:i+len(x), 1] += x * g * (1 + min(0, pan))
def fin(x, a=.003, r=.03):
    n, m = max(1, int(SR*a)), max(1, int(SR*r)); x[:n] *= np.linspace(0, 1, n); x[-m:] *= np.linspace(1, 0, m); return x
def bande(x, lo, hi):   # filtre passe-bande simple (FFT)
    F = np.fft.rfft(x); q = np.fft.rfftfreq(len(x), 1/SR); F *= 1/(1+(q/hi)**4) * (1 - 1/(1+(q/max(lo, 1))**4)); return np.fft.irfft(F, len(x))
bruit = lambda d: rng.standard_normal(int(SR*d))
def marimba(m, d=.5): t = T(d); w = 2*np.pi*hz(m)*t; return fin(np.sin(w)*np.exp(-t*7) + .35*np.sin(4*w)*np.exp(-t*22))
def corde(m, d=.35): t = T(d); w = 2*np.pi*hz(m)*t; return fin(sum(np.sin(k*w)/k*np.exp(-t*(5+3*k)) for k in range(1, 7)))
def carre(m, d=.2, r=.5): t = T(d); w = 2*np.pi*hz(m)*t; return fin(sum(np.sin(k*w)/k for k in (1, 3, 5, 7))*np.exp(-t*4*r))
def basse(m, d=.42): t = T(d); w = 2*np.pi*hz(m)*t; return fin((np.sin(w)+.35*np.sin(2*w)+.15*np.sin(3*w))*np.exp(-t*4), r=.05)
def orgue(m, d): t = T(d); w = 2*np.pi*hz(m)*t; v = 1+.05*np.sin(2*np.pi*5.2*t); return fin(sum(a*np.sin(k*w) for k, a in ((.5,.5),(1,1),(2,.55),(3,.3),(4,.25),(6,.12)))*v, .06, .18)
def cuivre(m, d=.4): t = T(d); w = 2*np.pi*hz(m)*t; e = np.minimum(1, t/.03); return fin(sum(np.sin(k*w)/k*np.exp(-((k-1)*.10)*(1.5-e)) for k in range(1, 12))*e, .01, .08)
def cloche(m, d=2.2): t = T(d); w = 2*np.pi*hz(m)*t; return fin(sum(a*np.sin(k*w)*np.exp(-t*q) for k, a, q in ((1,1,1.6),(2.0,.6,2.2),(2.76,.5,3),(5.4,.25,6))))
def kick(): t = T(.32); return fin(np.sin(2*np.pi*(48*t+95*(1-np.exp(-t*32))/32))*np.exp(-t*12))
def tom(h=95): t = T(.4); return fin(np.sin(2*np.pi*(h*t+h*.6*(1-np.exp(-t*20))/20))*np.exp(-t*8) + .06*bruit(.4)*np.exp(-t*40))
def clap(d=.17): t = T(d); return fin(bande(bruit(d), 900, 6000)*np.exp(-t*28)*1.6)
def tss(d=.05): t = T(d); return fin(bande(bruit(d), 6000, 16000)*np.exp(-t*80)*2)
def tic(h=1500): t = T(.05); return fin(np.sin(2*np.pi*h*t)*np.exp(-t*110), r=.01)
def glisse(a, b, d): t = T(d); h = hz(a)*(hz(b)/hz(a))**(t/d); p = 2*np.pi*np.cumsum(h)/SR; return fin(np.sin(p)+.3*np.sin(2*p)+.12*np.sin(3*p), .05, .08)

if REEL == "courgette":
    # Orgue solennel (tonalité mineure), glas ; arrêt net ; chanson joyeuse ; retour de l'orgue pour la chute
    for i, (a, d) in enumerate((((36, 60, 63, 67), 2.5), ((32, 60, 63, 68), 2.0), ((31, 59, 62, 67), 2.15))):
        for m in a: put(orgue(m, d + .1), (0, 2.5, 4.5)[i], .16)
    for t in (0, 2.5, 4.5): put(cloche(48), t, .5)
    for i, m in enumerate((72, 70, 68, 67)): put(orgue(m, .6), .4 + i*.5, .1)
    put(glisse(74, 30, .45), 6.45, .5); put(bande(bruit(.3), 500, 5000)*np.hanning(int(SR*.3)), 6.5, .5)     # bras du tourne-disque
    put(kick(), f(200), 1); put(glisse(50, 79, .3), f(206), .3)
    ACC = [(48, (60, 64, 67)), (43, (59, 62, 67)), (45, (60, 64, 69)), (41, (60, 65, 69))]
    MEL = [72, 0, 76, 79, 0, 76, 74, 72, 71, 0, 74, 79, 0, 74, 71, 0, 72, 0, 76, 81, 0, 79, 76, 0, 77, 76, 74, 72, 74, 0, 79, 0]
    t0 = f(230)
    for b in range(18):
        t = t0 + b*.5; ba, ac = ACC[b // 4 % 4]; put(kick(), t, .7) if b % 2 == 0 else put(clap(), t, .3)
        put(basse(ba if b % 2 == 0 else ba+7), t, .5)
        for m in ac: put(corde(m, .22), t+.25, .13, .3)
        for j in range(2):
            m = MEL[(b*2+j) % 32]; put(tss(), t+j*.25, .1)
            if m: put(marimba(m), t+j*.25, .4, -.15)
    for s in (257, 303, 365): put(tic(), f(s), .5)
    put(bande(bruit(2.5), 3000, 11000)*fin(np.ones(int(SR*2.5)), .15, .2), f(425), .1)                       # poêle qui grésille
    for i, (a, d) in enumerate((((36, 60, 63, 67), 2.0), ((31, 59, 62, 67), 1.5), ((36, 60, 63, 67), 1.8))):
        for m in a: put(orgue(m, d), f(500) + (0, 2, 3.5)[i], .15)
    put(cloche(48), f(500), .5); put(cloche(48), f(515), .4)
    for i in range(3): put(marimba((79, 76, 72)[i]), f(524+i*5), .3); 
    put(cloche(84, 1.2), f(545), .16)
elif REEL == "quiz":
    # Jeu télé rétro : tic-tac, suspense qui monte, jingle de réponse
    for r in range(3):
        t0 = r*5.0
        for b in range(6):
            t = t0+b*.5; put(tic(1900 if b % 2 else 1400), t, .5); put(kick(), t, .55 if b % 2 == 0 else .3)
            for j in range(4): put(carre((45, 45, 48, 47)[j] + b//2, .1), t+j*.125, .16, (-.3, .3)[j % 2]); 
            put(carre(69+b//2, .08), t+.25, .08)
        for i in range(8): put(clap(.08), t0+2.5+i*.0625, .08+i*.035)                                        # roulement
        piege = r == 2; notes = (72, 76, 79, 84) if not piege else (67, 66, 65, 64)
        for i, m in enumerate(notes): put((carre(m, .3 if i < 3 else .8) if not piege else cuivre(m, .3 if i < 3 else .8)), t0+3+i*(.09 if not piege else .22), .24)
        put(kick(), t0+3, .9); put(cloche(84, 1), t0+3, .18 if not piege else 0)
        for b in range(4): put(basse((48, 48, 43, 43)[b]), t0+3+b*.5, .4); put(clap(), t0+3.25+b*.5, .2)
    MEL = [72, 76, 79, 76, 81, 79, 76, 72, 74, 77, 81, 77, 79, 77, 74, 71]
    for b in range(14):
        t = 15+b*.5; put(kick(), t, .75); put(basse((48, 45, 41, 43)[b//2 % 4]), t, .45); put(clap(), t+.25, .2) if b % 2 else None
        for j in range(2): put(carre(MEL[(b*2+j) % 16], .2), t+j*.25, .17, (-.2, .2)[j]); put(tss(), t+j*.25+.125, .12)
    for m in (72, 76, 79): put(carre(m, .5), f(555), .1)
elif REEL == "squats":
    # Électro : le son descend quand on descend, remonte quand on remonte ; une note plus haute à chaque répétition
    for b in range(46):
        t = b*.5; seul = 34 <= b < 37
        put(kick(), t, .85); put(tss(.06), t+.25, .3)
        if b % 2: put(clap(), t, .28)
        for j in range(4):
            if j: put(basse((45, 45, 41, 43)[b//6 % 4], .14), t+j*.125, .3)
    for i, m in enumerate((69, 69, 81)): put(marimba(m), .5+i*.5, .5)
    for r in range(5):
        t0 = 2+r*3; h = (0, 2, 3, 5, 7)[r]
        put(glisse(64+h, 52+h, 2.0), t0, .17); put(glisse(52+h, 69+h, 1.0), t0+2, .24)
        put(cloche(76+h, .8), t0+2, .3); put(marimba(81+h), t0, .5); put(marimba(76+h), t0+1, .3)
        for j in range(4): put(marimba((57, 60, 64, 69)[j]+h, .25), t0+2+j*.25, .25, (-.3, .3)[j % 2])
    for i, m in enumerate((76, 81, 85, 88)): put(cuivre(m, .22 if i < 3 else .8), 17+i*.125, .2)
    ARP = (69, 72, 76, 79, 76, 72, 69, 64)
    for j in range(20): put(marimba(ARP[j % 8], .3), 18.5+j*.25, .26, (-.3, .3)[j % 2])
else:
    # Stade : foule, tambours, sifflet, fanfare à chaque but
    foule = bande(bruit(D), 250, 1700); env = np.full(N, .16)
    def houle(t, d, g):
        i, n = int(t*SR), int(d*SR); n = min(n, N-i); x = np.linspace(0, 1, n); env[i:i+n] += g*np.minimum(1, x*12)*(1-x)**1.3
    for a in (270, 319, 409, 465): houle(f(a), 3.0, .75)
    for a in (75, 150): houle(f(a), 1.6, .3)
    env[int(f(540)*SR):] *= .5; mix += np.stack([foule*env, np.roll(foule, 900)*env], 1)*.55
    def ohh(t):   # « oooh » déçu
        for m in (55, 59, 62): put(glisse(m, m-5, 1.0), t, .1, rng.uniform(-.4, .4))
    def sifflet(t, d): x = T(d); put(fin(np.sin(2*np.pi*2750*x+3*np.sin(2*np.pi*38*x))+.5*np.sin(2*np.pi*2920*x)), t, .13)
    sifflet(0.02, .35)
    for t, d in ((15.5, .16), (15.75, .16), (16.0, .7)): sifflet(t, d)
    for m in range(11):          # une mesure de tambours = 2 s
        t = m*2.0
        for d, h in ((0, 80), (.5, 80), (.75, 95), (1.0, 80), (1.5, 110), (1.75, 110)): put(tom(h), t+d, .8)
        for d in (.25, 1.25): put(clap(), t+d, .35)
        for j in range(8): put(tss(), t+j*.25, .1)
    ohh(f(75)); ohh(f(150))
    for i, m in enumerate((55, 55, 60)): put(cuivre(m, .22 if i < 2 else .7), 6.5+i*.25, .25)
    for k, a in enumerate((270, 319, 409)):
        for i, m in enumerate((60, 64, 67, 72)):
            put(cuivre(m+2*k, .14 if i < 3 else .75), f(a)+i*.11, .27)
        for m in (64, 67): put(cuivre(m+2*k, .7), f(a)+.33, .13)
    for i, (m, d) in enumerate(((67, .25), (67, .25), (72, .5), (71, .25), (72, .25), (76, .9))):
        put(cuivre(m, d), 15.75+[0, .25, .5, 1.0, 1.25, 1.5][i]+.25, .26); put(cuivre(m-8 if m != 71 else 62, d), 15.75+[0, .25, .5, 1.0, 1.25, 1.5][i]+.25, .12)
    for i, m in enumerate((60, 64, 67, 72, 67, 72)): put(cuivre(m, .3), 18+i*.5, .16)
mix = np.tanh(mix*1.05); mix *= .8/np.abs(mix).max(); mix[-int(.02*SR):] *= np.linspace(1, 0, int(.02*SR))[:, None]
w = wave.open(sys.argv[1], "wb"); w.setnchannels(2); w.setsampwidth(2); w.setframerate(SR); w.writeframes((mix*32767).astype("<i2").tobytes()); w.close()
