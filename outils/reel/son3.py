# Musiques de la deuxième série, fabriquées de zéro (aucun échantillon, aucun air existant), calées sur les images.
# python3 son3.py sortie.wav resolution|roulette|docu|sms|beat|oubli
import numpy as np, sys, wave
SR = 48000; REEL = sys.argv[2]; D = {"resolution": 23.0, "sms": 23.0, "oubli": 23.0, "roulette": 20.0}.get(REEL, 22.0); N = int(SR * D); mix = np.zeros((N, 2)); rng = np.random.default_rng(7)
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

def piano(m, d=1.6): t = T(d); w = 2*np.pi*hz(m)*t; return fin((np.sin(w)+.28*np.sin(2*w)*np.exp(-t*3)+.1*np.sin(14*w)*np.exp(-t*30))*np.exp(-t*1.7)*(1+.12*np.sin(2*np.pi*4.3*t)), .006, .2)
def flute(m, d, g=0): t = T(d); h = hz(m)*2**(g*np.minimum(1, t/d)/12)*(1+.006*np.sin(2*np.pi*5*t)*np.minimum(1, t*2)); p = 2*np.pi*np.cumsum(h)/SR; return fin(np.sin(p)+.2*np.sin(2*p)+.05*bande(bruit(d), 800, 4000), .08, .2)
def boite(m, d=.8): t = T(d); w = 2*np.pi*hz(m)*t; return fin((np.sin(w)+.4*np.sin(3.01*w)*np.exp(-t*9)+.2*np.sin(6.2*w)*np.exp(-t*18))*np.exp(-t*5))
def pop(a=62, b=81, d=.09): return glisse(a, b, d)*np.exp(-T(d)*14)

if REEL == "resolution":
    # Feux d'artifice et décompte ; boîte à musique qui s'essouffle jour après jour ; puis le vrai départ
    for i in range(4): put(carre(81 if i < 3 else 93, .16 if i < 3 else .3), i*.5, .16)
    for t0, h in ((.12, .5), (.75, .35), (1.3, .4)):
        put(glisse(70, 95, .3), max(0, t0-.12), .05); x = bruit(.9); put(fin(bande(x, 60, 1800)*np.exp(-T(.9)*6)), t0+.18, h, .3); put(fin(bande(bruit(.8), 4000, 12000)*np.exp(-T(.8)*5)), t0+.3, h*.4, -.3)
    MOT = (72, 76, 79, 84, 81, 79)
    for j, (bas, pas) in enumerate(((0, .125), (-.6, .135), (-2.2, .155), (-4.5, .19), (-9, .26))):
        for i, m in enumerate(MOT):
            if i*pas < .95: put(boite(m+bas-(i*.25*j/2)), 2+j+i*pas, .42)
        put(basse(48+bas, .8), 2+j, .35); put(tic(1100-150*j), 2+j, .3)
    put(kick(), 7, 1); put(kick(), f(238), 1); put(glisse(48, 72, .6), 8.35, .2)
    ACC = [(48, (60, 64, 67)), (43, (59, 62, 67)), (45, (60, 64, 69)), (41, (60, 65, 69))]
    MEL = [79, 0, 76, 79, 84, 0, 83, 79, 81, 0, 79, 76, 77, 0, 79, 0]
    for b in range(28):
        t = 9+b*.5; ba, ac = ACC[b//4 % 4]; put(kick(), t, .85); put(basse(ba), t, .45); put(basse(ba+12, .2), t+.25, .25); put(tss(), t+.25, .22)
        if b % 2: put(clap(), t, .3)
        for m in ac: put(corde(m, .2), t+.25, .1, .3)
        for j in range(2):
            m = MEL[(b*2+j) % 16]
            if m and b >= 4: put(marimba(m), t+j*.25, .34, -.2)
    for s in (284, 304, 324, 344, 364, 459, 479): put(tic(), f(s), .5)
    for i, m in enumerate((79, 84, 88)): put(cloche(m, .9), f(482)+i*.09, .14)
elif REEL == "roulette":
    # Machine à sous : un cliquetis par plat, la tension monte, puis le jackpot
    G = (60, 63, 65, 67, 70, 72); B = 16/30
    for n in range(98):
        t = n*4/30; s = 0 if n < 33 else 2 if n < 65 else 5; put(tic(900+(n % 4 == 0)*500), t, .42); put(carre(G[(n*5) % 6]+s, .09), t, .11, (-.4, .4)[n % 2])
    for b in range(25):
        t = b*B
        if t < 12.9:
            s = 0 if b < 8 else 2 if b < 16 else 5; put(kick(), t, .85); put(basse((36, 36, 39, 41)[b % 4]+s+12, .3), t, .45); put(tss(), t+B/2, .3)
            if b % 2: put(clap(), t, .3)
    put(bande(bruit(2.6), 1500, 9000)*np.linspace(0, 1, int(SR*2.6))**2, 10.4, .16)
    put(kick(), 13, 1); put(clap(.3), 13, .6)
    for i, m in enumerate((72, 76, 79, 84, 88, 91)): put(cloche(m, 1.1), 13+i*.07, .2)
    ME = (72, 76, 79, 76, 81, 79, 76, 74)
    for b in range(11):
        t = 14.4+b*B
        if t > 19.5: break
        put(kick(), t, .7); put(basse((48, 45, 41, 43)[b//2 % 4], .4), t, .45); put(clap(), t+B/2, .22)
        for j in range(2): put(marimba(ME[(b*2+j) % 8]), t+j*B/2, .34, (-.2, .2)[j])
    put(tic(), f(450), .5)
elif REEL == "docu":
    # Savane : grillons, tambours légers, kalimba et flûte ; coup de théâtre sur la chute
    t = T(D); gr = np.sin(2*np.pi*4300*t)*(np.sin(2*np.pi*27*t) > .2)*(np.sin(2*np.pi*.9*t) > .1); gr[int(11*SR):int(12.5*SR)] = 0; mix += np.stack([gr, np.roll(gr, 7000)], 1)*.014
    P = (57, 60, 62, 64, 67, 69, 72); K = (0, 3, 5, 4, 2, 3, 6, 5, 1, 3, 4, 2, 0, 2, 3, 1)
    for b in range(37):
        t0 = b*.6
        if 10.9 < t0 < 12.4 : continue
        for d, h, g in ((0, 82, .5), (.225, 150, .22), (.3, 120, .3), (.45, 150, .22)): put(tom(h), t0+d, g*(1.2 if t0 > 12.4 else 1))
        for j in range(2):
            if t0 > 1: put(boite(P[K[(b*2+j) % 16]]+12, .7), t0+j*.3, .26, (-.35, .35)[j])
        if t0 > 12.4: put(basse((45, 45, 41, 43)[b//2 % 4], .5), t0, .4); put(tss(), t0+.3, .2)
    put(flute(69, 1.6, 3), .3, .13); put(flute(72, 1.4, -5), 4.6, .13); put(flute(64, 1.8, 3), 6.7, .13); put(flute(60, 1.2, -4), 9.3, .12)
    put(tom(60), 11, 1.3); put(kick(), 11, 1); put(cuivre(45, .9), 11, .2); put(cuivre(39, .9), 11, .16)
    for i in range(3): put(tic(700), 11.6+i*.25, .25)
    for s in (224, 280): put(pop(), f(s), .5)
    put(tic(), f(420), .55); put(flute(69, 1.6, 3), 16.1, .13)
elif REEL == "oubli":
    # Suspense comique : pas de loup en pizzicato, tic-tac et poches qu'on tâte, de plus en plus vite ; arrêt net sur les chaussons
    Q = [(0, 26), (45, 70), (90, 110), (125, 141), (155, 167), (178, 188), (198, 222)]
    LIGNE = (45, 48, 47, 51, 45, 48, 52, 51)
    t, n = 0.0, 0
    while t < f(243):                                   # le pas s'accélère
        pas = .25 - .11*min(1, t/7.4); put(corde(LIGNE[n % 8]+(12 if n % 2 else 0), .16), t, .42, (-.2, .2)[n % 2]); put(tic(1700 if n % 2 else 1150), t, .18)
        if n % 4 == 0: put(kick(), t, .45)
        t += pas; n += 1
    for i, (a, r) in enumerate(Q):
        put(pop(58, 76), f(a), .45); put(cuivre(57+i, .13), f(a), .1)
        for k in range(a+3, r, 4): put(fin(bande(bruit(.05), 300, 2200)*np.exp(-T(.05)*60)), f(k), .5, (-.3, .3)[k % 2])   # il tâte ses poches
        if i < 6: put(cloche(79+i, .5), f(r), .16); put(marimba(79+i, .3), f(r), .35)
        else:
            for k, m in enumerate((52, 46)): put(cuivre(m, .22), f(r)+k*.2, .3)
    for i, m in enumerate((60, 64, 67, 72)): put(cuivre(m, .13 if i < 3 else .6), f(243)+i*.12, .24)
    put(fin(bande(bruit(.25), 80, 900)*np.exp(-T(.25)*14)), f(262), 1.2)                                       # la porte
    for b in range(2):                                  # la salle : gros son... coupé net
        for j in range(4): put(basse(33+(0, 0, 3, 5)[j], .12), f(288)+b*.5+j*.125, .8)
        put(kick(), f(288)+b*.5, 1); put(clap(), f(288)+b*.5+.25, .45)
    put(glisse(74, 28, .4), f(318)-.05, .5); put(bande(bruit(.25), 600, 5000)*np.hanning(int(SR*.25)), f(318)-.03, .5)
    for i, m in enumerate((58, 57, 56)): put(cuivre(m, .26), f(322)+i*.3, .3)
    put(glisse(55, 53.5, .85)*.5, f(322)+.9, .3); put(cuivre(55, .85), f(322)+.9, .3)
    put(piano(60, 1.2), f(366), .25); put(piano(64, 1.2), f(388), .25); put(piano(67, 1.2), f(388), .25)
    ACC = [(45, (69, 72, 76)), (41, (65, 69, 72)), (48, (67, 72, 76)), (43, (67, 71, 74))]; ME = (81, 0, 84, 81, 0, 79, 81, 0, 76, 0, 79, 81, 84, 0, 83, 79)
    for b in range(19):
        t = f(414)+b*.5; ba, ac = ACC[b//4 % 4]; put(kick(), t, .85); put(clap(), t, .3) if b % 2 else None; put(tss(), t+.25, .25)
        for j, d in enumerate((0, .1875, .375)): put(basse(ba+(0, 12, 0)[j], .16), t+d, .42)
        for m in ac: put(corde(m, .16), t+.25, .11, .3)
        for j in range(2):
            m = ME[(b*2+j) % 16]
            if m: put(marimba(m), t+j*.25, .3, -.2)
    put(tic(), f(438), .6); put(cloche(88, .8), f(440), .16); put(tic(), f(516), .55)
elif REEL == "sms":
    # Lofi tranquille, petits « pop » à chaque message
    B = .75; ACC = [(41, (60, 64, 67, 69)), (40, (59, 62, 67, 71)), (38, (60, 65, 69, 72)), (43, (59, 65, 69, 74))]
    cr = bande(bruit(D), 1500, 7000)*.008; cl = np.zeros(N); cl[rng.integers(0, N, 150)] = rng.uniform(.05, .25, 150); mix += (cr+bande(cl, 800, 9000)*1.2)[:, None]
    for b in range(31):
        t0 = b*B; ba, ac = ACC[b//4 % 4]
        if b % 4 in (0,): put(basse(ba, 1.0), t0, .5)
        if b % 4 == 2: put(basse(ba+7, .6), t0+B/2, .32)
        if b % 2 == 0:
            for i, m in enumerate(ac): put(piano(m), t0+i*.018, .13, (-.3, -.1, .1, .3)[i])
        if b % 4 in (0, 2): put(kick(), t0+(0 if b % 4 == 0 else B/2), .6)
        if b % 2: put(bande(clap(), 300, 3500), t0, .5)
        put(tss(), t0, .12); put(tss(), t0+B*.58, .09)
        if b >= 13: put(boite((76, 79, 84, 81, 77, 76, 72, 74)[b % 8], .9), t0+B*.58, .15)
    for s, q in ((0, 'j'), (34, 'm'), (60, 'j'), (102, 'm'), (138, 'j'), (172, 'j'), (208, 'm'), (244, 'j'), (516, 'j'), (540, 'j'), (562, 'm')): put(pop(64, 83) if q == 'j' else pop(74, 60), f(s), .6)
    for i, m in enumerate((67, 63, 58)): put(boite(m, .7), f(284)+i*.16, .4)
    for i, m in enumerate((60, 64, 67)): put(boite(m+7, .7), f(499)+i*.1, .3)
    put(tic(), f(376), .3)
else:
    # Chaque ingrédient joue son motif (les mêmes que PADS dans reels2.js), un de plus toutes les 2 s
    S16 = .125
    def oeuf(): t = T(.09); x = kick(); c = fin(bande(bruit(.09), 1800, 8000)*np.exp(-t*60)); x[:len(c)] += c*1.1; return x
    def feuille(): t = T(.11); return fin(bande(bruit(.11), 2500, 9000)*np.exp(-t*30)*(1+.8*np.sin(2*np.pi*70*t))*1.5)
    def couteau(): t = T(.16); x = clap(.16)*.9; x += np.sin(2*np.pi*920*t)*np.exp(-t*60)*.6; return x
    def poele(m): d = .24; t = T(d); return basse(m, d)*1.1 + fin(bande(bruit(d), 4500, 13000)*np.exp(-t*12)*.45)
    NOTE = {0: 0, 3: 0, 7: 3, 10: 5, 11: 7}; RAC = (45, 45, 41, 43)
    MEL = {0: 81, 3: 84, 6: 88, 8: 86, 11: 84, 14: 79}
    for m in range(11):
        t0 = m*2.0; n = min(4, m+1)
        for s in range(16):
            t = t0+s*S16
            if 11.45 < t < 12 or t > 21.6: continue
            if s in (0, 6, 8, 14): put(oeuf(), t, .85)
            if n > 1 and s in (2, 5, 10, 13): put(feuille(), t, .5, .3)
            if n > 2 and s in (4, 12): put(couteau(), t, .7, -.1)
            if n > 3 and s in NOTE: put(poele(RAC[m % 4]+NOTE[s]), t, .6)
            if m >= 4 and s % 4 == 2:
                for c in ((69, 72, 76), (69, 72, 76), (65, 69, 72), (67, 71, 74))[m % 4]: put(corde(c, .18), t, .1, .35)
            if m >= 6 and s in MEL: put(cuivre(MEL[s]-12+(0, 0, -4, -2)[m % 4], .2), t, .15); put(marimba(MEL[s]+(0, 0, -4, -2)[m % 4]), t, .25, -.25)
    put(bande(bruit(1.9), 1500, 9000)*np.linspace(0, 1, int(SR*1.9))**2, 9.6, .2)
    for i in range(4): put(clap(.1), 11.5+i*.125, .2+i*.1)
    put(clap(.3), 12, .8)
    for s in (435, 465, 495, 525): put(cloche(76, .7), f(s), .14)
mix = np.tanh(mix*1.05); mix *= .8/np.abs(mix).max(); mix[-int(.02*SR):] *= np.linspace(1, 0, int(.02*SR))[:, None]
w = wave.open(sys.argv[1], "wb"); w.setnchannels(2); w.setsampwidth(2); w.setframerate(SR); w.writeframes((mix*32767).astype("<i2").tobytes()); w.close()
