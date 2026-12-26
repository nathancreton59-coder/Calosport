# Musiques de la troisième série, fabriquées de zéro (aucun échantillon, aucun air existant), calées sur les images.
# python3 son4.py sortie.wav meteo|crime|vol|pixel|bananes|dico|disques|journee|karaoke|mois
import numpy as np, sys, wave
SR = 48000; REEL = sys.argv[2]; D = {"meteo": 630, "bananes": 640, "dico": 630, "disques": 600, "journee": 600, "mois": 640}.get(REEL, 660)/30; N = int(SR * D); mix = np.zeros((N, 2)); rng = np.random.default_rng(7)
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


ACCORDS = {"do": [(48, (60, 64, 67)), (43, (59, 62, 67)), (45, (60, 64, 69)), (41, (60, 65, 69))], "la": [(45, (60, 64, 69)), (41, (60, 65, 69)), (48, (60, 64, 67)), (43, (59, 62, 67))],
    "re": [(38, (57, 62, 65)), (46, (58, 62, 65)), (41, (57, 60, 65)), (45, (57, 61, 64))], "fa": [(41, (57, 60, 65)), (46, (58, 62, 65)), (43, (58, 62, 67)), (48, (58, 60, 64))]}
def groove(t0, t1, bpm, ton, mel, voix, tours=(0, 2), clapf=(1, 3), bs=(0, 1.5, 2.5), g=1.0, acc=.11, par=4, hat=True):
    """Accompagnement : grosse caisse (tours), claps, basse (bs) et accords à contretemps ; mel = une note par demi-temps (0 = silence)."""
    B = 60/bpm; b = 0
    while t0+b*B < t1-.02:
        t = t0+b*B; ba, ac = ACCORDS[ton][b//par % 4]; q = b % 4
        if q in tours: put(kick(), t, .85*g)
        if q in clapf: put(clap(), t, .3*g)
        for x in bs:
            if int(x) == q: put(basse(ba if x == int(x) else ba+12, B*.8), t+(x-int(x))*B, .45*g)
        for m in ac: put(corde(m, .2), t+B/2, acc*g, .3)
        if hat: put(tss(), t+B/2, .2*g)
        for j in range(2):
            m = mel[(b*2+j) % len(mel)]
            if m and t+j*B/2 < t1-.02: put(voix(m), t+j*B/2, .3*g, -.2)
        b += 1
def carillon(t, ms, g=.2, pas=.12):
    for i, m in enumerate(ms): put(cloche(m, 1.4), t+i*pas, g)
def souffle(d, a, b, g, t): put(fin(bande(bruit(d), a, b)*np.hanning(int(SR*d))), t, g)

if REEL == "meteo":
    for i, m in enumerate((67, 72, 76, 79)): put(cuivre(m, .16 if i < 3 else .7), i*.14, .24)
    groove(1.0, 7.66, 116, "do", (76, 0, 79, 0, 81, 79, 76, 0, 74, 0, 79, 0, 78, 79, 74, 0), marimba, g=.85)
    for s in (80, 160): carillon(f(s), (84, 88), .1)
    put(fin(bande(bruit(1.6), 40, 500)*np.exp(-T(1.6)*2)), f(236), 2.2); put(fin(bande(bruit(1.3), 40, 400)*np.exp(-T(1.3)*2.4)), f(285), 1.8)     # tonnerre
    t = f(232)
    while t < f(330): put(corde(45 if int((t*8)) % 2 else 46, .1), t, .5); t += .125
    mix[int(f(232)*SR):int(f(385)*SR)] += (bande(bruit(f(385)-f(232)+.001), 1500, 8000)[:int(f(385)*SR)-int(f(232)*SR)]*.05)[:, None]                  # pluie
    for k, m in enumerate((55, 54, 53, 52)): put(cuivre(m, .32), f(334)+k*.36, .26)
    groove(f(385), D, 116, "do", (76, 0, 79, 0, 81, 79, 76, 0, 74, 0, 79, 0, 78, 79, 74, 0), marimba)
elif REEL == "crime":
    B = .5; MARCHE = (45, 48, 50, 51, 52, 51, 50, 48, 41, 45, 48, 50, 40, 44, 47, 50)
    for b in range(28):                 # contrebasse et balais, ambiance polar
        t = b*B
        if t > 13.6: break
        put(basse(MARCHE[b % 16], .5), t, .6); put(fin(bande(bruit(.22), 2500, 9000)*np.exp(-T(.22)*14)), t, .16 if b % 2 else .08); put(tss(), t+.33, .1)
        if b % 4 == 2:
            for m in ((60, 63, 67, 70), (60, 65, 69, 72), (59, 62, 68, 71))[b//8 % 3]: put(piano(m, .9), t+.33, .09)
    for t, m, d in ((.5, 72, .5), (1.17, 70, .3), (1.5, 67, 1.0), (4.0, 75, .5), (4.67, 74, .3), (5.0, 70, 1.0)): put(cuivre(m-12, d), t, .15)
    for s in (142, 192): put(tom(110), f(s), 1); put(tic(300), f(s), .6)
    for m in (46, 52, 57): put(cuivre(m, 1.2), f(275), .15)
    put(tic(), f(345), .6); put(kick(), f(415), 1.3); put(tom(60), f(415), 1.3)
    for m in (45, 52, 57, 60): put(cuivre(m, 1.0), f(415), .17)
    groove(f(445), D, 120, "la", (69, 0, 72, 76, 0, 74, 72, 0, 69, 0, 67, 69, 0, 64, 67, 0), piano, bs=(0, 1, 2, 3), clapf=(1, 3))
elif REEL == "vol":
    carillon(0, (79, 76, 72), .24, .3); mix += (bande(bruit(D), 120, 700)*.03)[:N, None]
    groove(1.2, f(300), 100, "fa", (0, 72, 0, 0, 69, 0, 0, 67), piano, g=.55, hat=False)
    for a in (0, 66, 126, 186, 246):
        for k in range(20): put(tic(500+(k*173) % 600), f(a)+k*.03, .26, (-.3, .3)[k % 2])
    for a, m in ((66, 60), (126, 58), (186, 57)): put(cuivre(m, .35), f(a)+.5, .16)
    for k, m in enumerate((57, 53)): put(cuivre(m, .4), f(246)+.4+k*.35, .22)
    carillon(f(306), (72, 76, 79), .22, .22); put(tic(), f(344), .55)
    x = bruit(3.2); souffle(3.2, 200, 3500, .55, f(378)); put(glisse(40, 58, 2.4), f(384), .2)
    groove(f(398), D, 120, "do", (79, 76, 79, 84, 0, 83, 79, 0, 81, 79, 76, 72, 74, 0, 79, 0), marimba)
elif REEL == "pixel":
    M1 = (69, 0, 76, 74, 72, 0, 74, 76, 69, 0, 76, 74, 72, 74, 71, 67); c = lambda m: carre(m, .13)*.55
    for b in range(38):
        t = b*.25; put(carre((45, 45, 41, 43)[b//8 % 4]+(12 if b % 2 else 0), .12), t, .22); put(c(M1[b % 16]) if M1[b % 16] else tss()*.2, t, .4)
        if b % 2: put(tss(), t, .25)
        else: put(kick(), t, .5)
    for a in (82, 157, 232): put(glisse(60, 78, .22), f(a), .2)
    for a in (104, 179, 254): put(carre(83, .08), f(a), .22); put(carre(88, .4), f(a)+.08, .22)
    for b in range(16):
        t = 9.5+b*.25; put(carre((40, 40, 41, 40, 43, 40, 46, 45)[b % 8], .12), t, .34); put(kick(), t, .6) if b % 2 == 0 else put(tss(), t, .3)
    for i in range(4): put(fin(bande(bruit(.22), 200, 3000)*np.exp(-T(.22)*18)), f(285+(48, 66, 84, 102)[i]), .9); put(glisse(64-i*4, 40, .2), f(285+(48, 66, 84, 102)[i]), .25)
    for i, m in enumerate((72, 76, 79, 84, 79, 84, 88)): put(carre(m, .12 if i < 6 else .6), 13.55+i*.11, .28)
    for b in range(29):
        t = f(440)+b*.25; put(carre((48, 48, 45, 45, 41, 41, 43, 43)[b//2 % 8]+(12 if b % 2 else 0), .12), t, .22); put(c((76, 79, 84, 79, 81, 84, 88, 84, 77, 81, 84, 81, 79, 83, 86, 83)[b % 16]), t, .42); put(kick() if b % 2 == 0 else tss(), t, .5 if b % 2 == 0 else .25)
elif REEL == "bananes":
    groove(0, f(345), 132, "fa", (77, 0, 81, 0, 84, 81, 77, 0, 79, 0, 82, 0, 86, 82, 79, 0), marimba, bs=(0, 1, 2, 3), acc=.09)
    for i in range(3): put(tic(900), f(345+20*i), .8); put(tom(100+20*i), f(345+20*i), .6)
    carillon(f(405), (77, 81, 84, 89), .2, .08); put(kick(), f(405), 1)
    for b in range(5):
        t = f(450)+b*.5; put(basse(43 if b % 2 == 0 else 50, .4), t, .6); put(clap(), t+.25, .35); put(marimba((74, 77, 79, 77, 74)[b]), t, .4); put(marimba((77, 74, 72, 70, 77)[b]), t+.25, .4)
    put(pop(), f(462), .5)
    groove(f(525), D, 120, "do", (76, 79, 84, 0, 83, 79, 81, 0), marimba)
elif REEL == "dico":
    groove(0, f(390), 100, "re", (0, 69, 0, 65, 0, 0, 62, 0), piano, tours=(0, 2), g=.6, acc=.12)
    for i in range(5):
        a = i*78; put(pop(60, 76), f(a), .5); put(pop(72, 84), f(a)+.12, .3); put(glisse(50, 74, .22), f(a+28), .16)
        put(cuivre(57 if i % 2 else 60, .18), f(a+37), .24); put(cuivre((53, 55, 52, 50, 48)[i], .5), f(a+37)+.2, .26)
    groove(f(390), D, 112, "do", (72, 0, 76, 79, 0, 76, 74, 0, 72, 0, 76, 81, 0, 79, 76, 0), piano)
elif REEL == "disques":
    for b in range(12): put(tic(1500 if b % 2 else 1100), f(8)+b*.507, .4); put(kick(), f(8)+b*.507, .55); put(carre(45+b//3, .1), f(8)+b*.507+.25, .14)
    clang = lambda h, d=1.1: fin(sum(a*np.sin(2*np.pi*h*k*T(d))*np.exp(-T(d)*q) for k, a, q in ((1, .8, 6), (2.32, .7, 7), (3.85, .5, 9), (6.1, .35, 13))) + bande(bruit(d), 1500, 9000)*np.exp(-T(d)*40)*.9)
    for i, (a, h) in enumerate(zip((195, 222, 249, 276), (210, 330, 440, 590))): put(clang(h), f(a+5), .8-.1*i); put(kick(), f(a+5), 1.1-.15*i)
    for i, m in enumerate((67, 71, 74, 79)): put(cuivre(m, .12 if i < 3 else .7), f(292)+i*.1, .24)
    groove(f(345), D, 120, "la", (69, 0, 0, 72, 0, 69, 67, 0, 69, 0, 0, 76, 0, 74, 72, 0), lambda m: cuivre(m, .16)*.7, tours=(0, 1, 2, 3))
elif REEL == "journee":
    for b in range(4): put(tic(1300), b*.45, .4)
    groove(f(55), f(480), 120, "fa", (72, 76, 77, 0, 81, 0, 77, 76, 74, 0, 77, 0, 74, 72, 70, 0), piano, tours=(0,), clapf=(2,), g=.7, acc=.12)
    for i in range(4):
        a = 55+i*90
        for k in range(6): put(tic(1900), f(a)+k*.09, .2)
        put(pop(66+2*i, 84+2*i), f(a+18), .35); carillon(f(a+34), (76+2*i, 81+2*i), .15, .09); put(kick(), f(a+34), .9)
    carillon(f(415), (72, 77, 81, 84), .2, .1); groove(f(480), D, 120, "fa", (72, 76, 77, 0, 81, 0, 77, 76), marimba)
elif REEL == "karaoke":
    S1 = .3                             # une syllabe = 9 images
    for i in range(3): put(tic(1200), f(18+18*i), .7); put(clap(), f(18+18*i), .4)
    MEL = ((67, 67, 69, 71, 72, 71, 69, 67), (65, 65, 67, 69, 71, 69, 67, 64), (67, 67, 69, 71, 72, 74, 76, 74), (74, 72, 71, 69, 67, 69, 71, 72))
    BAS = ((48, 55, 45), (41, 48, 43), (48, 47, 45), (41, 43, 48)); ACS = ((60, 64, 67), (60, 65, 69), (60, 64, 69), (59, 62, 67))
    for l in range(4):
        t0 = f(72+90*l)
        for j, m in enumerate(MEL[l]):
            d = S1 if j < 7 else 2*S1; put(cuivre(m, d*.95), t0+j*S1, .2); put(piano(m+12, .7), t0+j*S1, .16, .2)
        for b in range(5):
            t = t0+b*.6; put(kick(), t, .8); put(clap(), t+.3, .32); put(basse(BAS[l][min(2, b//2)], .5), t, .5); put(basse(BAS[l][min(2, b//2)]+12, .2), t+.3, .25)
            for m in ACS[l]: put(corde(m, .22), t+.3, .13, -.3)
    put(tic(), f(447), .5); carillon(f(449), (72, 76, 79, 84), .2, .09)
    for r in range(3):                  # reprise de l'air pour la fin
        for j, m in enumerate(MEL[(0, 3, 0)[r]]):
            t = f(432)+r*2.7+j*S1
            if t < D-.3: put(marimba(m+12), t, .32); put(kick(), t, .7) if j % 2 == 0 else put(clap(), t, .28); put(basse(BAS[(0, 3, 0)[r]][j//3], .3), t, .38)
else:
    t = 0                               # mystérieux puis entraînant
    ARP = (57, 64, 69, 72, 76, 72, 69, 64, 53, 60, 65, 69, 72, 69, 65, 60)
    for b in range(int(f(330)/.25)):
        t = b*.25; put(boite(ARP[b % 16]+12, .7), t, .3, (-.35, .35)[b % 2]); put(tss(), t, .1)
        if b % 8 == 0: put(basse((45, 41)[b//8 % 2], 1.4), t, .5)
        if b % 4 == 0 and b > 15: put(kick(), t, .5)
    for i in range(12): put(cloche(76+(0, 2, 3, 5, 7, 8, 10, 12, 14, 15, 17, 19)[i], .4), max(0, f(-14+i*6)), .06)
    for k, m in enumerate((53, 52, 45)): put(cuivre(m, .35), f(330)+k*.35, .26)
    put(tom(60), f(330), 1.2); carillon(f(385), (76, 81, 84, 88), .2, .1)
    groove(f(430), D, 120, "la", (76, 0, 72, 76, 81, 0, 79, 76, 74, 0, 72, 74, 76, 0, 71, 0), marimba)
mix = np.tanh(mix*1.05); mix *= .8/np.abs(mix).max(); mix[-int(.02*SR):] *= np.linspace(1, 0, int(.02*SR))[:, None]
w = wave.open(sys.argv[1], "wb"); w.setnchannels(2); w.setsampwidth(2); w.setframerate(SR); w.writeframes((mix*32767).astype("<i2").tobytes()); w.close()
